//! The menu of Connectome's icon in the macOS dock.
#![allow(deprecated)]

use std::sync::OnceLock;

use cocoa::{
    appkit::{NSApp, NSMenu, NSMenuItem},
    base::{id, nil},
    foundation::NSString,
};
use objc::{
    class,
    declare::ClassDecl,
    msg_send,
    runtime::{Object, Sel},
    sel, sel_impl,
};
use tauri::AppHandle;

/// The menu calls a function that is given nothing of ours.
static APP: OnceLock<AppHandle> = OnceLock::new();

extern "C" fn new_window(_target: &Object, _selector: Sel, _sender: id) {
    let Some(app) = APP.get() else { return };
    if let Err(error) = crate::window::open(app) {
        log::error!("cannot open a window from the dock: {error}");
    }
}

/// Adds "New Window" to the menu of the icon in the dock, once.
pub fn offer_new_window(app: &AppHandle) {
    if APP.set(app.clone()).is_err() {
        return;
    }
    let Some(mut target) = ClassDecl::new("ConnectomeDockMenuTarget", class!(NSObject)) else {
        return;
    };
    let action = sel!(openNewWindowAction:);
    // SAFETY: this runs on the main thread, where AppKit's objects live. The
    // method has the signature its selector is called with, and the target,
    // the item and the menu are owned by the application until it ends.
    unsafe {
        target.add_method(action, new_window as extern "C" fn(&Object, Sel, id));
        let target: id = msg_send![target.register(), new];
        let text = |text: &str| NSString::alloc(nil).init_str(text);
        let item = NSMenuItem::alloc(nil).initWithTitle_action_keyEquivalent_(
            text("New Window"),
            action,
            text(""),
        );
        let () = msg_send![item, setTarget: target];
        let () = msg_send![item, setEnabled: true];
        let menu: id = NSMenu::new(nil);
        let () = msg_send![menu, addItem: item];
        let () = msg_send![NSApp(), setDockMenu: menu];
    }
}
