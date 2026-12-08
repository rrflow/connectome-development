//! The table designer's writes, through the console's own command against a
//! live engine: a `TABLE` program commits, the schema view shows the table,
//! a `CANCEL` program changes nothing, a program the rows refute is refused
//! whole, and `DROP TABLE` removes an empty table.

use super::*;
use rrd_contract::TransactionState;

fn program(text: &str) -> RrdQueryProgramRequest {
    RrdQueryProgramRequest {
        program: text.to_owned(),
        mutation_bindings: BTreeMap::new(),
    }
}

fn names(view: &Value) -> Vec<String> {
    view["tables"]
        .as_array()
        .expect("tables")
        .iter()
        .map(|table| table["name"].as_str().expect("name").to_owned())
        .collect()
}

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn the_designer_creates_checks_and_drops_a_table_on_a_live_engine() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        let before = crate::rrd::schema_view(&client.schema().await.expect("schema"));
        assert!(!names(&before).contains(&"designer_note".to_owned()));

        let checked = client
            .query_program(program(
                "BEGIN; TABLE designer_note document (title string REQUIRED); CANCEL;",
            ))
            .await
            .expect("a cancelled schema program is accepted");
        assert_eq!(checked.state, TransactionState::Aborted);
        assert!(checked.commit.is_none());
        let unchanged = crate::rrd::schema_view(&client.schema().await.expect("schema"));
        assert!(!names(&unchanged).contains(&"designer_note".to_owned()));
        assert_eq!(unchanged["schema_revision"], before["schema_revision"]);

        let created = client
            .query_program(program(
                "BEGIN; TABLE designer_note document (title string REQUIRED, rank integer); COMMIT;",
            ))
            .await
            .expect("a schema-only program commits");
        assert_eq!(created.state, TransactionState::Committed);
        assert!(created.commit.is_some());
        assert!(created.canonical_program.contains("TABLE designer_note"));
        let after = crate::rrd::schema_view(&client.schema().await.expect("schema"));
        let table = after["tables"]
            .as_array()
            .expect("tables")
            .iter()
            .find(|table| table["name"] == "designer_note")
            .expect("the new table is in the schema view")
            .clone();
        assert_eq!(table["domain"], "default");
        assert_eq!(
            table["properties"]["record"]["properties"]["title"]["required"],
            Value::Bool(true)
        );
        assert_ne!(after["schema_revision"], before["schema_revision"]);

        // The fixture's document table holds rows without this field, so a
        // new required field is refused and nothing changes.
        let refused = client
            .query_program(program(
                "BEGIN; TABLE document document (designer_required string REQUIRED); COMMIT;",
            ))
            .await;
        assert!(
            refused.is_err(),
            "rows that lack a required field refuse it"
        );
        let still = crate::rrd::schema_view(&client.schema().await.expect("schema"));
        assert_eq!(still["schema_revision"], after["schema_revision"]);

        let dropped = client
            .query_program(program("BEGIN; DROP TABLE designer_note; COMMIT;"))
            .await
            .expect("an empty table drops");
        assert_eq!(dropped.state, TransactionState::Committed);
        let gone = crate::rrd::schema_view(&client.schema().await.expect("schema"));
        assert!(!names(&gone).contains(&"designer_note".to_owned()));
    });
}
