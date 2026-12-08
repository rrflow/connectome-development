//! The record editor checks its contents against the schema before it asks
//! the engine (`contentsProblem` in `src/rrflow/client/mutations.ts`). Those
//! checks only help if they are the engine's own rules, so this runs the same
//! three refusals against a live engine and pins the words the editor repeats:
//! a missing required property, an undeclared property on a strict table, and
//! a value of the wrong type. It also pins the two schema facts the editor
//! reads: the table's `mode` and `additional_properties`.

use super::*;
use rrd_contract::TransactionState;

async fn write(client: &NativeRrdClient, properties: Value) -> Result<(), String> {
    let change = json!({ "mutations": [{
        "mutation": "put_record",
        "reference": { "kind": "rule_note", "id": "one" },
        "valid_from": 1,
        "properties": properties,
    }]});
    let preview = client
        .preview_change(serde_json::from_value(change).expect("a change"))
        .await
        .map_err(|error| words(&error.to_string()))?;
    client
        .commit_change(
            serde_json::from_value(json!({
                "handle": preview.handle,
                "operation_sha256": preview.operation_sha256,
            }))
            .expect("a commit"),
        )
        .await
        .map(|_| ())
        .map_err(|error| words(&error.to_string()))
}

/// The refusal as a person reads it: the transport quotes the engine's
/// message as a debug string, escaping its quotation marks.
fn words(message: &str) -> String {
    message.replace("\\\"", "\"")
}

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn the_engine_refuses_record_contents_in_the_words_the_editor_repeats() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        let created = client
            .query_program(RrdQueryProgramRequest {
                program:
                    "BEGIN; TABLE rule_note document (title string REQUIRED, rank integer); COMMIT;"
                        .to_owned(),
                mutation_bindings: BTreeMap::new(),
            })
            .await
            .expect("the table commits");
        assert_eq!(created.state, TransactionState::Committed);

        let view = crate::rrd::schema_view(&client.schema().await.expect("schema"));
        let table = view["tables"]
            .as_array()
            .expect("tables")
            .iter()
            .find(|table| table["name"] == "rule_note")
            .expect("the table is in the schema view")
            .clone();
        assert_eq!(table["mode"], "strict", "a designed table is strict");
        assert_eq!(
            table["additional_properties"],
            Value::Bool(false),
            "and takes no undeclared property"
        );

        let missing = write(
            &client,
            json!({ "rank": { "type": "integer", "value": 1 } }),
        )
        .await
        .expect_err("a missing required property is refused");
        assert!(
            missing.contains(r#"record type rule_note is missing required property "title""#),
            "{missing}"
        );

        let extra = write(
            &client,
            json!({
                "title": { "type": "string", "value": "a" },
                "colour": { "type": "string", "value": "red" },
            }),
        )
        .await
        .expect_err("an undeclared property is refused");
        assert!(
            extra.contains(r#"record type rule_note contains undeclared property "colour""#),
            "{extra}"
        );

        let wrong = write(
            &client,
            json!({
                "title": { "type": "string", "value": "a" },
                "rank": { "type": "string", "value": "first" },
            }),
        )
        .await
        .expect_err("a value of the wrong type is refused");
        assert!(
            wrong.contains(r#"property "rank" has the wrong value type"#),
            "{wrong}"
        );

        write(
            &client,
            json!({ "title": { "type": "string", "value": "a" } }),
        )
        .await
        .expect("contents that keep the rules are written");
    });
}
