//! The namespaces, as the engine keeps them.
//!
//! The engine owns the record of which namespaces exist and which project is
//! in each (`rrflow namespace`). Connectome keeps no list of its own: it asks,
//! and every change is the engine's own command, refused in its own words.

use super::*;

/// One namespace with its projects, exactly as `rrflow namespace list` says.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NamespaceView {
    pub name: String,
    pub created_at: u64,
    pub projects: Vec<PlacedProjectView>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlacedProjectView {
    pub served_as: String,
    pub project_root: String,
    pub instance_id: String,
    pub project_present: bool,
    pub endpoint: Option<String>,
    pub process_id: Option<u32>,
}

#[derive(Deserialize)]
struct Listing {
    namespaces: Vec<NamespaceView>,
}

fn command(executable: &Path, arguments: &[&str]) -> Result<Vec<u8>, RrdError> {
    let output = engine_command(executable)
        .args(["--json", "namespace"])
        .args(arguments)
        .stdin(Stdio::null())
        .output()
        .map_err(|error| format!("cannot run rrflow namespace: {error}"))?;
    if output.status.success() {
        return Ok(output.stdout);
    }
    Err(diagnostic(&output.stderr).into())
}

fn list(executable: &Path) -> Result<Vec<NamespaceView>, RrdError> {
    let listing: Listing = serde_json::from_slice(&command(executable, &["list"])?)
        .map_err(|error| format!("the engine's namespace list cannot be read: {error}"))?;
    Ok(listing.namespaces)
}

/// Creates the namespace a person named for a project, unless it exists.
/// Two projects started together may both find it absent, so the list is read
/// again before a refused creation is reported.
pub(super) fn ensure(executable: &Path, name: &ServedProjectName) -> Result<(), RrdError> {
    let name = name.to_string();
    let (namespace, _) = name
        .split_once("::")
        .ok_or("a served project name has no namespace")?;
    let exists = || {
        list(executable).map(|namespaces| namespaces.iter().any(|entry| entry.name == namespace))
    };
    if exists()? {
        return Ok(());
    }
    match command(executable, &["create", namespace]) {
        Ok(_) => Ok(()),
        Err(_) if exists()? => Ok(()),
        Err(error) => Err(error),
    }
}

/// Runs one engine command away from the window's thread.
async fn ask<T: Send + 'static>(
    executable: String,
    work: impl FnOnce(&Path) -> Result<T, RrdError> + Send + 'static,
) -> Result<T, RrdError> {
    tauri::async_runtime::spawn_blocking(move || work(&resolve_engine(&executable)?.path))
        .await
        .map_err(|error| RrdError::from(format!("namespace task failed: {error}")))?
}

#[tauri::command]
pub async fn rrd_namespaces(executable: String) -> Result<Vec<NamespaceView>, RrdError> {
    ask(executable, list).await
}

#[tauri::command]
pub async fn rrd_namespace_create(executable: String, name: String) -> Result<(), RrdError> {
    ask(executable, move |engine| {
        command(engine, &["create", &name]).map(drop)
    })
    .await
}

#[tauri::command]
pub async fn rrd_namespace_drop(executable: String, name: String) -> Result<(), RrdError> {
    ask(executable, move |engine| {
        command(engine, &["drop", &name]).map(drop)
    })
    .await
}

/// Keeps a stopped project under another name, creating its namespace if the
/// person named a new one.
#[tauri::command]
pub async fn rrd_namespace_place(
    executable: String,
    project: String,
    served_as: String,
) -> Result<(), RrdError> {
    ask(executable, move |engine| {
        let name = served_name(Some(&served_as))?.ok_or("no name was given")?;
        ensure(engine, &name)?;
        command(
            engine,
            &["place", "--project", &project, "--as", &served_as],
        )
        .map(drop)
    })
    .await
}

#[tauri::command]
pub async fn rrd_namespace_release(executable: String, project: String) -> Result<(), RrdError> {
    ask(executable, move |engine| {
        command(engine, &["release", "--project", &project]).map(drop)
    })
    .await
}
