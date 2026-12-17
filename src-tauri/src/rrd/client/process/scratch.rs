//! Scratch projects against a real engine: opened, kept apart, ended.

use super::many::unstated;
use super::*;
use crate::rrd::engram::namespaces::rrd_namespaces;
use crate::rrd::engram::scratch::ScratchState;
use crate::rrd::engram::EngramState;
use tauri::async_runtime::block_on;

fn scratch_names() -> Vec<String> {
    let executable = rrflow().to_string_lossy().into_owned();
    let kept = block_on(rrd_namespaces(executable)).expect("the namespaces");
    kept.into_iter()
        .flat_map(|namespace| namespace.projects)
        .map(|project| project.served_as)
        .filter(|name| name.starts_with("default::scratch"))
        .collect()
}

#[test]
#[ignore = "drives real RRD processes: set RRFLOW_BIN and run with --ignored"]
fn a_scratch_project_ends_when_it_is_discarded_or_swept_and_never_while_it_runs() {
    let engine = rrflow();
    let owner = EngramState::default();
    let observer = Arc::new(RecordingObserver::default());
    let scratch = ScratchState::default();
    let start = |project: &PathBuf, name: &str| {
        let mut request = accepted(unstated(project));
        request.served_as = Some(name.to_owned());
        owner
            .start(request, observer.clone())
            .expect("a ready scratch project")
    };
    let first = scratch.open(&engine, None).expect("a scratch folder");
    let second = scratch.open(&engine, None).expect("another");
    assert!(first.ends_with("scratch") && second.ends_with("scratch-2"));
    let running = start(&first, "default::scratch");
    start(&second, "default::scratch-2");

    // Neither the process that runs it nor a later one ends it while it runs.
    let refused = scratch.discard(&engine, &running.project).unwrap_err();
    assert!(refused.message.contains("running"), "{refused}");
    let later = ScratchState::default();
    assert_eq!(later.sweep(&engine).expect("a sweep").len(), 2);
    assert!(first.exists() && second.exists());

    // Discarded, its name and its folder are free for an empty one.
    assert!(owner.stop(&running.project, observer.as_ref()).unwrap());
    scratch.discard(&engine, &running.project).expect("ended");
    assert!(!first.exists());
    assert_eq!(scratch_names(), ["default::scratch-2"]);
    assert_eq!(scratch.open(&engine, Some("scratch")).unwrap(), first);

    // What a process left behind is ended by the next, once.
    let left = second.to_string_lossy().into_owned();
    assert!(owner.stop(&left, observer.as_ref()).unwrap());
    let next = ScratchState::default();
    assert!(next.sweep(&engine).expect("a sweep").is_empty());
    assert!(!first.exists() && !second.exists());
    assert!(scratch_names().is_empty());
    let third = next.open(&engine, None).expect("a scratch folder");
    assert_eq!(
        next.sweep(&engine).expect("no second sweep"),
        std::slice::from_ref(&third)
    );

    // Only its own folders are its to end.
    let elsewhere = std::env::temp_dir();
    assert!(next.discard(&engine, &elsewhere.to_string_lossy()).is_err());
    assert!(next.open(&engine, Some("../scratch")).is_err());
    next.end_all();
    assert!(!third.exists() && elsewhere.exists());
}
