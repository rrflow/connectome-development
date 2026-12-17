//! What the system asked Connectome to open: query files, by a double click or
//! the command line, and `connectome://` links. They wait here until a window
//! takes them, each once.

use std::{
    mem,
    path::Path,
    sync::{Mutex, MutexGuard, PoisonError},
};

use serde::Serialize;
use tauri::{AppHandle, Manager, State, Window};
use tauri_plugin_dialog::DialogExt;
use url::Url;

use crate::{query_files, window};

const LINK: &str = "connectome";
const FILE: &str = "file";
/// Tells a window that there is something to take.
const REQUESTED: &str = "open-resource";

#[derive(Default)]
pub struct Requested(Mutex<Vec<Url>>);

impl Requested {
    fn waiting(&self) -> MutexGuard<'_, Vec<Url>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn add(&self, urls: impl IntoIterator<Item = Url>) {
        self.waiting().extend(urls);
    }

    fn take(&self) -> Vec<Url> {
        mem::take(&mut *self.waiting())
    }
}

/// Keeps what is to be opened, and tells the window that was used last.
pub fn request(app: &AppHandle, urls: Vec<Url>) {
    if urls.is_empty() {
        return;
    }
    app.state::<Requested>().add(urls);
    window::tell_last(app, REQUESTED);
}

/// What a command line names: links, and files as seen from the `folder` it
/// was given in. The first argument is the program.
pub fn named_in(arguments: &[String], folder: &Path) -> Vec<Url> {
    arguments
        .iter()
        .skip(1)
        .filter(|argument| !argument.starts_with('-'))
        .filter_map(|argument| match Url::parse(argument) {
            Ok(url) if [LINK, FILE].contains(&url.scheme()) => Some(url),
            // `C:\query.rrflowql` reads as an address too, whose scheme is `c`.
            _ => Url::from_file_path(folder.join(argument)).ok(),
        })
        .collect()
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Opened {
    File {
        name: String,
        path: String,
    },
    /// A file that cannot be opened, and why.
    Refused {
        name: String,
        reason: String,
    },
    Link {
        host: String,
        path: String,
        params: String,
    },
}

impl Opened {
    fn from_url(url: &Url) -> Option<Self> {
        match url.scheme() {
            FILE => Some(Self::from_path(&url.to_file_path().ok()?)),
            LINK => Some(Self::Link {
                host: url.host_str().unwrap_or_default().to_string(),
                path: url.path().trim_matches('/').to_string(),
                params: url.query().unwrap_or_default().to_string(),
            }),
            _ => None,
        }
    }

    fn from_path(path: &Path) -> Self {
        let named = |part: Option<&std::ffi::OsStr>| {
            part.map_or_else(String::new, |name| name.to_string_lossy().into_owned())
        };
        match query_files::open(path) {
            Ok(known) => Self::File {
                name: named(path.file_stem()),
                path: known,
            },
            Err(reason) => Self::Refused {
                name: named(path.file_name()),
                reason,
            },
        }
    }
}

/// Everything that was asked for since the last time.
#[tauri::command]
pub fn take_opened_resources(requested: State<Requested>) -> Vec<Opened> {
    requested
        .take()
        .iter()
        .filter_map(Opened::from_url)
        .collect()
}

/// Asks a person for query files, which open like ones the system named.
#[tauri::command]
pub async fn open_query_file(app: AppHandle, window: Window) {
    let chosen = app
        .dialog()
        .file()
        .set_parent(&window)
        .blocking_pick_files()
        .unwrap_or_default();
    let urls = chosen
        .into_iter()
        .filter_map(|file| file.into_path().ok())
        .filter_map(|path| Url::from_file_path(path).ok())
        .collect();
    request(&app, urls);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn named(arguments: &[&str], folder: &Path) -> Vec<String> {
        let arguments: Vec<String> = arguments.iter().map(|text| text.to_string()).collect();
        named_in(&arguments, folder)
            .iter()
            .map(|url| match url.to_file_path() {
                Ok(path) => path.display().to_string(),
                Err(()) => url.to_string(),
            })
            .collect()
    }

    #[test]
    fn a_command_line_names_links_and_files_from_where_it_was_given() {
        let folder = std::env::temp_dir();
        let whole = folder.join("two words.rrflowql").display().to_string();
        assert_eq!(
            named(
                &[
                    "connectome",
                    "--quiet",
                    "connectome://query/editor?intent=open",
                    "one.rrflowql",
                    &whole,
                ],
                &folder,
            ),
            [
                "connectome://query/editor?intent=open".to_string(),
                folder.join("one.rrflowql").display().to_string(),
                whole.clone(),
            ]
        );
        assert!(named(&["connectome"], &folder).is_empty());
    }

    #[test]
    fn what_is_asked_for_is_taken_once_and_none_replaces_another() {
        let requested = Requested::default();
        let link = |path: &str| Url::parse(&format!("connectome://{path}")).unwrap();
        requested.add([link("one")]);
        requested.add([link("two")]);
        assert_eq!(requested.take(), [link("one"), link("two")]);
        assert!(requested.take().is_empty());
    }

    #[test]
    fn a_file_that_is_gone_is_refused_with_its_name() {
        let gone = std::env::temp_dir().join("no-such.rrflowql");
        let Some(Opened::Refused { name, reason }) =
            Opened::from_url(&Url::from_file_path(gone).unwrap())
        else {
            panic!("a missing file was opened");
        };
        assert_eq!(name, "no-such.rrflowql");
        assert!(reason.contains("no such file"), "{reason}");
    }

    #[test]
    fn a_link_names_a_view_and_what_to_do_there() {
        let url = Url::parse("connectome://query/editor/?intent=open").unwrap();
        assert_eq!(
            Opened::from_url(&url),
            Some(Opened::Link {
                host: "query".into(),
                path: "editor".into(),
                params: "intent=open".into(),
            })
        );
        assert_eq!(
            Opened::from_url(&Url::parse("https://example.com").unwrap()),
            None
        );
    }
}
