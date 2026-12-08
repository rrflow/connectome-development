//! Live results through the native client against a real RRD process:
//! changes arrive in cursor order across session renewal and replacement, a
//! live query reports the rows it adds, updates and removes, a subscription
//! ends across an engine restart and resumes from its cursor, and the bounds
//! and refusals hold.

use super::*;
use crate::rrd::client::live::{RrdLiveStream, MAX_LIVE_SUBSCRIPTIONS};
use crate::rrd::client::{
    LiveSink, RrdChangeCommitRequest, RrdChangePreviewRequest, RrdLiveOpenRequest,
};
use crate::rrd::view::live::{LiveAttachment, LiveEventView};
use tokio::sync::mpsc;

/// How long a test waits for the next live event.
const EVENT_TIMEOUT: Duration = Duration::from_secs(30);

fn listener() -> (LiveSink, mpsc::UnboundedReceiver<LiveEventView>) {
    let (sender, events) = mpsc::unbounded_channel();
    (Arc::new(move |event| sender.send(event).is_ok()), events)
}

async fn next(events: &mut mpsc::UnboundedReceiver<LiveEventView>) -> LiveEventView {
    let event = tokio::time::timeout(EVENT_TIMEOUT, events.recv())
        .await
        .expect("a live event arrives in time")
        .expect("the subscription is still delivering");
    // A subscription that ends says why; a test that was waiting for
    // something else fails on the next read, so the reason is kept here.
    if let LiveEventView::Ended { .. } = &event {
        eprintln!("live subscription ended: {event:?}");
    }
    event
}

/// The next event `pick` accepts; the events it passes over are returned too.
async fn until<T>(
    events: &mut mpsc::UnboundedReceiver<LiveEventView>,
    mut pick: impl FnMut(&LiveEventView) -> Option<T>,
) -> (T, Vec<LiveEventView>) {
    let mut passed = Vec::new();
    loop {
        let event = next(events).await;
        if let Some(found) = pick(&event) {
            return (found, passed);
        }
        passed.push(event);
    }
}

async fn subscribed(events: &mut mpsc::UnboundedReceiver<LiveEventView>) -> LiveAttachment {
    until(events, |event| match event {
        LiveEventView::Subscribed { reason, .. } => Some(*reason),
        _ => None,
    })
    .await
    .0
}

fn change(mutation: Value) -> RrdChangePreviewRequest {
    serde_json::from_value(json!({ "mutations": [mutation] })).expect("a contract change")
}

fn document(id: &str, title: &str, valid_from: u64) -> RrdChangePreviewRequest {
    change(json!({
        "mutation": "put_record",
        "reference": { "kind": "document", "id": id },
        "valid_from": valid_from,
        "properties": {
            "title": { "type": "string", "value": title },
            "group": { "type": "string", "value": "live" }
        }
    }))
}

/// Previews and commits one change; returns the cursor it landed at.
async fn commit(client: &NativeRrdClient, request: RrdChangePreviewRequest) -> u64 {
    let preview = client.preview_change(request).await.expect("preview");
    client
        .commit_change(RrdChangeCommitRequest {
            handle: preview.handle,
            operation_sha256: preview.operation_sha256,
        })
        .await
        .expect("commit")
        .last_runtime_cursor
        .expect("a data commit has a runtime cursor")
}

/// The `(cursor, target)` of every change in a `changes` event.
fn changed(event: &LiveEventView) -> Option<Vec<(u64, String)>> {
    match event {
        LiveEventView::Changes { page, .. } => Some(
            page.changes
                .iter()
                .map(|change| (change.cursor, change.mutation.target.clone()))
                .collect(),
        ),
        _ => None,
    }
}

/// Changes delivered until the one at `cursor` arrives.
async fn changes_through(
    events: &mut mpsc::UnboundedReceiver<LiveEventView>,
    cursor: u64,
) -> Vec<(u64, String)> {
    let mut delivered = Vec::new();
    loop {
        if let Some(changes) = changed(&next(events).await) {
            let done = changes.iter().any(|(at, _)| *at == cursor);
            delivered.extend(changes);
            if done {
                return delivered;
            }
        }
    }
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn live_changes_arrive_in_order_across_renewal_and_replacement() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let client = Arc::new(
            NativeRrdClient::connect(engram.connect_request())
                .await
                .expect("connection"),
        );
        let (sink, mut events) = listener();
        let live = client
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Changes,
                    after_cursor: None,
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect("open live changes");
        assert_eq!(live.stream, "changes");
        assert_eq!(subscribed(&mut events).await, LiveAttachment::Opened);

        let first = commit(&client, document("d1", "Document d1", 1)).await;
        let mut delivered = changes_through(&mut events, first).await;

        // A renewal rotates the bearer; the same subscription resumes.
        client.refresh_now(false).await.expect("renew the session");
        assert_eq!(subscribed(&mut events).await, LiveAttachment::Renewed);
        let second = commit(&client, document("d2", "Document d2", 1)).await;
        delivered.extend(changes_through(&mut events, second).await);

        // A replaced session cannot resume the old subscription; a new one
        // continues after the last change handed over.
        client.refresh_now(true).await.expect("replace the session");
        assert_eq!(subscribed(&mut events).await, LiveAttachment::Replaced);
        let third = commit(&client, document("d3", "Document d3", 1)).await;
        delivered.extend(changes_through(&mut events, third).await);

        let cursors: Vec<u64> = delivered.iter().map(|(cursor, _)| *cursor).collect();
        assert!(
            cursors.windows(2).all(|pair| pair[0] < pair[1]),
            "no change repeats and none arrives out of order: {cursors:?}"
        );
        let documents: Vec<&str> = delivered
            .iter()
            .map(|(_, target)| target.as_str())
            .filter(|target| target.starts_with("document:"))
            .collect();
        assert_eq!(documents, ["document:d1", "document:d2", "document:d3"]);
        assert_eq!(cursors.last(), Some(&third));

        client.close_live(&live.handle).await.expect("close");
        let (message, _) = until(&mut events, |event| match event {
            LiveEventView::Ended { message, .. } => Some(message.clone()),
            _ => None,
        })
        .await;
        assert_eq!(message, None, "closed by the operator");
        client
            .close_live(&live.handle)
            .await
            .expect_err("a closed subscription is not open");
        client.close().await.expect("close the connection");
    });
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_live_query_reports_the_rows_it_adds_updates_and_removes() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let client = Arc::new(
            NativeRrdClient::connect(engram.connect_request())
                .await
                .expect("connection"),
        );
        // The first result comes back with the handle; the subscription
        // delivers everything after the cursor it was read at.
        let query = "FROM record:document AT VALID 100 KNOWN HEAD PROJECT id, title";
        let (sink, mut events) = listener();
        let live = client
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Query {
                        query: query.into(),
                        parameters: BTreeMap::new(),
                    },
                    after_cursor: None,
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect("open the live query");
        assert_eq!(live.stream, "query");
        let first = live.first.as_ref().expect("the first result");
        assert_eq!(first.returned_rows, DOCUMENTS as u64);
        assert_eq!(live.after_cursor, first.known_at_cursor);
        assert_eq!(subscribed(&mut events).await, LiveAttachment::Opened);

        let version = live
            .result_identity_version
            .expect("observed query identity version");
        // Corrupt only the continuation identity; these are protocol denial probes.
        for (cursor, supplied) in [
            (live.after_cursor, None),
            (0, None),
            (live.after_cursor, Some(version.wrapping_add(1).max(1))),
        ] {
            let (sink, _) = listener();
            client
                .open_live(
                    RrdLiveOpenRequest {
                        stream: RrdLiveStream::Query {
                            query: query.into(),
                            parameters: BTreeMap::new(),
                        },
                        after_cursor: Some(cursor),
                        result_identity_version: supplied,
                    },
                    sink,
                )
                .await
                .expect_err("missing or stale query baseline identity must not resume");
        }
        client
            .close_live(&live.handle)
            .await
            .expect("close initial query");

        // A live query's parameters reach the engine: the same read, its
        // valid time passed as `$at`, returns the same first result.
        let (sink, _) = listener();
        let bound = client
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Query {
                        query: "FROM record:document AT VALID $at KNOWN HEAD PROJECT id, title"
                            .into(),
                        parameters: BTreeMap::from([("at".into(), QueryValue::Unsigned(100))]),
                    },
                    after_cursor: None,
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect("open a live query with a parameter");
        assert_eq!(
            bound
                .first
                .as_ref()
                .expect("the first result")
                .returned_rows,
            DOCUMENTS as u64
        );
        client
            .close_live(&bound.handle)
            .await
            .expect("close the bound query");
        let (sink, resumed_events) = listener();
        let resumed = client
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Query {
                        query: query.into(),
                        parameters: BTreeMap::new(),
                    },
                    after_cursor: Some(live.after_cursor),
                    result_identity_version: Some(version),
                },
                sink,
            )
            .await
            .expect("resume the exact observed query baseline");
        assert!(
            resumed.first.is_none(),
            "continuation must not replace the baseline"
        );
        assert_eq!(resumed.after_cursor, live.after_cursor);
        assert_eq!(resumed.result_identity_version, Some(version));
        events = resumed_events;
        assert_eq!(subscribed(&mut events).await, LiveAttachment::Opened);

        let rows = |event: &LiveEventView| match event {
            LiveEventView::Rows {
                added,
                updated,
                removed,
                ..
            } if !(added.is_empty() && updated.is_empty() && removed.is_empty()) => Some((
                added
                    .iter()
                    .map(|row| row.identity.clone())
                    .collect::<Vec<_>>(),
                updated
                    .iter()
                    .map(|row| {
                        (
                            row.before.values["title"].clone(),
                            row.after.values["title"].clone(),
                        )
                    })
                    .collect::<Vec<_>>(),
                removed
                    .iter()
                    .map(|row| row.identity.clone())
                    .collect::<Vec<_>>(),
            )),
            _ => None,
        };

        commit(&client, document("e1", "Document e1", 1)).await;
        let ((added, updated, removed), _) = until(&mut events, rows).await;
        assert_eq!(added.len(), 1, "{added:?}");
        assert!(added[0].ends_with(":e1"), "{added:?}");
        assert!(updated.is_empty() && removed.is_empty());

        commit(&client, document("e1", "Document e1, revised", 2)).await;
        let ((added, updated, removed), _) = until(&mut events, rows).await;
        assert_eq!(
            updated,
            [("Document e1".to_owned(), "Document e1, revised".to_owned())]
        );
        assert!(added.is_empty() && removed.is_empty());

        commit(
            &client,
            change(json!({
                "mutation": "retire_data",
                "model": "relational",
                "target": {
                    "identity": "reference",
                    "reference": { "kind": "document", "id": "e1" }
                },
                "effective_at": 3
            })),
        )
        .await;
        let ((added, updated, removed), _) = until(&mut events, rows).await;
        assert_eq!(removed.len(), 1, "{removed:?}");
        assert!(removed[0].ends_with(":e1"), "{removed:?}");
        assert!(added.is_empty() && updated.is_empty());

        client.close().await.expect("close the connection");
        let (message, _) = until(&mut events, |event| match event {
            LiveEventView::Ended { message, .. } => Some(message.clone()),
            _ => None,
        })
        .await;
        assert_eq!(message, None, "disconnecting closes live subscriptions");
    });
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn live_results_end_across_a_restart_and_resume_from_their_cursor() {
    let mut engram = Engram::install_and_serve();
    let (before, mut events, delivered) = tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let before = Arc::new(
            NativeRrdClient::connect(engram.connect_request())
                .await
                .expect("connection before the restart"),
        );
        let (sink, mut events) = listener();
        before
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Changes,
                    after_cursor: None,
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect("open live changes");
        assert_eq!(subscribed(&mut events).await, LiveAttachment::Opened);
        let cursor = commit(&before, document("r1", "Document r1", 1)).await;
        changes_through(&mut events, cursor).await;
        (before, events, cursor)
    });

    engram.restart();
    tauri::async_runtime::block_on(async {
        // The old endpoint is gone: the subscription reports that it ended
        // and that a new connection can resume it.
        let (ended, _) = until(&mut events, |event| match event {
            LiveEventView::Ended { message, retryable } => Some((message.clone(), *retryable)),
            _ => None,
        })
        .await;
        assert!(ended.0.is_some() && ended.1, "{ended:?}");
        drop(before);

        let after = Arc::new(
            NativeRrdClient::connect(engram.connect_request())
                .await
                .expect("connection after the restart"),
        );
        let landed = commit(&after, document("r2", "Document r2", 1)).await;
        let (sink, mut resumed) = listener();
        after
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Changes,
                    after_cursor: Some(delivered),
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect("resume from the last delivered cursor");
        assert_eq!(subscribed(&mut resumed).await, LiveAttachment::Opened);
        let changes = changes_through(&mut resumed, landed).await;
        assert!(changes.iter().all(|(cursor, _)| *cursor > delivered));
        assert!(changes.iter().any(|(_, target)| target == "document:r2"));
        after.close().await.expect("close");
    });
}

/// What Connectome's window meets when a project's engine restarts under it:
/// the live stream ends as retryable; the old connection no longer reaches
/// the engine, which serves the same instance at a new address; and a new
/// session for that instance resumes the stream after the last cursor read.
/// The window reopens the session on its own when the instance is the same
/// (src/features/runtime/session/session.tsx) and keeps reopening the stream
/// until one attaches (src/features/runtime/live/use-live-changes.ts).
#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn a_restarted_engine_keeps_its_instance_and_the_stream_resumes_on_a_new_session() {
    let mut engram = Engram::install_and_serve();
    let instance = engram.instance.clone();
    let address = engram.address;
    let (client, mut events, delivered) = tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let client = Arc::new(
            NativeRrdClient::connect(engram.connect_request())
                .await
                .expect("connection"),
        );
        let (sink, mut events) = listener();
        client
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Changes,
                    after_cursor: None,
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect("open live changes");
        assert_eq!(subscribed(&mut events).await, LiveAttachment::Opened);
        let cursor = commit(&client, document("o1", "Document o1", 1)).await;
        changes_through(&mut events, cursor).await;
        (client, events, cursor)
    });

    engram.restart();
    assert_eq!(engram.instance, instance, "a restart keeps the instance");
    tauri::async_runtime::block_on(async {
        let ((message, retryable), _) = until(&mut events, |event| match event {
            LiveEventView::Ended { message, retryable } => Some((message.clone(), *retryable)),
            _ => None,
        })
        .await;
        assert!(message.is_some() && retryable, "{message:?} {retryable}");
        if engram.address != address {
            let (sink, _) = listener();
            client
                .open_live(
                    RrdLiveOpenRequest {
                        stream: RrdLiveStream::Changes,
                        after_cursor: Some(delivered),
                        result_identity_version: None,
                    },
                    sink,
                )
                .await
                .expect_err("the old address no longer answers");
        }
        drop(client);

        let session = Arc::new(
            NativeRrdClient::connect(engram.connect_request())
                .await
                .expect("a new session for the same instance"),
        );
        let landed = commit(&session, document("o2", "Document o2", 1)).await;
        let (sink, mut reopened) = listener();
        session
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Changes,
                    after_cursor: Some(delivered),
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect("resume after the last cursor read");
        subscribed(&mut reopened).await;
        let changes = changes_through(&mut reopened, landed).await;
        assert!(changes.iter().all(|(cursor, _)| *cursor > delivered));
        assert!(changes.iter().any(|(_, target)| target == "document:o2"));
        assert!(!changes.iter().any(|(_, target)| target == "document:o1"));
        session.close().await.expect("close");
    });
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn live_subscriptions_are_bounded_and_refusals_end_them() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let client = Arc::new(
            NativeRrdClient::connect(engram.connect_request())
                .await
                .expect("connection"),
        );
        let changes = || RrdLiveOpenRequest {
            stream: RrdLiveStream::Changes,
            after_cursor: None,
            result_identity_version: None,
        };

        // A cursor past the head is refused when the subscription opens.
        let (sink, _) = listener();
        client
            .open_live(
                RrdLiveOpenRequest {
                    stream: RrdLiveStream::Changes,
                    after_cursor: Some(u64::MAX / 2),
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect_err("a cursor past the head");

        // A live query the engine cannot run is refused when it opens,
        // because it runs once first.
        let invalid = || RrdLiveStream::Query {
            query: "FROM record:document PROJECT".into(),
            parameters: BTreeMap::new(),
        };
        let (sink, _) = listener();
        client
            .open_live(
                RrdLiveOpenRequest {
                    stream: invalid(),
                    after_cursor: None,
                    result_identity_version: None,
                },
                sink,
            )
            .await
            .expect_err("a query the engine cannot run");
        // With a cursor of its own it is not run first, and the engine parses
        // a live query only when a change arrives: the subscription opens and
        // ends with the engine's reason at the next change.
        let baseline_query = execute_query(
            "FROM record:document AT VALID 100 KNOWN HEAD PROJECT id",
            client.scope(),
            &client.effective_query_budget().await.unwrap(),
        )
        .expect("baseline query");
        let baseline = client
            .send(false, |session, options| {
                let client = &client;
                async move {
                    client
                        .client
                        .execute_query(&session, baseline_query, options)
                        .await
                }
            })
            .await
            .expect("actual engine baseline identity");
        let (sink, mut refused) = listener();
        client
            .open_live(
                RrdLiveOpenRequest {
                    stream: invalid(),
                    after_cursor: Some(baseline.known_at_cursor),
                    result_identity_version: Some(baseline.result_identity_version),
                },
                sink,
            )
            .await
            .expect("an unparsed live query opens");
        commit(&client, document("f1", "Document f1", 1)).await;
        let (ended, _) = until(&mut refused, |event| match event {
            LiveEventView::Ended { message, .. } => Some(message.clone()),
            _ => None,
        })
        .await;
        assert!(ended.is_some(), "the engine's refusal is reported");

        let mut open = Vec::new();
        let mut listeners = Vec::new();
        for _ in 0..MAX_LIVE_SUBSCRIPTIONS {
            let (sink, events) = listener();
            open.push(
                client
                    .open_live(changes(), sink)
                    .await
                    .expect("within the bound"),
            );
            listeners.push(events);
        }
        let (sink, _) = listener();
        let full = client
            .open_live(changes(), sink)
            .await
            .expect_err("over the bound");
        assert!(full.message.contains("already open"), "{full}");
        client
            .close_live(&open.remove(0).handle)
            .await
            .expect("close one");
        listeners.remove(0);
        let (sink, events) = listener();
        open.push(client.open_live(changes(), sink).await.expect("room again"));
        listeners.push(events);
        client
            .close_live("live-unknown")
            .await
            .expect_err("an unknown handle");

        // Disconnecting ends every live subscription.
        client.close().await.expect("close the connection");
        for events in &mut listeners {
            let (message, _) = until(events, |event| match event {
                LiveEventView::Ended { message, .. } => Some(message.clone()),
                _ => None,
            })
            .await;
            assert_eq!(message, None);
        }
    });
}
