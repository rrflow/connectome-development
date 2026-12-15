//! Which name a project is served under, for a caller that knows its address
//! and instance. An engine that holds several projects answers only for the
//! one a request names.

use super::{EngramState, Entry};

impl EngramState {
    /// The name the ready `instance` at `endpoint` is served under, if its
    /// engine serves it under one.
    pub fn served_as(&self, endpoint: &str, instance: &str) -> Option<String> {
        self.lock().projects.values().find_map(|tracked| {
            let view = match &tracked.entry {
                Entry::Owned(served) => &served.view,
                Entry::Attached(view) => view,
                _ => return None,
            };
            (view.instance == instance
                && view.endpoint.trim_end_matches('/') == endpoint.trim_end_matches('/'))
            .then(|| view.served_as.clone())
            .flatten()
        })
    }
}
