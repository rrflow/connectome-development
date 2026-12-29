//! The Developer area's calls: the features the engine holds a switch for
//! (`developer-feature-list`, `developer-feature-set`) and the first of them,
//! the project's Git branches (`project-branches-read`); and what the engine
//! has measured of its own work (`metrics-read`).
//!
//! The engine decides who may use and change a feature; nothing is decided
//! here, and the answers reach the webview as the engine gave them.

use super::*;
use rrd_contract::{
    DeveloperFeature, DeveloperFeaturePage, DeveloperFeatureResult, ListDeveloperFeatures,
    MetricSnapshot, ProjectBranches, ReadMetrics, ReadProjectBranches, SetDeveloperFeature,
};
use serde::Deserialize;

/// One feature to turn on or off, against the revision the view last read.
#[derive(Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RrdDeveloperFeatureRequest {
    pub feature: DeveloperFeature,
    pub enabled: bool,
    pub expected_revision: u64,
}

impl NativeRrdClient {
    pub(crate) async fn developer_features(&self) -> Result<DeveloperFeaturePage, RrdError> {
        let request = ListDeveloperFeatures {
            scope: self.scope(),
        };
        self.send(false, |session, options| {
            let request = request.clone();
            async move {
                self.client
                    .list_developer_features(&session, request, options)
                    .await
            }
        })
        .await
    }

    pub(crate) async fn set_developer_feature(
        &self,
        request: RrdDeveloperFeatureRequest,
    ) -> Result<DeveloperFeatureResult, RrdError> {
        let request = SetDeveloperFeature {
            scope: self.scope(),
            feature: request.feature,
            enabled: request.enabled,
            expected_revision: request.expected_revision,
        };
        self.send(true, |session, options| {
            let request = request.clone();
            async move {
                self.client
                    .set_developer_feature(&session, request, options)
                    .await
            }
        })
        .await
    }

    pub(crate) async fn project_branches(&self) -> Result<ProjectBranches, RrdError> {
        let request = ReadProjectBranches {
            scope: self.scope(),
        };
        self.send(false, |session, options| {
            let request = request.clone();
            async move {
                self.client
                    .read_project_branches(&session, request, options)
                    .await
            }
        })
        .await
    }

    /// What the engine process has measured of its own work since it started.
    pub(crate) async fn metrics(&self) -> Result<MetricSnapshot, RrdError> {
        let request = ReadMetrics {
            scope: self.scope(),
        };
        self.send(false, |session, options| {
            let request = request.clone();
            async move { self.client.read_metrics(&session, request, options).await }
        })
        .await
    }
}
