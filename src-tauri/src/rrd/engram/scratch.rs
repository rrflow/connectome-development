//! Scratch projects: real projects to try something in, kept in a folder of
//! Connectome's own and gone when they are closed.
//!
//! Nothing about the engine is different for one. It is installed, served and
//! deleted (`deletion`) like any other project; only its folder is
//! Connectome's, so nobody picks one, and it ends with the process that opened
//! it. What a process that crashed left behind is ended by the next one.

use super::*;
use std::collections::BTreeMap;

const NAME: &str = "scratch";

fn folder() -> PathBuf {
    data_directory().join(NAME)
}

fn is_name(name: &str) -> bool {
    name == NAME
        || name
            .strip_prefix("scratch-")
            .is_some_and(|number| number.parse::<u32>().is_ok())
}

/// The scratch projects this process opened, each with the engine that runs it.
#[derive(Default, Clone)]
pub struct ScratchState(Arc<Mutex<Opened>>);

#[derive(Default)]
struct Opened {
    projects: BTreeMap<PathBuf, PathBuf>,
    /// Whether what an earlier process left behind was looked for.
    swept: bool,
}

impl ScratchState {
    fn lock(&self) -> std::sync::MutexGuard<'_, Opened> {
        self.0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// A new, empty folder: the one called `name`, else the first free one.
    pub(crate) fn open(&self, engine: &Path, name: Option<&str>) -> Result<PathBuf, RrdError> {
        if name.is_some_and(|name| !is_name(name)) {
            return Err("that is not the name of a scratch project".into());
        }
        let parent = folder();
        std::fs::create_dir_all(&parent)
            .map_err(|error| format!("cannot create the scratch folder: {error}"))?;
        for number in 1_u32.. {
            let candidate = match (name, number) {
                (Some(name), _) => name.to_owned(),
                (None, 1) => NAME.to_owned(),
                (None, _) => format!("{NAME}-{number}"),
            };
            let project = parent.join(candidate);
            match std::fs::create_dir(&project) {
                Ok(()) => {
                    let project = std::fs::canonicalize(&project)
                        .map_err(|error| format!("cannot open the scratch folder: {error}"))?;
                    self.lock()
                        .projects
                        .insert(project.clone(), engine.to_owned());
                    return Ok(project);
                }
                Err(error)
                    if error.kind() == std::io::ErrorKind::AlreadyExists && name.is_none() => {}
                Err(error) => {
                    return Err(format!("cannot create a scratch project: {error}").into())
                }
            }
        }
        Err("every scratch project name is taken".into())
    }

    /// Ends one stopped scratch project and everything in it.
    pub(crate) fn discard(&self, engine: &Path, project: &str) -> Result<(), RrdError> {
        let project = match std::fs::canonicalize(project) {
            Ok(project) => project,
            // It is gone already, so there is nothing left to end.
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(error) => return Err(format!("cannot read the scratch project: {error}").into()),
        };
        if !leftovers()?.contains(&project) {
            return Err("only a scratch project is discarded with its folder".into());
        }
        end(engine, &project)?;
        self.lock().projects.remove(&project);
        Ok(())
    }

    /// Ends what earlier processes left behind, once for each process. Returns
    /// the scratch projects there are now: one that another Connectome is
    /// running is refused by the engine, and stays.
    pub(crate) fn sweep(&self, engine: &Path) -> Result<Vec<PathBuf>, RrdError> {
        let first = !std::mem::replace(&mut self.lock().swept, true);
        if first {
            for project in leftovers()? {
                if let Err(error) = end(engine, &project) {
                    log::warn!("A scratch project was left as it is: {error}");
                }
            }
        }
        leftovers()
    }

    /// Ends every scratch project this process opened. Their engines have
    /// stopped by now; one that cannot be ended is swept by the next process.
    pub(crate) fn end_all(&self) {
        for (project, engine) in std::mem::take(&mut self.lock().projects) {
            if let Err(error) = end(&engine, &project) {
                log::warn!("A scratch project is left for the next start: {error}");
            }
        }
    }
}

/// Every scratch project there is, as real folders directly in their own one.
fn leftovers() -> Result<Vec<PathBuf>, RrdError> {
    let unread = |error: std::io::Error| format!("cannot read the scratch folder: {error}");
    let entries = match std::fs::read_dir(folder()) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(unread(error).into()),
    };
    let mut found = Vec::new();
    for entry in entries {
        let entry = entry.map_err(unread)?;
        // A link is not followed: what it leads to is not Connectome's.
        if entry.file_type().map_err(unread)?.is_dir()
            && entry.file_name().to_str().is_some_and(is_name)
        {
            found.push(std::fs::canonicalize(entry.path()).map_err(unread)?);
        }
    }
    Ok(found)
}

/// The engine deletes its data first, so it also leaves its namespace and the
/// registry, and refuses while it runs. A folder the engine never finished
/// installing in has no data to ask about.
fn end(engine: &Path, project: &Path) -> Result<(), RrdError> {
    let path = project.to_string_lossy();
    match deletion::plan(engine, &path, true) {
        Ok(plan) => {
            let name = plan["name"]
                .as_str()
                .ok_or("the deletion plan has no name")?;
            deletion::delete(engine, &path, &plan, name)?;
        }
        Err(_) if !project.join(LOCATOR).is_file() => {}
        Err(error) => return Err(error),
    }
    std::fs::remove_dir_all(project)
        .map_err(|error| format!("cannot remove the scratch folder: {error}").into())
}

#[tauri::command]
pub async fn rrd_scratch_open(
    executable: String,
    name: Option<String>,
    state: tauri::State<'_, ScratchState>,
) -> Result<String, RrdError> {
    let state = state.inner().clone();
    ask(executable, move |engine| {
        let project = state.open(engine, name.as_deref())?;
        Ok(project.to_string_lossy().into_owned())
    })
    .await
}

/// Stops the scratch project if it runs, and ends it.
#[tauri::command]
pub async fn rrd_scratch_discard(
    app: AppHandle,
    executable: String,
    project: String,
    state: tauri::State<'_, ScratchState>,
    engrams: tauri::State<'_, EngramState>,
) -> Result<(), RrdError> {
    let (state, engrams) = (state.inner().clone(), engrams.inner().clone());
    ask(executable, move |engine| {
        engrams.forget(&project, &app)?;
        state.discard(engine, &project)
    })
    .await
}

#[tauri::command]
pub async fn rrd_scratch_sweep(
    executable: String,
    state: tauri::State<'_, ScratchState>,
) -> Result<Vec<String>, RrdError> {
    // Without one there is nothing to ask an engine, which may not be there.
    if leftovers()?.is_empty() {
        state.lock().swept = true;
        return Ok(Vec::new());
    }
    let state = state.inner().clone();
    ask(executable, move |engine| {
        let kept = state.sweep(engine)?;
        Ok(kept
            .into_iter()
            .map(|project| project.to_string_lossy().into_owned())
            .collect())
    })
    .await
}
