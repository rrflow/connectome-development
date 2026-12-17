//! Connectome's windows.

use std::sync::{
    atomic::{AtomicU64, Ordering},
    Mutex, PoisonError,
};

use tauri::{AppHandle, Emitter, Manager, WebviewWindow, WebviewWindowBuilder, WindowEvent};

/// Every window's label starts with this. `capabilities/connectome.json`
/// grants its permissions to `connectome-*`; a window outside that pattern has
/// none, and cannot draw its first screen.
const LABEL: &str = "connectome-";

const SIZE: (f64, f64) = (1435.0, 775.0);
const SMALLEST: (f64, f64) = (825.0, 675.0);

/// The label of the window that was used last.
#[derive(Default)]
pub struct LastUsed(Mutex<Option<String>>);

impl LastUsed {
    fn set(&self, label: &str) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(label.to_string());
    }

    fn get(&self) -> Option<String> {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

/// A label no other window of this process has or had.
fn next_label() -> String {
    static MADE: AtomicU64 = AtomicU64::new(1);
    format!("{LABEL}{}", MADE.fetch_add(1, Ordering::Relaxed))
}

pub fn open(app: &AppHandle) -> tauri::Result<()> {
    let label = next_label();
    let builder = WebviewWindowBuilder::new(app, &label, Default::default())
        .title("Connectome · RRFlow")
        .inner_size(SIZE.0, SIZE.1)
        .min_inner_size(SMALLEST.0, SMALLEST.1)
        .center();
    // The window draws its own title bar; macOS keeps its buttons over it.
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true);
    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(false);

    let window = builder.build()?;
    let app = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Focused(true) = event {
            app.state::<LastUsed>().set(&label);
        }
    });
    Ok(())
}

/// The window that was used last, or any while none has been.
fn last_used(app: &AppHandle) -> Option<WebviewWindow> {
    app.state::<LastUsed>()
        .get()
        .and_then(|label| app.get_webview_window(&label))
        .or_else(|| app.webview_windows().into_values().next())
}

/// Tells the window that was used last that something happened.
pub fn tell_last(app: &AppHandle, event: &str) {
    if let Some(window) = last_used(app) {
        if let Err(error) = app.emit_to(window.label(), event, ()) {
            log::error!("cannot tell {} of {event}: {error}", window.label());
        }
    }
}

/// Puts the window that was used last in front, also when it was minimized.
pub fn show_last(app: &AppHandle) {
    let Some(window) = last_used(app) else { return };
    if let Err(error) = window.unminimize().and_then(|()| window.set_focus()) {
        log::error!("cannot show {}: {error}", window.label());
    }
}

#[tauri::command]
pub async fn new_window(app: AppHandle) -> Result<(), String> {
    open(&app).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn toggle_devtools(window: WebviewWindow) {
    if window.is_devtools_open() {
        window.close_devtools();
    } else {
        window.open_devtools();
    }
}

#[cfg(test)]
mod tests {
    use super::next_label;

    /// Tauri matches a capability's windows with regard to case; a label that
    /// does not match leaves the window without permissions, and blank.
    #[test]
    fn application_windows_match_the_capability_window_pattern() {
        let capability: serde_json::Value =
            serde_json::from_str(include_str!("../capabilities/connectome.json"))
                .expect("capability is JSON");
        let label = next_label();
        let granted = capability["windows"]
            .as_array()
            .expect("capability names its windows")
            .iter()
            .filter_map(|pattern| pattern.as_str())
            .any(|pattern| match pattern.strip_suffix('*') {
                Some(start) => label.starts_with(start),
                None => label == pattern,
            });
        assert!(granted, "no capability is for {label}");
    }

    #[test]
    fn windows_opened_at_once_have_labels_of_their_own() {
        let labels: std::collections::HashSet<String> = (0..100).map(|_| next_label()).collect();
        assert_eq!(labels.len(), 100);
    }
}
