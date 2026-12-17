//! What the engine says about itself on its own output: the address and
//! instance it announces.
//!
//! The behaviour comes from the native-client branch (pull request 10), whose
//! tests are carried here. `main` had accepted any address that began with
//! `http://127.0.0.1:`.

use super::*;

/// The loopback origin and instance a served engine announced.
///
/// The engine lists every project it serves. Connectome starts it for one, so
/// the announcement must list exactly one; an engine that announces several
/// was not started by this code.
///
/// The address must be a canonical origin on `127.0.0.1` with a real port: no
/// path, query, fragment or user part, so nothing announced can point the
/// client at another host while looking local.
pub(super) fn announced_identity(announced: &Value) -> Result<(String, String), RrdError> {
    if announced["status"] != "listening" {
        return Err("the engine's announcement does not report listening".into());
    }
    let endpoint = announced["url"]
        .as_str()
        .ok_or("the engine's announcement does not name its HTTP address")?;
    let origin = rrd_origin(endpoint)?;
    if origin.scheme() != "http"
        || origin.host_str() != Some("127.0.0.1")
        || origin.port_or_known_default() == Some(0)
    {
        return Err(
            "the engine's announcement must name a loopback HTTP origin on 127.0.0.1".into(),
        );
    }
    let projects = announced["projects"]
        .as_array()
        .ok_or("the engine's announcement does not list the projects it serves")?;
    let [project] = projects.as_slice() else {
        return Err(format!(
            "the engine's announcement lists {} projects, and Connectome started it for one",
            projects.len()
        )
        .into());
    };
    let instance = project["instance_id"]
        .as_str()
        .ok_or("the engine's announcement does not name its instance")?;
    rrd_contract::CanonicalId::new(instance)
        .map_err(|error| format!("the engine's announcement has an invalid instance: {error}"))?;
    Ok((origin.origin().ascii_serialization(), instance.to_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn announcement_requires_a_canonical_loopback_origin_and_instance() {
        let announcement = |url: &str| json!({ "status": "listening", "url": url, "projects": [{ "instance_id": "test-instance" }] });
        let (origin, instance) =
            announced_identity(&announcement("http://127.0.0.1:9477/")).unwrap();
        assert_eq!(origin, "http://127.0.0.1:9477");
        assert_eq!(instance, "test-instance");
        for invalid in [
            "http://127.0.0.1:0",
            "http://127.0.0.1:9477/path",
            "http://127.0.0.1:9477?token=x",
            "http://127.0.0.1:9477#fragment",
            "http://127.0.0.1:9477@evil.example",
            "https://127.0.0.1:9477",
            "http://localhost:9477",
        ] {
            assert!(
                announced_identity(&announcement(invalid)).is_err(),
                "invalid origin: {invalid}"
            );
        }
        assert!(announced_identity(
            &json!({ "status": "listening", "url": "http://127.0.0.1:9477", "projects": [{ "instance_id": "" }] })
        )
        .is_err());
        assert!(announced_identity(&json!({
            "status": "ready",
            "url": "http://127.0.0.1:9477",
            "projects": [{ "instance_id": "test-instance" }]
        }))
        .is_err());
        // The engine's earlier announcement, and one for more than one project.
        assert!(announced_identity(&json!({
            "status": "listening",
            "url": "http://127.0.0.1:9477",
            "instance_id": "test-instance"
        }))
        .is_err());
        let several = announced_identity(&json!({
            "status": "listening",
            "url": "http://127.0.0.1:9477",
            "projects": [{ "instance_id": "one" }, { "instance_id": "two" }]
        }))
        .unwrap_err();
        assert!(
            several.to_string().contains("lists 2 projects"),
            "{several}"
        );
    }

    /// A process that prints one line that is not an announcement and waits.
    fn waiting_child() -> Child {
        #[cfg(windows)]
        let mut command = {
            use std::os::windows::process::CommandExt;
            let mut command = Command::new("powershell.exe");
            command
                .args([
                    "-NoLogo",
                    "-NoProfile",
                    "-NonInteractive",
                    "-Command",
                    "[Console]::Out.WriteLine('invalid announcement'); [Console]::Out.Flush(); Start-Sleep -Seconds 60",
                ])
                .creation_flags(0x08000000);
            command
        };
        #[cfg(not(windows))]
        let mut command = {
            let mut command = Command::new("sh");
            command.args(["-c", "printf 'invalid announcement\n'; exec sleep 60"]);
            command
        };
        command
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .expect("start a waiting process")
    }

    fn is_running(process: u32) -> bool {
        #[cfg(windows)]
        let output = Command::new("tasklist")
            .args(["/FI", &format!("PID eq {process}"), "/NH", "/FO", "CSV"])
            .output()
            .expect("list processes");
        #[cfg(not(windows))]
        let output = Command::new("sh")
            .args([
                "-c",
                &format!("kill -0 {process} 2>/dev/null && echo {process}"),
            ])
            .output()
            .expect("probe the process");
        String::from_utf8_lossy(&output.stdout).contains(&process.to_string())
    }

    #[test]
    fn a_refused_announcement_reaps_the_started_process() {
        let mut server = OwnedProcess(waiting_child());
        let process = server.id();
        let error = announcement(&mut server).unwrap_err();
        assert!(
            error.to_string().contains("announcement is not JSON"),
            "{error}"
        );
        assert!(is_running(process), "the process waits until it is dropped");
        // Every error path out of the serve sequence drops the owned process.
        drop(server);
        assert!(!is_running(process), "a dropped engine is reaped");
    }
}
