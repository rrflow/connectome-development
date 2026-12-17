//! Writing a file Connectome keeps, so that a reader finds the old one or the
//! new one and never part of either.

use std::{fs, io::Write, path::Path};

pub fn replace(path: &Path, contents: &[u8]) -> Result<(), String> {
    let folder = path.parent().ok_or("the path has no folder")?;
    let failed = |what: &str, error: std::io::Error| format!("cannot {what}: {error}");
    fs::create_dir_all(folder).map_err(|error| failed("create the folder", error))?;
    let mut staged = tempfile::NamedTempFile::new_in(folder)
        .map_err(|error| failed("make a file beside it", error))?;
    staged
        .write_all(contents)
        .and_then(|()| staged.as_file().sync_all())
        .map_err(|error| failed("write it", error))?;
    staged
        .persist(path)
        .map_err(|error| failed("put it in place", error.error))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_replaced_whole_and_its_folder_made() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("new").join("file");
        replace(&path, b"first, and longer").unwrap();
        replace(&path, b"second").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"second");
        assert_eq!(fs::read_dir(path.parent().unwrap()).unwrap().count(), 1);
    }

    #[test]
    fn what_cannot_be_replaced_is_left_as_it_was() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("a-folder");
        fs::create_dir(&path).unwrap();
        fs::write(path.join("kept"), b"data").unwrap();
        assert!(replace(&path, b"{}").is_err());
        assert_eq!(fs::read(path.join("kept")).unwrap(), b"data");
    }
}
