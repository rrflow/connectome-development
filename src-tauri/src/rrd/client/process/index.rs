//! The designer's "Add index", through the console's own command against a
//! live engine: a full-text index is defined and built over the fixture's
//! eight documents, defining it again keeps the built index, the storage read lists it,
//! a word search scores the rows, a unique scalar index is accepted, and the
//! engine refuses a definition it cannot hold in its own words.

use super::*;
use crate::rrd::client::RrdQueryIndexEnsureRequest;
use rrd_contract::QueryIndexKind;

fn request(
    id: &str,
    definition: &str,
    kind: QueryIndexKind,
    unique: bool,
) -> RrdQueryIndexEnsureRequest {
    RrdQueryIndexEnsureRequest {
        index_id: id.to_owned(),
        definition_query: definition.to_owned(),
        kind,
        unique,
    }
}

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn the_designer_defines_query_indexes_on_a_live_engine() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        let valid = now_unix_ms().expect("clock");
        let words = format!("FROM record:document AT VALID {valid} KNOWN HEAD PROJECT title");

        let ensured = client
            .ensure_query_index(request(
                "document-title-words",
                &words,
                QueryIndexKind::Bm25,
                false,
            ))
            .await
            .expect("a full-text index is defined");
        assert!(!ensured.idempotent_replay);
        assert_eq!(ensured.index.index_id, "document-title-words");
        assert_eq!(ensured.index.kind, "bm25");
        assert_eq!(ensured.index.state, "ready");
        assert_eq!(ensured.index.artifact_rows, Some(DOCUMENTS as u64));

        let again = client
            .ensure_query_index(request(
                "document-title-words",
                &words,
                QueryIndexKind::Bm25,
                false,
            ))
            .await
            .expect("the same definition again");
        assert_eq!(
            again.index.generation, ensured.index.generation,
            "the same definition again keeps the built index"
        );

        let listed = client.storage().await.expect("storage");
        assert!(
            listed
                .query_indexes
                .iter()
                .filter(|index| index.index_id == "document-title-words" && index.kind == "bm25")
                .count()
                == 1,
            "the storage read lists the new index once"
        );

        let found = client
            .query(RrdQueryRequest::new(format!(
                "FROM record:document AT VALID {valid} KNOWN HEAD WHERE title MATCH \"a1\" PROJECT *"
            )))
            .await
            .expect("a word search");
        assert_eq!(found.returned_rows, 1);
        assert!(found.columns.iter().any(|column| column == "_score"));

        let unique = client
            .ensure_query_index(request(
                "document-title-unique",
                &format!("FROM record:document AT VALID {valid} KNOWN HEAD PROJECT title"),
                QueryIndexKind::Scalar,
                true,
            ))
            .await
            .expect("every title is distinct, so a unique index holds");
        assert_eq!(unique.index.kind, "scalar");

        let refused = client
            .ensure_query_index(request(
                "document-everything",
                &format!("FROM record:document AT VALID {valid} KNOWN HEAD PROJECT *"),
                QueryIndexKind::Scalar,
                false,
            ))
            .await
            .expect_err("only a count index may project every field");
        assert!(
            refused
                .to_string()
                .contains("only a count index may use PROJECT *"),
            "the engine's own reason reaches the designer: {refused}"
        );

        let named = client
            .ensure_query_index(request("Not A Name", &words, QueryIndexKind::Bm25, false))
            .await
            .expect_err("an index name the engine cannot hold");
        assert!(named.to_string().contains("index name"), "{named}");
    });
}
