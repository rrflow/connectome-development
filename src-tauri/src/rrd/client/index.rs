//! Defining a query index from the designer: the engine's ensure operation,
//! sent exactly as the operator wrote its definition. The engine parses and
//! checks the definition; nothing here restates its grammar.

use super::*;
use crate::rrd::view::QueryIndexView;
use rrd_contract::{EnsureQueryIndex, QueryIndexKind};
use serde::Serialize;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RrdQueryIndexEnsureRequest {
    /// The index's name; the engine's own identifier rules apply.
    pub index_id: String,
    /// The rrflowQL definition, `FROM family:kind AT VALID n KNOWN HEAD
    /// [WHERE …] PROJECT …`.
    pub definition_query: String,
    pub kind: QueryIndexKind,
    #[serde(default)]
    pub unique: bool,
}

/// What the engine reports once an index is defined: the index as it lists
/// it, and whether this was a replay of an index already defined that way.
#[derive(Debug, Serialize)]
pub struct QueryIndexEnsuredView {
    pub index: QueryIndexView,
    pub idempotent_replay: bool,
    pub selected_versions: u64,
}

impl NativeRrdClient {
    /// Ensures one query index. Bm25 uses the engine's default analysis.
    pub async fn ensure_query_index(
        &self,
        request: RrdQueryIndexEnsureRequest,
    ) -> Result<QueryIndexEnsuredView, RrdError> {
        let ensure = EnsureQueryIndex {
            scope: self.scope(),
            index_id: canonical(&request.index_id, "index name")?,
            definition_query: request.definition_query,
            unique: request.unique,
            kind: request.kind,
            full_text: None,
            budget: self.effective_query_budget().await?,
        };
        let ensured = self
            .send(true, |session, options| async move {
                self.client
                    .ensure_query_index(&session, ensure, options)
                    .await
            })
            .await?;
        Ok(QueryIndexEnsuredView {
            index: view::query_index(&ensured.index),
            idempotent_replay: ensured.idempotent_replay,
            selected_versions: ensured.selected_versions,
        })
    }
}
