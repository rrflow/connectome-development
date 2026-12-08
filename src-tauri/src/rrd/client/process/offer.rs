//! The golden offer behind Connectome's view registry (`src/rrflow/views.ts`):
//! what one installed instance of the pinned engine serves, read through its
//! public capability and catalogue operations.
//!
//! `src/rrflow/fixtures/engine-offer.json` must equal what this engine
//! returns: every operation in its catalogue, and every capability it declares
//! with its status and stated limitation. Set `CONNECTOME_WRITE_GOLDEN=1` to
//! rewrite it after the engine pin moves, then format it with `pnpm qa`.

use super::*;

const GOLDEN: &str = "../src/rrflow/fixtures/engine-offer.json";

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn the_view_registry_golden_matches_the_engine() {
    let engram = Engram::install_and_serve();
    let golden = tauri::async_runtime::block_on(async {
        let client = RrdClient::connect_local(
            engram.address,
            CanonicalId::new(&engram.instance).expect("instance"),
            ClientConfig::default(),
        )
        .expect("public client");
        let capabilities = client.capabilities().await.expect("capabilities");
        // Connectome warns when a connected engine reports another version
        // than the one it was built against; the pinned engine must not.
        assert_eq!(
            capabilities.implementation_version,
            pinned_contract_version(),
            "the pinned engine reports the version Connectome was built against"
        );
        let catalogue = client.endpoint_catalogue().await.expect("catalogue");
        let mut operations: Vec<String> = catalogue
            .endpoints
            .iter()
            .map(|endpoint| endpoint.operation.as_str().to_owned())
            .collect();
        operations.sort();
        let mut websocket: Vec<String> = catalogue
            .websocket_endpoints
            .iter()
            .map(|endpoint| endpoint.operation.as_str().to_owned())
            .collect();
        websocket.sort();
        let declared: Vec<Value> = capabilities
            .capabilities
            .iter()
            .map(|capability| {
                json!({
                    "name": capability.name.as_str(),
                    "status": capability.status,
                    "limitation": capability.limitation,
                })
            })
            .collect();
        json!({
            "engine": pinned_revision(),
            "operations": operations,
            "websocket_operations": websocket,
            "capabilities": declared,
        })
    });

    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(GOLDEN);
    if std::env::var_os("CONNECTOME_WRITE_GOLDEN").is_some() {
        let mut text = serde_json::to_string_pretty(&golden).expect("golden JSON");
        text.push('\n');
        std::fs::write(&path, text).expect("write the golden offer");
        return;
    }
    let checked_in: Value =
        serde_json::from_slice(&std::fs::read(&path).expect("the golden offer is checked in"))
            .expect("golden JSON");
    assert_eq!(
        checked_in, golden,
        "src/rrflow/fixtures/engine-offer.json differs from what this engine offers"
    );
}

/// The product version Cargo.lock pins for `rrd-contract`, which the renderer
/// shows as the engine it was built against (vite.config.ts `pinnedEngine`).
fn pinned_contract_version() -> String {
    let lock =
        std::fs::read_to_string(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("Cargo.lock"))
            .expect("read Cargo.lock");
    lock.split("[[package]]")
        .find(|block| block.contains("\nname = \"rrd-contract\"\n"))
        .and_then(|block| {
            block
                .lines()
                .find_map(|line| line.strip_prefix("version = \""))
                .map(|rest| rest.trim_end_matches('"').to_owned())
        })
        .expect("Cargo.lock pins rrd-contract")
}
