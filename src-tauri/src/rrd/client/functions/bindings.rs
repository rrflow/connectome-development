//! Functions that run on writes.
//!
//! The engine calls this a transaction function binding. Before a write of one
//! kind is committed the function is run on it, in the same transaction: it
//! either decides whether the write may happen, or gives an event that is
//! written with it.
//!
//! A binding names its function by digest, and a function may give events only
//! when its definition says so. Both follow here, in the same replacement of
//! the catalogue, so a person never meets either.

use super::*;
use rrd_contract::{
    FunctionCapability, TransactionFunctionBinding, TransactionFunctionEffect,
    TransactionMutationKind,
};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FunctionBindingView {
    pub id: String,
    pub revision: u64,
    pub function_id: String,
    /// The kind of write, as the contract names it: `put_record` and others.
    pub mutation: TransactionMutationKind,
    /// The one table it is narrowed to; every one of that kind of write without it.
    pub kind: Option<String>,
    /// The kind of event the function gives. Without it the function decides.
    pub event: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BindFunctionRequest {
    pub expected_revision: u64,
    pub id: String,
    pub function_id: String,
    pub mutation: TransactionMutationKind,
    #[serde(default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub event: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UnbindFunctionRequest {
    pub expected_revision: u64,
    pub id: String,
}

pub(super) fn views(catalogue: &FunctionCatalogue) -> Vec<FunctionBindingView> {
    catalogue
        .transaction_bindings
        .values()
        .map(|binding| FunctionBindingView {
            id: binding.binding_id.to_string(),
            revision: binding.revision,
            function_id: binding.function_id.to_string(),
            mutation: binding.mutation,
            kind: binding.kind.as_ref().map(ToString::to_string),
            event: match &binding.effect {
                TransactionFunctionEffect::AppendEvent { kind } => Some(kind.to_string()),
                TransactionFunctionEffect::RequireTrue => None,
            },
        })
        .collect()
}

/// Moves every binding of `function` on to its definition as it is now.
pub(super) fn follow(
    catalogue: &mut FunctionCatalogue,
    function: &CanonicalId,
) -> Result<(), RrdError> {
    let Some(digest) = catalogue
        .functions
        .get(function)
        .map(FunctionDefinition::sha256)
    else {
        return Ok(());
    };
    for binding in catalogue.transaction_bindings.values_mut() {
        if &binding.function_id != function || binding.function_definition_sha256 == digest {
            continue;
        }
        binding.predecessor_sha256 = Some(binding.sha256());
        binding.revision = binding
            .revision
            .checked_add(1)
            .ok_or("the binding's revision cannot grow")?;
        binding.function_definition_sha256.clone_from(&digest);
    }
    Ok(())
}

/// Lets `function` give events exactly when something it is bound to asks for
/// one. A function that may cannot be called from a query, so it is not left so.
fn settle(
    catalogue: &mut FunctionCatalogue,
    function: &CanonicalId,
    gives_events: bool,
) -> Result<(), RrdError> {
    let gives_events = gives_events
        || catalogue.transaction_bindings.values().any(|binding| {
            &binding.function_id == function
                && matches!(
                    binding.effect,
                    TransactionFunctionEffect::AppendEvent { .. }
                )
        });
    let Some(definition) = catalogue.functions.get_mut(function) else {
        return Ok(());
    };
    if definition
        .capabilities
        .contains(&FunctionCapability::EmitEvent)
        != gives_events
    {
        definition.predecessor_sha256 = Some(definition.sha256());
        definition.revision = definition
            .revision
            .checked_add(1)
            .ok_or("the function's revision cannot grow")?;
        if gives_events {
            definition
                .capabilities
                .insert(FunctionCapability::EmitEvent);
        } else {
            definition
                .capabilities
                .remove(&FunctionCapability::EmitEvent);
        }
    }
    follow(catalogue, function)
}

/// The catalogue with one binding written or replaced.
pub(in crate::rrd::client) fn with_binding(
    current: &FunctionCatalogue,
    lineage: &FunctionLineage,
    request: BindFunctionRequest,
) -> Result<ReplaceFunctionCatalogue, RrdError> {
    let revision = next_revision(current, request.expected_revision)?;
    let id = canonical(&request.id, "binding")?;
    let function_id = canonical(&request.function_id, "function")?;
    let kind = request
        .kind
        .map(|kind| canonical(&kind, "table"))
        .transpose()?;
    let effect = match request.event {
        Some(event) => TransactionFunctionEffect::AppendEvent {
            kind: canonical(&event, "event")?,
        },
        None => TransactionFunctionEffect::RequireTrue,
    };
    let mut catalogue = current.clone();
    catalogue.revision = revision;
    let replaced = catalogue.transaction_bindings.remove(&id);
    settle(
        &mut catalogue,
        &function_id,
        matches!(effect, TransactionFunctionEffect::AppendEvent { .. }),
    )?;
    let function_definition_sha256 = catalogue
        .functions
        .get(&function_id)
        .ok_or_else(|| format!("the catalogue holds no function {function_id}"))?
        .sha256();
    let head = lineage.transaction_bindings.get(&id);
    catalogue.transaction_bindings.insert(
        id.clone(),
        TransactionFunctionBinding {
            binding_id: id,
            revision: after(head)?,
            predecessor_sha256: head.map(|head| head.sha256.clone()),
            function_id: function_id.clone(),
            function_definition_sha256,
            mutation: request.mutation,
            kind,
            effect,
            max_attempts: 1,
        },
    );
    // The function it ran before may have given events for it alone.
    if let Some(before) = replaced.filter(|before| before.function_id != function_id) {
        settle(&mut catalogue, &before.function_id, false)?;
    }
    checked(request.expected_revision, catalogue)
}

/// The catalogue with one binding removed. Its function stays.
pub(in crate::rrd::client) fn without_binding(
    current: &FunctionCatalogue,
    request: &UnbindFunctionRequest,
) -> Result<ReplaceFunctionCatalogue, RrdError> {
    let revision = next_revision(current, request.expected_revision)?;
    let id = canonical(&request.id, "binding")?;
    let mut catalogue = current.clone();
    catalogue.revision = revision;
    let removed = catalogue
        .transaction_bindings
        .remove(&id)
        .ok_or_else(|| format!("no function runs on writes as {id}"))?;
    settle(&mut catalogue, &removed.function_id, false)?;
    checked(request.expected_revision, catalogue)
}

impl NativeRrdClient {
    /// Runs a function on a kind of write, as the next catalogue revision.
    pub async fn bind_function(
        &self,
        request: BindFunctionRequest,
    ) -> Result<FunctionsView, RrdError> {
        let runtimes = self.function_runtimes().await?;
        let current = self.function_catalogue().await?;
        let lineage = self
            .function_lineage(ReadFunctionLineage {
                functions: Default::default(),
                transaction_bindings: [canonical(&request.id, "binding")?].into(),
            })
            .await?;
        let replace = with_binding(&current, &lineage, request)?;
        self.replace_functions(replace, &runtimes).await
    }

    /// Stops running a function on a kind of write.
    pub async fn unbind_function(
        &self,
        request: UnbindFunctionRequest,
    ) -> Result<FunctionsView, RrdError> {
        let runtimes = self.function_runtimes().await?;
        let current = self.function_catalogue().await?;
        let replace = without_binding(&current, &request)?;
        self.replace_functions(replace, &runtimes).await
    }
}
