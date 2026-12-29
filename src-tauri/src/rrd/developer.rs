//! The window's commands for the Developer area (`client::developer`).

use super::client::developer::RrdDeveloperFeatureRequest;
use super::{error::RrdError, RrdClientState};
use tauri::State;

/// Every developer feature the engine holds a switch for, as it stands.
#[tauri::command]
pub async fn rrd_developer_features(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::DeveloperFeaturePage, RrdError> {
    state.client(&profile).await?.developer_features().await
}

/// Turns one developer feature on or off in the engine.
#[tauri::command]
pub async fn rrd_developer_feature_set(
    profile: String,
    request: RrdDeveloperFeatureRequest,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::DeveloperFeatureResult, RrdError> {
    state
        .client(&profile)
        .await?
        .set_developer_feature(request)
        .await
}

/// The project's Git branches, as the engine reads them from its folder.
#[tauri::command]
pub async fn rrd_project_branches(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::ProjectBranches, RrdError> {
    state.client(&profile).await?.project_branches().await
}

/// What the engine process has measured of its own work since it started.
#[tauri::command]
pub async fn rrd_metrics(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<rrd_contract::MetricSnapshot, RrdError> {
    state.client(&profile).await?.metrics().await
}
