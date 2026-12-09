//! The requests the Documentation view shows for one table.
//!
//! Every request here is built with the engine contract's own types, wrapped
//! in its request envelope and checked by the contract's own validation, then
//! handed to the view as JSON. The view only prints them in each language, so
//! an example cannot name a field, an operation or a path the engine does not
//! have. The process tests send these same documents to a real engine.
//!
//! A request a reader must complete from an earlier answer carries a marked
//! placeholder: the transaction id in a path, and the previewed digest in a
//! commit.

use super::*;
use rrd_contract::{
    endpoint_catalogue, BeginTransaction, CommitTransaction, EnsureQueryIndex, PollLiveQuery,
    PreviewTransaction, QueryFullTextConfiguration, QueryIndexKind, ReadDataSchema, RequestContext,
    RequestEnvelope, ResourceId, ResourceKind, ResourcePath, TransactionMutation, PROTOCOL,
    PROTOCOL_VERSION,
};
use serde::Serialize;
use serde_json::{json, Value};

/// The digest a commit names, which only the preview's answer holds.
pub const PREVIEWED_DIGEST: &str = "<operation_sha256 from the preview>";
/// Rows an example read asks for.
const EXAMPLE_ROWS: u32 = 10;
/// The id of the record an example writes.
const EXAMPLE_RECORD: &str = "example-1";
/// The words an example search asks for. The example record holds them, so
/// a reader who follows the write sees it ranked.
const EXAMPLE_WORDS: &str = "example";
/// The most changed rows one live poll may answer with; a bigger change
/// fails rather than arriving in part.
const LIVE_DELTA_ROWS: u64 = 256;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RrdDocumentationRequest {
    /// The table the examples read and write.
    pub table: String,
}

/// One request a reader can send, as the engine's catalogue and contract
/// describe it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct DocumentedCall {
    /// Which article shows it.
    pub topic: &'static str,
    pub operation: String,
    pub method: String,
    /// The catalogue's path template; `{transaction}` is filled from the
    /// answer to `write-begin`.
    pub path: String,
    pub authentication: String,
    pub mutation: bool,
    /// The whole request body.
    pub envelope: Value,
}

/// What the schema says about the table being documented.
#[derive(Debug, Clone, PartialEq)]
pub(super) struct DocumentedTable {
    pub name: String,
    /// The rrflowQL source that reads its rows, when its model has one.
    pub source: Option<&'static str>,
    /// Declared record properties: name, value type, whether required.
    pub properties: Vec<(String, String, bool)>,
}

/// The rrflowQL source that reads the rows of a table model.
fn row_source(model: &str) -> Option<&'static str> {
    match model {
        "document" | "relational" | "graph_node" | "key_value" | "reasoning_record"
        | "lifecycle_record" => Some("record"),
        "graph_relation" => Some("relation"),
        "event" | "lifecycle_event" | "reasoning_event" => Some("event"),
        "geo" => Some("geo"),
        _ => None,
    }
}

/// An example value of a declared type, as the contract writes a typed value.
fn example_value(value_type: &str) -> Option<Value> {
    Some(match value_type {
        "string" => json!({ "type": "string", "value": "example" }),
        "bool" => json!({ "type": "bool", "value": true }),
        "integer" => json!({ "type": "integer", "value": 1 }),
        "unsigned" => json!({ "type": "unsigned", "value": 1 }),
        _ => return None,
    })
}

pub(super) fn documented_table(
    snapshot: &rrd_contract::DataSchemaSnapshot,
    name: &str,
) -> Result<DocumentedTable, RrdError> {
    let schema = snapshot
        .schema
        .as_ref()
        .ok_or("this engram has no schema yet, so there is no table to document")?;
    // Read as the JSON the engine publishes, so this names no key type of the
    // registry and follows the contract's own field names.
    let schema = serde_json::to_value(schema).map_err(|error| error.to_string())?;
    let table = schema["tables"]
        .get(name)
        .ok_or_else(|| format!("the schema has no table named {name}"))?;
    let source = table["model"].as_str().and_then(row_source);
    let properties = schema["records"][name]["properties"]
        .as_object()
        .map(|properties| {
            properties
                .iter()
                .map(|(property, declared)| {
                    (
                        property.clone(),
                        declared["value_type"]
                            .as_str()
                            .unwrap_or_default()
                            .to_owned(),
                        declared["required"].as_bool().unwrap_or(false),
                    )
                })
                .collect()
        })
        .unwrap_or_default();
    Ok(DocumentedTable {
        name: name.to_owned(),
        source,
        properties,
    })
}

struct Calls<'a> {
    instance: &'a CanonicalId,
    catalogue: rrd_contract::EndpointCatalogue,
    sequence: u32,
    /// When the examples were built. A commit's deadline counts from it.
    now_unix_ms: u64,
    calls: Vec<DocumentedCall>,
}

impl Calls<'_> {
    /// Adds one request: its catalogue entry, and its payload in a validated
    /// envelope.
    fn add<T: Serialize>(
        &mut self,
        topic: &'static str,
        operation: &str,
        payload: T,
    ) -> Result<(), RrdError> {
        let entry = self
            .catalogue
            .endpoints
            .iter()
            .find(|entry| entry.operation.as_str() == operation)
            .ok_or_else(|| format!("the engine's catalogue has no operation {operation}"))?;
        self.sequence += 1;
        let id = |part: &str| {
            rrd_contract::CorrelationId::new(format!("example-{part}-{}", self.sequence))
                .map_err(|error| error.to_string())
        };
        let envelope = RequestEnvelope {
            protocol: PROTOCOL.to_owned(),
            protocol_version: PROTOCOL_VERSION,
            context: RequestContext {
                request_id: id("request")?,
                operation_id: id("operation")?,
                idempotency_key: entry.mutation.then(|| id("key")).transpose()?,
                // The engine refuses a commit with no deadline: a commit that
                // could land at any later time is not one a caller can reason
                // about.
                deadline_unix_ms: (operation == "transaction-commit")
                    .then_some(self.now_unix_ms + transaction::CHANGE_TIMEOUT_MS),
            },
            resource: ResourcePath {
                segments: vec![ResourceId {
                    kind: ResourceKind::Instance,
                    id: self.instance.clone(),
                }],
            },
            payload,
        };
        envelope
            .validate(entry.mutation)
            .map_err(|error| format!("{operation}: {error}"))?;
        let text = |value: Value| value.as_str().unwrap_or_default().to_owned();
        let described = |value: Result<Value, serde_json::Error>| {
            value.map(text).map_err(|error| error.to_string())
        };
        self.calls.push(DocumentedCall {
            topic,
            operation: operation.to_owned(),
            method: described(serde_json::to_value(entry.method))?,
            path: entry.path.clone(),
            authentication: described(serde_json::to_value(entry.authentication))?,
            mutation: entry.mutation,
            envelope: serde_json::to_value(&envelope).map_err(|error| error.to_string())?,
        });
        Ok(())
    }
}

/// Every request the view shows for `table`, in reading order. A table the
/// engine cannot read by rows, or cannot be given an example record, gets the
/// requests that do apply and no others.
pub(super) fn documented_calls(
    instance: &CanonicalId,
    scope: &str,
    table: &DocumentedTable,
    limits: &SessionLimits,
    budget: &QueryBudget,
    now_unix_ms: u64,
) -> Result<Vec<DocumentedCall>, RrdError> {
    let mut calls = Calls {
        instance,
        catalogue: endpoint_catalogue(),
        sequence: 0,
        now_unix_ms,
        calls: Vec::new(),
    };
    calls.add(
        "session",
        "session-create",
        CreateSession {
            limits: limits.clone(),
        },
    )?;
    calls.add(
        "schema",
        "data-schema-read",
        ReadDataSchema {
            scope: scope.to_owned(),
            max_storage_keys: 4096,
        },
    )?;

    if let Some(source) = table.source {
        let from = format!(
            "FROM {source}:{} AT VALID {now_unix_ms} KNOWN HEAD",
            table.name
        );
        let read = |query: String| execute_query(&query, scope.to_owned(), budget);
        let rows = format!("{from} PROJECT * LIMIT {EXAMPLE_ROWS}");
        calls.add("rows", "query-execute", read(rows.clone())?)?;
        let named: Vec<&str> = table
            .properties
            .iter()
            .take(2)
            .map(|(name, _, _)| name.as_str())
            .collect();
        if !named.is_empty() {
            calls.add(
                "fields",
                "query-execute",
                read(format!(
                    "{from} PROJECT {} LIMIT {EXAMPLE_ROWS}",
                    named.join(", ")
                ))?,
            )?;
        }
        if let Some((property, _, _)) = table
            .properties
            .iter()
            .find(|(_, value_type, _)| value_type == "string")
        {
            let value: QueryValue =
                serde_json::from_value(json!({ "type": "string", "value": "example" }))
                    .map_err(|error| error.to_string())?;
            calls.add(
                "filter",
                "query-execute",
                with_parameters(
                    read(format!(
                        "{from} WHERE {property} = $value PROJECT * LIMIT {EXAMPLE_ROWS}"
                    ))?,
                    BTreeMap::from([("value".to_owned(), value)]),
                )?,
            )?;
            if let Some(index) = search_index(table, property, &from, scope, budget)? {
                calls.add("search-index", "query-index-ensure", index)?;
            }
            calls.add(
                "search",
                "query-execute",
                read(format!(
                    "{from} WHERE {property} MATCH \"{EXAMPLE_WORDS}\" PROJECT * LIMIT {EXAMPLE_ROWS}"
                ))?,
            )?;
        }
        // A poll from cursor zero is the baseline: every current row comes
        // back as added. The reader resumes from the answer's through_cursor
        // and result_identity_version.
        let live = PollLiveQuery {
            scope: scope.to_owned(),
            query: rows,
            parameters: BTreeMap::new(),
            after_cursor: 0,
            result_identity_version: None,
            budget: budget.clone(),
            max_delta_rows: LIVE_DELTA_ROWS,
            wait_timeout_ms: 0,
        };
        live.validate().map_err(|error| error.to_string())?;
        calls.add("live", "query-live-poll", live)?;
    }

    if let Some(mutation) = example_record(table)? {
        calls.add(
            "write-begin",
            "transaction-begin",
            BeginTransaction {
                scope: canonical("data", "transaction scope")?,
                timeout_ms: transaction::CHANGE_TIMEOUT_MS,
            },
        )?;
        calls.add(
            "write-preview",
            "transaction-preview",
            PreviewTransaction {
                mutations: vec![mutation.clone()],
                valid_at: None,
                max_storage_keys: transaction::PREVIEW_MAX_STORAGE_KEYS,
            },
        )?;
        calls.add(
            "write-commit",
            "transaction-commit",
            CommitTransaction {
                operation_sha256: PREVIEWED_DIGEST.to_owned(),
                mutations: vec![mutation],
            },
        )?;
    }
    Ok(calls.calls)
}

/// A full-text index over one text property of a record table, with the
/// engine's default analysis: lowercase Unicode words of 1 to 40 characters,
/// no stemmer, BM25 k1 1.2 and b 0.75. `None` when the table holds no
/// records or its name cannot form an index id.
fn search_index(
    table: &DocumentedTable,
    property: &str,
    from: &str,
    scope: &str,
    budget: &QueryBudget,
) -> Result<Option<EnsureQueryIndex>, RrdError> {
    if table.source != Some("record") {
        return Ok(None);
    }
    let Ok(index_id) = CanonicalId::new(format!("{}-{property}-search", table.name)) else {
        return Ok(None);
    };
    let index = EnsureQueryIndex {
        scope: scope.to_owned(),
        index_id,
        definition_query: format!("{from} PROJECT {property}"),
        unique: false,
        kind: QueryIndexKind::Bm25,
        full_text: Some(QueryFullTextConfiguration::default()),
        budget: budget.clone(),
    };
    index.validate().map_err(|error| error.to_string())?;
    Ok(Some(index))
}

/// A record the table's schema accepts: every required property given an
/// example value. `None` when the table holds no records, or requires a
/// property whose type has no example value.
fn example_record(table: &DocumentedTable) -> Result<Option<TransactionMutation>, RrdError> {
    if table.source != Some("record") {
        return Ok(None);
    }
    let mut properties = serde_json::Map::new();
    for (name, value_type, required) in &table.properties {
        match (example_value(value_type), required) {
            (Some(value), _) => {
                properties.insert(name.clone(), value);
            }
            (None, true) => return Ok(None),
            (None, false) => {}
        }
    }
    serde_json::from_value(json!({
        "mutation": "put_record",
        "reference": { "kind": table.name, "id": EXAMPLE_RECORD },
        "valid_from": 1,
        "properties": properties,
    }))
    .map(Some)
    .map_err(|error| format!("the example record does not fit the contract: {error}").into())
}

impl NativeRrdClient {
    /// The requests the Documentation view shows for one table of this
    /// engram, built against its schema, its session limits and its query
    /// budget.
    pub async fn documentation(
        &self,
        request: RrdDocumentationRequest,
    ) -> Result<Vec<DocumentedCall>, RrdError> {
        let table = documented_table(&self.schema().await?, &request.table)?;
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|error| error.to_string())?
            .as_millis() as u64;
        documented_calls(
            &self.instance,
            &self.scope(),
            &table,
            &self.limits,
            &self.effective_query_budget().await?,
            now,
        )
    }
}

#[cfg(test)]
mod tests;
