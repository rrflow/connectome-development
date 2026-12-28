//! Stored parameters against a real engine, through the commands the
//! Parameters view uses: a transaction program writes or drops one, a query
//! lists them, and any query reads one as `$name`.

use super::*;
use rrd_contract::QueryValue;
use std::collections::BTreeMap;

/// The Parameters view's list query (`src/features/query/parameters/services/parameters.ts`).
const LIST: &str = "FROM schema:parameter AT VALID 0 KNOWN HEAD PROJECT parameter, value_type, value_text, description ORDER BY parameter";

fn program(text: &str) -> RrdQueryProgramRequest {
    RrdQueryProgramRequest {
        program: text.to_owned(),
        mutation_bindings: BTreeMap::new(),
    }
}

fn query(text: &str, parameters: &[(&str, QueryValue)]) -> RrdQueryRequest {
    RrdQueryRequest {
        query: text.to_owned(),
        parameters: parameters
            .iter()
            .map(|(name, value)| ((*name).to_owned(), value.clone()))
            .collect(),
    }
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_stored_parameter_is_checked_written_listed_read_and_dropped_on_a_live_engine() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("native connection");
        let listed = |view: &crate::rrd::view::QueryView| {
            serde_json::to_string(&view.rows).expect("rows serialise")
        };
        let before = client.query(query(LIST, &[])).await.expect("list");
        assert_eq!(before.returned_rows, 0);

        // "Check" cancels: the engine reads the statement and writes nothing.
        let checked = client
            .query_program(program(
                "BEGIN; PARAM page_size VALUE 3 DESCRIPTION \"Rows a page shows\"; CANCEL;",
            ))
            .await
            .expect("the engine reads the statement");
        assert!(checked
            .canonical_program
            .contains("PARAM page_size VALUE 3 DESCRIPTION \"Rows a page shows\""));
        assert_eq!(
            client
                .query(query(LIST, &[]))
                .await
                .expect("list")
                .returned_rows,
            0
        );
        // What is not a value is refused in the engine's words.
        let refused = client
            .query_program(program("BEGIN; PARAM page_size VALUE three; CANCEL;"))
            .await
            .expect_err("a bare word is not a value");
        assert!(
            refused
                .to_string()
                .contains("expected a value, found \"three\""),
            "{refused}"
        );

        // "Save" commits, one statement a program, as the view sends them.
        for statement in [
            "PARAM page_size VALUE 3 DESCRIPTION \"Rows a page shows\"",
            "PARAM groups VALUE (\"a\", \"b\")",
            "PARAM as_of VALUE 4102444800000",
        ] {
            client
                .query_program(program(&format!("BEGIN; {statement}; COMMIT;")))
                .await
                .unwrap_or_else(|error| panic!("{statement}: {error}"));
        }
        let after = client.query(query(LIST, &[])).await.expect("list");
        assert_eq!(after.returned_rows, 3);
        let rows = listed(&after);
        for expected in [
            "page_size",
            "Rows a page shows",
            "unsigned",
            "groups",
            "list",
            "(\\\"a\\\", \\\"b\\\")",
            "as_of",
        ] {
            assert!(rows.contains(expected), "{expected} in {rows}");
        }

        // Any query reads them: the valid time, a list after IN, and a number.
        let text = "FROM record:document AT VALID $as_of KNOWN HEAD WHERE group IN ($groups) PROJECT id ORDER BY id LIMIT 50";
        let all = client
            .query(query(
                "FROM record:document AT VALID $as_of KNOWN HEAD PROJECT COUNT(*)",
                &[],
            ))
            .await
            .expect("count");
        assert!(
            listed(&all).contains(&DOCUMENTS.to_string()),
            "{}",
            listed(&all)
        );
        let stored = client.query(query(text, &[])).await.expect("stored values");
        // A value sent with the query wins for that query.
        let narrowed = client
            .query(query(
                text,
                &[(
                    "groups",
                    QueryValue::List(vec![QueryValue::String("no-such-group".into())]),
                )],
            ))
            .await
            .expect("the caller's list");
        assert_eq!(narrowed.returned_rows, 0);
        let widened = client
            .query(query(
                "FROM record:document AT VALID $as_of KNOWN HEAD PROJECT id ORDER BY id LIMIT 50",
                &[],
            ))
            .await
            .expect("every document");
        assert!(stored.returned_rows <= widened.returned_rows);

        // Dropped, the name is missing again, and the list is shorter.
        client
            .query_program(program("BEGIN; DROP PARAM groups; COMMIT;"))
            .await
            .expect("drop");
        let missing = client
            .query(query(text, &[]))
            .await
            .expect_err("the parameter is gone");
        assert!(
            missing
                .to_string()
                .contains("missing query parameter $groups"),
            "{missing}"
        );
        assert_eq!(
            client
                .query(query(LIST, &[]))
                .await
                .expect("list")
                .returned_rows,
            2
        );
        let again = client
            .query_program(program("BEGIN; DROP PARAM groups; COMMIT;"))
            .await
            .expect_err("it cannot be dropped twice");
        assert!(again.to_string().contains("no such parameter"), "{again}");
        client.close().await.expect("close");
    });
}
