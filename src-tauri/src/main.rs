#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

use std::{env, path::Path};

use log::info;
use rrd::{
    engram::{scratch::ScratchState, EngramState},
    ssh_forward::SshForwardState,
    RrdClientState,
};
use tauri::{AppHandle, Manager, RunEvent};
use tauri_plugin_log::{Target, TargetKind, TimezoneStrategy};

mod config;
mod diagnostics;
#[cfg(target_os = "macos")]
mod dock;
mod linked_paths;
mod opened;
mod paths;
mod query_files;
mod rrd;
mod stored;
mod window;

/// Keeps a second Connectome from starting: the one that runs opens what the
/// second was asked to, and comes to the front.
fn started_again(app: &AppHandle, arguments: Vec<String>, folder: String) {
    info!("Started again with {arguments:?}");
    opened::request(app, opened::named_in(&arguments, Path::new(&folder)));
    window::show_last(app);
}

fn logging() -> tauri_plugin_log::Builder {
    tauri_plugin_log::Builder::new()
        // The file is small; libraries' own debugging would push out what matters.
        .level(log::LevelFilter::Info)
        .timezone_strategy(TimezoneStrategy::UseUtc)
        .targets([
            Target::new(TargetKind::Stdout),
            Target::new(TargetKind::Webview),
            Target::new(TargetKind::Folder {
                path: paths::logs(),
                file_name: Some("connectome".into()),
            }),
        ])
}

/// Stops every engine and SSH forward this process started.
fn stop_everything(app: &AppHandle) {
    rrd::engram::stop_on_exit(&app.state::<EngramState>());
    app.state::<ScratchState>().end_all();
    let forwards = app.state::<SshForwardState>();
    if let Err(error) = tauri::async_runtime::block_on(forwards.stop_all()) {
        log::error!("Stopping the owned SSH forward failed: {error}");
    }
}

fn main() {
    // WebKitGTK draws nothing through this path on some Linux graphics drivers.
    #[cfg(target_os = "linux")]
    env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");

    let context = tauri::generate_context!();
    let mut builder = tauri::Builder::default();
    // A build that names no update server has no updater: the plugin refuses to
    // start without one.
    let updates = context.config().plugins.0.get("updater");
    if updates.is_some_and(|section| !section.is_null()) {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }

    let app = builder
        .plugin(tauri_plugin_single_instance::init(started_again))
        .plugin(logging().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_deep_link::init())
        .manage(opened::Requested::default())
        .manage(window::LastUsed::default())
        .manage(EngramState::default())
        .manage(ScratchState::default())
        .manage(RrdClientState::default())
        .manage(SshForwardState::default())
        .invoke_handler(tauri::generate_handler![
            config::load_config,
            config::save_config,
            config::backup_config,
            config::set_aside_config,
            config::has_config_backup,
            config::restore_config_backup,
            rrd::engram::rrd_engram_preview,
            rrd::engram::lifecycle::rrd_engram_serve,
            rrd::engram::lifecycle::rrd_engram_status,
            rrd::engram::lifecycle::rrd_engram_stop,
            rrd::engram::lifecycle::rrd_engram_forget,
            rrd::engram::namespaces::rrd_namespaces,
            rrd::engram::namespaces::rrd_namespace_create,
            rrd::engram::namespaces::rrd_namespace_drop,
            rrd::engram::namespaces::rrd_namespace_place,
            rrd::engram::namespaces::rrd_namespace_release,
            rrd::engram::deletion::rrd_project_deletion_plan,
            rrd::engram::deletion::rrd_project_delete,
            rrd::engram::scratch::rrd_scratch_open,
            rrd::engram::scratch::rrd_scratch_discard,
            rrd::engram::scratch::rrd_scratch_sweep,
            diagnostics::runtime_diagnostics_request,
            rrd::rrd_public_request,
            rrd::rrd_connect,
            rrd::rrd_session,
            rrd::rrd_capabilities,
            rrd::rrd_workbench_snapshot,
            rrd::rrd_launch_observe_flight,
            rrd::rrd_read_prompt_flight,
            rrd::rrd_database,
            rrd::rrd_schema,
            rrd::rrd_documentation,
            rrd::rrd_access,
            rrd::rrd_session_permissions,
            rrd::rrd_access_preview,
            rrd::rrd_access_apply,
            rrd::rrd_access_set_password,
            rrd::functions::rrd_functions,
            rrd::functions::rrd_function_save,
            rrd::functions::rrd_function_bind,
            rrd::functions::rrd_function_unbind,
            rrd::functions::rrd_function_remove,
            rrd::functions::rrd_function_run,
            rrd::rrd_storage,
            rrd::rrd_physical_storage,
            rrd::rrd_engram_read,
            rrd::rrd_query,
            rrd::rrd_query_program,
            rrd::rrd_task,
            rrd::rrd_attunement,
            rrd::rrd_configuration,
            rrd::rrd_knowledge_trees,
            rrd::rrd_replace_knowledge_trees,
            rrd::rrd_vector_collections,
            rrd::rrd_vector_points,
            rrd::rrd_vector_search,
            rrd::rrd_vector_map,
            rrd::rrd_vector_quantizations,
            rrd::rrd_vector_quantization_propose,
            rrd::rrd_vector_quantization_apply,
            rrd::rrd_query_index_ensure,
            rrd::rrd_vector_quantization_discard,
            rrd::rrd_vector_compare,
            rrd::rrd_change_preview,
            rrd::rrd_change_commit,
            rrd::rrd_change_discard,
            rrd::rrd_changes,
            rrd::rrd_changes_follow,
            rrd::developer::rrd_developer_features,
            rrd::developer::rrd_developer_feature_set,
            rrd::developer::rrd_project_branches,
            rrd::developer::rrd_metrics,
            rrd::rrd_audit,
            rrd::rrd_audit_export,
            rrd::rrd_query_export,
            rrd::rrd_artifact_save,
            rrd::rrd_backups,
            rrd::rrd_backup_create,
            rrd::rrd_backup_restore,
            rrd::rrd_live_open,
            rrd::rrd_live_close,
            rrd::rrd_disconnect,
            window::toggle_devtools,
            window::new_window,
            opened::take_opened_resources,
            opened::open_query_file,
            query_files::read_query_file,
            query_files::write_query_file,
            query_files::prune_allowed_files,
            query_files::open_in_explorer,
            linked_paths::probe_external_path,
            linked_paths::write_external_text_file,
        ])
        .setup(|app| {
            // macOS says what to open in an event of its own.
            #[cfg(not(target_os = "macos"))]
            {
                let arguments: Vec<String> = env::args().collect();
                let folder = env::current_dir().unwrap_or_default();
                app.state::<opened::Requested>()
                    .add(opened::named_in(&arguments, &folder));
            }
            window::open(app.handle())?;
            Ok(())
        })
        .build(context)
        .expect("Connectome could not start");

    app.run(|app, event| match event {
        #[cfg(target_os = "macos")]
        RunEvent::Ready => dock::offer_new_window(app),
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => opened::request(app, urls),
        RunEvent::Exit => stop_everything(app),
        _ => (),
    })
}
