use reqwest::{redirect::Policy, Client};
use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;
use tauri::{ipc::Channel, State};

mod client;
mod cluster;
pub mod engine;
pub mod engram;
mod error;
pub mod ssh_forward;
mod transport;
mod view;

use client::{
    NativeRrdClient, RrdAuditExportRequest, RrdAuditRequest, RrdBackupCreateRequest,
    RrdBackupRestoreRequest, RrdBackupsRequest, RrdChangeCommitRequest, RrdChangePreviewRequest,
    RrdChangesFollowRequest, RrdChangesRequest, RrdConnectRequest, RrdKnowledgeTreesRequest,
    RrdLaunchObserveFlightRequest, RrdLiveOpenRequest, RrdQuantizationApplyRequest,
    RrdQuantizationProposeRequest, RrdQuantizationsRequest, RrdQueryExportRequest,
    RrdQueryIndexEnsureRequest, RrdQueryProgramRequest, RrdQueryRequest,
    RrdReadPromptFlightRequest, RrdReplaceKnowledgeTreesRequest, RrdVectorCompareRequest,
    RrdVectorMapRequest, RrdVectorPointsRequest, RrdVectorSearchRequest,
};
use error::RrdError;
use transport::public_rrd_url;
use view::effect::{
    AuditExportView, BackupCreatedView, BackupsView, ChangePreviewView, CommitReceiptView,
    QueryExportView, RestoreView, SavedArtifactView,
};
use view::engram::EngramView;
use view::history::{AuditView, ChangesFollowView, ChangesView};
use view::live::{LiveEventView, LiveView};
use view::quantization::{
    QuantizationAppliedView, QuantizationProposalView, QuantizationsView, VectorCompareView,
};
use view::{
    ConnectionView, DatabaseView, PhysicalStorageView, PromptFlightDetailView,
    PromptFlightLaunchView, QueryView, ServiceView, StorageView, VectorCollectionsView,
    VectorMapProgressView, VectorMapView, VectorPointsView, VectorSearchView,
    WorkbenchSnapshotView,
};

const MAX_RRD_RESPONSE_BYTES: u64 = 1024 * 1024;
const NOT_CONNECTED: &str = "Connectome is not connected to RRD";

/// Profile-scoped native clients, one for every connected profile. A read
/// clones exactly its requested client before releasing the registry lock;
/// there is no global active client.
#[derive(Default)]
pub struct RrdClientState(tokio::sync::Mutex<BTreeMap<String, Arc<NativeRrdClient>>>);

impl RrdClientState {
    async fn client(&self, profile: &str) -> Result<Arc<NativeRrdClient>, RrdError> {
        self.0
            .lock()
            .await
            .get(profile)
            .cloned()
            .ok_or_else(|| NOT_CONNECTED.into())
    }

    async fn connect(
        &self,
        profile: String,
        request: RrdConnectRequest,
    ) -> Result<ConnectionView, RrdError> {
        if profile.is_empty()
            || profile.len() > 128
            || !profile
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        {
            return Err("invalid project connection handle".into());
        }
        let mut guard = self.0.lock().await;
        if guard.contains_key(&profile) {
            return Err("this project profile is already connected; disconnect it first".into());
        }
        let client = NativeRrdClient::connect(request).await?;
        let connection = client.connection();
        guard.insert(profile, Arc::new(client));
        Ok(connection)
    }

    /// Closes one profile's session and returns the endpoint it served, so an
    /// SSH forward owned for that endpoint can be stopped with it.
    async fn disconnect(&self, profile: &str) -> Result<Option<String>, RrdError> {
        let client = self.0.lock().await.remove(profile);
        match client {
            Some(client) => {
                let endpoint = client.connection().endpoint;
                client.close().await?;
                Ok(Some(endpoint))
            }
            None => Ok(None),
        }
    }
}

#[tauri::command]
pub async fn rrd_connect(
    profile: String,
    mut request: RrdConnectRequest,
    state: State<'_, RrdClientState>,
    engrams: State<'_, engram::EngramState>,
) -> Result<ConnectionView, RrdError> {
    if request.served_as.is_none() {
        request.served_as = engrams.served_as(&request.endpoint, &request.instance);
    }
    state.connect(profile, request).await
}

/// The live native session, if any, so a lens can resume it after navigation.
#[tauri::command]
pub async fn rrd_session(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<Option<ConnectionView>, RrdError> {
    Ok(state
        .0
        .lock()
        .await
        .get(&profile)
        .map(|client| client.connection()))
}

#[tauri::command]
pub async fn rrd_capabilities(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<ServiceView, RrdError> {
    Ok(view::service(
        &state.client(&profile).await?.capabilities().await?,
    ))
}

#[tauri::command]
pub async fn rrd_workbench_snapshot(
    profile: String,
    after_cursor: u64,
    state: State<'_, RrdClientState>,
) -> Result<WorkbenchSnapshotView, RrdError> {
    state
        .client(&profile)
        .await?
        .workbench_snapshot(after_cursor)
        .await
}

#[tauri::command]
pub async fn rrd_launch_observe_flight(
    profile: String,
    request: RrdLaunchObserveFlightRequest,
    state: State<'_, RrdClientState>,
) -> Result<PromptFlightLaunchView, RrdError> {
    state
        .client(&profile)
        .await?
        .launch_observe_flight(request)
        .await
}

#[tauri::command]
pub async fn rrd_read_prompt_flight(
    profile: String,
    request: RrdReadPromptFlightRequest,
    state: State<'_, RrdClientState>,
) -> Result<PromptFlightDetailView, RrdError> {
    state
        .client(&profile)
        .await?
        .read_prompt_flight(request)
        .await
}

/// The whole schema the engine read, described by the engine itself as
/// rrflowQL rows (`FROM schema:table`, `schema:domain`, `schema:category`).
#[tauri::command]
pub async fn rrd_schema(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<Value, RrdError> {
    state.client(&profile).await?.schema_view().await
}

/// The requests the Documentation view shows for one table, built from the
/// engine contract's own types against this engram's schema.
#[tauri::command]
pub async fn rrd_documentation(
    profile: String,
    request: client::RrdDocumentationRequest,
    state: State<'_, RrdClientState>,
) -> Result<Vec<client::DocumentedCall>, RrdError> {
    state.client(&profile).await?.documentation(request).await
}

/// Who may sign in to this project's engine and what they may do.
#[tauri::command]
pub async fn rrd_access(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::AccessSnapshot, RrdError> {
    state.client(&profile).await?.access().await
}

/// What this window's session may do on this project's engine.
#[tauri::command]
pub async fn rrd_session_permissions(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::SessionPermissions, RrdError> {
    state.client(&profile).await?.session_permissions().await
}

/// What a set of access changes would leave; nothing is stored.
#[tauri::command]
pub async fn rrd_access_preview(
    profile: String,
    request: rrd_contract::ChangeAccess,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::AccessChangeResult, RrdError> {
    state
        .client(&profile)
        .await?
        .preview_access_change(request)
        .await
}

/// Stores a set of access changes as the next revision.
#[tauri::command]
pub async fn rrd_access_apply(
    profile: String,
    request: rrd_contract::ChangeAccess,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::AccessChangeResult, RrdError> {
    state
        .client(&profile)
        .await?
        .apply_access_change(request)
        .await
}

/// Sets a principal's password, or previews doing so. The password is turned
/// into a verifier in this process; the engine is sent only the verifier.
#[tauri::command]
pub async fn rrd_access_set_password(
    profile: String,
    request: client::access::SetPasswordRequest,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::AccessChangeResult, RrdError> {
    state.client(&profile).await?.set_password(request).await
}

/// The project's functions and the runtimes that can run one.
#[tauri::command]
pub async fn rrd_functions(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<client::functions::FunctionsView, RrdError> {
    state.client(&profile).await?.functions().await
}

/// Writes one function, new or changed, as the next catalogue revision.
#[tauri::command]
pub async fn rrd_function_save(
    profile: String,
    request: client::functions::SaveFunctionRequest,
    state: State<'_, RrdClientState>,
) -> Result<client::functions::FunctionsView, RrdError> {
    state.client(&profile).await?.save_function(request).await
}

/// Removes one function as the next catalogue revision.
#[tauri::command]
pub async fn rrd_function_remove(
    profile: String,
    request: client::functions::RemoveFunctionRequest,
    state: State<'_, RrdClientState>,
) -> Result<client::functions::FunctionsView, RrdError> {
    state.client(&profile).await?.remove_function(request).await
}

/// Runs one function on an input.
#[tauri::command]
pub async fn rrd_function_run(
    profile: String,
    request: client::functions::RunFunctionRequest,
    state: State<'_, RrdClientState>,
) -> Result<client::functions::FunctionRunView, RrdError> {
    state.client(&profile).await?.run_function(request).await
}

#[tauri::command]
pub async fn rrd_database(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<DatabaseView, RrdError> {
    state.client(&profile).await?.database().await
}

#[tauri::command]
pub async fn rrd_storage(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<StorageView, RrdError> {
    state.client(&profile).await?.storage().await
}

#[tauri::command]
pub async fn rrd_physical_storage(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<PhysicalStorageView, RrdError> {
    state.client(&profile).await?.physical_storage().await
}

/// The installed engram's authority record, read with the engine's `engram-read`.
#[tauri::command]
pub async fn rrd_engram_read(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<Option<EngramView>, RrdError> {
    state.client(&profile).await?.engram().await
}

#[tauri::command]
pub async fn rrd_query(
    profile: String,
    request: RrdQueryRequest,
    state: State<'_, RrdClientState>,
) -> Result<QueryView, RrdError> {
    state.client(&profile).await?.query(request).await
}

/// Runs one rrflowQL transaction program (`TABLE`, `DROP TABLE`, `MUTATE`),
/// which commits or cancels in the one call.
#[tauri::command]
pub async fn rrd_query_program(
    profile: String,
    request: RrdQueryProgramRequest,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::QueryTransactionResult, RrdError> {
    state.client(&profile).await?.query_program(request).await
}

/// The project's knowledge trees, bound to the accepted instance and project.
#[tauri::command]
pub async fn rrd_knowledge_trees(
    profile: String,
    request: RrdKnowledgeTreesRequest,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::KnowledgeTreeCatalogue, RrdError> {
    state.client(&profile).await?.knowledge_trees(request).await
}

/// Replaces the trees only against the revision the operator last read.
#[tauri::command]
pub async fn rrd_replace_knowledge_trees(
    profile: String,
    request: RrdReplaceKnowledgeTreesRequest,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::ReplaceKnowledgeTreesResult, RrdError> {
    state
        .client(&profile)
        .await?
        .replace_knowledge_trees(request)
        .await
}

#[tauri::command]
pub async fn rrd_vector_collections(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<VectorCollectionsView, RrdError> {
    state.client(&profile).await?.vector_collections().await
}

#[tauri::command]
pub async fn rrd_vector_points(
    profile: String,
    request: RrdVectorPointsRequest,
    state: State<'_, RrdClientState>,
) -> Result<VectorPointsView, RrdError> {
    state.client(&profile).await?.vector_points(request).await
}

#[tauri::command]
pub async fn rrd_vector_search(
    profile: String,
    request: RrdVectorSearchRequest,
    state: State<'_, RrdClientState>,
) -> Result<VectorSearchView, RrdError> {
    state.client(&profile).await?.vector_search(request).await
}

/// Nearest neighbours of every point the similarity map draws, one exact
/// engine search per point. `on_progress` hears each finished search.
#[tauri::command]
pub async fn rrd_vector_map(
    profile: String,
    request: RrdVectorMapRequest,
    on_progress: Channel<VectorMapProgressView>,
    state: State<'_, RrdClientState>,
) -> Result<VectorMapView, RrdError> {
    state
        .client(&profile)
        .await?
        .vector_map(request, |progress| {
            // A closed window stops only the progress display, never the map.
            let _ = on_progress.send(progress);
        })
        .await
}

/// The quantized search generations of one named vector.
#[tauri::command]
pub async fn rrd_vector_quantizations(
    profile: String,
    request: RrdQuantizationsRequest,
    state: State<'_, RrdClientState>,
) -> Result<QuantizationsView, RrdError> {
    state.client(&profile).await?.quantizations(request).await
}

/// Holds one quantization lifecycle step under the returned handle, with the
/// exact request that applying it sends; nothing is sent to the engine.
#[tauri::command]
pub async fn rrd_vector_quantization_propose(
    profile: String,
    request: RrdQuantizationProposeRequest,
    state: State<'_, RrdClientState>,
) -> Result<QuantizationProposalView, RrdError> {
    state
        .client(&profile)
        .await?
        .propose_quantization(request)
        .await
}

/// Applies the proposed step exactly as proposed, once the operator confirmed
/// it.
#[tauri::command]
pub async fn rrd_vector_quantization_apply(
    profile: String,
    request: RrdQuantizationApplyRequest,
    state: State<'_, RrdClientState>,
) -> Result<QuantizationAppliedView, RrdError> {
    state
        .client(&profile)
        .await?
        .apply_quantization(request)
        .await
}

/// Defines a query index exactly as the operator wrote it; the engine checks
/// the definition and builds the index.
#[tauri::command]
pub async fn rrd_query_index_ensure(
    profile: String,
    request: RrdQueryIndexEnsureRequest,
    state: State<'_, RrdClientState>,
) -> Result<client::QueryIndexEnsuredView, RrdError> {
    state
        .client(&profile)
        .await?
        .ensure_query_index(request)
        .await
}

#[tauri::command]
pub async fn rrd_vector_quantization_discard(
    profile: String,
    handle: String,
    state: State<'_, RrdClientState>,
) -> Result<(), RrdError> {
    state
        .client(&profile)
        .await?
        .discard_quantization(&handle)
        .await
}

/// Exact and approximate search for one stored example, side by side.
#[tauri::command]
pub async fn rrd_vector_compare(
    profile: String,
    request: RrdVectorCompareRequest,
    state: State<'_, RrdClientState>,
) -> Result<VectorCompareView, RrdError> {
    state.client(&profile).await?.vector_compare(request).await
}

/// Previews a data change inside a new transaction and keeps it pending under
/// the returned handle; nothing is committed.
#[tauri::command]
pub async fn rrd_change_preview(
    profile: String,
    request: RrdChangePreviewRequest,
    state: State<'_, RrdClientState>,
) -> Result<ChangePreviewView, RrdError> {
    state.client(&profile).await?.preview_change(request).await
}

/// Commits the pending change exactly as previewed, once the operator
/// approved its digest.
#[tauri::command]
pub async fn rrd_change_commit(
    profile: String,
    request: RrdChangeCommitRequest,
    state: State<'_, RrdClientState>,
) -> Result<CommitReceiptView, RrdError> {
    state.client(&profile).await?.commit_change(request).await
}

#[tauri::command]
pub async fn rrd_change_discard(
    profile: String,
    handle: String,
    state: State<'_, RrdClientState>,
) -> Result<(), RrdError> {
    state.client(&profile).await?.discard_change(&handle).await
}

#[tauri::command]
pub async fn rrd_changes(
    profile: String,
    request: RrdChangesRequest,
    state: State<'_, RrdClientState>,
) -> Result<ChangesView, RrdError> {
    state.client(&profile).await?.changes(request).await
}

#[tauri::command]
pub async fn rrd_changes_follow(
    profile: String,
    request: RrdChangesFollowRequest,
    state: State<'_, RrdClientState>,
) -> Result<ChangesFollowView, RrdError> {
    state.client(&profile).await?.follow_changes(request).await
}

#[tauri::command]
pub async fn rrd_audit(
    profile: String,
    request: RrdAuditRequest,
    state: State<'_, RrdClientState>,
) -> Result<AuditView, RrdError> {
    state.client(&profile).await?.audit(request).await
}

#[tauri::command]
pub async fn rrd_audit_export(
    profile: String,
    request: RrdAuditExportRequest,
    state: State<'_, RrdClientState>,
) -> Result<AuditExportView, RrdError> {
    state.client(&profile).await?.export_audit(request).await
}

#[tauri::command]
pub async fn rrd_query_export(
    profile: String,
    request: RrdQueryExportRequest,
    state: State<'_, RrdClientState>,
) -> Result<QueryExportView, RrdError> {
    state.client(&profile).await?.export_query(request).await
}

/// Saves a held export where the operator chooses; `null` when cancelled.
#[tauri::command]
pub async fn rrd_artifact_save(
    profile: String,
    handle: String,
    app: tauri::AppHandle,
    state: State<'_, RrdClientState>,
) -> Result<Option<SavedArtifactView>, RrdError> {
    let client = state.client(&profile).await?;
    client::save_artifact(&app, &client, &handle).await
}

#[tauri::command]
pub async fn rrd_backups(
    profile: String,
    request: RrdBackupsRequest,
    state: State<'_, RrdClientState>,
) -> Result<BackupsView, RrdError> {
    state.client(&profile).await?.backups(request).await
}

#[tauri::command]
pub async fn rrd_backup_create(
    profile: String,
    request: RrdBackupCreateRequest,
    state: State<'_, RrdClientState>,
) -> Result<BackupCreatedView, RrdError> {
    state.client(&profile).await?.create_backup(request).await
}

/// Restores a backup into its own verified root beside the engram; the
/// serving engram is not replaced.
#[tauri::command]
pub async fn rrd_backup_restore(
    profile: String,
    request: RrdBackupRestoreRequest,
    state: State<'_, RrdClientState>,
) -> Result<RestoreView, RrdError> {
    state.client(&profile).await?.restore_backup(request).await
}

/// Opens a live subscription; its events arrive on `on_event` until it is
/// closed or ends.
#[tauri::command]
pub async fn rrd_live_open(
    profile: String,
    request: RrdLiveOpenRequest,
    on_event: Channel<LiveEventView>,
    state: State<'_, RrdClientState>,
) -> Result<LiveView, RrdError> {
    let sink: client::LiveSink = Arc::new(move |event| on_event.send(event).is_ok());
    state.client(&profile).await?.open_live(request, sink).await
}

#[tauri::command]
pub async fn rrd_live_close(
    profile: String,
    handle: String,
    state: State<'_, RrdClientState>,
) -> Result<(), RrdError> {
    state.client(&profile).await?.close_live(&handle).await
}

#[tauri::command]
pub async fn rrd_disconnect(
    profile: String,
    state: State<'_, RrdClientState>,
    forward_state: State<'_, ssh_forward::SshForwardState>,
) -> Result<(), RrdError> {
    if let Some(endpoint) = state.disconnect(&profile).await? {
        forward_state
            .stop_endpoint(&endpoint)
            .await
            .map_err(RrdError::from)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn rrd_public_request(
    endpoint: String,
    path: String,
    ssh_host: Option<String>,
    instance: Option<String>,
    forward_state: State<'_, ssh_forward::SshForwardState>,
    engrams: State<'_, engram::EngramState>,
) -> Result<Value, String> {
    // Check the public route before any SSH effect. Only an explicitly
    // configured host may create a forwarding process.
    let url = public_rrd_url(&endpoint, &path)?;
    // An engine that holds several projects answers only for the one named.
    let served_as = instance
        .and_then(|instance| engrams.served_as(&endpoint, &instance))
        .map(|name| rrd_contract::ServedProjectName::parse(&name))
        .transpose()
        .map_err(|error| error.to_string())?;
    forward_state
        .prepare(&endpoint, ssh_host.as_deref())
        .await?;
    public_http_get(url, served_as.as_ref()).await
}

async fn public_http_get(
    url: url::Url,
    served_as: Option<&rrd_contract::ServedProjectName>,
) -> Result<Value, String> {
    let client = Client::builder()
        .connect_timeout(Duration::from_secs(4))
        .timeout(Duration::from_secs(15))
        .redirect(Policy::none())
        .build()
        .map_err(|error| format!("cannot build RRD HTTP client: {error}"))?;
    let mut request = client.get(url).header("Accept", "application/json");
    if let Some(name) = served_as {
        request = request.header(rrd_contract::RRD_PROJECT_HEADER, name.to_string());
    }
    let mut response = request
        .send()
        .await
        .map_err(|error| format!("RRD HTTP request failed: {error}"))?;
    let status = response.status();

    if response
        .content_length()
        .is_some_and(|length| length > MAX_RRD_RESPONSE_BYTES)
    {
        return Err("RRD response exceeds 1 MiB".into());
    }

    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|error| format!("cannot read RRD response: {error}"))?
    {
        if bytes.len().saturating_add(chunk.len()) > MAX_RRD_RESPONSE_BYTES as usize {
            return Err("RRD response exceeds 1 MiB".into());
        }
        bytes.extend_from_slice(&chunk);
    }

    let value: Value = serde_json::from_slice(&bytes)
        .map_err(|error| format!("RRD returned invalid JSON: {error}"))?;
    if !status.is_success() {
        let detail = value
            .pointer("/outcome/error/message")
            .and_then(Value::as_str)
            .unwrap_or("RRD rejected the public request");
        return Err(format!("RRD returned {status}: {detail}"));
    }

    Ok(value)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
        thread,
    };

    #[test]
    fn public_request_crosses_the_native_http_boundary() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind test listener");
        let address = listener.local_addr().expect("read listener address");
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().expect("accept RRD request");
            let mut request = [0_u8; 2048];
            let length = stream.read(&mut request).expect("read RRD request");
            let request = String::from_utf8_lossy(&request[..length]);
            assert!(request.starts_with("GET /v1/health/live HTTP/1.1"));
            let body = r#"{"protocol":"rrd","protocol_version":1,"request_id":"request-test","operation_id":"operation-test","outcome":{"status":"ok","payload":{"observed_at_unix_ms":1}}}"#;
            write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            )
            .expect("write RRD response");
        });

        let url = public_rrd_url(&format!("http://{address}"), "/v1/health/live")
            .expect("health route is public");
        let response = tauri::async_runtime::block_on(public_http_get(url, None))
            .expect("native RRD request succeeds");
        assert_eq!(response["protocol"], "rrd");
        assert_eq!(response["outcome"]["payload"]["observed_at_unix_ms"], 1);
        server.join().expect("join test server");
    }
}

#[tauri::command]
pub async fn rrd_task(
    profile: String,
    request: client::tasks::TaskCommand,
    state: State<'_, RrdClientState>,
) -> Result<client::tasks::TaskReply, RrdError> {
    state.client(&profile).await?.task_command(request).await
}

#[tauri::command]
pub async fn rrd_attunement(
    profile: String,
    request: client::attunement::AttunementCommand,
    state: State<'_, RrdClientState>,
) -> Result<client::attunement::AttunementReply, RrdError> {
    state
        .client(&profile)
        .await?
        .attunement_command(request)
        .await
}

#[tauri::command]
pub async fn rrd_configuration(
    profile: String,
    request: client::configuration::ConfigurationCommand,
    state: State<'_, RrdClientState>,
) -> Result<client::configuration::ConfigurationReply, RrdError> {
    state
        .client(&profile)
        .await?
        .configuration_command(request)
        .await
}
