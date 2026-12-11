//! The Functions view's commands against a live engine: a function is written
//! from its source, listed back, run, changed and removed, each as the engine's
//! own catalogue revision, and the engine's refusals arrive in its own words.
//!
//! It installs and serves a fresh engram through the product's serve path and
//! is run by CI's RRD process job with `--ignored`.

use super::*;
use crate::rrd::client::functions::{
    RemoveFunctionRequest, RunFunctionRequest, SaveFunctionRequest,
};
use rrd_contract::{FunctionRuntimeKind, FunctionValueShape};
use serde_json::json;

fn save(
    expected_revision: u64,
    id: &str,
    source: &str,
    view_limits: &rrd_contract::FunctionLimits,
) -> SaveFunctionRequest {
    SaveFunctionRequest {
        expected_revision,
        id: id.to_owned(),
        source: source.to_owned(),
        input_shape: FunctionValueShape::CanonicalValueV1,
        output_shape: FunctionValueShape::CanonicalValueV1,
        limits: view_limits.clone(),
    }
}

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn a_function_is_written_run_changed_and_removed_on_a_live_engine() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");

        // A fresh project has no functions, and the engine says what it can run.
        let empty = client.functions().await.expect("the function catalogue");
        assert_eq!(empty.revision, 0);
        assert!(empty.functions.is_empty());
        assert!(empty
            .runtimes
            .iter()
            .any(|runtime| runtime.runtime == FunctionRuntimeKind::JavaScriptEs2020));
        assert!(empty.max_functions > 0);
        let limits = empty.new_function_limits.clone();

        // A function is written from nothing but its name, source and shapes.
        let written = client
            .save_function(save(
                0,
                "double",
                "(input) => ({ doubled: input.n * 2, seen: input.n })",
                &limits,
            ))
            .await
            .expect("the engine accepts the function");
        assert_eq!(written.revision, 1);
        assert_eq!(written.functions.len(), 1);
        let double = &written.functions[0];
        assert_eq!(double.id, "double");
        assert_eq!(double.revision, 1);
        assert_eq!(double.runtime, FunctionRuntimeKind::JavaScriptEs2020);
        assert_eq!(
            double.source.as_deref(),
            Some("(input) => ({ doubled: input.n * 2, seen: input.n })")
        );
        assert!(double.bound_by.is_empty());

        // The engine's own read agrees with what the write answered.
        assert_eq!(client.functions().await.expect("read back"), written);

        // It runs in the engine's sandbox on plain JSON and answers plain JSON.
        let run = client
            .run_function(RunFunctionRequest {
                id: "double".into(),
                input: json!({"n": 21}),
            })
            .await
            .expect("the function runs");
        assert_eq!(run.function_id, "double");
        assert_eq!(run.output, json!({"doubled": 42, "seen": 21}));
        assert_eq!(run.catalogue_revision, 1);
        assert_eq!(run.receipt_sha256.len(), 64);

        // A change from a revision that is no longer current is refused before
        // anything is sent.
        let stale = client
            .save_function(save(0, "double", "(input) => input", &limits))
            .await
            .expect_err("a stale change is refused");
        assert!(
            stale.to_string().contains("is at revision 1, not 0"),
            "{stale}"
        );

        // A changed function is the next revision and follows the first.
        let changed = client
            .save_function(save(
                1,
                "double",
                "(input) => ({ doubled: input.n * 4 })",
                &limits,
            ))
            .await
            .expect("the engine accepts the change");
        assert_eq!(changed.revision, 2);
        assert_eq!(changed.functions[0].revision, 2);
        assert_ne!(
            changed.functions[0].definition_sha256,
            double.definition_sha256
        );
        let rerun = client
            .run_function(RunFunctionRequest {
                id: "double".into(),
                input: json!({"n": 21}),
            })
            .await
            .expect("the changed function runs");
        assert_eq!(rerun.output, json!({"doubled": 84}));
        assert_eq!(rerun.catalogue_revision, 2);

        // A second function, then the first is removed and the second stays.
        let two = client
            .save_function(save(2, "always", "() => true", &limits))
            .await
            .expect("a second function");
        assert_eq!(two.revision, 3);
        assert_eq!(two.functions.len(), 2);
        let after = client
            .remove_function(RemoveFunctionRequest {
                expected_revision: 3,
                id: "double".into(),
            })
            .await
            .expect("the function is removed");
        assert_eq!(after.revision, 4);
        assert_eq!(after.functions.len(), 1);
        assert_eq!(after.functions[0].id, "always");

        // The engine says so when a function is not there, and when one fails.
        let gone = client
            .run_function(RunFunctionRequest {
                id: "double".into(),
                input: json!({"n": 1}),
            })
            .await
            .expect_err("a removed function does not run");
        assert!(
            gone.to_string().to_lowercase().contains("not found"),
            "{gone}"
        );
        let broken = client
            .save_function(save(
                4,
                "broken",
                "(input) => input.missing.deeper",
                &limits,
            ))
            .await
            .expect("source that fails only when run is accepted");
        assert_eq!(broken.revision, 5);
        let failed = client
            .run_function(RunFunctionRequest {
                id: "broken".into(),
                input: json!({}),
            })
            .await
            .expect_err("a function that throws is reported");
        assert!(!failed.to_string().is_empty());
    });
}
