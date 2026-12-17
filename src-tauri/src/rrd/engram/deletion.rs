//! Deleting a project's data, as the engine does it (`rrflow delete`).
//!
//! The engine decides what is RRFlow's and what is a person's, and refuses a
//! project that runs or has changed. Connectome shows its plan and hands the
//! same plan back with the name a person typed.

use super::*;
use std::ffi::OsStr;
use std::io::Write;

fn read(answer: Vec<u8>) -> Result<Value, RrdError> {
    serde_json::from_slice(&answer)
        .map_err(|error| format!("the engine's answer cannot be read: {error}").into())
}

pub(super) fn plan(
    executable: &Path,
    project: &str,
    with_backups: bool,
) -> Result<Value, RrdError> {
    let mut arguments: Vec<&OsStr> = vec![
        "--json".as_ref(),
        "delete".as_ref(),
        "plan".as_ref(),
        "--project".as_ref(),
        project.as_ref(),
    ];
    if with_backups {
        arguments.push("--with-backups".as_ref());
    }
    read(answer(executable, &arguments)?)
}

pub(super) fn delete(
    executable: &Path,
    project: &str,
    plan: &Value,
    name: &str,
) -> Result<Value, RrdError> {
    let digest = plan["plan_sha256"]
        .as_str()
        .ok_or("the deletion plan has no digest")?;
    let mut file = tempfile::NamedTempFile::new()
        .map_err(|error| format!("cannot keep the plan for the engine: {error}"))?;
    file.write_all(plan.to_string().as_bytes())
        .and_then(|()| file.flush())
        .map_err(|error| format!("cannot keep the plan for the engine: {error}"))?;
    // Closed before the engine reads it, which Windows needs.
    let path = file.into_temp_path();
    read(answer(
        executable,
        &[
            "--json".as_ref(),
            "delete".as_ref(),
            "apply".as_ref(),
            "--project".as_ref(),
            project.as_ref(),
            "--plan".as_ref(),
            path.as_os_str(),
            "--expect".as_ref(),
            digest.as_ref(),
            "--name".as_ref(),
            name.as_ref(),
        ],
    )?)
}

/// What deleting the project would remove and keep. Changes nothing.
#[tauri::command]
pub async fn rrd_project_deletion_plan(
    executable: String,
    project: String,
    with_backups: bool,
) -> Result<Value, RrdError> {
    ask(executable, move |engine| {
        plan(engine, &project, with_backups)
    })
    .await
}

/// Deletes exactly what `plan` names, for good.
#[tauri::command]
pub async fn rrd_project_delete(
    executable: String,
    project: String,
    plan: Value,
    name: String,
) -> Result<Value, RrdError> {
    ask(executable, move |engine| {
        delete(engine, &project, &plan, &name)
    })
    .await
}
