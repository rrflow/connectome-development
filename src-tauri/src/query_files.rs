//! Query files on this computer. A window reads, writes and shows only files a
//! person opened; the list of those is kept here and not in the window.

use std::{
    fs,
    io::ErrorKind,
    path::Path,
    sync::{Mutex, PoisonError},
};

use crate::{paths, stored};

/// A larger file is no query; the editor would stop on it.
const LARGEST: u64 = 5 * 1024 * 1024;

/// One change of the list at a time, so none is lost.
static CHANGING: Mutex<()> = Mutex::new(());

/// The files a person opened, one path to a line.
struct AllowedFiles<'a>(&'a Path);

impl AllowedFiles<'_> {
    fn read(&self) -> Result<Vec<String>, String> {
        match fs::read_to_string(self.0) {
            Ok(list) => Ok(list.lines().map(String::from).collect()),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(Vec::new()),
            Err(error) => Err(format!("cannot read the list of opened files: {error}")),
        }
    }

    fn change(&self, change: impl FnOnce(&mut Vec<String>)) -> Result<(), String> {
        let _changing = CHANGING.lock().unwrap_or_else(PoisonError::into_inner);
        let before = self.read()?;
        let mut after = before.clone();
        change(&mut after);
        if after == before {
            return Ok(());
        }
        stored::replace(self.0, after.join("\n").as_bytes())
            .map_err(|error| format!("cannot keep the list of opened files: {error}"))
    }

    fn allow(&self, path: &str) -> Result<(), String> {
        self.change(|list| {
            if !list.iter().any(|allowed| allowed == path) {
                list.push(path.to_string());
            }
        })
    }

    fn require(&self, path: &str) -> Result<(), String> {
        if self.read()?.iter().any(|allowed| allowed == path) {
            Ok(())
        } else {
            Err("Open this file in Connectome first.".to_string())
        }
    }
}

/// Why a file cannot be a query tab, or nothing when it can.
fn refusal(path: &Path) -> Option<String> {
    match fs::metadata(path) {
        Err(error) if error.kind() == ErrorKind::NotFound => {
            Some("There is no such file any more.".to_string())
        }
        Err(error) => Some(error.to_string()),
        Ok(found) if !found.is_file() => Some("It is not a file.".to_string()),
        Ok(found) if found.len() > LARGEST => Some("The file is too large.".to_string()),
        Ok(_) => None,
    }
}

/// Lets a file a person opened be read and written, and gives the path it is
/// known by from here on.
pub fn open(path: &Path) -> Result<String, String> {
    open_in(&AllowedFiles(&paths::allowed_files()), path)
}

fn open_in(allowed: &AllowedFiles, path: &Path) -> Result<String, String> {
    if let Some(reason) = refusal(path) {
        return Err(reason);
    }
    let whole = path.canonicalize().map_err(|error| error.to_string())?;
    let known = whole
        .to_str()
        .ok_or("Its path cannot be written as text.")?
        .to_string();
    allowed.allow(&known)?;
    Ok(known)
}

#[tauri::command]
pub fn read_query_file(path: &str) -> Result<String, String> {
    AllowedFiles(&paths::allowed_files()).require(path)?;
    if let Some(reason) = refusal(Path::new(path)) {
        return Err(reason);
    }
    fs::read_to_string(path).map_err(|error| format!("The file cannot be read: {error}"))
}

/// Writes into the file itself, so a link to it and its permissions stay.
#[tauri::command]
pub fn write_query_file(path: &str, content: &str) -> Result<(), String> {
    AllowedFiles(&paths::allowed_files()).require(path)?;
    fs::write(path, content).map_err(|error| format!("The file cannot be written: {error}"))
}

/// Shows the file where it is kept.
#[tauri::command]
pub async fn open_in_explorer(path: String) -> Result<(), String> {
    AllowedFiles(&paths::allowed_files()).require(&path)?;
    showfile::show_path_in_file_manager(Path::new(&path));
    Ok(())
}

/// Takes back the permission for every file that is not among `paths`.
#[tauri::command]
pub fn prune_allowed_files(paths: Vec<String>) -> Result<(), String> {
    AllowedFiles(&paths::allowed_files()).change(|list| list.retain(|path| paths.contains(path)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_allowed_once_it_was_opened_and_until_it_is_pruned() {
        let root = tempfile::tempdir().unwrap();
        // The folder of the list does not exist before the first file is opened.
        let list = root.path().join("new").join("allowed_files");
        let allowed = AllowedFiles(&list);
        let file = root.path().join("one.rrflowql");
        fs::write(&file, "FROM record:document").unwrap();
        assert!(allowed.require(file.to_str().unwrap()).is_err());

        let known = open_in(&allowed, &file).unwrap();
        assert_eq!(open_in(&allowed, &file).unwrap(), known);
        assert_eq!(allowed.read().unwrap(), std::slice::from_ref(&known));
        allowed.require(&known).unwrap();

        allowed.change(Vec::clear).unwrap();
        assert!(allowed.require(&known).is_err());
    }

    #[test]
    fn what_cannot_be_a_query_is_refused_with_its_reason_and_not_allowed() {
        let root = tempfile::tempdir().unwrap();
        let list = root.path().join("allowed_files");
        let allowed = AllowedFiles(&list);
        let large = root.path().join("large.rrflowql");
        fs::File::create(&large)
            .unwrap()
            .set_len(LARGEST + 1)
            .unwrap();
        for (path, reason) in [
            (root.path().join("missing.rrflowql"), "no such file"),
            (root.path().to_path_buf(), "not a file"),
            (large, "too large"),
        ] {
            let said = open_in(&allowed, &path).unwrap_err();
            assert!(said.contains(reason), "{said}");
        }
        assert!(allowed.read().unwrap().is_empty());
    }

    #[test]
    fn files_opened_at_once_are_all_allowed() {
        let root = tempfile::tempdir().unwrap();
        let list = root.path().join("allowed_files");
        std::thread::scope(|scope| {
            for index in 0..16 {
                let list = &list;
                scope.spawn(move || AllowedFiles(list).allow(&index.to_string()).unwrap());
            }
        });
        assert_eq!(AllowedFiles(&list).read().unwrap().len(), 16);
    }
}
