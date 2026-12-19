//! The Functions view: the project's function catalogue, and writing and running a
//! function.
//!
//! A function in RRFlow is a sandboxed program with a typed input and output, kept in
//! one catalogue that is replaced whole, one revision at a time. Every definition is
//! bound by digests: of its source, of each schema, and of the definition it replaces.
//! This module does that arithmetic with the engine contract's own types and checks,
//! so the view only ever handles a name, some source text and two shapes. Nothing here
//! is sent that the contract's validation has not passed.

use super::*;
use rrd_client::operations::{
    FunctionCatalogueRead, FunctionCatalogueReplace, FunctionExecute, FunctionLineageRead,
    FunctionRuntimeRead,
};
use rrd_contract::{
    ExecuteFunction, FunctionArtifact, FunctionArtifactMediaType, FunctionCatalogue,
    FunctionDefinition, FunctionLimits, FunctionLineage, FunctionLineageHead, FunctionRuntime,
    FunctionRuntimeCatalogue, FunctionRuntimeKind, FunctionValueSchema, FunctionValueShape,
    ListFunctionCatalogue, ListFunctionRuntimes, ReadFunctionLineage, ReplaceFunctionCatalogue,
};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};

pub(super) mod bindings;

pub use bindings::{BindFunctionRequest, FunctionBindingView, UnbindFunctionRequest};

/// The limits a new function starts with: the engine conformance fixture's own.
const NEW_FUNCTION_LIMITS: FunctionLimits = FunctionLimits {
    max_input_bytes: 4096,
    max_output_bytes: 4096,
    memory_bytes: 1_048_576,
    stack_bytes: 65_536,
    max_interrupts: 1_000,
    max_fuel: 100_000,
};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FunctionView {
    pub id: String,
    pub revision: u64,
    /// What it is for, in a person's words.
    pub description: Option<String>,
    /// `java_script_es2020` or `web_assembly_v1`.
    pub runtime: FunctionRuntimeKind,
    /// The source text of a JavaScript function. A WebAssembly module has none.
    pub source: Option<String>,
    pub artifact_sha256: String,
    pub artifact_bytes: u32,
    pub input_shape: FunctionValueShape,
    pub output_shape: FunctionValueShape,
    pub limits: FunctionLimits,
    pub definition_sha256: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FunctionRuntimeView {
    pub runtime: FunctionRuntimeKind,
    pub profile: String,
    pub max_artifact_bytes: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FunctionsView {
    /// The catalogue revision. A change is refused unless it names this one.
    pub revision: u64,
    pub functions: Vec<FunctionView>,
    /// The kinds of write that run a function before they are committed.
    pub bindings: Vec<FunctionBindingView>,
    pub runtimes: Vec<FunctionRuntimeView>,
    pub max_functions: u32,
    pub max_input_bytes: u32,
    pub max_output_bytes: u32,
    pub max_description_bytes: usize,
    /// The limits a new function starts with.
    pub new_function_limits: FunctionLimits,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SaveFunctionRequest {
    /// The catalogue revision the view last read.
    pub expected_revision: u64,
    pub id: String,
    #[serde(default)]
    pub description: Option<String>,
    /// JavaScript source: one expression that evaluates to a function of the input.
    pub source: String,
    pub input_shape: FunctionValueShape,
    pub output_shape: FunctionValueShape,
    pub limits: FunctionLimits,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RemoveFunctionRequest {
    pub expected_revision: u64,
    pub id: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RunFunctionRequest {
    pub id: String,
    /// The input as plain JSON.
    pub input: Value,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FunctionRunView {
    pub function_id: String,
    /// The output as plain JSON.
    pub output: Value,
    pub invocation_id: String,
    pub catalogue_revision: u64,
    pub fuel_consumed: u64,
    pub interrupts_consumed: u32,
    pub receipt_sha256: String,
}

/// A refusal by the contract's own validation, in its words.
fn contract_error(error: rrd_contract::ContractError) -> RrdError {
    format!("the engine contract refuses this function: {error}").into()
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// RFC 4648 base64 with padding, the encoding the contract's artifact holds.
fn base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut output = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let bits = (u32::from(chunk[0]) << 16)
            | (u32::from(*chunk.get(1).unwrap_or(&0)) << 8)
            | u32::from(*chunk.get(2).unwrap_or(&0));
        output.push(TABLE[(bits >> 18) as usize & 63] as char);
        output.push(TABLE[(bits >> 12) as usize & 63] as char);
        output.push(if chunk.len() > 1 {
            TABLE[(bits >> 6) as usize & 63] as char
        } else {
            '='
        });
        output.push(if chunk.len() > 2 {
            TABLE[bits as usize & 63] as char
        } else {
            '='
        });
    }
    output
}

/// Plain JSON as the engine's typed value. A whole number is an integer, any other
/// number keeps its text as a decimal.
pub(super) fn typed_value(value: &Value) -> QueryValue {
    match value {
        Value::Null => QueryValue::Null,
        Value::Bool(value) => QueryValue::Bool(*value),
        Value::Number(number) => match (number.as_i64(), number.as_u64()) {
            (Some(value), _) => QueryValue::Integer(value),
            (None, Some(value)) => QueryValue::Unsigned(value),
            (None, None) => QueryValue::Decimal(number.to_string()),
        },
        Value::String(value) => QueryValue::String(value.clone()),
        Value::Array(items) => QueryValue::List(items.iter().map(typed_value).collect()),
        Value::Object(entries) => QueryValue::Map(
            entries
                .iter()
                .map(|(name, item)| (name.clone(), typed_value(item)))
                .collect(),
        ),
    }
}

/// What the view shows of the catalogue and the runtimes.
pub(super) fn functions_view(
    catalogue: &FunctionCatalogue,
    runtimes: &FunctionRuntimeCatalogue,
) -> Result<FunctionsView, RrdError> {
    let functions = catalogue
        .functions
        .values()
        .map(|definition| {
            let artifact = catalogue
                .artifacts
                .get(definition.runtime.artifact_sha256())
                .ok_or("the function catalogue names an artifact it does not hold")?;
            let source = match artifact.media_type {
                FunctionArtifactMediaType::JavaScriptUtf8 => Some(
                    String::from_utf8(artifact.decoded_content().map_err(contract_error)?)
                        .map_err(|_| "a JavaScript function's source is not UTF-8")?,
                ),
                FunctionArtifactMediaType::WebAssemblyBinary => None,
            };
            let definition_sha256 = definition.sha256();
            Ok(FunctionView {
                id: definition.function_id.to_string(),
                revision: definition.revision,
                description: definition.description.clone(),
                runtime: definition.runtime.kind(),
                source,
                artifact_sha256: artifact.content_sha256.clone(),
                artifact_bytes: artifact.byte_length,
                input_shape: definition.input_schema.shape.clone(),
                output_shape: definition.output_schema.shape.clone(),
                limits: definition.limits.clone(),
                definition_sha256,
            })
        })
        .collect::<Result<Vec<_>, RrdError>>()?;
    Ok(FunctionsView {
        revision: catalogue.revision,
        functions,
        bindings: bindings::views(catalogue),
        runtimes: runtimes
            .runtimes
            .iter()
            .map(|runtime| FunctionRuntimeView {
                runtime: runtime.runtime,
                profile: runtime.runtime_profile.to_string(),
                max_artifact_bytes: runtime.max_artifact_bytes,
            })
            .collect(),
        max_functions: runtimes.max_functions,
        max_input_bytes: runtimes.max_input_bytes,
        max_output_bytes: runtimes.max_output_bytes,
        max_description_bytes: rrd_contract::MAX_FUNCTION_DESCRIPTION_BYTES,
        new_function_limits: NEW_FUNCTION_LIMITS,
    })
}

/// A schema for one side of a function. Its revision moves only when its shape does,
/// so an unchanged side keeps its digest.
fn schema(
    id: &str,
    side: &str,
    shape: FunctionValueShape,
    earlier: Option<&FunctionValueSchema>,
) -> Result<FunctionValueSchema, RrdError> {
    let revision = match earlier {
        Some(earlier) if earlier.shape == shape => earlier.revision,
        Some(earlier) => earlier
            .revision
            .checked_add(1)
            .ok_or("the function schema revision cannot grow")?,
        None => 1,
    };
    Ok(FunctionValueSchema {
        schema_id: canonical(&format!("{id}-{side}"), "function schema")?,
        revision,
        shape,
    })
}

fn bound(catalogue: &FunctionCatalogue, id: &CanonicalId) -> Option<String> {
    catalogue
        .transaction_bindings
        .values()
        .find(|binding| &binding.function_id == id)
        .map(|binding| binding.binding_id.to_string())
}

/// The revision that follows `head`, the last one a name had. A name that was
/// removed has one too: the engine takes it up again where it ended.
fn after(head: Option<&FunctionLineageHead>) -> Result<u64, RrdError> {
    match head {
        Some(head) => Ok(head
            .revision
            .checked_add(1)
            .ok_or("the function's revision cannot grow")?),
        None => Ok(1),
    }
}

/// Artifacts no function names any more leave with the function that held them.
fn drop_unreferenced_artifacts(catalogue: &mut FunctionCatalogue) {
    let referenced: std::collections::BTreeSet<String> = catalogue
        .functions
        .values()
        .map(|definition| definition.runtime.artifact_sha256().to_owned())
        .collect();
    catalogue
        .artifacts
        .retain(|digest, _| referenced.contains(digest));
}

fn next_revision(current: &FunctionCatalogue, expected: u64) -> Result<u64, RrdError> {
    if current.revision != expected {
        return Err(format!(
            "the function catalogue is at revision {}, not {expected}; read it again before changing it",
            current.revision
        )
        .into());
    }
    Ok(expected
        .checked_add(1)
        .ok_or("the function catalogue revision cannot grow")?)
}

/// The replacement, once the contract's own validation has passed it.
fn checked(
    expected_revision: u64,
    catalogue: FunctionCatalogue,
) -> Result<ReplaceFunctionCatalogue, RrdError> {
    let replace = ReplaceFunctionCatalogue {
        expected_revision,
        catalogue,
    };
    replace.validate().map_err(contract_error)?;
    Ok(replace)
}

/// The catalogue with one JavaScript function written or replaced.
pub(super) fn with_function(
    current: &FunctionCatalogue,
    runtimes: &FunctionRuntimeCatalogue,
    lineage: &FunctionLineage,
    request: SaveFunctionRequest,
) -> Result<ReplaceFunctionCatalogue, RrdError> {
    let revision = next_revision(current, request.expected_revision)?;
    let id = canonical(&request.id, "function")?;
    let runtime = runtimes
        .runtimes
        .iter()
        .find(|runtime| runtime.runtime == FunctionRuntimeKind::JavaScriptEs2020)
        .ok_or("this engine runs no JavaScript functions")?;
    let content = request.source.into_bytes();
    if content.len() > runtime.max_artifact_bytes as usize {
        return Err(format!(
            "the function's source is {} bytes; the engine accepts {}",
            content.len(),
            runtime.max_artifact_bytes
        )
        .into());
    }
    let artifact = FunctionArtifact {
        content_sha256: sha256_hex(&content),
        media_type: FunctionArtifactMediaType::JavaScriptUtf8,
        byte_length: u32::try_from(content.len())
            .map_err(|_| "the function's source is too large")?,
        content_base64: base64(&content),
    };
    let earlier = current.functions.get(&id);
    let head = lineage.functions.get(&id);
    let input_schema = schema(
        id.as_str(),
        "input",
        request.input_shape,
        earlier.map(|definition| &definition.input_schema),
    )?;
    let output_schema = schema(
        id.as_str(),
        "output",
        request.output_shape,
        earlier.map(|definition| &definition.output_schema),
    )?;
    let definition = FunctionDefinition {
        function_id: id.clone(),
        revision: after(head)?,
        predecessor_sha256: head.map(|head| head.sha256.clone()),
        description: request
            .description
            .filter(|description| !description.trim().is_empty()),
        runtime: FunctionRuntime::JavaScriptEs2020 {
            artifact_sha256: artifact.content_sha256.clone(),
            runtime_profile: runtime.runtime_profile.clone(),
            runtime_build_sha256: runtime.runtime_build_sha256.clone(),
        },
        input_schema_sha256: input_schema.sha256(),
        input_schema,
        output_schema_sha256: output_schema.sha256(),
        output_schema,
        limits: request.limits,
        capabilities: earlier
            .map(|definition| definition.capabilities.clone())
            .unwrap_or_default(),
    };
    let mut catalogue = current.clone();
    catalogue.revision = revision;
    catalogue
        .artifacts
        .insert(artifact.content_sha256.clone(), artifact);
    catalogue.functions.insert(id.clone(), definition);
    drop_unreferenced_artifacts(&mut catalogue);
    // What runs it names it by digest, so it follows in the same replacement.
    bindings::follow(&mut catalogue, &id)?;
    checked(request.expected_revision, catalogue)
}

/// The catalogue with one function removed.
pub(super) fn without_function(
    current: &FunctionCatalogue,
    request: &RemoveFunctionRequest,
) -> Result<ReplaceFunctionCatalogue, RrdError> {
    let revision = next_revision(current, request.expected_revision)?;
    let id = canonical(&request.id, "function")?;
    if let Some(binding) = bound(current, &id) {
        return Err(format!(
            "function {id} runs on writes as {binding}; take that away before removing it"
        )
        .into());
    }
    let mut catalogue = current.clone();
    if catalogue.functions.remove(&id).is_none() {
        return Err(format!("the catalogue holds no function {id}").into());
    }
    catalogue.revision = revision;
    drop_unreferenced_artifacts(&mut catalogue);
    checked(request.expected_revision, catalogue)
}

impl NativeRrdClient {
    async fn function_catalogue(&self) -> Result<FunctionCatalogue, RrdError> {
        self.send(false, |session, options| async move {
            self.client
                .call_operation::<FunctionCatalogueRead>(
                    &session,
                    ListFunctionCatalogue {},
                    options,
                )
                .await
        })
        .await
    }

    /// The last revision of each name, removed ones too: what the next must follow.
    async fn function_lineage(
        &self,
        request: ReadFunctionLineage,
    ) -> Result<FunctionLineage, RrdError> {
        self.send(false, |session, options| async move {
            self.client
                .call_operation::<FunctionLineageRead>(&session, request, options)
                .await
        })
        .await
    }

    async fn function_runtimes(&self) -> Result<FunctionRuntimeCatalogue, RrdError> {
        self.send(false, |session, options| async move {
            self.client
                .call_operation::<FunctionRuntimeRead>(&session, ListFunctionRuntimes {}, options)
                .await
        })
        .await
    }

    async fn replace_functions(
        &self,
        replace: ReplaceFunctionCatalogue,
        runtimes: &FunctionRuntimeCatalogue,
    ) -> Result<FunctionsView, RrdError> {
        let stored = self
            .send(true, |session, options| async move {
                self.client
                    .call_operation::<FunctionCatalogueReplace>(&session, replace, options)
                    .await
            })
            .await?;
        functions_view(&stored, runtimes)
    }

    /// The project's functions and the runtimes that can run one.
    pub async fn functions(&self) -> Result<FunctionsView, RrdError> {
        let runtimes = self.function_runtimes().await?;
        functions_view(&self.function_catalogue().await?, &runtimes)
    }

    /// Writes one JavaScript function, new or changed, as the next catalogue revision.
    pub async fn save_function(
        &self,
        request: SaveFunctionRequest,
    ) -> Result<FunctionsView, RrdError> {
        let runtimes = self.function_runtimes().await?;
        let current = self.function_catalogue().await?;
        let lineage = self
            .function_lineage(ReadFunctionLineage {
                functions: [canonical(&request.id, "function")?].into(),
                transaction_bindings: Default::default(),
            })
            .await?;
        let replace = with_function(&current, &runtimes, &lineage, request)?;
        self.replace_functions(replace, &runtimes).await
    }

    /// Removes one function as the next catalogue revision.
    pub async fn remove_function(
        &self,
        request: RemoveFunctionRequest,
    ) -> Result<FunctionsView, RrdError> {
        let runtimes = self.function_runtimes().await?;
        let current = self.function_catalogue().await?;
        let replace = without_function(&current, &request)?;
        self.replace_functions(replace, &runtimes).await
    }

    /// Runs one function on an input and returns what it gave and what it cost.
    pub async fn run_function(
        &self,
        request: RunFunctionRequest,
    ) -> Result<FunctionRunView, RrdError> {
        let execute = ExecuteFunction {
            function_id: canonical(&request.id, "function")?,
            input: typed_value(&request.input),
        };
        execute.validate().map_err(contract_error)?;
        let result = self
            .send(true, |session, options| async move {
                self.client
                    .call_operation::<FunctionExecute>(&session, execute, options)
                    .await
            })
            .await?;
        let receipt = result.receipt;
        Ok(FunctionRunView {
            function_id: receipt.function_id.to_string(),
            output: schema::json_value(&receipt.output),
            invocation_id: receipt.invocation_id.to_string(),
            catalogue_revision: receipt.catalogue_revision,
            fuel_consumed: receipt.fuel_consumed,
            interrupts_consumed: receipt.interrupts_consumed,
            receipt_sha256: receipt.receipt_sha256,
        })
    }
}

#[cfg(test)]
mod tests;
