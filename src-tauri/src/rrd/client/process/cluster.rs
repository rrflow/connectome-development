//! The engram's own record, read by the operator an installation creates.

use super::*;

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_project_without_cluster_control_has_no_record_and_that_is_an_answer() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        // Reading it needs no grant beyond what the installation gave.
        let record = client.engram().await.expect("the operator may read it");
        assert!(record.is_none());
        client.close().await.expect("close the session");
    });
}
