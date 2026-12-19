//! Many projects at once, and the installation mode a folder calls for.
//!
//! Connectome puts no number on the projects it runs: each start is its own
//! task and its own engine process. The first test starts more engines at the
//! same time than the registry once admitted (four) and removes one while the
//! rest keep running. The second adds a folder that already holds a file
//! without naming a mode, as the Add project action does. The third puts
//! several named projects in one engine, across two namespaces, and runs one
//! apart.

use super::*;
use crate::rrd::engram::lifecycle::InstanceState;
use crate::rrd::engram::namespaces;
use crate::rrd::engram::EngramState;

/// One more than the four engines the registry once refused to exceed.
const ENGINES: usize = 5;

pub(super) fn project(label: &str) -> PathBuf {
    std::env::temp_dir().join(format!(
        "connectome-many-{label}-{}",
        Uuid::new_v4().simple()
    ))
}

pub(super) fn unstated(project: &std::path::Path) -> EngramServeRequest {
    EngramServeRequest {
        served_as: None,
        own_engine: false,
        follow_seconds: None,
        project: project.to_string_lossy().into_owned(),
        mode: None,
        executable: rrflow().to_string_lossy().into_owned(),
        accepted_plan_sha256: None,
        installation_identity: None,
        endpoint_credentials: None,
    }
}

#[test]
#[ignore = "drives real RRD processes: set RRFLOW_BIN and run with --ignored"]
fn more_engines_than_the_old_limit_start_at_once_and_one_is_removed_alone() {
    let owner = EngramState::default();
    let observer = Arc::new(RecordingObserver::default());
    let requests: Vec<_> = (0..ENGINES)
        .map(|index| accepted(unstated(&project(&index.to_string()))))
        .collect();
    let served: Vec<_> = std::thread::scope(|scope| {
        let starts: Vec<_> = requests
            .iter()
            .map(|request| {
                let (owner, observer) = (owner.clone(), observer.clone());
                scope.spawn(move || owner.start(request.clone(), observer))
            })
            .collect();
        starts
            .into_iter()
            .map(|start| start.join().expect("start thread"))
            .collect()
    });
    let lines = || observer.lines.lock().expect("observer").join("\n");
    let served: Vec<_> = served
        .into_iter()
        .map(|result| result.unwrap_or_else(|error| panic!("{}\n{}", error.message, lines())))
        .collect();
    let status = owner.status();
    assert_eq!(status.instances.len(), ENGINES);
    assert!(status
        .instances
        .iter()
        .all(|instance| instance.state == InstanceState::Ready));
    let endpoints: std::collections::BTreeSet<_> =
        served.iter().map(|engram| &engram.endpoint).collect();
    assert_eq!(endpoints.len(), ENGINES, "every project has its own engine");

    // Removing one project stops its engine and leaves its files and the others.
    assert!(owner.forget(&served[0].project, observer.as_ref()).unwrap());
    assert!(
        PathBuf::from(&served[0].project)
            .join(".rrflow/config.toml")
            .is_file(),
        "removing a project from Connectome deletes none of its files"
    );
    assert_eq!(owner.status().instances.len(), ENGINES - 1);
    for engram in &served[1..] {
        assert!(owner.stop(&engram.project, observer.as_ref()).unwrap());
    }
    assert!(owner.status().instances.is_empty());
    for request in requests {
        std::fs::remove_dir_all(request.project).expect("remove test-owned project");
    }
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_folder_that_holds_files_is_installed_as_existing_without_being_asked() {
    let empty = project("empty");
    let preview = preview_engram(&unstated(&empty)).expect("an absent folder is planned");
    assert_eq!(preview.mode, Some(InstallMode::Fresh));

    let holding = project("holding");
    std::fs::create_dir_all(&holding).unwrap();
    std::fs::write(holding.join("notes.txt"), "the project's own file").unwrap();
    let request = unstated(&holding);
    let preview = preview_engram(&request).expect("a folder with files is planned");
    assert_eq!(preview.mode, Some(InstallMode::Existing));
    assert!(preview.installation.is_some());

    // Applied with the mode the preview states, as the desktop does.
    let mut request = accepted(request);
    request.mode = preview.mode;
    let observer = Arc::new(RecordingObserver::default());
    let served = serve_engram(request, observer).expect("the existing folder installs");
    assert!(served.view.installed);
    served.server.kill().unwrap();
    served.server.wait().unwrap();
    assert_eq!(
        std::fs::read_to_string(holding.join("notes.txt")).unwrap(),
        "the project's own file"
    );
    assert_eq!(
        preview_engram(&unstated(&holding)).unwrap().mode,
        None,
        "an installed project is opened, not planned again"
    );
    std::fs::remove_dir_all(empty).unwrap();
    std::fs::remove_dir_all(holding).unwrap();
}

/// Opens a native session on a served project, as the desktop does.
pub(super) fn session(view: &crate::rrd::engram::ServedEngramView) -> NativeRrdClient {
    let connect = |served_as: Option<String>| {
        tauri::async_runtime::block_on(NativeRrdClient::connect(RrdConnectRequest {
            served_as,
            endpoint: view.endpoint.clone(),
            instance: view.instance.clone(),
            credential_path: view.credential_path.clone(),
            password_sign_in: None,
        }))
    };
    connect(view.served_as.clone()).expect("a session under the project's name")
}

fn parameters(client: &NativeRrdClient) -> u64 {
    tauri::async_runtime::block_on(client.query(RrdQueryRequest {
        query: "FROM schema:parameter AT VALID 0 KNOWN HEAD PROJECT parameter".into(),
        parameters: Default::default(),
    }))
    .expect("a read of this project")
    .returned_rows
}

#[test]
#[ignore = "drives real RRD processes: set RRFLOW_BIN and run with --ignored"]
fn named_projects_share_one_engine_across_namespaces_and_stop_alone() {
    let owner = EngramState::default();
    let observer = Arc::new(RecordingObserver::default());
    let named = |name: &str, own_engine: bool| {
        let mut request = accepted(unstated(&project(&name.replace("::", "-"))));
        request.served_as = Some(name.to_owned());
        request.own_engine = own_engine;
        request
    };
    // The same project name in two namespaces is two projects.
    let requests = [
        named("work::site", false),
        named("home::site", false),
        named("work::api", false),
        named("lab::apart", true),
    ];
    // All at once, as a person who opens several does.
    let served: Vec<_> = std::thread::scope(|scope| {
        let starts: Vec<_> = requests
            .iter()
            .map(|request| {
                let (owner, observer) = (owner.clone(), observer.clone());
                scope.spawn(move || owner.start(request.clone(), observer))
            })
            .collect();
        starts
            .into_iter()
            .map(|start| {
                start
                    .join()
                    .expect("start thread")
                    .expect("a ready project")
            })
            .collect()
    });
    let [site, home, api, apart] = served.as_slice() else {
        unreachable!()
    };
    assert_eq!(site.endpoint, home.endpoint);
    assert_eq!(site.endpoint, api.endpoint);
    assert_ne!(site.endpoint, apart.endpoint, "it asked to run apart");
    assert_eq!(home.served_as.as_deref(), Some("home::site"));
    assert!(apart.own_engine && !site.own_engine);

    // Each project answers its own session with its own data only.
    let (on_site, on_home) = (session(site), session(home));
    tauri::async_runtime::block_on(on_site.query_program(RrdQueryProgramRequest {
        program:
            "BEGIN; TABLE note document (title string); PARAM owner VALUE \"work\"; COMMIT;".into(),
        mutation_bindings: Default::default(),
    }))
    .expect("a write to one project");
    assert_eq!(parameters(&on_site), 1);
    assert_eq!(parameters(&on_home), 0, "its neighbour holds none of it");
    // One project's credential does not open its neighbour.
    let crossed = tauri::async_runtime::block_on(NativeRrdClient::connect(RrdConnectRequest {
        served_as: home.served_as.clone(),
        endpoint: site.endpoint.clone(),
        instance: home.instance.clone(),
        credential_path: site.credential_path.clone(),
        password_sign_in: None,
    }));
    assert!(crossed.is_err(), "work's credential must not open home");

    // Stopping one leaves the others' sessions open.
    assert!(owner.stop(&site.project, observer.as_ref()).unwrap());
    assert_eq!(owner.status().instances.len(), 3);
    assert_eq!(parameters(&on_home), 0);
    assert!(tauri::async_runtime::block_on(on_site.capabilities()).is_err());

    // Started again it joins the same engine, under a new namespace, with
    // what it held.
    let mut moved = requests[0].clone();
    moved.accepted_plan_sha256 = None;
    moved.served_as = Some("archive::site".into());
    let moved = owner.start(moved, observer.clone()).expect("started again");
    assert_eq!(moved.endpoint, home.endpoint);
    assert_eq!(moved.served_as.as_deref(), Some("archive::site"));
    assert_eq!(moved.instance, site.instance);
    assert_eq!(parameters(&session(&moved)), 1);

    // A name that is taken is refused in the engine's words, and nobody stops.
    assert!(owner.stop(&api.project, observer.as_ref()).unwrap());
    let mut taken = requests[2].clone();
    taken.accepted_plan_sha256 = None;
    taken.served_as = Some("home::site".into());
    let refused = owner.start(taken, observer.clone()).unwrap_err();
    assert!(
        refused.message.contains("already the project at"),
        "{refused}"
    );
    assert_eq!(parameters(&on_home), 0);

    // The engine keeps every namespace a project was started in, and refuses
    // to drop one that holds a project.
    let executable = || rrflow().to_string_lossy().into_owned();
    let kept = tauri::async_runtime::block_on(namespaces::rrd_namespaces(executable())).unwrap();
    let named = |name: &str| -> Vec<String> {
        kept.iter()
            .find(|namespace| namespace.name == name)
            .map(|namespace| {
                let projects = namespace.projects.iter();
                projects.map(|entry| entry.served_as.clone()).collect()
            })
            .unwrap_or_default()
    };
    assert_eq!(named("archive"), ["archive::site"]);
    assert_eq!(named("home"), ["home::site"]);
    assert_eq!(named("work"), ["work::api"], "site left it");
    let drop_work = || {
        tauri::async_runtime::block_on(namespaces::rrd_namespace_drop(executable(), "work".into()))
    };
    assert!(drop_work().unwrap_err().message.contains("holds work::api"));
    tauri::async_runtime::block_on(namespaces::rrd_namespace_release(
        executable(),
        api.project.clone(),
    ))
    .unwrap();
    drop_work().expect("an empty namespace is dropped");

    for engram in [&moved, home, apart] {
        assert!(owner.stop(&engram.project, observer.as_ref()).unwrap());
    }
    for request in requests {
        std::fs::remove_dir_all(request.project).expect("remove test-owned project");
    }
}
