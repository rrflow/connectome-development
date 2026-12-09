use super::*;

fn table(source: Option<&'static str>, properties: &[(&str, &str, bool)]) -> DocumentedTable {
    DocumentedTable {
        name: "document".into(),
        source,
        properties: properties
            .iter()
            .map(|(name, value_type, required)| ((*name).into(), (*value_type).into(), *required))
            .collect(),
    }
}

fn calls(table: &DocumentedTable) -> Vec<DocumentedCall> {
    documented_calls(
        &CanonicalId::new("instance-a").unwrap(),
        "instance:instance-a",
        table,
        &SessionLimits {
            idle_timeout_ms: 60_000,
            absolute_timeout_ms: 600_000,
            max_open_transactions: 1,
        },
        &QueryBudget::default(),
        1_700_000_000_000,
    )
    .unwrap()
}

fn topics(calls: &[DocumentedCall]) -> Vec<&'static str> {
    calls.iter().map(|call| call.topic).collect()
}

#[test]
fn a_record_table_gets_every_request_in_reading_order() {
    let calls = calls(&table(
        Some("record"),
        &[("group", "string", true), ("title", "string", true)],
    ));
    assert_eq!(
        topics(&calls),
        [
            "session",
            "schema",
            "rows",
            "fields",
            "filter",
            "search-index",
            "search",
            "live",
            "write-begin",
            "write-preview",
            "write-commit"
        ]
    );
    for call in &calls {
        assert_eq!(call.envelope["protocol"], "rrd", "{}", call.topic);
        assert_eq!(
            call.envelope["resource"]["segments"],
            json!([{ "kind": "instance", "id": "instance-a" }]),
            "{}",
            call.topic
        );
        // A request that changes state carries a key; a read never does.
        assert_eq!(
            call.envelope["context"].get("idempotency_key").is_some(),
            call.mutation,
            "{}",
            call.topic
        );
        assert!(call.path.starts_with("/v1/"), "{}", call.topic);
    }
    let by_topic = |topic: &str| calls.iter().find(|call| call.topic == topic).unwrap();

    assert_eq!(by_topic("session").authentication, "api_key");
    assert_eq!(by_topic("rows").authentication, "session_bearer");
    assert_eq!(
        by_topic("rows").envelope["payload"]["query"],
        "FROM record:document AT VALID 1700000000000 KNOWN HEAD PROJECT * LIMIT 10"
    );
    assert_eq!(
        by_topic("fields").envelope["payload"]["query"],
        "FROM record:document AT VALID 1700000000000 KNOWN HEAD PROJECT group, title LIMIT 10"
    );
    let filter = &by_topic("filter").envelope["payload"];
    assert!(filter["query"]
        .as_str()
        .unwrap()
        .contains("WHERE group = $value"));
    assert_eq!(
        filter["parameters"]["value"],
        json!({ "type": "string", "value": "example" })
    );

    // The write is three requests against one transaction, and the commit
    // repeats exactly the mutation that was previewed.
    for step in ["write-preview", "write-commit"] {
        assert!(by_topic(step).path.contains("{transaction}"), "{step}");
    }
    let previewed = &by_topic("write-preview").envelope["payload"]["mutations"];
    let committed = &by_topic("write-commit").envelope["payload"];
    assert_eq!(&committed["mutations"], previewed);
    assert_eq!(committed["operation_sha256"], PREVIEWED_DIGEST);
    // Only the commit carries a deadline, which the engine requires of it.
    for call in &calls {
        assert_eq!(
            call.envelope["context"].get("deadline_unix_ms").is_some(),
            call.topic == "write-commit",
            "{}",
            call.topic
        );
    }
    assert_eq!(
        by_topic("write-commit").envelope["context"]["deadline_unix_ms"],
        1_700_000_300_000_u64
    );
    assert_eq!(previewed[0]["mutation"], "put_record");
    assert_eq!(
        previewed[0]["reference"],
        json!({ "kind": "document", "id": "example-1" })
    );
    assert_eq!(
        previewed[0]["properties"]["title"],
        json!({ "type": "string", "value": "example" })
    );
}

#[test]
fn a_table_only_gets_the_requests_its_model_supports() {
    // Events are read by rows and are not written as records.
    assert_eq!(
        topics(&calls(&table(Some("event"), &[]))),
        ["session", "schema", "rows", "live"]
    );
    // A model with no row source can still be found in the schema.
    assert_eq!(topics(&calls(&table(None, &[]))), ["session", "schema"]);
    // No string property: nothing to filter on by text.
    assert_eq!(
        topics(&calls(&table(Some("record"), &[("enabled", "bool", true)]))),
        [
            "session",
            "schema",
            "rows",
            "fields",
            "live",
            "write-begin",
            "write-preview",
            "write-commit"
        ]
    );
}

#[test]
fn no_example_record_is_invented_for_a_required_value_of_an_unknown_type() {
    let required = calls(&table(
        Some("record"),
        &[("at", "timestamp", true), ("title", "string", true)],
    ));
    assert!(!topics(&required)
        .iter()
        .any(|topic| topic.starts_with("write")));

    // An optional one is left out of the example and the write is still shown.
    let optional = calls(&table(
        Some("record"),
        &[("at", "timestamp", false), ("title", "string", true)],
    ));
    let preview = optional
        .iter()
        .find(|call| call.topic == "write-preview")
        .unwrap();
    let properties = &preview.envelope["payload"]["mutations"][0]["properties"];
    assert!(properties.get("at").is_none());
    assert!(properties.get("title").is_some());
}

#[test]
fn every_table_model_the_explorer_reads_has_the_same_source_here() {
    for (model, source) in [
        ("document", "record"),
        ("relational", "record"),
        ("graph_node", "record"),
        ("key_value", "record"),
        ("reasoning_record", "record"),
        ("lifecycle_record", "record"),
        ("graph_relation", "relation"),
        ("event", "event"),
        ("lifecycle_event", "event"),
        ("reasoning_event", "event"),
        ("geo", "geo"),
    ] {
        assert_eq!(row_source(model), Some(source), "{model}");
    }
    assert_eq!(row_source("vector"), None);
}

/// The requests for the fixture's `document` table, as the view's own tests,
/// the TypeScript example check and the smoke tests read them. Set
/// `CONNECTOME_WRITE_GOLDEN=1` to rewrite the file after a contract change.
#[test]
fn the_documented_requests_fixture_matches_what_this_builds() {
    const GOLDEN: &str = "../src/rrflow/fixtures/documented-calls.json";
    let built = serde_json::to_value(calls(&table(
        Some("record"),
        &[("group", "string", true), ("title", "string", true)],
    )))
    .unwrap();
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join(GOLDEN);
    if std::env::var_os("CONNECTOME_WRITE_GOLDEN").is_some() {
        let mut text = serde_json::to_string_pretty(&built).unwrap();
        text.push('\n');
        std::fs::write(&path, text).unwrap();
        return;
    }
    let stored: Value =
        serde_json::from_str(&std::fs::read_to_string(&path).expect("the fixture exists")).unwrap();
    assert_eq!(
        stored, built,
        "src/rrflow/fixtures/documented-calls.json differs from what the native layer builds"
    );
}
