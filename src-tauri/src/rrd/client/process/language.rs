//! The golden queries behind Connectome's rrflowQL language
//! (`src/rrflow/rrflowql.ts`): what the pinned engine says about RRFlow's own
//! query vectors and about a corpus of queries it accepts and refuses, asked
//! through the console's own command.
//!
//! `src/rrflow/fixtures/engine-queries.json` must equal what this engine
//! returns. Set `CONNECTOME_WRITE_GOLDEN=1` to rewrite it after the engine pin
//! moves, then format it with `pnpm qa`.

use super::*;
use rrd_contract::QueryValue;
use std::collections::BTreeMap;
use std::path::Path;

const GOLDEN: &str = "../src/rrflow/fixtures/engine-queries.json";
const SCOPE: &str = "FROM record:document AT VALID 100 KNOWN HEAD";
const TRAVERSE: &str = "FROM traverse:depends_on START document:a DIRECTION OUTGOING";

/// Queries the engine accepts, refuses while reading them, and refuses later,
/// named for what each one pins. Every lexical refusal the engine has is here,
/// some after characters wider than one UTF-16 unit.
fn corpus() -> Vec<(&'static str, String)> {
    let within = |rest: &str| format!("{SCOPE} {rest}");
    vec![
        (
            "every_clause",
            within(r#"WHERE status = "open" AND title != "x" PROJECT id, status, title LIMIT 5 EXPLAIN CONTRACT"#),
        ),
        (
            "lowercase_words",
            r#"from RECORD:document at valid 100 known head where status = "open" project *"#.into(),
        ),
        (
            "ascii_whitespace",
            "FROM\trecord:document\nAT VALID 100\r\nKNOWN HEAD\x0cPROJECT *".into(),
        ),
        ("string_escapes", within(r#"WHERE title = "a\"b\\c\n\r\t" PROJECT *"#)),
        ("unicode_string", within(r#"WHERE title = "Open — ünïcødé 𝄞" PROJECT title"#)),
        ("orderings", within(r#"WHERE title < "z" AND title <= "z" AND title > "" AND title >= "" PROJECT id"#)),
        ("scalar_literals", within("WHERE status != null AND status != true AND status != 7 PROJECT id")),
        ("negative_literal", within("WHERE status != -7 AND status != 0 PROJECT id")),
        ("text_match", within(r#"WHERE title MATCH "open" PROJECT id"#)),
        ("traversal", format!("{TRAVERSE} DEPTH 2 AT VALID 100 KNOWN HEAD PROJECT *")),
        (
            "join",
            "FROM record:document JOIN record:document ON id = id AT VALID 100 KNOWN HEAD PROJECT *".into(),
        ),
        ("known_cursor", "FROM record:document AT VALID 100 KNOWN 1 PROJECT *".into()),
        ("explain_analyze", within("PROJECT * EXPLAIN ANALYZE")),
        ("dotted_field", within("PROJECT properties.title")),
        ("unknown_kind", "FROM record:missing AT VALID 100 KNOWN HEAD PROJECT *".into()),
        ("unknown_field", within("PROJECT nope")),
        ("unterminated_string", within(r#"WHERE title = "open PROJECT *"#)),
        ("unterminated_escape", within(r#"WHERE title = "open\"#)),
        ("unsupported_escape", within(r#"WHERE title = "a\x" PROJECT *"#)),
        ("unsupported_escape_after_unicode", within(r#"WHERE title = "é𝄞\é" PROJECT *"#)),
        (
            "integer_at_u64_max",
            "FROM record:document AT VALID 18446744073709551615 KNOWN HEAD PROJECT *".into(),
        ),
        (
            "integer_beyond_u64",
            "FROM record:document AT VALID 18446744073709551616 KNOWN HEAD PROJECT *".into(),
        ),
        ("lone_bang", within(r#"WHERE title ! "a" PROJECT *"#)),
        ("lone_bang_after_unicode", within(r#"WHERE title = "é𝄞" AND status ! "a" PROJECT *"#)),
        ("misspelled_from", "FORM record:document AT VALID 100 KNOWN HEAD PROJECT *".into()),
        ("unknown_family", "FROM table:document AT VALID 100 KNOWN HEAD PROJECT *".into()),
        ("missing_colon", "FROM record document AT VALID 100 KNOWN HEAD PROJECT *".into()),
        ("missing_at", "FROM record:document PROJECT *".into()),
        ("ends_early", "FROM record:document AT VALID 100 KNOWN".into()),
        ("ends_inside_a_wide_word", "FROM é𝄞".into()),
        ("parameter_without_dollar", "FROM record:document AT VALID when KNOWN HEAD PROJECT *".into()),
        ("invalid_field", within(r#"WHERE ti-tle = "a" PROJECT *"#)),
        ("bare_word_value", within("WHERE title = open PROJECT *")),
        ("unknown_comparison", within(r#"WHERE title LIKE "a" PROJECT *"#)),
        ("duplicate_where", within(r#"WHERE title = "a" WHERE title = "b" PROJECT *"#)),
        ("explain_alone", within("PROJECT * EXPLAIN")),
        ("explain_twice", within("PROJECT * EXPLAIN CONTRACT EXPLAIN ANALYZE")),
        ("limit_zero", within("PROJECT * LIMIT 0")),
        ("number_then_word", within("PROJECT * LIMIT 10abc")),
        ("project_nothing", within("PROJECT")),
        ("trailing_word", within("PROJECT * extra")),
        ("depth_zero", format!("{TRAVERSE} DEPTH 0 AT VALID 100 KNOWN HEAD PROJECT *")),
        ("depth_too_deep", format!("{TRAVERSE} DEPTH 33 AT VALID 100 KNOWN HEAD PROJECT *")),
        ("depth_beyond_u16", format!("{TRAVERSE} DEPTH 70000 AT VALID 100 KNOWN HEAD PROJECT *")),
        (
            "unknown_direction",
            "FROM traverse:depends_on START document:a DIRECTION SIDEWAYS DEPTH 2 AT VALID 100 KNOWN HEAD PROJECT *".into(),
        ),
        ("vertical_tab_is_not_space", "FROM\x0brecord:document AT VALID 100 KNOWN HEAD PROJECT *".into()),
        // Conditions, ordering, paging and counting, written in canonical form.
        (
            "conditions",
            within(r#"WHERE status = "one" AND (title > "a" OR NOT status IN ("x", "y")) PROJECT id"#),
        ),
        (
            "order_and_offset",
            within("PROJECT id ORDER BY title DESC, status ASC NULLS FIRST LIMIT 5 OFFSET 10"),
        ),
        ("count", within(r#"WHERE status = "one" PROJECT COUNT(*)"#)),
        ("count_with_limit", within("PROJECT COUNT(*) LIMIT 1")),
        ("unclosed_parenthesis", within(r#"WHERE (status = "one" PROJECT *"#)),
        ("empty_in", within("WHERE status IN () PROJECT *")),
        ("match_inside_or", within(r#"WHERE (title MATCH "a" OR status = "b") PROJECT *"#)),
        // Computed values, HAVING, LEFT JOIN, subqueries and comments, written
        // in canonical form apart from the comments.
        (
            "computed_columns",
            within(r#"PROJECT id, upper(title) AS loud, length(title) + 1 AS size, concat(status, "/", id) AS label"#),
        ),
        (
            "computed_comparison",
            within(r#"WHERE length(title) > 3 AND (lower(status) = "open" OR starts_with(title, "Doc")) PROJECT id"#),
        ),
        (
            "value_alone_as_a_condition",
            within(r#"WHERE starts_with(title, "Doc") AND NOT contains(title, "b") PROJECT id"#),
        ),
        ("computed_after_star", within("PROJECT *, length(title) * 2 AS twice")),
        ("total_over_expression", within("PROJECT status, SUM(length(title)) AS letters GROUP BY status")),
        (
            "having",
            within("PROJECT status, COUNT(*) AS seen GROUP BY status HAVING seen > 0 ORDER BY seen DESC"),
        ),
        (
            "left_join",
            "FROM record:document LEFT JOIN relation:depends_on ON id = from_id AT VALID 100 KNOWN HEAD PROJECT left.id, right.to_id".into(),
        ),
        (
            "subquery_in",
            within(r#"WHERE id IN (FROM relation:depends_on AT VALID 100 KNOWN HEAD PROJECT from_id) PROJECT id"#),
        ),
        (
            "subquery_value",
            within("WHERE title > (FROM record:document AT VALID 100 KNOWN HEAD PROJECT MIN(title) AS least) PROJECT id"),
        ),
        (
            "comments",
            "-- the open documents\nFROM record:document /* every one */ AT VALID 100 KNOWN HEAD PROJECT id -- by id".into(),
        ),
        ("unterminated_comment", within("PROJECT id /* never closed")),
        ("unterminated_comment_after_unicode", within(r#"WHERE title = "é𝄞" /* open"#)),
        ("computed_column_without_a_name", within("PROJECT length(title) + 1")),
        ("total_inside_an_expression", within("PROJECT 1 + COUNT(*) AS more")),
        ("unknown_function", within("PROJECT sqrt(title) AS root")),
        ("stored_function_not_in_the_catalogue", within("PROJECT fn:missing(title) AS x")),
        ("having_without_groups", within(r#"PROJECT id HAVING id = "a""#)),
        ("subquery_of_two_columns", within("WHERE id IN (FROM record:document AT VALID 100 KNOWN HEAD PROJECT id, title) PROJECT id")),
    ]
}

/// RRFlow's own query vectors at the pinned revision, read from the engine
/// source Cargo checked out for `rrd-client`.
fn engine_query_vectors() -> Vec<Value> {
    // Only the host's dependencies are on disk; others would be downloaded.
    let rustc = std::process::Command::new(std::env::var_os("RUSTC").unwrap_or("rustc".into()))
        .arg("-vV")
        .output()
        .expect("rustc -vV");
    let host = String::from_utf8(rustc.stdout)
        .expect("rustc output")
        .lines()
        .find_map(|line| line.strip_prefix("host: ").map(str::to_owned))
        .expect("rustc names its host");
    let output = std::process::Command::new(env!("CARGO"))
        .args(["metadata", "--format-version", "1", "--locked", "--offline"])
        .args(["--filter-platform", &host])
        .arg("--manifest-path")
        .arg(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml"))
        .output()
        .expect("cargo metadata");
    assert!(
        output.status.success(),
        "cargo metadata: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let metadata: Value = serde_json::from_slice(&output.stdout).expect("metadata JSON");
    let client = metadata["packages"]
        .as_array()
        .expect("packages")
        .iter()
        .find(|package| package["name"] == "rrd-client")
        .expect("rrd-client is a dependency");
    assert!(
        client["source"]
            .as_str()
            .is_some_and(|source| source.ends_with(&format!("#{}", pinned_revision()))),
        "rrd-client comes from the pinned revision"
    );
    // `rrd/client/Cargo.toml` inside the engine checkout.
    let root = Path::new(client["manifest_path"].as_str().expect("manifest path"))
        .ancestors()
        .nth(3)
        .expect("the engine checkout");
    let path = root.join("rrflow/ql/fixtures/query-vectors.json");
    let text = std::fs::read(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    serde_json::from_slice(&text).expect("query vectors JSON")
}

/// Values for a vector's parameters: a valid time, and the head as the known
/// cursor. A vector that filters by a parameter needs a value added here.
fn parameters(ast: &Value, head: u64) -> BTreeMap<String, QueryValue> {
    let mut values = BTreeMap::new();
    let temporal = &ast["temporal"];
    for (selector, value) in [
        ("valid_at", QueryValue::Unsigned(100)),
        ("known_at", QueryValue::Unsigned(head)),
    ] {
        if temporal[selector]["kind"] == "parameter" {
            let name = temporal[selector]["value"]
                .as_str()
                .expect("parameter name");
            values.insert(name.to_owned(), value);
        }
    }
    for filter in ast["filters"].as_array().expect("filters") {
        assert_ne!(filter["value"]["kind"], "parameter", "{filter}");
    }
    values
}

async fn change(client: &NativeRrdClient, mutations: Value) {
    let preview = client
        .preview_change(
            serde_json::from_value(json!({ "mutations": mutations })).expect("a change"),
        )
        .await
        .expect("preview");
    client
        .commit_change(
            serde_json::from_value(json!({
                "handle": preview.handle,
                "operation_sha256": preview.operation_sha256,
            }))
            .expect("a commit"),
        )
        .await
        .expect("commit");
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn the_rrflowql_golden_matches_the_engine() {
    let vectors = engine_query_vectors();
    let engram = Engram::install_and_serve();
    let golden = tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        let current = client.schema().await.expect("schema").schema;
        assert!(current.is_some(), "an installed registry");
        change(
            &client,
            json!([super::put_schema(
                current.as_ref(),
                "Connectome rrflowQL golden",
                "TABLE depends_on graph_relation FROM document TO document UNIQUE PAIR;\n\
                 TABLE document relational (status string, title string);\n",
            )]),
        )
        .await;
        let record = |id: &str, status: &str| {
            json!({
                "mutation": "put_record",
                "reference": { "kind": "document", "id": id },
                "valid_from": 1,
                "properties": {
                    "status": { "type": "string", "value": status },
                    "title": { "type": "string", "value": format!("Document {id}") }
                }
            })
        };
        change(
            &client,
            json!([
                record("a", "open"),
                record("b", "closed"),
                {
                    "mutation": "put_relation",
                    "reference": { "kind": "depends_on", "id": "a--b" },
                    "from": { "kind": "document", "id": "a" },
                    "to": { "kind": "document", "id": "b" },
                    "valid_from": 1,
                    "properties": {}
                }
            ]),
        )
        .await;

        // A vector may name a known cursor; the engram is written until its
        // head reaches every one of them.
        let named = vectors
            .iter()
            .filter(|vector| vector["ast"]["temporal"]["known_at"]["kind"] == "literal")
            .filter_map(|vector| vector["ast"]["temporal"]["known_at"]["value"].as_u64())
            .max()
            .unwrap_or(0);
        let mut written = 0;
        let head = loop {
            let head = client
                .query(
                    serde_json::from_value(json!({ "query": format!("{SCOPE} PROJECT *") }))
                        .expect("a query"),
                )
                .await
                .expect("the head")
                .known_at_cursor;
            if head >= named {
                break head;
            }
            written += 1;
            change(&client, json!([record(&format!("c{written}"), "draft")])).await;
        };
        for vector in &vectors {
            let source = vector["source"].as_str().expect("vector source");
            let mut execution = execute_query(
                source,
                client.scope(),
                &client.effective_query_budget().await.unwrap(),
            )
            .expect("query");
            execution.parameters = parameters(&vector["ast"], head);
            let result = client
                .send(false, |session, options| {
                    let client = &client;
                    async move {
                        client
                            .client
                            .execute_query(&session, execution, options)
                            .await
                    }
                })
                .await
                .unwrap_or_else(|error| panic!("the engine runs its own vector {source}: {error}"));
            assert_eq!(result.canonical_query, vector["canonical"], "{source}");
        }

        let mut queries = Vec::new();
        for (name, query) in corpus() {
            let outcome = client
                .query(serde_json::from_value(json!({ "query": query })).expect("a query"))
                .await;
            queries.push(match outcome {
                Ok(result) => json!({
                    "name": name,
                    "query": query,
                    "outcome": "accepted",
                    "canonical": result.canonical_query,
                }),
                Err(RrdError {
                    query: Some(refused),
                    ..
                }) => json!({
                    "name": name,
                    "query": query,
                    "outcome": "refused",
                    "offset": refused.offset,
                    "reason": refused.reason,
                }),
                Err(error) => json!({
                    "name": name,
                    "query": query,
                    "outcome": "unlocated",
                    "message": error.message,
                }),
            });
        }
        client.close().await.expect("close");
        json!({
            "engine": pinned_revision(),
            "vectors": vectors,
            "queries": queries,
        })
    });

    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(GOLDEN);
    if std::env::var_os("CONNECTOME_WRITE_GOLDEN").is_some() {
        let mut text = serde_json::to_string_pretty(&golden).expect("golden JSON");
        text.push('\n');
        std::fs::write(&path, text).expect("write the golden queries");
        return;
    }
    let checked_in: Value =
        serde_json::from_slice(&std::fs::read(&path).expect("the golden queries are checked in"))
            .expect("golden JSON");
    assert_eq!(
        checked_in, golden,
        "src/rrflow/fixtures/engine-queries.json differs from what this engine returns"
    );
}

/// A parameter against a real engine: a bound value, an unbound name, and a
/// value the contract does not take.
#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_query_parameter_is_bound_refused_unbound_and_typed_by_the_contract() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("native connection");
        let at = now_unix_ms().expect("clock");
        // A parameter stands for a value: the same read with its valid time
        // bound by name returns the same rows.
        let by_name = "FROM record:document AT VALID $at KNOWN HEAD PROJECT * LIMIT 50";
        let bound = client
            .query(RrdQueryRequest {
                query: by_name.into(),
                parameters: BTreeMap::from([("at".to_owned(), QueryValue::Unsigned(at))]),
            })
            .await
            .expect("a query with a bound parameter");
        assert_eq!(bound.returned_rows, DOCUMENTS as u64);
        // Unbound, the engine refuses it in its own words; nothing is guessed.
        let unbound = client
            .query(RrdQueryRequest {
                query: by_name.into(),
                parameters: Default::default(),
            })
            .await
            .expect_err("an unbound parameter is refused");
        assert!(
            unbound.to_string().contains("missing query parameter $at"),
            "{unbound}"
        );
        // A value the contract does not take as a parameter never leaves the client.
        let listed = client
            .query(RrdQueryRequest {
                query: by_name.into(),
                parameters: BTreeMap::from([("at".to_owned(), QueryValue::List(Vec::new()))]),
            })
            .await
            .expect_err("a list is not a parameter value");
        assert!(
            listed
                .to_string()
                .contains("support only null, boolean, integer, unsigned, and string"),
            "{listed}"
        );
    });
}
