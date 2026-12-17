//! Running one `rrflow` command and reading what it answers.

use super::*;
use std::ffi::OsStr;
use std::process::Output;

/// An engine command that opens no console window on Windows.
pub(super) fn engine_command(executable: &Path) -> Command {
    let command = Command::new(executable);
    // A test's projects and namespaces never enter this user's own registry.
    #[cfg(test)]
    let command = {
        let mut command = command;
        command.env(
            "RRFLOW_INSTANCE_REGISTRY",
            std::env::temp_dir().join(format!("connectome-registry-{}", std::process::id())),
        );
        command
    };
    #[cfg(windows)]
    let command = {
        let mut command = command;
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
        command
    };
    command
}

fn finish(executable: &Path, arguments: &[&OsStr]) -> Result<Output, RrdError> {
    engine_command(executable)
        .args(arguments)
        .stdin(Stdio::null())
        .output()
        .map_err(|error| format!("cannot run {}: {error}", executable.display()).into())
}

/// Runs one command a person asked for. A refusal is the engine's own words.
pub(super) fn answer(executable: &Path, arguments: &[&OsStr]) -> Result<Vec<u8>, RrdError> {
    let output = finish(executable, arguments)?;
    if output.status.success() {
        Ok(output.stdout)
    } else {
        Err(diagnostic(&output.stderr).into())
    }
}

/// Runs one step of a longer sequence. A refusal also says which step it was.
pub(super) fn run(executable: &Path, arguments: &[&OsStr]) -> Result<Vec<u8>, RrdError> {
    let output = finish(executable, arguments)?;
    if !output.status.success() {
        let detail = diagnostic(&output.stderr);
        return Err(format!(
            "rrflow {} failed ({}): {detail}",
            arguments
                .iter()
                .take(2)
                .map(|argument| argument.to_string_lossy())
                .collect::<Vec<_>>()
                .join(" "),
            output.status
        )
        .into());
    }
    Ok(output.stdout)
}

/// Everything a failed engine command wrote to its error output. The engine's
/// last line names the failure and the lines before it often say why, so none
/// is dropped.
pub(super) fn diagnostic(stderr: &[u8]) -> String {
    let text = String::from_utf8_lossy(stderr);
    let text = text.trim();
    if text.is_empty() {
        "no error output".to_owned()
    } else {
        text.to_owned()
    }
}

/// Runs one engine command away from the window's thread.
pub(super) async fn ask<T: Send + 'static>(
    executable: String,
    work: impl FnOnce(&Path) -> Result<T, RrdError> + Send + 'static,
) -> Result<T, RrdError> {
    tauri::async_runtime::spawn_blocking(move || work(&resolve_engine(&executable)?.path))
        .await
        .map_err(|error| RrdError::from(format!("the engine command did not finish: {error}")))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn command_failures_keep_the_native_diagnostic_in_full() {
        #[cfg(windows)]
        let (executable, arguments) = (
            Path::new("powershell.exe"),
            vec![
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "[Console]::Error.WriteLine('authentication diagnostic'); [Console]::Error.WriteLine('error: RRD API 401 Unauthorized: operator credential rejected'); exit 23",
            ],
        );
        #[cfg(not(windows))]
        let (executable, arguments) = (
            Path::new("sh"),
            vec![
                "-c",
                "printf 'authentication diagnostic\\nerror: RRD API 401 Unauthorized: operator credential rejected\\n' >&2; exit 23",
            ],
        );
        let arguments: Vec<&std::ffi::OsStr> = arguments.iter().map(std::ffi::OsStr::new).collect();
        let error = run(executable, &arguments).unwrap_err();
        let message = error.to_string();
        assert!(message.contains("authentication diagnostic"), "{message}");
        assert!(
            message.contains("RRD API 401 Unauthorized: operator credential rejected"),
            "{message}"
        );
    }

    #[test]
    fn a_failure_that_wrote_nothing_says_so() {
        assert_eq!(diagnostic(b""), "no error output");
        assert_eq!(diagnostic(b"  \n"), "no error output");
        assert_eq!(diagnostic(b"one\ntwo\n"), "one\ntwo");
    }
}
