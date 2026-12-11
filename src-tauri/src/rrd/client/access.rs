//! The Access view's read: who may sign in to this project's engine and what
//! they may do, as the engine's `access-read` operation answers it.
//!
//! The engine never returns a credential or a signing-key digest, so nothing
//! here can reach the webview that would let anyone sign in.

use super::*;
use rrd_client::operations::AccessRead;
use rrd_contract::{AccessSnapshot, ReadAccess};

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
}
