//! The saved configuration. What is in it is the window's to say; this side
//! keeps it whole and never writes what is not JSON over it.

use std::{fs, io::ErrorKind, path::Path, sync::Mutex};

use crate::{paths, stored};

/// One save at a time, so an older one never ends last.
static SAVING: Mutex<()> = Mutex::new(());

fn save(config: &str, path: &Path) -> Result<(), String> {
    let value: serde_json::Value = serde_json::from_str(config)
        .map_err(|error| format!("invalid Connectome configuration: {error}"))?;
    let mut text = serde_json::to_string_pretty(&value)
        .map_err(|error| format!("cannot encode Connectome configuration: {error}"))?;
    text.push('\n');
    let _saving = SAVING
        .lock()
        .map_err(|_| "configuration writer is unavailable")?;
    stored::replace(path, text.as_bytes())
        .map_err(|error| format!("cannot save Connectome configuration: {error}"))
}

/// The saved configuration; an empty one before anything was saved. Reading
/// writes nothing, so it never races a save.
#[tauri::command]
pub fn load_config() -> Result<String, String> {
    match fs::read_to_string(paths::config()) {
        Ok(config) => Ok(config),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok("{}".to_string()),
        Err(error) => Err(format!("cannot read Connectome configuration: {error}")),
    }
}

#[tauri::command]
pub fn save_config(config: &str) -> Result<(), String> {
    save(config, &paths::config())
}

#[tauri::command]
pub fn backup_config(config: &str, version: u32) -> Result<(), String> {
    save(config, &paths::config_backup(version))
}

#[tauri::command]
pub fn has_config_backup(version: u32) -> bool {
    paths::config_backup(version).exists()
}

#[tauri::command]
pub fn restore_config_backup(version: u32) -> Result<(), String> {
    let backup = fs::read_to_string(paths::config_backup(version))
        .map_err(|error| format!("cannot read the configuration's copy: {error}"))?;
    save(&backup, &paths::config())
}

/// Keeps the configuration file as it is, byte for byte, before a window that
/// could not read all of it saves over it. Says where it is kept.
#[tauri::command]
pub fn set_aside_config() -> Result<String, String> {
    set_aside(&paths::config(), &paths::unread_config())
}

fn set_aside(config: &Path, kept: &Path) -> Result<String, String> {
    fs::read(config)
        .map_err(|error| error.to_string())
        .and_then(|saved| stored::replace(kept, &saved))
        .map_err(|error| format!("cannot keep the configuration as it is: {error}"))?;
    Ok(kept.display().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_json_does_not_truncate_the_last_saved_project() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("config.json");
        save(r#"{"projects":["first"]}"#, &path).unwrap();
        let original = fs::read(&path).unwrap();
        assert!(save("{", &path).is_err());
        assert_eq!(fs::read(path).unwrap(), original);
    }

    #[test]
    fn replacing_a_config_retains_the_new_profile_on_reopen() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("config.json");
        save(r#"{"projects":["first"]}"#, &path).unwrap();
        save(r#"{"projects":["first","second"]}"#, &path).unwrap();
        let reopened: serde_json::Value = serde_json::from_slice(&fs::read(path).unwrap()).unwrap();
        assert_eq!(reopened["projects"], serde_json::json!(["first", "second"]));
    }

    #[test]
    fn failed_publication_reports_error_and_preserves_existing_target() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("existing-directory");
        fs::create_dir(&path).unwrap();
        fs::write(path.join("keep"), b"user data").unwrap();
        assert!(save("{}", &path).is_err());
        assert_eq!(fs::read(path.join("keep")).unwrap(), b"user data");
    }

    #[test]
    fn a_configuration_set_aside_is_kept_as_it_was_written() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("config.json");
        let kept = root.path().join("backups").join("kept.json");
        fs::write(&path, b"{ \"odd\" : 1 }").unwrap();
        let said = set_aside(&path, &kept).unwrap();
        save("{}", &path).unwrap();
        assert_eq!(said, kept.display().to_string());
        assert_eq!(fs::read(kept).unwrap(), b"{ \"odd\" : 1 }");
    }
}
