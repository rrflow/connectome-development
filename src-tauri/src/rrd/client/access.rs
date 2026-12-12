//! The Access view's calls: who may sign in to this project's engine and what
//! they may do (`access-read`), and changing roles and what a principal holds
//! (`access-preview`, `access-apply`).
//!
//! The engine never returns a credential or a signing-key digest, so nothing
//! here can reach the webview that would let anyone sign in.

use super::*;
use rrd_client::operations::{AccessApply, AccessPreview, AccessRead, SessionPermissionsRead};
use rrd_contract::{
    AccessChange, AccessChangeResult, AccessSnapshot, ChangeAccess, PasswordVerifier, ReadAccess,
    ReadSessionPermissions, SessionPermissions, MIN_PASSWORD_ITERATIONS,
};
use serde::Deserialize;

/// A password to give a principal. It is turned into a verifier here, in the
/// native process, and only the verifier is sent to the engine.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SetPasswordRequest {
    pub expected_revision: u64,
    pub principal_id: String,
    pub password: String,
    /// False asks the engine only what the change would leave.
    pub apply: bool,
}

impl NativeRrdClient {
    /// Principals, roles, sign-in bindings and token issuers at the engine's
    /// current policy revision.
    pub(crate) async fn access(&self) -> Result<AccessSnapshot, RrdError> {
        self.send(false, |session, options| async move {
            self.client
                .call_operation::<AccessRead>(&session, ReadAccess {}, options)
                .await
        })
        .await
    }

    /// What this session's principal may do: its own grants and its roles'.
    pub(crate) async fn session_permissions(&self) -> Result<SessionPermissions, RrdError> {
        self.send(false, |session, options| async move {
            self.client
                .call_operation::<SessionPermissionsRead>(
                    &session,
                    ReadSessionPermissions {},
                    options,
                )
                .await
        })
        .await
    }

    /// What a set of changes would leave. The engine stores nothing.
    pub(crate) async fn preview_access_change(
        &self,
        request: ChangeAccess,
    ) -> Result<AccessChangeResult, RrdError> {
        self.send(false, |session, options| async move {
            self.client
                .call_operation::<AccessPreview>(&session, request, options)
                .await
        })
        .await
    }

    /// Stores the changes as the access's next revision: all of them or none.
    pub(crate) async fn apply_access_change(
        &self,
        request: ChangeAccess,
    ) -> Result<AccessChangeResult, RrdError> {
        self.send(true, |session, options| async move {
            self.client
                .call_operation::<AccessApply>(&session, request, options)
                .await
        })
        .await
    }

    /// Sets a principal's password: derives its verifier with a fresh random
    /// salt and asks the engine to preview or store it. The engine never
    /// receives the password.
    pub(crate) async fn set_password(
        &self,
        request: SetPasswordRequest,
    ) -> Result<AccessChangeResult, RrdError> {
        let principal_id = canonical(&request.principal_id, "principal")?;
        let mut salt = [0_u8; 32];
        salt[..16].copy_from_slice(uuid::Uuid::new_v4().as_bytes());
        salt[16..].copy_from_slice(uuid::Uuid::new_v4().as_bytes());
        let verifier = PasswordVerifier::derive(&request.password, &salt, MIN_PASSWORD_ITERATIONS)
            .map_err(|error| RrdError::from(error.to_string()))?;
        let change = ChangeAccess {
            expected_revision: request.expected_revision,
            changes: vec![AccessChange::SetPassword {
                principal_id,
                verifier,
            }],
        };
        if request.apply {
            self.apply_access_change(change).await
        } else {
            self.preview_access_change(change).await
        }
    }
}
