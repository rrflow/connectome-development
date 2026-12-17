//! Files and folders a person linked in the Workbench through the native dialog.

use std::{fs, path::Path};

use serde::{Deserialize, Serialize};

/// A Workbench linked path the operator chose through the native dialog.
#[derive(Debug, Deserialize)]
pub struct ExternalPathProbeRequest {
    pub path: String,
}

#[derive(Debug, Serialize)]
pub struct ExternalPathProbeView {
    pub path: String,
    pub connected: bool,
    pub is_directory: Option<bool>,
    pub size_bytes: Option<u64>,
    pub modified_at_unix_ms: Option<u64>,
    pub message: Option<String>,
}

/// Reports whether a linked path is reachable right now, without reading it.
#[tauri::command]
pub fn probe_external_path(request: ExternalPathProbeRequest) -> ExternalPathProbeView {
    let path = Path::new(request.path.as_str());
    match fs::metadata(path) {
        Ok(metadata) => {
            let modified_at_unix_ms = metadata
                .modified()
                .ok()
                .and_then(|modified| modified.duration_since(std::time::UNIX_EPOCH).ok())
                .and_then(|duration| u64::try_from(duration.as_millis()).ok());
            ExternalPathProbeView {
                path: request.path,
                connected: true,
                is_directory: Some(metadata.is_dir()),
                size_bytes: Some(metadata.len()),
                modified_at_unix_ms,
                message: None,
            }
        }
        Err(error) => ExternalPathProbeView {
            path: request.path,
            connected: false,
            is_directory: None,
            size_bytes: None,
            modified_at_unix_ms: None,
            message: Some(error.to_string()),
        },
    }
}

#[derive(Debug, Deserialize)]
pub struct WriteExternalTextFileRequest {
    pub path: String,
    pub content: String,
    pub create_parent_dirs: bool,
}

/// Writes one text artifact under a folder the operator linked in the Workbench.
#[tauri::command]
pub fn write_external_text_file(request: WriteExternalTextFileRequest) -> Result<(), String> {
    let path = Path::new(request.path.as_str());
    if request.create_parent_dirs {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("cannot create parent directories: {error}"))?;
        }
    }
    fs::write(path, request.content).map_err(|error| format!("cannot write file: {error}"))
}
