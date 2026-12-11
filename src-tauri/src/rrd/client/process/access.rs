//! The Access view's read against a live engine: a freshly installed project
//! lists the principal Connectome itself signed in as, with its grants, and
//! nothing that could be used to sign in.
//!
//! It installs and serves a fresh engram through the product's serve path and
//! is run by CI's RRD process job with `--ignored`.

use super::*;

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn access_is_read_from_a_live_engine_without_a_credential() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");

        let access = client.access().await.expect("the engine answers access");
        assert!(access.enforced, "an installed engine enforces access");
        assert!(access.revision >= 1);
        assert!(!access.principals.is_empty());

        // Every principal can be told apart and says what it may do.
        for principal in &access.principals {
            assert!(principal.credential_revision >= 1);
            assert!(principal.not_before_unix_ms < principal.expires_at_unix_ms);
            assert!(!principal.grants.is_empty() || !principal.role_ids.is_empty());
        }
        // Whoever this session is, some principal is allowed to read access.
        let may_read = |grants: &[rrd_contract::AccessGrant]| {
            grants
                .iter()
                .any(|grant| grant.action == rrd_contract::SecurityAction::SecurityRead)
        };
        assert!(
            access
                .principals
                .iter()
                .any(|principal| may_read(&principal.grants))
                || access.roles.iter().any(|role| may_read(&role.grants)),
            "the installed profile grants the read this test just used"
        );

        // Nothing on the wire is a credential or a key digest.
        let wire = serde_json::to_string(&access).expect("serialisable");
        assert!(!wire.contains("credential_sha256"));
        assert!(!wire.contains("signing_key_sha256"));

        // The same read again answers the same snapshot.
        assert_eq!(client.access().await.expect("read back"), access);
    });
}
