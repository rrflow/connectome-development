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

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn a_role_is_previewed_stored_and_removed_on_a_live_engine() {
    use rrd_contract::{AccessChange, AccessGrant, AccessRole, ChangeAccess, SecurityAction};

    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        let before = client.access().await.expect("the engine answers access");
        // The instance every grant is made on, copied from the engine's own grants.
        let resource = before
            .principals
            .iter()
            .flat_map(|principal| &principal.grants)
            .chain(before.roles.iter().flat_map(|role| &role.grants))
            .map(|grant| grant.resource_prefix.clone())
            .find(|prefix| prefix.segments.len() == 1)
            .expect("the installed profile grants something on the instance");
        let auditor = AccessRole {
            id: rrd_contract::CanonicalId::new("auditor").expect("role id"),
            inherits: Default::default(),
            grants: vec![AccessGrant {
                action: SecurityAction::SecurityRead,
                resource_prefix: resource,
                data_policy: None,
            }],
        };
        let put = ChangeAccess {
            expected_revision: before.revision,
            changes: vec![AccessChange::PutRole {
                role: auditor.clone(),
            }],
        };

        // A preview shows the next revision and stores nothing.
        let previewed = client
            .preview_access_change(put.clone())
            .await
            .expect("the engine previews the change");
        assert!(!previewed.applied);
        assert_eq!(previewed.access.revision, before.revision + 1);
        assert!(previewed.access.roles.contains(&auditor));
        assert_eq!(client.access().await.expect("read"), before);

        // Applying stores exactly what was previewed.
        let applied = client
            .apply_access_change(put.clone())
            .await
            .expect("the engine stores the change");
        assert!(applied.applied);
        assert_eq!(applied.access, previewed.access);
        assert_eq!(client.access().await.expect("read back"), applied.access);

        // The same change from the old revision is refused, in the engine's words.
        let stale = client
            .apply_access_change(put)
            .await
            .expect_err("a stale revision is refused");
        assert!(
            stale
                .to_string()
                .contains("read it again before changing it"),
            "{stale}"
        );

        // Nobody holds the role, so it can be removed again.
        let removed = client
            .apply_access_change(ChangeAccess {
                expected_revision: applied.access.revision,
                changes: vec![AccessChange::RemoveRole {
                    role_id: auditor.id.clone(),
                }],
            })
            .await
            .expect("an unheld role is removed");
        assert_eq!(removed.access.revision, before.revision + 2);
        assert!(!removed.access.roles.contains(&auditor));
        assert_eq!(removed.access.principals, before.principals);
    });
}

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn a_principal_is_added_signs_in_with_its_issued_key_and_is_removed_on_a_live_engine() {
    use rrd_contract::{
        AccessChange, AccessGrant, AccessPrincipalKind, ChangeAccess, CreateSession,
        NewAccessPrincipal, SecurityAction, SessionLimits,
    };

    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        let before = client.access().await.expect("the engine answers access");
        let resource = before
            .principals
            .iter()
            .flat_map(|principal| &principal.grants)
            .map(|grant| grant.resource_prefix.clone())
            .find(|prefix| prefix.segments.len() == 1)
            .expect("the installed profile grants something on the instance");
        let grace = CanonicalId::new("grace").expect("principal id");
        let on_instance = |action| AccessGrant {
            action,
            resource_prefix: resource.clone(),
            data_policy: None,
        };

        // The engine makes the key and hands it over once.
        let added = client
            .apply_access_change(ChangeAccess {
                expected_revision: before.revision,
                changes: vec![AccessChange::AddPrincipal {
                    principal: NewAccessPrincipal {
                        id: grace.clone(),
                        kind: AccessPrincipalKind::User,
                        role_ids: Default::default(),
                        grants: vec![
                            on_instance(SecurityAction::SessionCreate),
                            on_instance(SecurityAction::SecurityRead),
                        ],
                        expires_at_unix_ms: None,
                    },
                }],
            })
            .await
            .expect("the engine adds the principal");
        assert_eq!(added.issued.len(), 1);
        let key = added.issued[0].credential.clone();
        assert_eq!(key.len(), 64);
        let read_back = client.access().await.expect("read back");
        assert!(!serde_json::to_string(&read_back)
            .expect("serialisable")
            .contains(&key));

        // A plain public client signs in as the new principal with that key.
        let public = RrdClient::connect_local(
            engram.address,
            CanonicalId::new(&engram.instance).expect("instance"),
            ClientConfig::default(),
        )
        .expect("public client");
        let sign_in = |key: String, label: &'static str| {
            let public = &public;
            let grace = grace.clone();
            async move {
                public
                    .create_session(
                        grace,
                        &key,
                        CreateSession {
                            limits: SessionLimits {
                                idle_timeout_ms: 60_000,
                                absolute_timeout_ms: 300_000,
                                max_open_transactions: 1,
                            },
                        },
                        RequestOptions::mutation(
                            &format!("request-{label}"),
                            &format!("operation-{label}"),
                            &format!("key-{label}"),
                        )
                        .expect("options"),
                    )
                    .await
            }
        };
        sign_in(key.clone(), "first")
            .await
            .expect("the issued key signs in");
        assert!(sign_in("0".repeat(64), "guess").await.is_err());

        // A replaced key ends the old one.
        let rekeyed = client
            .apply_access_change(ChangeAccess {
                expected_revision: added.access.revision,
                changes: vec![AccessChange::RotateCredential {
                    principal_id: grace.clone(),
                }],
            })
            .await
            .expect("the engine replaces the key");
        let new_key = rekeyed.issued[0].credential.clone();
        assert_ne!(new_key, key);
        assert!(sign_in(key, "old").await.is_err());
        sign_in(new_key.clone(), "new")
            .await
            .expect("the new key signs in");

        // Removing the principal ends its key.
        let removed = client
            .apply_access_change(ChangeAccess {
                expected_revision: rekeyed.access.revision,
                changes: vec![AccessChange::RemovePrincipal {
                    principal_id: grace.clone(),
                }],
            })
            .await
            .expect("the engine removes the principal");
        assert_eq!(removed.access.principals, before.principals);
        assert!(sign_in(new_key, "removed").await.is_err());
    });
}

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn the_session_reads_what_it_may_do_on_a_live_engine() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let client = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("connection");
        let permissions = client
            .session_permissions()
            .await
            .expect("the engine answers what this session may do");
        let access = client.access().await.expect("access");
        assert!(permissions.enforced);
        assert_eq!(permissions.revision, access.revision);
        // It is this session's own principal, with exactly what access lists for it.
        let principal_id = permissions
            .principal_id
            .clone()
            .expect("a signed-in principal");
        let listed = access
            .principals
            .iter()
            .find(|principal| principal.id == principal_id)
            .expect("the session's principal is in the access the engine lists");
        assert!(
            listed.role_ids.is_empty(),
            "the installed operator holds no roles"
        );
        assert_eq!(permissions.grants, listed.grants);
        // The permissions the Access view needs to read and to change are among them.
        for action in [
            rrd_contract::SecurityAction::SecurityRead,
            rrd_contract::SecurityAction::SecurityAdmin,
        ] {
            assert!(permissions
                .grants
                .iter()
                .any(|grant| grant.action == action));
        }
    });
}

#[test]
#[ignore = "requires RRFLOW_BIN pointing at a built rrflow executable"]
fn a_password_set_natively_signs_a_person_in_by_name_on_a_live_engine() {
    use crate::rrd::client::access::SetPasswordRequest;
    use crate::rrd::client::RrdPasswordSignIn;
    use rrd_contract::{
        AccessChange, AccessGrant, AccessPrincipalKind, ChangeAccess, NewAccessPrincipal,
        SecurityAction,
    };

    const PASSWORD: &str = "a long enough passphrase";
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        let operator = NativeRrdClient::connect(engram.connect_request())
            .await
            .expect("the operator connects with its credential file");
        let before = operator.access().await.expect("access");
        let resource = before
            .principals
            .iter()
            .flat_map(|principal| &principal.grants)
            .map(|grant| grant.resource_prefix.clone())
            .find(|prefix| prefix.segments.len() == 1)
            .expect("the installed profile grants something on the instance");
        let on_instance = |action| AccessGrant {
            action,
            resource_prefix: resource.clone(),
            data_policy: None,
        };
        let added = operator
            .apply_access_change(ChangeAccess {
                expected_revision: before.revision,
                changes: vec![AccessChange::AddPrincipal {
                    principal: NewAccessPrincipal {
                        id: CanonicalId::new("grace").expect("principal id"),
                        kind: AccessPrincipalKind::User,
                        role_ids: Default::default(),
                        grants: vec![
                            on_instance(SecurityAction::SessionCreate),
                            on_instance(SecurityAction::SecurityRead),
                        ],
                        expires_at_unix_ms: None,
                    },
                }],
            })
            .await
            .expect("the engine adds the principal");
        let password = |apply| SetPasswordRequest {
            expected_revision: added.access.revision,
            principal_id: "grace".into(),
            password: PASSWORD.into(),
            apply,
        };

        // A preview stores nothing; the apply stores a verifier, never the password.
        let previewed = operator
            .set_password(password(false))
            .await
            .expect("the engine previews the password");
        assert!(!previewed.applied);
        assert_eq!(
            operator.access().await.expect("read").revision,
            added.access.revision
        );
        let set = operator
            .set_password(password(true))
            .await
            .expect("the engine stores the verifier");
        let grace = |access: &rrd_contract::AccessSnapshot| {
            access
                .principals
                .iter()
                .find(|principal| principal.id.as_str() == "grace")
                .expect("grace is listed")
                .has_password
        };
        assert!(grace(&set.access));
        let stored = operator.access().await.expect("read back");
        assert!(grace(&stored));
        assert!(!serde_json::to_string(&stored)
            .expect("serialisable")
            .contains(PASSWORD));

        // The same native connect a person's sign-in form uses, by name and password.
        let sign_in = |password: &str| RrdConnectRequest {
            password_sign_in: Some(RrdPasswordSignIn {
                principal: "grace".into(),
                password: password.into(),
            }),
            ..engram.connect_request()
        };
        assert!(NativeRrdClient::connect(sign_in("not the passphrase!"))
            .await
            .is_err());
        let person = NativeRrdClient::connect(sign_in(PASSWORD))
            .await
            .expect("the name and password open a session");
        let own = person
            .session_permissions()
            .await
            .expect("the session reads what it may do");
        assert_eq!(
            own.principal_id.as_ref().map(|id| id.as_str()),
            Some("grace")
        );
        assert_eq!(own.grants.len(), 2);
        assert!(grace(
            &person.access().await.expect("grace may read access")
        ));
    });
}
