//! Serving a local engram from the desktop.
//!
//! This is the contracted sequence the RRD process tests drive, as product
//! commands: `rrflow install plan` and `install apply --expect <digest>` when
//! the project has no locator, then `--json serve --bind 127.0.0.1:0`, which
//! announces its loopback address on one stdout line, then `rrflow ready`
//! until the engram authenticates. Every boundary is reported to the webview
//! as a stage event so the serving panel can explain what is happening.
//!
//! The webview configures a project directory and an optional executable
//! override and endpoint credential mapping path; the folder itself decides
//! the installation mode (`mode`). RRFlow has one storage
//! engine, the kernel chooses the loopback port, and the operator credential
//! stays a file the native session reads; the renderer only ever holds its
//! path.
//!
//! `lifecycle` keeps each project's instance, whichever way it was started:
//! by this sequence, or elsewhere and then proved and attached.

use rrd_contract::{ServedProjectName, ServiceCapabilities};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

use super::engine::{resolve_engine, EngineBinding, EngineSource};
use super::error::RrdError;
use super::transport::{is_loopback_origin, rrd_origin};
use crate::paths::get_data_directory;

mod announcement;
mod host;
pub mod lifecycle;
mod mode;
pub mod namespaces;

use announcement::{announced_identity, diagnostic};
use host::{EngineHandle, EngineHost, Placed, Placement};

pub use lifecycle::{stop_on_exit, EngramState, InstanceView, Origin};
pub use mode::InstallMode;

/// How long a fresh install and the first open may take before serving is
/// declared failed. A debug engine on a cold cache stays well inside it.
const READY_TIMEOUT: Duration = Duration::from_secs(180);
const READY_POLL: Duration = Duration::from_millis(500);
/// The locator an installed project carries; its absence means "install".
const LOCATOR: &str = ".rrflow/config.toml";
/// The operator credential the installation wrote, relative to the project.
const OPERATOR_CREDENTIAL: &str = ".rrflow/credentials/local-operator.json";
/// The served endpoint record RRFlow writes while an engram is served. Only a
/// hint of where to look: `rrflow ready --project` proves what it names.
const SERVING_RECORD: &str = ".rrflow/serving.json";
const STAGE_EVENT: &str = "engram:stage";
const OUTPUT_EVENT: &str = "engram:output";

/// A served engram: the engine child this process started and its public
/// coordinates. Killing the child is the only way it is ever stopped.
pub struct ServedEngram {
    pub server: EngineHandle,
    pub view: ServedEngramView,
}

/// Reap a child on every error path, including an invalid announcement or
/// readiness command failure before a ServedEngram can be constructed.
pub struct OwnedProcess(Child);
impl std::ops::Deref for OwnedProcess {
    type Target = Child;
    fn deref(&self) -> &Child {
        &self.0
    }
}
impl std::ops::DerefMut for OwnedProcess {
    fn deref_mut(&mut self) -> &mut Child {
        &mut self.0
    }
}
impl Drop for OwnedProcess {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

/// Where the serve sequence reports its boundaries and the engine's output,
/// and the lifecycle each project's instance moves through. The desktop
/// forwards all three to the webview; the process tests record them.
pub trait ServeObserver: Send + Sync {
    fn stage(&self, stage: EngramStage);
    fn output(&self, line: String);
    fn lifecycle(&self, _instance: InstanceView) {}
}

impl ServeObserver for AppHandle {
    fn stage(&self, stage: EngramStage) {
        let _ = self.emit(STAGE_EVENT, stage);
    }

    fn output(&self, line: String) {
        let _ = self.emit(OUTPUT_EVENT, line);
    }

    fn lifecycle(&self, instance: InstanceView) {
        lifecycle::trace_lifecycle(&instance);
        let _ = self.emit(lifecycle::LIFECYCLE_EVENT, instance);
    }
}

/// Where Connectome keeps its own engram when no project is configured.
const DEFAULT_ENGRAM: &str = "engrams/local";

#[derive(Debug, Clone, Deserialize)]
pub struct EngramServeRequest {
    /// The project directory that holds, or will hold, the engram; empty
    /// means Connectome's default engram inside its data directory.
    #[serde(default)]
    pub project: String,
    /// Installation mode when the project has no locator yet. Absent, the
    /// folder decides it; a pending preview states the mode it planned with.
    #[serde(default)]
    pub mode: Option<InstallMode>,
    /// An explicit `rrflow` executable; empty means the one on `PATH`.
    #[serde(default)]
    pub executable: String,
    /// Exact installation preview accepted by the operator; absent never installs.
    #[serde(default)]
    pub accepted_plan_sha256: Option<String>,
    /// The installation identity the preview was planned with. The engine
    /// binds every plan to one; the UI keeps it with its pending preview so
    /// the plan it applies is the plan the operator reviewed.
    #[serde(default)]
    pub installation_identity: Option<String>,
    /// Optional engine-owned mapping file; only the engine reads its contents.
    #[serde(default)]
    pub endpoint_credentials: Option<String>,
    /// The `namespace::project` the project is served under. A named project
    /// joins the engine that already runs; one without a name is served alone.
    #[serde(default)]
    pub served_as: Option<String>,
    /// Serve this project in an engine process of its own.
    #[serde(default)]
    pub own_engine: bool,
}

fn served_name(served_as: Option<&str>) -> Result<Option<ServedProjectName>, RrdError> {
    served_as
        .map(|name| {
            ServedProjectName::parse(name).map_err(|_| {
                RrdError::from(
                    "a project is served as namespace::project, each 1 to 64 lowercase letters, digits, '-' and '_', starting with a letter or digit",
                )
            })
        })
        .transpose()
}

/// Non-secret engine-owned installation preview, before any installed state exists.
#[derive(Debug, Serialize)]
pub struct EngramPreview {
    pub project: String,
    /// The mode `installation` was planned with; present with it.
    pub mode: Option<InstallMode>,
    pub engine: EngineBinding,
    pub installation: Option<Value>,
    /// The identity this preview was planned with; present with `installation`.
    pub installation_identity: Option<String>,
}

#[tauri::command]
pub async fn rrd_engram_preview(request: EngramServeRequest) -> Result<EngramPreview, RrdError> {
    tauri::async_runtime::spawn_blocking(move || preview_engram(&request))
        .await
        .map_err(|error| RrdError::from(format!("preview task failed: {error}")))?
}

pub fn preview_engram(request: &EngramServeRequest) -> Result<EngramPreview, RrdError> {
    endpoint_credentials_path(request.endpoint_credentials.as_deref())?;
    let project = project_directory(request)?;
    let engine = resolve_engine(&request.executable)?;
    let (installation, installation_identity, mode) = if project.join(LOCATOR).is_file() {
        (None, None, None)
    } else {
        // A repeated preview of the same pending installation keeps its
        // identity; a first preview asks the engine for a new one.
        let identity = match &request.installation_identity {
            Some(identity) => valid_identity(identity)?,
            None => installation_identity(&engine.path)?,
        };
        let mode = install_mode(request, &project)?;
        let plan = installation_plan(&engine.path, &project, mode, &identity)?;
        (
            Some(
                serde_json::from_slice(&plan)
                    .map_err(|error| format!("the installation plan is not JSON: {error}"))?,
            ),
            Some(identity),
            Some(mode),
        )
    };
    Ok(EngramPreview {
        project: project.to_string_lossy().into_owned(),
        mode,
        engine,
        installation,
        installation_identity,
    })
}

/// A new installation identity from the engine: 256 bits of OS entropy that
/// bind one installation's plans. It is not a credential and writes nothing.
fn installation_identity(executable: &Path) -> Result<String, RrdError> {
    let output = run(
        executable,
        &["--json".as_ref(), "install".as_ref(), "identity".as_ref()],
    )?;
    let value: Value = serde_json::from_slice(&output)
        .map_err(|error| format!("the installation identity is not JSON: {error}"))?;
    valid_identity(
        value["installation_identity"]
            .as_str()
            .ok_or("the engine did not return an installation identity")?,
    )
}

fn valid_identity(identity: &str) -> Result<String, RrdError> {
    if identity.len() == 64 && identity.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        Ok(identity.to_ascii_lowercase())
    } else {
        Err("the installation identity must be 64 hexadecimal digits".into())
    }
}

fn endpoint_credentials_path(configured: Option<&str>) -> Result<Option<PathBuf>, RrdError> {
    let Some(configured) = configured.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(None);
    };
    let path = Path::new(configured);
    if !path.is_absolute() {
        return Err("the endpoint credential mapping must be an absolute file path".into());
    }
    let path = std::fs::canonicalize(path)
        .map_err(|_| "cannot resolve the endpoint credential mapping file")?;
    if !path.is_file() {
        return Err("the endpoint credential mapping must be a regular file".into());
    }
    Ok(Some(path))
}

fn project_directory(request: &EngramServeRequest) -> Result<PathBuf, RrdError> {
    let project = match request.project.trim() {
        "" => get_data_directory().join(DEFAULT_ENGRAM),
        configured => PathBuf::from(configured),
    };
    if !project.is_absolute() {
        return Err("the engram project must be an absolute directory path".into());
    }
    // Planning requires a directory; this does not create installed state.
    std::fs::create_dir_all(&project)
        .map_err(|error| format!("cannot create the project directory: {error}"))?;
    std::fs::canonicalize(project)
        .map_err(|error| format!("cannot resolve project directory: {error}").into())
}

/// The mode the request states, else the one its folder calls for.
fn install_mode(request: &EngramServeRequest, project: &Path) -> Result<InstallMode, RrdError> {
    match request.mode {
        Some(mode) => Ok(mode),
        None => InstallMode::for_directory(project),
    }
}

fn installation_plan(
    executable: &Path,
    project: &Path,
    mode: InstallMode,
    identity: &str,
) -> Result<Vec<u8>, RrdError> {
    run(
        executable,
        &[
            "install".as_ref(),
            "plan".as_ref(),
            "--project".as_ref(),
            project.as_os_str(),
            "--mode".as_ref(),
            mode.argument().as_ref(),
            "--identity".as_ref(),
            identity.as_ref(),
        ],
    )
}

// Background engine helpers must not create a console window on Windows.
fn engine_command(executable: &Path) -> Command {
    let command = Command::new(executable);
    // A test's projects and namespaces never enter this user's own registry.
    #[cfg(test)]
    let command = {
        let mut command = command;
        command.env(
            "RRFLOW_INSTANCE_REGISTRY",
            std::env::temp_dir().join(format!("connectome-registry-{}", std::process::id())),
        );
        command
    };
    #[cfg(windows)]
    let command = {
        let mut command = command;
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
        command
    };
    command
}

/// The served engram as the webview may see it: coordinates only.
#[derive(Debug, Clone, Serialize)]
pub struct ServedEngramView {
    pub project: String,
    pub endpoint: String,
    pub instance: String,
    pub credential_path: String,
    /// Whether this serve installed the engram first.
    pub installed: bool,
    /// Who started the instance: this desktop, or a process elsewhere.
    pub origin: Origin,
    /// The `namespace::project` its engine serves it under; every request to
    /// an engine that holds several projects names it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub served_as: Option<String>,
    /// Whether this desktop started it in an engine process of its own.
    pub own_engine: bool,
    /// The engine this desktop ran: where it is, how it was chosen, its
    /// digest. Absent for an instance started elsewhere, whose executable
    /// Connectome did not choose.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub engine: Option<EngineBinding>,
    /// The mapping file this desktop passed to `rrflow serve`; only the
    /// engine reads its contents. Absent for an instance started elsewhere.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub endpoint_credentials: Option<String>,
}

/// One boundary of the serve sequence, reported as it is reached.
#[derive(Debug, Clone, Serialize)]
pub struct EngramStage {
    pub stage: &'static str,
    pub state: &'static str,
    pub detail: String,
}

fn stage(
    observer: &dyn ServeObserver,
    name: &'static str,
    state: &'static str,
    detail: impl Into<String>,
) {
    observer.stage(EngramStage {
        stage: name,
        state,
        detail: detail.into(),
    });
}

/// Serves the requested engram: installs it when the project has no locator,
/// starts the engine on a kernel-chosen loopback port, and returns once the
/// engram answers an authenticated readiness check. This is the product
/// path without the lifecycle's attach step; the RRD process tests drive it
/// directly.
#[cfg(test)]
pub fn serve_engram(
    request: EngramServeRequest,
    observer: Arc<dyn ServeObserver>,
) -> Result<ServedEngram, RrdError> {
    let engine = engine_stage(observer.as_ref(), &request.executable)?;
    serve_with(request, engine, &EngineHost::default(), observer)
}

/// The engine: the configured override, else the bundled sidecar verified
/// against the digest this build embeds, else PATH. Reported first, so the
/// operator always sees which rrflow ran and what it hashed to.
fn engine_stage(app: &dyn ServeObserver, executable: &str) -> Result<EngineBinding, RrdError> {
    stage(
        app,
        "engine",
        "running",
        "Resolving the RRFlow engine this build is contracted to.",
    );
    let engine = resolve_engine(executable).inspect_err(|error| {
        stage(app, "engine", "failed", error.message.clone());
    })?;
    stage(app, "engine", "done", describe_engine(&engine));
    Ok(engine)
}

/// The serve sequence after the engine is resolved.
fn serve_with(
    request: EngramServeRequest,
    engine: EngineBinding,
    host: &EngineHost,
    observer: Arc<dyn ServeObserver>,
) -> Result<ServedEngram, RrdError> {
    let app = observer.as_ref();
    let served_as = served_name(request.served_as.as_deref())?;
    let endpoint_credentials = endpoint_credentials_path(request.endpoint_credentials.as_deref())?;
    let project = project_directory(&request)?;
    let executable = engine.path.clone();

    // Install when the project has no locator; otherwise open what is there.
    let installed = if project.join(LOCATOR).is_file() {
        stage(
            app,
            "install",
            "skipped",
            "This project is already an installed engram; its locator will be opened as it is.",
        );
        false
    } else {
        install(
            app,
            &executable,
            &project,
            install_mode(&request, &project)?,
            request.accepted_plan_sha256.as_deref(),
            request.installation_identity.as_deref(),
        )?;
        true
    };

    let Placed {
        server,
        endpoint,
        instance,
    } = host.place(
        &Placement {
            engine: &engine,
            project: &project,
            served_as: served_as.as_ref(),
            own_engine: request.own_engine,
            endpoint_credentials: endpoint_credentials.as_deref(),
        },
        &observer,
    )?;
    let unready = |error: RrdError| {
        // Nothing half started stays behind, and nobody else's project ends.
        let _ = host.release(&server, &project);
        error
    };

    // Authenticated readiness, as an operator's tooling checks it.
    stage(
        app,
        "ready",
        "running",
        "Authenticating against the engram with its operator credential.",
    );
    let address = endpoint.trim_start_matches("http://").to_owned();
    let deadline = Instant::now() + READY_TIMEOUT;
    loop {
        let ready = engine_command(&executable)
            .args(["--json", "ready", "--address", &address, "--project"])
            .arg(&project)
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .output()
            .map_err(|error| unready(format!("cannot run rrflow ready: {error}").into()))?;
        if ready.status.success() {
            proven(&ready.stdout, &instance)
                .inspect_err(|error| {
                    stage(app, "ready", "failed", error.message.clone());
                })
                .map_err(unready)?;
            break;
        }
        if let Some(status) = server.try_wait().map_err(|error| error.to_string())? {
            stage(
                app,
                "serve",
                "failed",
                format!("The engine exited with {status}."),
            );
            return Err(format!("rrflow serve exited with {status} before it was ready").into());
        }
        if Instant::now() >= deadline {
            stage(
                app,
                "ready",
                "failed",
                "The engram did not become ready in time.",
            );
            return Err(unready(
                format!("the engram was not ready after {READY_TIMEOUT:?}").into(),
            ));
        }
        std::thread::sleep(READY_POLL);
    }
    stage(
        app,
        "ready",
        "done",
        "The engram answered an authenticated readiness check.",
    );

    Ok(ServedEngram {
        server,
        view: ServedEngramView {
            project: project.to_string_lossy().into_owned(),
            endpoint,
            instance,
            credential_path: project
                .join(OPERATOR_CREDENTIAL)
                .to_string_lossy()
                .into_owned(),
            installed,
            origin: Origin::Connectome,
            served_as: served_as.as_ref().map(ToString::to_string),
            own_engine: request.own_engine || endpoint_credentials.is_some(),
            engine: Some(engine),
            endpoint_credentials: endpoint_credentials
                .map(|path| path.to_string_lossy().into_owned()),
        },
    })
}

/// What `rrflow --json ready` proved, as far as Connectome uses it.
#[derive(Deserialize)]
struct ReadyReport {
    url: String,
    capabilities: ServiceCapabilities,
    openapi: Value,
}

/// The public contract this build was compiled against, from the pinned
/// `rrd-contract`.
fn pinned_contract() -> Result<&'static Value, RrdError> {
    static DOCUMENT: OnceLock<Result<Value, String>> = OnceLock::new();
    DOCUMENT
        .get_or_init(|| rrd_contract::openapi_document().map_err(|error| error.to_string()))
        .as_ref()
        .map_err(|error| format!("cannot build the pinned RRFlow contract: {error}").into())
}

/// Checks a successful `rrflow --json ready` report: the instance it proved,
/// at a loopback HTTP origin, serving the exact contract this build speaks.
/// An instance on another RRFlow revision is refused here, before a native
/// session or the webview's SDK meets a shape they were not built for.
/// Returns the proved URL and instance; an empty `expected_instance` accepts
/// the one the project's locator named, which `rrflow ready` already checked.
pub(in crate::rrd) fn proven(
    report: &[u8],
    expected_instance: &str,
) -> Result<(String, String), RrdError> {
    let report: ReadyReport = serde_json::from_slice(report)
        .map_err(|error| format!("rrflow ready did not report what it proved: {error}"))?;
    report
        .capabilities
        .validate()
        .map_err(|error| format!("rrflow ready reported invalid capabilities: {error}"))?;
    let origin = rrd_origin(&report.url)?;
    if origin.scheme() != "http" || !is_loopback_origin(&origin) {
        return Err(format!(
            "rrflow ready proved {}, which is not a loopback HTTP address",
            report.url
        )
        .into());
    }
    let instance = report.capabilities.instance.id.as_str();
    if !expected_instance.is_empty() && instance != expected_instance {
        return Err(format!(
            "rrflow ready proved instance {instance}, not this project's {expected_instance}"
        )
        .into());
    }
    if &report.openapi != pinned_contract()? {
        return Err(format!(
            "the instance at {} runs {} {} with a different public contract than this Connectome build; open it with a Connectome built for that engine",
            report.url,
            report.capabilities.implementation.as_str(),
            report.capabilities.implementation_version
        )
        .into());
    }
    Ok((
        origin.as_str().trim_end_matches('/').to_owned(),
        instance.to_owned(),
    ))
}

/// Proves an instance started elsewhere with `rrflow --json ready --project`,
/// which reads RRFlow's served endpoint record and runs the same
/// authenticated challenge against the URL it names. The inner error is
/// `rrflow ready`'s own reason that nothing proved itself; the outer one
/// means the proof could not run or proved something Connectome refuses.
fn prove_elsewhere(
    executable: &Path,
    project: &Path,
) -> Result<Result<ServedEngramView, String>, RrdError> {
    let output = engine_command(executable)
        .args(["--json", "ready", "--project"])
        .arg(project)
        .stdin(Stdio::null())
        .output()
        .map_err(|error| format!("cannot run rrflow ready: {error}"))?;
    if !output.status.success() {
        return Ok(Err(diagnostic(&output.stderr)));
    }
    let (endpoint, instance) = proven(&output.stdout, "")?;
    Ok(Ok(ServedEngramView {
        project: project.to_string_lossy().into_owned(),
        endpoint,
        instance,
        credential_path: project
            .join(OPERATOR_CREDENTIAL)
            .to_string_lossy()
            .into_owned(),
        installed: false,
        origin: Origin::Elsewhere,
        served_as: recorded_name(project),
        own_engine: false,
        engine: None,
        endpoint_credentials: None,
    }))
}

/// The name the project's serving record says it is served under. The record
/// was proved by `rrflow ready` a moment before.
fn recorded_name(project: &Path) -> Option<String> {
    let record: Value =
        serde_json::from_slice(&std::fs::read(project.join(SERVING_RECORD)).ok()?).ok()?;
    let name = record["served_as"].as_str()?;
    ServedProjectName::parse(name).ok()?;
    Some(name.to_owned())
}

fn describe_engine(engine: &EngineBinding) -> String {
    let digest = &engine.sha256[..12];
    match engine.source {
        EngineSource::Sidecar => format!(
            "Using the engine bundled with this build (sha256 {digest}…, RRFlow revision {}), verified against the build's manifest.",
            engine.revision.as_deref().map(|r| &r[..7.min(r.len())]).unwrap_or("unknown")
        ),
        EngineSource::Override => format!(
            "Using the configured executable {} (sha256 {digest}…).",
            engine.path.display()
        ),
        EngineSource::Path => format!(
            "No engine is bundled with this build; using {} from PATH (sha256 {digest}…).",
            engine.path.display()
        ),
    }
}

/// Plans the installation, accepts the plan by its digest, and applies it.
fn install(
    app: &dyn ServeObserver,
    executable: &Path,
    project: &Path,
    mode: InstallMode,
    accepted_digest: Option<&str>,
    identity: Option<&str>,
) -> Result<(), RrdError> {
    stage(
        app,
        "install",
        "running",
        "Sealing an installation plan for this project; nothing is written yet.",
    );
    let accepted_digest = accepted_digest
        .ok_or("Review and accept the installation preview before starting a new engram")?;
    // The reviewed preview's identity: planning again with it reproduces the
    // exact plan the operator accepted, or the digests differ below.
    let identity = valid_identity(
        identity.ok_or("Review the installation preview again; its identity is missing")?,
    )?;
    let preview = installation_plan(executable, project, mode, &identity)?;
    let plan: Value = serde_json::from_slice(&preview)
        .map_err(|error| format!("the installation plan is not JSON: {error}"))?;
    let digest = plan["installation"]["plan_sha256"]
        .as_str()
        .ok_or("the installation plan does not name its digest")?
        .to_owned();
    if accepted_digest != digest {
        return Err("The installation plan changed; review a fresh preview before applying".into());
    }
    let instance = plan["installation"]["target"]["instance_id"]
        .as_str()
        .unwrap_or("the engram")
        .to_owned();

    // The plan is an input to apply; it lives outside the project because the
    // plan hashes the project's inventory and a new file there would change it.
    let plans = get_data_directory().join("plans");
    std::fs::create_dir_all(&plans)
        .map_err(|error| format!("cannot create the plan directory: {error}"))?;
    let plan_path = plans.join(format!("{digest}.json"));
    std::fs::write(&plan_path, &preview)
        .map_err(|error| format!("cannot write the installation plan: {error}"))?;

    stage(
        app,
        "install",
        "running",
        format!("Applying plan {}… as {instance}.", &digest[..12]),
    );
    run(
        executable,
        &[
            "install".as_ref(),
            "apply".as_ref(),
            "--project".as_ref(),
            project.as_os_str(),
            "--mode".as_ref(),
            mode.argument().as_ref(),
            "--plan".as_ref(),
            plan_path.as_os_str(),
            "--expect".as_ref(),
            digest.as_ref(),
        ],
    )?;
    stage(
        app,
        "install",
        "done",
        format!("Installed {instance}: locator, storage root, token key, and operator credential are in place."),
    );
    Ok(())
}

/// Runs one `rrflow` command to completion and returns its standard output.
fn run(executable: &Path, arguments: &[&std::ffi::OsStr]) -> Result<Vec<u8>, RrdError> {
    let output = engine_command(executable)
        .args(arguments)
        .stdin(Stdio::null())
        .output()
        .map_err(|error| format!("cannot run {}: {error}", executable.display()))?;
    if !output.status.success() {
        let detail = diagnostic(&output.stderr);
        return Err(format!(
            "rrflow {} failed ({}): {detail}",
            arguments
                .iter()
                .take(2)
                .map(|argument| argument.to_string_lossy())
                .collect::<Vec<_>>()
                .join(" "),
            output.status
        )
        .into());
    }
    Ok(output.stdout)
}

/// The one-line JSON announcement `serve --json` prints once it is bound.
fn announcement(server: &mut Child) -> Result<Value, RrdError> {
    let stdout = server.stdout.take().expect("piped stdout");
    let (sender, receiver) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut lines = BufReader::new(stdout).lines();
        if let Some(Ok(line)) = lines.next() {
            let _ = sender.send(line);
        }
        // Drain so the pipe never fills; later lines are not announcements.
        for _ in lines.map_while(Result::ok) {}
    });
    let line = receiver.recv_timeout(READY_TIMEOUT).map_err(|_| {
        let _ = server.kill();
        let _ = server.wait();
        RrdError::from("rrflow serve did not announce its address")
    })?;
    serde_json::from_str(&line)
        .map_err(|error| format!("the engine's announcement is not JSON: {error}").into())
}

#[cfg(test)]
mod mapping_tests {
    use super::*;

    #[test]
    fn mapping_selection_requires_an_absolute_regular_file() {
        assert!(endpoint_credentials_path(None).unwrap().is_none());
        assert!(endpoint_credentials_path(Some("  ")).unwrap().is_none());
        assert!(endpoint_credentials_path(Some("mapping.json")).is_err());
        let root =
            std::env::temp_dir().join(format!("connectome-mapping-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&root).unwrap();
        assert!(endpoint_credentials_path(root.to_str()).is_err());
        assert!(endpoint_credentials_path(root.join("missing.json").to_str()).is_err());
        let file = root.join("mapping with spaces.json");
        std::fs::write(&file, "{\"format_version\":1,\"entries\":[]}").unwrap();
        assert_eq!(
            endpoint_credentials_path(file.to_str()).unwrap(),
            Some(file.canonicalize().unwrap())
        );
        std::fs::remove_dir_all(root).unwrap();
    }
}
