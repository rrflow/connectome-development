//! Actual engine startup configuration; no provider, model output or training data.
use super::*;
use crate::rrd::engram::lifecycle::InstanceState;
use crate::rrd::engram::EngramState;

/// Exercise the public resolver with the launcher's environment, without
/// mutating environment variables shared by other test threads.
#[test]
#[cfg(debug_assertions)]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn development_binding_drives_install_serve_and_authenticated_read() {
    const CHILD: &str = "CONNECTOME_TEST_DEVELOPMENT_BINDING";
    if std::env::var_os(CHILD).is_none() {
        let result = std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "rrd::client::process::startup::development_binding_drives_install_serve_and_authenticated_read",
                "--ignored",
                "--nocapture",
            ])
            .env(CHILD, "1")
            .env("RRFLOW_DEV_ENGINE", rrflow())
            .output()
            .unwrap();
        assert!(
            result.status.success(),
            "{}\n{}",
            String::from_utf8_lossy(&result.stdout),
            String::from_utf8_lossy(&result.stderr)
        );
        return;
    }
    let project = std::env::temp_dir().join(format!("connectome-dev-binding-{}", Uuid::new_v4()));
    let request = accepted(EngramServeRequest {
        served_as: None,
        own_engine: false,
        follow_seconds: None,
        project: project.to_string_lossy().into_owned(),
        mode: Some(InstallMode::Fresh),
        executable: String::new(),
        accepted_plan_sha256: None,
        installation_identity: None,
        endpoint_credentials: None,
    });
    let observer = Arc::new(RecordingObserver::default());
    let owner = EngramState::default();
    let served = owner.start(request, observer.clone()).unwrap();
    let selected = served.engine.as_ref().unwrap();
    assert_eq!(selected.path, rrflow().canonicalize().unwrap());
    let expected =
        crate::rrd::engine::resolve_engine_with(rrflow().to_str().unwrap(), None, None, None, None)
            .unwrap();
    assert_eq!(selected.sha256, expected.sha256);
    assert!(served.installed);
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(RrdConnectRequest {
            served_as: None,
            endpoint: served.endpoint.clone(),
            instance: served.instance.clone(),
            credential_path: served.credential_path.clone(),
            password_sign_in: None,
        })
        .await
        .unwrap();
        client
            .database()
            .await
            .expect("authenticated live database read");
        client.close().await.unwrap();
    });
    assert!(owner.stop(&served.project, observer.as_ref()).unwrap());
    drop(owner);
    std::fs::remove_dir_all(project).unwrap();
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn endpoint_mapping_is_engine_validated_and_requires_explicit_restart() {
    let root = std::env::temp_dir().join(format!("connectome-startup-{}", Uuid::new_v4()));
    std::fs::create_dir(&root).unwrap();
    let mapping = root.join("mapping with spaces.json");
    let empty_mapping = br#"{"format_version":1,"entries":[]}"#;
    std::fs::write(&mapping, empty_mapping).unwrap();
    let request = accepted(EngramServeRequest {
        served_as: None,
        own_engine: false,
        follow_seconds: None,
        project: root.join("project").to_string_lossy().into_owned(),
        mode: Some(InstallMode::Fresh),
        executable: rrflow().to_string_lossy().into_owned(),
        accepted_plan_sha256: None,
        installation_identity: None,
        endpoint_credentials: Some(mapping.to_string_lossy().into_owned()),
    });
    let observer = Arc::new(RecordingObserver::default());
    let owner = EngramState::default();
    let first = owner.start(request.clone(), observer.clone()).unwrap();
    assert_eq!(
        first.endpoint_credentials.as_deref(),
        mapping.canonicalize().unwrap().to_str()
    );
    assert!(owner
        .start(request.clone(), observer.clone())
        .unwrap_err()
        .message
        .contains("stop"));
    let mut without_mapping = request.clone();
    without_mapping.endpoint_credentials = None;
    assert!(owner
        .start(without_mapping.clone(), observer.clone())
        .unwrap_err()
        .message
        .contains("stop"));
    assert_eq!(owner.status().instances.len(), 1);
    assert!(owner.stop(&first.project, observer.as_ref()).unwrap());

    // The native launcher does not parse or repair mapping contents. The real
    // engine must reject this; ignoring the argument would incorrectly serve.
    std::fs::write(&mapping, b"not-json").unwrap();
    assert!(owner.start(request.clone(), observer.clone()).is_err());
    // The lifecycle keeps the failure (sprint 009 F4a); it holds no engine,
    // and the next start replaces it.
    assert!(
        owner
            .status()
            .instances
            .iter()
            .all(|instance| instance.state == InstanceState::Failed),
        "failed start releases its reservation"
    );
    std::fs::write(&mapping, empty_mapping).unwrap();
    let reopened = owner.start(request.clone(), observer.clone()).unwrap();
    assert_eq!(reopened.instance, first.instance);
    assert!(!reopened.installed);
    assert!(owner.stop(&reopened.project, observer.as_ref()).unwrap());

    let unconfigured = owner.start(without_mapping, observer.clone()).unwrap();
    assert!(unconfigured.endpoint_credentials.is_none());
    assert!(owner
        .start(request, observer.clone())
        .unwrap_err()
        .message
        .contains("stop"));
    assert!(owner
        .stop(&unconfigured.project, observer.as_ref())
        .unwrap());
    drop(owner);
    std::fs::remove_dir_all(root).unwrap();
}

/// A connection that names another instance, or presents a credential the
/// engine did not issue, is refused; neither refusal disturbs the engram, and
/// the issued credential still connects afterwards.
#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_wrong_instance_and_a_wrong_credential_are_refused() {
    let engram = Engram::install_and_serve();
    let issued = engram.connect_request();
    let scratch = std::env::temp_dir().join(format!("connectome-denial-{}", Uuid::new_v4()));
    std::fs::create_dir(&scratch).unwrap();
    let forged_path = scratch.join("forged-credential.json");
    let mut forged: serde_json::Value =
        serde_json::from_slice(&std::fs::read(&issued.credential_path).unwrap()).unwrap();
    forged["credential"] = serde_json::Value::String("not-the-issued-credential".into());
    std::fs::write(&forged_path, serde_json::to_vec(&forged).unwrap()).unwrap();

    tauri::async_runtime::block_on(async {
        let mut other_instance = engram.connect_request();
        other_instance.instance = "connectome-wrong-instance".into();
        let refused = NativeRrdClient::connect(other_instance)
            .await
            .err()
            .expect("another instance's name is refused");
        assert!(
            !refused.message.is_empty(),
            "the refusal says why: {refused:?}"
        );

        let mut forged_credential = engram.connect_request();
        forged_credential.credential_path = forged_path.to_string_lossy().into_owned();
        let denied = NativeRrdClient::connect(forged_credential)
            .await
            .err()
            .expect("a credential the engine did not issue is refused");
        assert!(
            !denied.message.contains("not-the-issued-credential"),
            "the refusal never repeats the credential: {denied:?}"
        );

        let client = NativeRrdClient::connect(issued)
            .await
            .expect("the issued credential still connects");
        client.close().await.expect("close the session");
    });
    std::fs::remove_dir_all(scratch).unwrap();
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn native_preview_requires_exact_acceptance_and_reopens() {
    let project =
        std::env::temp_dir().join(format!("connectome-preview-{}", Uuid::new_v4().simple()));
    let observer = Arc::new(RecordingObserver::default());
    let mut request = EngramServeRequest {
        served_as: None,
        own_engine: false,
        follow_seconds: None,
        project: project.to_string_lossy().into_owned(),
        mode: Some(InstallMode::Fresh),
        executable: rrflow().to_string_lossy().into_owned(),
        accepted_plan_sha256: None,
        installation_identity: None,
        endpoint_credentials: None,
    };
    assert!(serve_engram(request.clone(), observer.clone()).is_err());
    assert!(!project.join(".rrflow/config.toml").exists());
    request.accepted_plan_sha256 = Some("0".repeat(64));
    assert!(serve_engram(request.clone(), observer.clone()).is_err());
    assert!(!project.join(".rrflow/config.toml").exists());
    request = accepted(request);
    let served = serve_engram(request.clone(), observer.clone()).expect("approved installation");
    let instance = served.view.instance.clone();
    served.server.kill().unwrap();
    served.server.wait().unwrap();
    let reopened_preview = preview_engram(&request).unwrap();
    assert!(reopened_preview.installation.is_none());
    request.accepted_plan_sha256 = None;
    let reopened = serve_engram(request, observer).expect("open installed engram");
    assert!(!reopened.view.installed);
    assert_eq!(reopened.view.instance, instance);
    reopened.server.kill().unwrap();
    reopened.server.wait().unwrap();
    std::fs::remove_dir_all(&project).unwrap();
}
