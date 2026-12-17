//! Deleting one project's data while another is served by the same engine.

use super::many::{project, session, unstated};
use super::*;
use crate::rrd::engram::deletion::{rrd_project_delete, rrd_project_deletion_plan};
use crate::rrd::engram::namespaces::rrd_namespaces;
use crate::rrd::engram::EngramState;
use tauri::async_runtime::block_on;

#[test]
#[ignore = "drives real RRD processes: set RRFLOW_BIN and run with --ignored"]
fn a_stopped_projects_data_is_deleted_by_its_whole_name_beside_a_running_neighbour() {
    let owner = EngramState::default();
    let observer = Arc::new(RecordingObserver::default());
    let start = |name: &str| {
        let folder = project(&name.replace("::", "-"));
        std::fs::create_dir_all(&folder).expect("a project folder");
        std::fs::write(folder.join("mine.txt"), "mine").expect("a person's file");
        let mut request = accepted(unstated(&folder));
        request.served_as = Some(name.to_owned());
        owner
            .start(request, observer.clone())
            .expect("a ready project")
    };
    let (goes, stays) = (start("ending::goes"), start("ending::stays"));
    assert_eq!(goes.endpoint, stays.endpoint, "one engine serves both");
    let executable = || rrflow().to_string_lossy().into_owned();
    let plan = |with_backups| {
        block_on(rrd_project_deletion_plan(
            executable(),
            goes.project.clone(),
            with_backups,
        ))
    };
    let delete = |plan: &Value, name: &str| {
        block_on(rrd_project_delete(
            executable(),
            goes.project.clone(),
            plan.clone(),
            name.to_owned(),
        ))
    };

    assert!(plan(false).unwrap_err().message.contains("running"));
    assert!(owner.stop(&goes.project, observer.as_ref()).unwrap());
    let planned = plan(false).expect("a plan of a stopped project");
    assert_eq!(planned["name"], "ending::goes");
    assert!(delete(&planned, "goes")
        .unwrap_err()
        .message
        .contains("ending::goes"));
    delete(&planned, "ending::goes").expect("deleted");

    let folder = std::path::Path::new(&goes.project);
    assert!(!folder.join(".rrflow").exists());
    assert_eq!(
        std::fs::read_to_string(folder.join("mine.txt")).expect("the person's file"),
        "mine"
    );
    let kept = block_on(rrd_namespaces(executable())).expect("the namespaces");
    let ending = kept.iter().find(|entry| entry.name == "ending").unwrap();
    let names: Vec<&str> = ending
        .projects
        .iter()
        .map(|entry| entry.served_as.as_str())
        .collect();
    assert_eq!(names, ["ending::stays"]);
    block_on(session(&stays).capabilities()).expect("the neighbour still answers");

    assert!(owner.stop(&stays.project, observer.as_ref()).unwrap());
    for engram in [&goes, &stays] {
        std::fs::remove_dir_all(&engram.project).expect("remove test-owned project");
    }
}
