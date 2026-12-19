//! The table designer's writes, through the console's own command against a
//! live engine: a `TABLE` program commits, the schema view shows the table,
//! a `CANCEL` program changes nothing, a program the rows refute is refused
//! whole, and `DROP TABLE` removes an empty table. A committed schema change
//! reaches the change stream with target `schema`, which is what tells an
//! open window to read the schema again.

use super::*;
use crate::rrd::client::RrdChangesRequest;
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
        let before = client.schema_view().await.expect("the schema view");
        assert!(!names(&before).contains(&"designer_note".to_owned()));

        let checked = client
            .query_program(program(
                "BEGIN; TABLE designer_note document (title string REQUIRED); CANCEL;",
            ))
            .await
            .expect("a cancelled schema program is accepted");
        assert_eq!(checked.state, TransactionState::Aborted);
        assert!(checked.commit.is_none());
        let unchanged = client.schema_view().await.expect("the schema view");
        assert!(!names(&unchanged).contains(&"designer_note".to_owned()));
        assert_eq!(unchanged["schema_revision"], before["schema_revision"]);

        let head = client
            .changes(RrdChangesRequest {
                after_cursor: 0,
                limit: 1,
            })
            .await
            .expect("changefeed head")
            .head_cursor;
        let created = client
            .query_program(program(
                "BEGIN; TABLE designer_note document (title string REQUIRED, rank integer); COMMIT;",
            ))
            .await
            .expect("a schema-only program commits");
        assert_eq!(created.state, TransactionState::Committed);
        assert!(created.commit.is_some());
        assert!(created.canonical_program.contains("TABLE designer_note"));
        let after = client.schema_view().await.expect("the schema view");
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
        assert_eq!(
            table["properties"]["table"],
            json!({}),
            "a field its record definition holds is not the table's own: the designer \
             refuses to edit a table that has any"
        );
        assert_ne!(after["schema_revision"], before["schema_revision"]);
        let reported = client
            .changes(RrdChangesRequest {
                after_cursor: head,
                limit: 16,
            })
            .await
            .expect("the changes the program committed");
        let schema_changes: Vec<_> = reported
            .changes
            .iter()
            .filter(|change| change.mutation.target == "schema")
            .collect();
        assert_eq!(
            schema_changes.len(),
            1,
            "one committed schema program is one schema change on the stream"
        );
        assert_eq!(schema_changes[0].mutation.operation, "put_schema");
        assert_eq!(
            schema_changes[0].mutation.properties["revision"],
            after["schema_revision"].to_string()
        );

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
        let still = client.schema_view().await.expect("the schema view");
        assert_eq!(still["schema_revision"], after["schema_revision"]);

        let dropped = client
            .query_program(program("BEGIN; DROP TABLE designer_note; COMMIT;"))
            .await
            .expect("an empty table drops");
        assert_eq!(dropped.state, TransactionState::Committed);
        let gone = client.schema_view().await.expect("the schema view");
        assert!(!names(&gone).contains(&"designer_note".to_owned()));
    });
}
