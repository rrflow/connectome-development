//! A project added from Connectome is read by its engine, and kept up with.
//!
//! Nothing here steps the engine: the project is installed with the choice the
//! Serving settings carry and started, as the Add project action does.

use super::many::{project, session, unstated};
use super::*;
use crate::rrd::engram::EngramState;
use std::time::{Duration, Instant};

/// Whether the project's code holds a function of this name, as a query sees it.
fn defines(client: &NativeRrdClient, name: &str) -> bool {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("a clock after 1970")
        .as_millis();
    let query = format!(
        "FROM record:source-symbol AT VALID {now} KNOWN HEAD WHERE name = \"{name}\" PROJECT name"
    );
    // Before the first file is parsed the table is not there to ask.
    tauri::async_runtime::block_on(client.query(RrdQueryRequest::new(query)))
        .is_ok_and(|answer| answer.returned_rows > 0)
}

fn wait_until(what: &str, mut holds: impl FnMut() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(90);
    while !holds() {
        assert!(Instant::now() < deadline, "{what} within 90 seconds");
        std::thread::sleep(Duration::from_millis(500));
    }
}

#[test]
#[ignore = "drives real RRD processes: set RRFLOW_BIN and run with --ignored"]
fn an_added_projects_code_is_searchable_and_follows_its_edits() {
    let owner = EngramState::default();
    let observer = Arc::new(RecordingObserver::default());
    let folder = project("followed");
    std::fs::create_dir_all(&folder).expect("a project folder");
    let source = folder.join("lib.rs");
    std::fs::write(&source, "fn first_thing() {}\n").expect("a source file");

    let mut request = unstated(&folder);
    request.follow_seconds = Some(1);
    let served = owner
        .start(accepted(request), observer.clone())
        .expect("a ready project");
    let client = session(&served);
    wait_until("its code is searchable", || defines(&client, "first_thing"));

    std::fs::write(&source, "fn second_thing() {}\n").expect("an edit");
    wait_until("the edit is searchable", || {
        defines(&client, "second_thing")
    });
    assert!(!defines(&client, "first_thing"), "what was removed is gone");

    assert!(owner.stop(&served.project, observer.as_ref()).unwrap());
    std::fs::remove_dir_all(&folder).expect("remove test-owned project");
}
