//! Where Connectome keeps what it saves on this computer.

use std::path::PathBuf;

/// The folder everything is kept in.
///
/// Test builds never resolve a person's own folder: each test process has one
/// to itself. A test build is not a preview build, so without this the
/// real-engine tests would write into the developer's own `RRFlow/Connectome`.
#[cfg(test)]
pub fn data_directory() -> PathBuf {
    std::env::temp_dir().join(format!("connectome-test-data-{}", std::process::id()))
}

/// The folder everything is kept in. A preview build has one of its own.
#[cfg(not(test))]
pub fn data_directory() -> PathBuf {
    let name = if env!("VITE_CONNECTOME_PREVIEW") == "true" {
        "ConnectomePreview"
    } else {
        "Connectome"
    };
    dirs::config_dir()
        .expect("the system names a folder for settings")
        .join("RRFlow")
        .join(name)
}

pub fn config() -> PathBuf {
    data_directory().join("config.json")
}

fn backup(name: String) -> PathBuf {
    data_directory().join("backups").join(name)
}

/// The copy of the configuration a Connectome of this configuration version can read.
pub fn config_backup(version: u32) -> PathBuf {
    backup(format!("config-version-{version}.json"))
}

/// A new path for a configuration that could not be read in full.
pub fn unread_config() -> PathBuf {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |since| since.as_millis());
    backup(format!("config-unread-{now}.json"))
}

/// The list of query files a person opened.
pub fn allowed_files() -> PathBuf {
    data_directory().join("allowed_files")
}

pub fn logs() -> PathBuf {
    data_directory().join("logs")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_builds_never_resolve_a_user_data_directory() {
        let data = data_directory();
        assert!(data.starts_with(std::env::temp_dir()));
        let own = dirs::config_dir()
            .expect("the system names a folder for settings")
            .join("RRFlow");
        assert!(!data.starts_with(own), "{} is a person's", data.display());
        assert!(config().starts_with(&data));
    }
}
