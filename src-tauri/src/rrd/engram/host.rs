//! The engine process that holds projects.
//!
//! One engine serves several projects, each under a `namespace::project` name
//! and from its own directory. Starting a named project starts that engine,
//! or adds the project to the one already running; stopping it releases that
//! project alone, and the engine ends with its last. A project that asks to
//! run apart, or that starts with its own endpoint credential mapping, gets an
//! engine process of its own, and so does one that has no name.
//!
//! Adding a project is RRFlow's two steps, `rrflow attach propose` and
//! `approve` by digest. The person who pressed Start is the operator, so both
//! are run here, one after the other.

use super::*;
use rrd_contract::ServedProjectName;
use std::collections::BTreeSet;
use std::io;
use std::process::ExitStatus;
use std::sync::{MutexGuard, PoisonError, Weak};

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// One engine child this desktop started, and the projects it holds. The
/// child ends when the last handle to it is dropped.
struct EngineProcess {
    child: Mutex<OwnedProcess>,
    executable: PathBuf,
    sha256: String,
    endpoint: String,
    projects: Mutex<BTreeSet<PathBuf>>,
}

/// One project's hold on the engine process that serves it.
pub struct EngineHandle(Arc<EngineProcess>);

impl EngineHandle {
    pub fn try_wait(&self) -> io::Result<Option<ExitStatus>> {
        lock(&self.0.child).try_wait()
    }

    /// Notes that the engine no longer serves `project`, when that was seen
    /// and not asked for from here.
    pub fn forget(&self, project: &Path) {
        lock(&self.0.projects).remove(project);
    }

    pub fn kill(&self) -> io::Result<()> {
        lock(&self.0.child).kill()
    }

    pub fn wait(&self) -> io::Result<ExitStatus> {
        lock(&self.0.child).wait()
    }
}

/// Where a project was placed: the engine, its address and its instance.
pub(super) struct Placed {
    pub server: EngineHandle,
    pub endpoint: String,
    pub instance: String,
}

/// What placing a project needs to know of it.
pub(super) struct Placement<'a> {
    pub engine: &'a EngineBinding,
    pub project: &'a Path,
    pub served_as: Option<&'a ServedProjectName>,
    pub own_engine: bool,
    pub endpoint_credentials: Option<&'a Path>,
}

/// The engine every named project joins. The lock is held while a project
/// joins or leaves, so two projects started together meet in one engine and a
/// project never joins one that is ending.
#[derive(Default)]
pub(super) struct EngineHost {
    shared: Mutex<Weak<EngineProcess>>,
}

impl EngineHost {
    pub(super) fn place(
        &self,
        placement: &Placement<'_>,
        observer: &Arc<dyn ServeObserver>,
    ) -> Result<Placed, RrdError> {
        if let Some(name) = placement.served_as {
            namespaces::ensure(&placement.engine.path, name)?;
        }
        let Some(name) = placement
            .served_as
            .filter(|_| !placement.own_engine && placement.endpoint_credentials.is_none())
        else {
            return spawn(placement, observer);
        };
        let mut shared = lock(&self.shared);
        if let Some(running) = shared.upgrade().filter(|running| {
            running.sha256 == placement.engine.sha256
                && matches!(lock(&running.child).try_wait(), Ok(None))
        }) {
            return join(running, placement.project, name, observer.as_ref());
        }
        let placed = spawn(placement, observer)?;
        *shared = Arc::downgrade(&placed.server.0);
        Ok(placed)
    }

    /// Stops serving `project`. An engine that holds others goes on; one that
    /// holds no other ends.
    pub(super) fn release(&self, server: &EngineHandle, project: &Path) -> Result<(), RrdError> {
        let _joining = lock(&self.shared);
        let process = &server.0;
        let others = lock(&process.projects)
            .iter()
            .any(|held| held.as_path() != project);
        let running = server
            .try_wait()
            .map_err(|error| format!("cannot inspect owned process: {error}"))?
            .is_none();
        if running && others {
            // The engine closes this project's store before it says so.
            run(
                &process.executable,
                &[
                    "--json".as_ref(),
                    "stop".as_ref(),
                    "--project".as_ref(),
                    project.as_os_str(),
                ],
            )?;
        } else {
            if running {
                server
                    .kill()
                    .map_err(|error| format!("cannot stop owned engine: {error}"))?;
            }
            server
                .wait()
                .map_err(|error| format!("cannot reap owned engine: {error}"))?;
        }
        lock(&process.projects).remove(project);
        Ok(())
    }
}

/// Starts an engine for one project: named when it has a name.
fn spawn(placement: &Placement<'_>, observer: &Arc<dyn ServeObserver>) -> Result<Placed, RrdError> {
    let executable = &placement.engine.path;
    stage(
        observer.as_ref(),
        "serve",
        "running",
        "Starting the engine on a loopback port the kernel chooses.",
    );
    let mut served = std::ffi::OsString::new();
    if let Some(name) = placement.served_as {
        served.push(format!("{name}="));
    }
    served.push(placement.project);
    let mut command = engine_command(executable);
    command
        .args(["--json", "serve", "--bind", "127.0.0.1:0", "--project"])
        .arg(served);
    if let Some(path) = placement.endpoint_credentials {
        command.arg("--endpoint-credentials").arg(path);
    }
    let mut server = OwnedProcess(
        command
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|error| format!("cannot start {}: {error}", executable.display()))?,
    );
    let stderr = server.stderr.take().expect("piped stderr");
    let console = Arc::clone(observer);
    // An engine that stops before it announces says why on its last line.
    let last_line = Arc::new(Mutex::new(None::<String>));
    let console_thread = std::thread::spawn({
        let last_line = Arc::clone(&last_line);
        move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                *last_line.lock().expect("engine output") = Some(line.clone());
                console.output(line);
            }
        }
    });
    let announced = announcement(&mut server).map_err(|error| {
        let _ = console_thread.join();
        match last_line.lock().expect("engine output").take() {
            Some(reason) => RrdError::from(format!(
                "rrflow serve stopped before announcing its address: {reason}"
            )),
            None => error,
        }
    })?;
    let (endpoint, instance) = announced_identity(&announced)?;
    stage(
        observer.as_ref(),
        "serve",
        "done",
        format!("Listening at {endpoint} as {instance}."),
    );
    Ok(Placed {
        server: EngineHandle(Arc::new(EngineProcess {
            child: Mutex::new(server),
            executable: executable.clone(),
            sha256: placement.engine.sha256.clone(),
            endpoint: endpoint.clone(),
            projects: Mutex::new(BTreeSet::from([placement.project.to_path_buf()])),
        })),
        endpoint,
        instance,
    })
}

/// Adds a project to an engine that is already running.
fn join(
    running: Arc<EngineProcess>,
    project: &Path,
    name: &ServedProjectName,
    observer: &dyn ServeObserver,
) -> Result<Placed, RrdError> {
    stage(
        observer,
        "serve",
        "running",
        format!(
            "Adding this project to the running engine at {} as {name}.",
            running.endpoint
        ),
    );
    let beside = lock(&running.projects)
        .iter()
        .next()
        .cloned()
        .ok_or("the running engine holds no project to join")?;
    let joined = (|| {
        let proposed = run(
            &running.executable,
            &[
                "--json".as_ref(),
                "attach".as_ref(),
                "propose".as_ref(),
                "--project".as_ref(),
                project.as_os_str(),
                "--to".as_ref(),
                beside.as_os_str(),
                "--as".as_ref(),
                name.to_string().as_ref(),
                "--by".as_ref(),
                "Connectome, for the person who started this project".as_ref(),
            ],
        )?;
        let digest = text(&proposed, "proposal_sha256")?;
        let step = |action: &str| {
            engine_command(&running.executable)
                .args(["--json", "attach", action, "--project"])
                .arg(project)
                .args(["--expect", &digest])
                .stdin(Stdio::null())
                .output()
                .map_err(|error| RrdError::from(format!("cannot run rrflow attach: {error}")))
        };
        let approved = step("approve")?;
        if !approved.status.success() {
            // A proposal that was refused is not left waiting in the project.
            let _ = step("reject");
            // The engine says why in its report; only a command that could
            // not run at all writes to its error output.
            return Err(text(&approved.stdout, "reason")
                .unwrap_or_else(|_| diagnostic(&approved.stderr))
                .into());
        }
        text(&approved.stdout, "instance_id")
    })();
    let instance = joined.inspect_err(|error: &RrdError| {
        stage(observer, "serve", "failed", error.message.clone());
    })?;
    lock(&running.projects).insert(project.to_path_buf());
    stage(
        observer,
        "serve",
        "done",
        format!("Served by the engine at {} as {name}.", running.endpoint),
    );
    Ok(Placed {
        endpoint: running.endpoint.clone(),
        server: EngineHandle(running),
        instance,
    })
}

fn text(report: &[u8], field: &str) -> Result<String, RrdError> {
    let report: Value = serde_json::from_slice(report)
        .map_err(|error| format!("the engine's answer is not JSON: {error}"))?;
    report[field]
        .as_str()
        .map(str::to_owned)
        .ok_or_else(|| format!("the engine's answer does not hold {field}").into())
}
