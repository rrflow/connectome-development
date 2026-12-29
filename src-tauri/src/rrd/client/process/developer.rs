//! The Developer area against a real engine: a feature that is off refuses
//! what it gates, turning it on is seen by the next call, and the engine then
//! reads the project's Git branches from the project's own folder.

use super::*;
use crate::rrd::client::developer::RrdDeveloperFeatureRequest;

const MAIN: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const SIDE: &str = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

/// A repository made by hand. Names and commit ids are all the engine reads.
fn make_repository(project: &std::path::Path) {
    for (path, text) in [
        (".git/HEAD", "ref: refs/heads/main\n".to_owned()),
        (".git/refs/heads/main", format!("{MAIN}\n")),
        (".git/refs/heads/side", format!("{SIDE}\n")),
        (".git/refs/remotes/origin/main", format!("{MAIN}\n")),
        (".git/refs/remotes/origin/side", format!("{MAIN}\n")),
        (
            ".git/config",
            "[branch \"main\"]\n\tremote = origin\n\tmerge = refs/heads/main\n[branch \"side\"]\n\tremote = origin\n\tmerge = refs/heads/side\n"
                .to_owned(),
        ),
    ] {
        let path = project.join(path);
        std::fs::create_dir_all(path.parent().expect("a parent")).expect("a folder");
        std::fs::write(path, text).expect("a repository file");
    }
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_feature_refuses_while_off_and_reads_the_projects_branches_once_on() {
    let engram = Engram::install_and_serve();
    make_repository(&PathBuf::from(&engram.served.view.project));
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");

        let before = client.developer_features().await.expect("the features");
        let feature = before.features[0].clone();
        assert!(
            !feature.enabled && feature.revision == 0,
            "off at its baseline"
        );

        let refused = client
            .project_branches()
            .await
            .expect_err("a feature that is off refuses");
        assert!(
            format!("{refused:?}").contains("is off"),
            "the refusal says why: {refused:?}"
        );

        let on = client
            .set_developer_feature(RrdDeveloperFeatureRequest {
                feature: feature.feature,
                enabled: true,
                expected_revision: feature.revision,
            })
            .await
            .expect("turned on");
        assert!(on.changed && on.feature.enabled);
        assert!(on.feature.changed_by.is_some(), "the engine records who");

        let branches = client.project_branches().await.expect("the branches");
        assert!(branches.repository);
        let head = branches.head.expect("a checkout");
        assert_eq!(head.branch.as_deref(), Some("main"));
        assert_eq!(head.commit.as_deref(), Some(MAIN));
        let local: Vec<_> = branches
            .branches
            .iter()
            .map(|branch| {
                (
                    branch.name.as_str(),
                    branch.current,
                    branch.upstream.as_deref(),
                    branch.at_upstream,
                )
            })
            .collect();
        assert_eq!(
            local,
            vec![
                ("main", true, Some("origin/main"), Some(true)),
                ("side", false, Some("origin/side"), Some(false)),
            ]
        );
        assert_eq!(branches.remote_branches.len(), 2);

        let after = client.developer_features().await.expect("the features");
        assert_eq!(after.features[0].uses_since_start, 1);
        assert_eq!(after.features[0].refused_since_start, 1);
        assert_eq!(after.features[0], {
            let mut expected = on.feature.clone();
            expected.uses_since_start = 1;
            expected.refused_since_start = 1;
            expected.last_used_at_unix_ms = after.features[0].last_used_at_unix_ms;
            expected
        });
    });
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn the_engine_counts_the_requests_this_window_sent() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        let answered = |snapshot: &rrd_contract::MetricSnapshot, name: &str| {
            snapshot
                .operations
                .iter()
                .find(|operation| operation.operation == name)
                .map_or(0, |operation| operation.succeeded + operation.refused)
        };

        let before = client.metrics().await.expect("the measurements");
        for _ in 0..3 {
            client.developer_features().await.expect("the features");
        }
        let after = client.metrics().await.expect("the measurements");

        assert_eq!(
            answered(&after, "developer-feature-list"),
            answered(&before, "developer-feature-list") + 3,
            "the engine counted each request"
        );
        assert!(after.measured_since_unix_ms <= after.observed_at_unix_ms);
        assert!(
            after.process.resident_bytes.is_some_and(|bytes| bytes > 0),
            "this platform reports the engine's memory"
        );
        assert_eq!(after.writer_slot.waiting, 0);
    });
}
