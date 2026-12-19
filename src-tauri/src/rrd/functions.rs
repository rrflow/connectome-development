//! The window's commands on the project's functions (`client::functions`).

use super::client::functions::{
    BindFunctionRequest, FunctionRunView, FunctionsView, RemoveFunctionRequest, RunFunctionRequest,
    SaveFunctionRequest, UnbindFunctionRequest,
};
use super::{error::RrdError, RrdClientState};
use tauri::State;

/// The project's functions and the runtimes that can run one.
#[tauri::command]
pub async fn rrd_functions(
    profile: String,
    state: State<'_, RrdClientState>,
) -> Result<FunctionsView, RrdError> {
    state.client(&profile).await?.functions().await
}

/// Writes one function, new or changed, as the next catalogue revision.
#[tauri::command]
pub async fn rrd_function_save(
    profile: String,
    request: SaveFunctionRequest,
    state: State<'_, RrdClientState>,
) -> Result<FunctionsView, RrdError> {
    state.client(&profile).await?.save_function(request).await
}

/// Removes one function as the next catalogue revision.
#[tauri::command]
pub async fn rrd_function_remove(
    profile: String,
    request: RemoveFunctionRequest,
    state: State<'_, RrdClientState>,
) -> Result<FunctionsView, RrdError> {
    state.client(&profile).await?.remove_function(request).await
}

/// Runs a function on a kind of write.
#[tauri::command]
pub async fn rrd_function_bind(
    profile: String,
    request: BindFunctionRequest,
    state: State<'_, RrdClientState>,
) -> Result<FunctionsView, RrdError> {
    state.client(&profile).await?.bind_function(request).await
}

/// Stops running a function on a kind of write.
#[tauri::command]
pub async fn rrd_function_unbind(
    profile: String,
    request: UnbindFunctionRequest,
    state: State<'_, RrdClientState>,
) -> Result<FunctionsView, RrdError> {
    state.client(&profile).await?.unbind_function(request).await
}

/// Runs one function on an input.
#[tauri::command]
pub async fn rrd_function_run(
    profile: String,
    request: RunFunctionRequest,
    state: State<'_, RrdClientState>,
) -> Result<FunctionRunView, RrdError> {
    state.client(&profile).await?.run_function(request).await
}
