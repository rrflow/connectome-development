use super::*;
use bindings::{with_binding, without_binding};
use rrd_contract::{FunctionCapability, FunctionRuntimeDescriptor, TransactionMutationKind};

fn runtimes() -> FunctionRuntimeCatalogue {
    FunctionRuntimeCatalogue {
        contract_version: rrd_contract::FUNCTION_CONTRACT_VERSION,
        runtimes: vec![FunctionRuntimeDescriptor {
            runtime: FunctionRuntimeKind::JavaScriptEs2020,
            runtime_profile: canonical("javascript-es2020-json-v1", "profile").unwrap(),
            runtime_build_sha256: sha256_hex(b"a runtime build"),
            artifact_media_type: FunctionArtifactMediaType::JavaScriptUtf8,
            max_artifact_bytes: 64 * 1024,
        }],
        max_functions: 64,
        max_input_bytes: 256 * 1024,
        max_output_bytes: 256 * 1024,
    }
}

fn save(expected_revision: u64, id: &str, source: &str) -> SaveFunctionRequest {
    SaveFunctionRequest {
        expected_revision,
        id: id.into(),
        description: None,
        source: source.into(),
        input_shape: FunctionValueShape::CanonicalValueV1,
        output_shape: FunctionValueShape::Boolean,
        limits: NEW_FUNCTION_LIMITS,
    }
}

/// What the engine answers of its history, given newest first.
fn lineage(history: &[&FunctionCatalogue]) -> FunctionLineage {
    let mut lineage = FunctionLineage {
        catalogue_revision: history.first().map_or(0, |current| current.revision),
        functions: Default::default(),
        transaction_bindings: Default::default(),
    };
    let head = |revision, sha256| FunctionLineageHead { revision, sha256 };
    for catalogue in history {
        for (id, definition) in &catalogue.functions {
            lineage
                .functions
                .entry(id.clone())
                .or_insert_with(|| head(definition.revision, definition.sha256()));
        }
        for (id, binding) in &catalogue.transaction_bindings {
            lineage
                .transaction_bindings
                .entry(id.clone())
                .or_insert_with(|| head(binding.revision, binding.sha256()));
        }
    }
    lineage
}

fn bind(expected_revision: u64, function: &str, event: Option<&str>) -> BindFunctionRequest {
    BindFunctionRequest {
        expected_revision,
        id: "on-note".into(),
        function_id: function.into(),
        mutation: TransactionMutationKind::PutRecord,
        kind: Some("note".into()),
        event: event.map(Into::into),
    }
}

#[test]
fn a_new_function_is_a_whole_valid_catalogue_at_the_next_revision() {
    let replace = with_function(
        &FunctionCatalogue::empty(),
        &runtimes(),
        &lineage(&[]),
        save(0, "allow-claim", "() => true"),
    )
    .unwrap();
    assert_eq!(replace.expected_revision, 0);
    let catalogue = &replace.catalogue;
    catalogue.validate().unwrap();
    assert_eq!(catalogue.revision, 1);
    let definition = &catalogue.functions[&canonical("allow-claim", "function").unwrap()];
    assert_eq!(definition.revision, 1);
    assert_eq!(definition.predecessor_sha256, None);
    // The artifact is the source: its digest, its length and its bytes.
    let artifact = &catalogue.artifacts[definition.runtime.artifact_sha256()];
    assert_eq!(artifact.content_sha256, sha256_hex(b"() => true"));
    assert_eq!(artifact.byte_length, 10);
    assert_eq!(artifact.content_base64, "KCkgPT4gdHJ1ZQ==");
    assert_eq!(artifact.decoded_content().unwrap(), b"() => true");
    // It names the runtime the engine listed, exactly.
    assert_eq!(
        definition.runtime.runtime_build_sha256(),
        runtimes().runtimes[0].runtime_build_sha256
    );
    let view = functions_view(catalogue, &runtimes()).unwrap();
    assert_eq!(view.revision, 1);
    assert_eq!(view.functions[0].source.as_deref(), Some("() => true"));
    assert!(view.bindings.is_empty());
}

#[test]
fn a_changed_function_follows_the_one_it_replaces() {
    let first = with_function(
        &FunctionCatalogue::empty(),
        &runtimes(),
        &lineage(&[]),
        save(0, "allow-claim", "() => true"),
    )
    .unwrap()
    .catalogue;
    let earlier = first.functions.values().next().unwrap().clone();
    let mut request = save(1, "allow-claim", "() => false");
    request.output_shape = FunctionValueShape::Null;
    let second = with_function(&first, &runtimes(), &lineage(&[&first]), request)
        .unwrap()
        .catalogue;
    second.validate().unwrap();
    assert_eq!(second.revision, 2);
    let later = second.functions.values().next().unwrap();
    assert_eq!(later.revision, 2);
    assert_eq!(later.predecessor_sha256, Some(earlier.sha256()));
    // The input did not change, so its schema keeps its revision and digest; the
    // output did, so its schema moves on.
    assert_eq!(later.input_schema_sha256, earlier.input_schema_sha256);
    assert_eq!(later.output_schema.revision, 2);
    assert_ne!(later.output_schema_sha256, earlier.output_schema_sha256);
    // The source it replaced is no longer held.
    assert_eq!(second.artifacts.len(), 1);
    assert!(second.artifacts.contains_key(&sha256_hex(b"() => false")));
}

#[test]
fn a_change_from_a_revision_that_is_not_current_is_refused_here() {
    let first = with_function(
        &FunctionCatalogue::empty(),
        &runtimes(),
        &lineage(&[]),
        save(0, "allow-claim", "() => true"),
    )
    .unwrap()
    .catalogue;
    let stale = with_function(
        &first,
        &runtimes(),
        &lineage(&[&first]),
        save(0, "other", "() => 1"),
    )
    .unwrap_err();
    assert!(
        stale.to_string().contains("is at revision 1, not 0"),
        "{stale}"
    );
    let refused = without_function(
        &first,
        &RemoveFunctionRequest {
            expected_revision: 0,
            id: "allow-claim".into(),
        },
    )
    .unwrap_err();
    assert!(refused.to_string().contains("read it again"), "{refused}");
}

#[test]
fn what_the_engine_would_refuse_is_refused_before_it_is_sent() {
    let empty = FunctionCatalogue::empty();
    assert!(with_function(
        &empty,
        &runtimes(),
        &lineage(&[]),
        save(0, "Not An Id", "() => true")
    )
    .is_err());
    assert!(with_function(&empty, &runtimes(), &lineage(&[]), save(0, "blank", "   ")).is_err());
    let mut heavy = save(0, "heavy", "() => true");
    heavy.limits.max_fuel = 0;
    assert!(with_function(&empty, &runtimes(), &lineage(&[]), heavy).is_err());
    let large = "x".repeat(64 * 1024 + 1);
    let refused =
        with_function(&empty, &runtimes(), &lineage(&[]), save(0, "large", &large)).unwrap_err();
    assert!(
        refused.to_string().contains("the engine accepts 65536"),
        "{refused}"
    );
    let mut none = runtimes();
    none.runtimes.clear();
    assert!(with_function(&empty, &none, &lineage(&[]), save(0, "any", "() => true")).is_err());
}

#[test]
fn removing_a_function_takes_its_source_with_it() {
    let one = with_function(
        &FunctionCatalogue::empty(),
        &runtimes(),
        &lineage(&[]),
        save(0, "first", "() => 1"),
    )
    .unwrap()
    .catalogue;
    let two = with_function(
        &one,
        &runtimes(),
        &lineage(&[&one]),
        save(1, "second", "() => 2"),
    )
    .unwrap()
    .catalogue;
    assert_eq!(two.functions.len(), 2);
    let after = without_function(
        &two,
        &RemoveFunctionRequest {
            expected_revision: 2,
            id: "first".into(),
        },
    )
    .unwrap()
    .catalogue;
    after.validate().unwrap();
    assert_eq!(after.revision, 3);
    assert_eq!(after.functions.len(), 1);
    assert_eq!(after.artifacts.len(), 1);
    assert!(after.artifacts.contains_key(&sha256_hex(b"() => 2")));
    let missing = without_function(
        &after,
        &RemoveFunctionRequest {
            expected_revision: 3,
            id: "first".into(),
        },
    )
    .unwrap_err();
    assert!(
        missing.to_string().contains("holds no function first"),
        "{missing}"
    );
}

#[test]
fn plain_json_becomes_the_engines_typed_value() {
    use serde_json::json;
    assert_eq!(typed_value(&json!(null)), QueryValue::Null);
    assert_eq!(typed_value(&json!(-3)), QueryValue::Integer(-3));
    assert_eq!(
        typed_value(&json!(18_446_744_073_709_551_615_u64)),
        QueryValue::Unsigned(u64::MAX)
    );
    assert_eq!(typed_value(&json!(1.5)), QueryValue::Decimal("1.5".into()));
    let QueryValue::Map(entries) = typed_value(&json!({"a": [true, "x"]})) else {
        panic!("an object is a map")
    };
    assert_eq!(
        entries["a"],
        QueryValue::List(vec![QueryValue::Bool(true), QueryValue::String("x".into())])
    );
}

#[test]
fn base64_is_rfc_4648_with_padding() {
    assert_eq!(base64(b""), "");
    assert_eq!(base64(b"f"), "Zg==");
    assert_eq!(base64(b"fo"), "Zm8=");
    assert_eq!(base64(b"foo"), "Zm9v");
    assert_eq!(base64(b"foobar"), "Zm9vYmFy");
}

#[test]
fn a_function_that_runs_on_writes_is_changed_with_what_runs_it() {
    let written = with_function(
        &FunctionCatalogue::empty(),
        &runtimes(),
        &lineage(&[]),
        save(0, "guard", "() => true"),
    )
    .unwrap()
    .catalogue;
    let bound = with_binding(&written, &lineage(&[&written]), bind(1, "guard", None))
        .unwrap()
        .catalogue;
    let view = functions_view(&bound, &runtimes()).unwrap();
    assert_eq!(view.bindings.len(), 1);
    assert_eq!(view.bindings[0].kind.as_deref(), Some("note"));
    assert_eq!(view.bindings[0].event, None);
    assert_eq!(
        view.functions[0].revision, 1,
        "deciding needs no capability"
    );

    // The binding names the definition by digest, so it moves on with it.
    let before = bound.transaction_bindings.values().next().unwrap().clone();
    let mut request = save(2, "guard", "() => false");
    request.description = Some("Refuses every note.".into());
    let changed = with_function(&bound, &runtimes(), &lineage(&[&bound]), request)
        .unwrap()
        .catalogue;
    let after = changed.transaction_bindings.values().next().unwrap();
    assert_eq!(after.revision, 2);
    assert_eq!(after.predecessor_sha256, Some(before.sha256()));
    let view = functions_view(&changed, &runtimes()).unwrap();
    assert_eq!(
        view.functions[0].description.as_deref(),
        Some("Refuses every note.")
    );

    let refused = without_function(
        &changed,
        &RemoveFunctionRequest {
            expected_revision: 3,
            id: "guard".into(),
        },
    )
    .unwrap_err();
    assert!(refused.to_string().contains("on-note"), "{refused}");
}

#[test]
fn a_function_may_give_events_only_while_a_write_asks_for_one() {
    let may = |catalogue: &FunctionCatalogue, id: &str| {
        catalogue.functions[&canonical(id, "function").unwrap()]
            .capabilities
            .contains(&FunctionCapability::EmitEvent)
    };
    let mut history = vec![
        with_function(
            &FunctionCatalogue::empty(),
            &runtimes(),
            &lineage(&[]),
            save(0, "tell", "(input) => ({})"),
        )
        .unwrap()
        .catalogue,
    ];
    let other = with_function(
        &history[0],
        &runtimes(),
        &lineage(&[&history[0]]),
        save(1, "other", "(input) => ({})"),
    )
    .unwrap()
    .catalogue;
    history.insert(0, other);
    let seen = |history: &[FunctionCatalogue]| lineage(&history.iter().collect::<Vec<_>>());

    let telling = with_binding(
        &history[0],
        &seen(&history),
        bind(2, "tell", Some("note-written")),
    )
    .unwrap()
    .catalogue;
    assert!(may(&telling, "tell") && !may(&telling, "other"));
    history.insert(0, telling);

    // Moved to another function, the first may no longer.
    let moved = with_binding(
        &history[0],
        &seen(&history),
        bind(3, "other", Some("note-written")),
    )
    .unwrap()
    .catalogue;
    assert!(!may(&moved, "tell") && may(&moved, "other"));
    assert_eq!(moved.transaction_bindings.len(), 1);
    history.insert(0, moved);

    let unbound = without_binding(
        &history[0],
        &UnbindFunctionRequest {
            expected_revision: 4,
            id: "on-note".into(),
        },
    )
    .unwrap()
    .catalogue;
    assert!(!may(&unbound, "other"));
    history.insert(0, unbound);

    // Its name, removed, is taken up again where it ended.
    let again = with_binding(&history[0], &seen(&history), bind(5, "tell", None))
        .unwrap()
        .catalogue;
    let binding = again.transaction_bindings.values().next().unwrap();
    assert_eq!(binding.revision, 3);
    assert_eq!(
        binding.predecessor_sha256,
        Some(
            history[1]
                .transaction_bindings
                .values()
                .next()
                .unwrap()
                .sha256()
        )
    );
}
