//! The Access view's calls: who may sign in to this project's engine and what
//! they may do (`access-read`), and changing roles and what a principal holds
//! (`access-preview`, `access-apply`).
//!
//! The engine never returns a credential or a signing-key digest, so nothing
//! here can reach the webview that would let anyone sign in.

use super::*;
use rrd_client::operations::{AccessApply, AccessPreview, AccessRead, SessionPermissionsRead};
use rrd_contract::{
    AccessChangeResult, AccessSnapshot, ChangeAccess, ReadAccess, ReadSessionPermissions,
    SessionPermissions,
};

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
}
