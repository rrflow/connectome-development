//! The Documentation view's requests, sent to a real RRD process exactly as
//! a reader would send them: the JSON the view prints, over plain HTTP, with
//! the headers the catalogue names. Nothing here goes through the SDK, so a
//! request that only the SDK could have made right fails.
//!
//! It installs and serves a fresh engram through the product's serve path,
//! loads the lens fixture, and is run by CI's RRD process job with
//! `--ignored`.

use super::*;
use crate::rrd::client::documentation::PREVIEWED_DIGEST;
use crate::rrd::client::{DocumentedCall, RrdDocumentationRequest};
use reqwest::header::{HeaderMap, HeaderValue, AUTHORIZATION, CONTENT_TYPE};

/// The first value stored under `key` anywhere in a response.
fn found<'a>(value: &'a Value, key: &str) -> Option<&'a Value> {
    match value {
        Value::Object(fields) => fields
            .get(key)
            .or_else(|| fields.values().find_map(|field| found(field, key))),
        Value::Array(items) => items.iter().find_map(|item| found(item, key)),
        _ => None,
    }
}

fn text(value: &Value, key: &str) -> String {
    found(value, key)
        .and_then(Value::as_str)
        .unwrap_or_else(|| panic!("the answer has no {key}: {value}"))
        .to_owned()
}

fn header(value: &str) -> HeaderValue {
    HeaderValue::from_str(value).expect("a header value")
}

/// Sends one documented request as it is printed and returns the engine's
/// answer. Anything but a success is a failed example.
async fn send(
    http: &reqwest::Client,
    endpoint: &str,
    call: &DocumentedCall,
    path: &str,
    body: &Value,
    headers: HeaderMap,
) -> Value {
    assert_eq!(
        call.method, "post",
        "{}: every documented request is a POST",
        call.topic
    );
    let response = http
        .post(format!("{endpoint}{path}"))
        .headers(headers)
        .header(CONTENT_TYPE, "application/json")
        .body(serde_json::to_vec(body).expect("a JSON body"))
        .send()
        .await
        .unwrap_or_else(|error| panic!("{}: {error}", call.topic));
    let status = response.status();
    let bytes = response
        .bytes()
        .await
        .unwrap_or_else(|error| panic!("{}: {error}", call.topic));
    let answer: Value = serde_json::from_slice(&bytes).unwrap_or_else(|error| {
        panic!(
            "{}: the answer is not JSON ({status}): {error}: {}",
            call.topic,
            String::from_utf8_lossy(&bytes)
        )
    });
    assert!(
        status.is_success() && found(&answer, "error").is_none_or(Value::is_null),
        "{} was refused ({status}): {answer}",
        call.topic
    );
    answer
}

fn rows(answer: &Value) -> usize {
    found(answer, "rows")
        .and_then(Value::as_array)
        .unwrap_or_else(|| panic!("the answer has no rows: {answer}"))
        .len()
}

/// How many rows a live poll's answer lists under `key`.
fn changed(answer: &Value, key: &str) -> usize {
    found(answer, key)
        .and_then(Value::as_array)
        .unwrap_or_else(|| panic!("the answer has no {key}: {answer}"))
        .len()
}

#[test]
#[ignore = "drives a real RRD process: set RRFLOW_BIN and run with --ignored"]
fn the_documented_requests_work_as_written_against_a_live_engram() {
    let engram = Engram::install_and_serve();
    tauri::async_runtime::block_on(async {
        load_fixture(&engram).await;
        let request = engram.connect_request();
        let endpoint = request.endpoint.clone();
        let (principal, api_key) = read_credential(&request.credential_path).expect("credential");
        let client = NativeRrdClient::connect(request).await.expect("connection");
        let calls = client
            .documentation(RrdDocumentationRequest {
                table: "document".into(),
            })
            .await
            .expect("the documented requests");
        assert_eq!(
            calls.iter().map(|call| call.topic).collect::<Vec<_>>(),
            [
                "session",
                "schema",
                "rows",
                "fields",
                "filter",
                "search-index",
                "search",
                "live",
                "write-begin",
                "write-preview",
                "write-commit"
            ]
        );
        let call = |topic: &str| {
            calls
                .iter()
                .find(|call| call.topic == topic)
                .expect("a documented request")
        };
        let http = reqwest::Client::new();

        // A reader's own session, from the documented request and the
        // credential headers the catalogue names for it.
        let session_call = call("session");
        assert_eq!(session_call.authentication, "api_key");
        let mut credential = HeaderMap::new();
        credential.insert("x-rrd-principal", header(principal.as_str()));
        credential.insert(AUTHORIZATION, header(&format!("ApiKey {}", api_key.0)));
        let lease = send(
            &http,
            &endpoint,
            session_call,
            &session_call.path,
            &session_call.envelope,
            credential,
        )
        .await;
        let mut session = HeaderMap::new();
        session.insert("x-rrd-session", header(&text(&lease, "session_id")));
        session.insert(
            AUTHORIZATION,
            header(&format!("Bearer {}", text(&lease, "token"))),
        );
        let ask = |topic: &'static str| {
            let call = call(topic);
            assert_eq!(call.authentication, "session_bearer", "{topic}");
            send(
                &http,
                &endpoint,
                call,
                &call.path,
                &call.envelope,
                session.clone(),
            )
        };

        // The schema read names the table being documented, in the rrflowQL
        // text the engine sends its catalogue as.
        let schema = ask("schema").await;
        assert!(
            schema["outcome"]["payload"]["schema"]["statements"]
                .as_str()
                .is_some_and(|text| text.contains("TABLE document ")),
            "{schema}"
        );

        // The fixture holds eight documents; none is the example yet.
        assert_eq!(rows(&ask("rows").await), 8);
        assert_eq!(rows(&ask("fields").await), 8);
        assert_eq!(rows(&ask("filter").await), 0);

        // The full-text index, ensured as written; ensuring it again is a
        // replay, not a second index. No fixture document holds the example
        // words yet.
        let ensured = ask("search-index").await;
        assert!(found(&ensured, "full_text").is_some(), "{ensured}");
        assert_eq!(rows(&ask("search").await), 0);

        // The live poll from cursor zero is the baseline: all eight
        // documents arrive as added.
        let baseline = ask("live").await;
        assert_eq!(changed(&baseline, "added"), 8, "{baseline}");

        // The write: begin, preview, then commit exactly what was previewed,
        // completing the two placeholders from the earlier answers.
        let begun = ask("write-begin").await;
        let transaction = text(&begun, "transaction_id");
        let preview_call = call("write-preview");
        let previewed = send(
            &http,
            &endpoint,
            preview_call,
            &preview_call.path.replace("{transaction}", &transaction),
            &preview_call.envelope,
            session.clone(),
        )
        .await;
        let commit_call = call("write-commit");
        let mut commit = commit_call.envelope.clone();
        assert_eq!(commit["payload"]["operation_sha256"], PREVIEWED_DIGEST);
        commit["payload"]["operation_sha256"] = json!(text(&previewed, "operation_sha256"));
        send(
            &http,
            &endpoint,
            commit_call,
            &commit_call.path.replace("{transaction}", &transaction),
            &commit,
            session.clone(),
        )
        .await;

        // The documented reads now see the documented write.
        assert_eq!(rows(&ask("rows").await), 9);
        assert_eq!(rows(&ask("filter").await), 1);

        // Resumed from the baseline's cursor, the live poll answers with
        // only the documented write.
        let live_call = call("live");
        let mut resume = live_call.envelope.clone();
        resume["payload"]["after_cursor"] = found(&baseline, "through_cursor")
            .cloned()
            .expect("the baseline's cursor");
        resume["payload"]["result_identity_version"] = found(&baseline, "result_identity_version")
            .cloned()
            .expect("the baseline's identity version");
        let delta = send(
            &http,
            &endpoint,
            live_call,
            &live_call.path,
            &resume,
            session.clone(),
        )
        .await;
        assert_eq!(changed(&delta, "added"), 1, "{delta}");
        assert_eq!(changed(&delta, "updated"), 0, "{delta}");
        assert_eq!(changed(&delta, "removed"), 0, "{delta}");
        assert!(
            delta.to_string().contains("record:document:example-1"),
            "{delta}"
        );

        // The search ranks the written record, with its score and the words
        // it matched marked in its text.
        let searched = ask("search").await;
        assert_eq!(rows(&searched), 1, "{searched}");
        for evidence in ["_score", "_matched_terms", "_highlight"] {
            assert!(
                found(&searched, evidence).is_some(),
                "{evidence}: {searched}"
            );
        }
        assert_eq!(
            found(&searched, "_highlight").map(|value| &value["value"]),
            Some(&json!("<em>example</em>")),
            "{searched}"
        );
        // The engine answered from the index the guide ensures, not by
        // reading every document.
        let selected = found(&searched, "candidates")
            .and_then(Value::as_array)
            .and_then(|candidates| {
                candidates
                    .iter()
                    .find(|candidate| candidate["selected"] == json!(true))
            })
            .map(|candidate| candidate["name"].clone());
        assert_eq!(
            selected,
            Some(json!("commit_index:document-group-search")),
            "{searched}"
        );
    });
}
