//! A program of statements alone, through the console's own commands against
//! a live engine: it defines two tables, writes two records and the relation
//! between them, and commits in one request; queries then read back what was
//! written. A statement the engine cannot bind is refused in the engine's
//! words and writes nothing.

use super::*;
use rrd_contract::TransactionState;

const PROGRAM: &str = "BEGIN;\n\
    TABLE prompt document (title string REQUIRED, score decimal);\n\
    TABLE caused graph_relation FROM prompt TO prompt (weight decimal);\n\
    PUT record prompt:p1 AT VALID 1100 (title \"one\", score 1);\n\
    PUT record prompt:p2 AT VALID 1100 (title \"two\");\n\
    PUT relation caused:c1 FROM prompt:p1 TO prompt:p2 AT VALID 1100 (weight 0.5);\n\
    COMMIT;";

fn program(text: &str) -> RrdQueryProgramRequest {
    RrdQueryProgramRequest {
        program: text.to_owned(),
        mutation_bindings: BTreeMap::new(),
    }
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_program_defines_writes_and_relates_and_a_query_reads_it_back() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");

        // Before the tables exist the engine names what is missing.
        let unbound = client
            .query_program(program(
                "BEGIN; PUT record prompt:p1 AT VALID 1100 (title \"one\"); COMMIT;",
            ))
            .await
            .expect_err("a statement on a table that is not defined is refused");
        assert!(
            unbound.to_string().contains("table prompt is not defined"),
            "{unbound}"
        );

        let written = client
            .query_program(program(PROGRAM))
            .await
            .expect("the program commits");
        assert_eq!(written.state, TransactionState::Committed);
        // The two tables are one schema revision; each write is one mutation.
        assert_eq!(written.mutation_count, 4);
        let receipt = written.commit.as_ref().expect("a commit receipt");
        assert_eq!(receipt.mutation_count, 4);
        assert!(!receipt.idempotent_replay);
        // One change-log entry for each mutation, in the order written.
        assert_eq!(
            receipt
                .last_runtime_cursor
                .zip(receipt.first_runtime_cursor)
                .map(|(last, first)| last - first + 1),
            Some(4)
        );
        assert_eq!(
            written.canonical_program,
            "BEGIN; TABLE prompt document (title string REQUIRED, score decimal); \
             TABLE caused graph_relation FROM prompt TO prompt (weight decimal); \
             PUT record prompt:p1 AT VALID 1100 (score 1, title \"one\"); \
             PUT record prompt:p2 AT VALID 1100 (title \"two\"); \
             PUT relation caused:c1 FROM prompt:p1 TO prompt:p2 AT VALID 1100 (weight 0.5); COMMIT;"
        );

        let prompts = client
            .query(RrdQueryRequest::new(
                "FROM record:prompt AT VALID 1200 KNOWN HEAD PROJECT id, title, score ORDER BY id",
            ))
            .await
            .expect("the records are read back");
        let read: Vec<_> = prompts
            .rows
            .iter()
            .map(|row| ["id", "title", "score"].map(|column| row.values.get(column).cloned()))
            .collect();
        assert_eq!(
            read,
            [
                // The whole number took the field's declared type.
                [
                    Some("p1".to_owned()),
                    Some("one".to_owned()),
                    Some("1".to_owned())
                ],
                [
                    Some("p2".to_owned()),
                    Some("two".to_owned()),
                    Some("null".to_owned())
                ],
            ],
            "{:?}",
            prompts.rows
        );

        let relations = client
            .query(RrdQueryRequest::new(
                "FROM relation:caused AT VALID 1200 KNOWN HEAD PROJECT id, from_id, to_id, weight",
            ))
            .await
            .expect("the relation is read back");
        assert_eq!(relations.rows.len(), 1, "{:?}", relations.rows);
        let relation = &relations.rows[0].values;
        assert_eq!(relation["id"], "c1");
        assert_eq!(relation["from_id"], "p1");
        assert_eq!(relation["to_id"], "p2");
        assert_eq!(relation["weight"], "0.5");

        // A field the closed table does not declare is refused by name, and
        // the refused program wrote nothing.
        let refused = client
            .query_program(program(
                "BEGIN; PUT record prompt:p3 AT VALID 1100 (title \"three\", colour \"red\"); COMMIT;",
            ))
            .await
            .expect_err("an undeclared field is refused");
        assert!(
            refused
                .to_string()
                .contains("table prompt declares no field \"colour\" and is not OPEN"),
            "{refused}"
        );
        let after = client
            .query(RrdQueryRequest::new(
                "FROM record:prompt AT VALID 1200 KNOWN HEAD PROJECT id",
            ))
            .await
            .expect("the records are read again");
        assert_eq!(after.returned_rows, 2);

        // Retiring the relation ends it from that time on.
        let retired = client
            .query_program(program(
                "BEGIN; RETIRE relation caused:c1 AT VALID 1300; COMMIT;",
            ))
            .await
            .expect("the retirement commits");
        assert_eq!(retired.mutation_count, 1);
        let later = client
            .query(RrdQueryRequest::new(
                "FROM relation:caused AT VALID 1400 KNOWN HEAD PROJECT id",
            ))
            .await
            .expect("the relation is read after its end");
        assert_eq!(later.returned_rows, 0);
        client.close().await.expect("close");
    });
}
