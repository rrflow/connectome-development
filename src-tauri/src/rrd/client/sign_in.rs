//! What a window signs in with: the key the installation wrote, or a name
//! and the password a person typed.

use super::*;

/// A principal's name and password. It is never logged or written to disk; it
/// is kept in this process only to reopen the session while the window lives.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RrdPasswordSignIn {
    pub principal: String,
    pub password: String,
}

/// An installed key, or a password a person typed.
#[derive(Debug)]
pub(super) enum SignIn {
    Key(Secret),
    Password(Secret),
}

impl SignIn {
    /// The typed name and password when there is one, else the credential file.
    pub(super) fn of(
        typed: Option<RrdPasswordSignIn>,
        credential_path: &str,
    ) -> Result<(CanonicalId, Self), String> {
        match typed {
            Some(typed) if typed.password.is_empty() => {
                Err("type the password to sign in".to_owned())
            }
            Some(typed) => Ok((
                canonical(&typed.principal, "principal name")?,
                Self::Password(Secret(typed.password)),
            )),
            None => {
                let (principal, key) = read_credential(credential_path)?;
                Ok((principal, Self::Key(key)))
            }
        }
    }

    /// Opens a session for `principal` with this key or password.
    pub(super) async fn open(
        &self,
        client: &RrdClient,
        principal: &CanonicalId,
        request: CreateSession,
        options: RequestOptions,
    ) -> rrd_client::Result<Session> {
        match self {
            Self::Key(key) => {
                client
                    .create_session(principal.clone(), &key.0, request, options)
                    .await
            }
            Self::Password(password) => {
                client
                    .create_session_with_password(principal.clone(), &password.0, request, options)
                    .await
            }
        }
    }
}
