import { Channel, type InvokeArgs, invoke, isTauri } from "@tauri-apps/api/core";
import type { AttunementCommand, AttunementReply } from "~/rrflow/attunement";
import type { ConfigurationCommand, ConfigurationReply } from "~/rrflow/configuration";
import type { TaskCommand, TaskReply } from "~/rrflow/tasks";
import type {
	RrdQueryIndexEnsuredView,
	RrdQueryIndexEnsureRequest,
	RrdQueryIndexView,
} from "./client/query-indexes";
import type { QueryParameters } from "./client/query-parameters";
import type { RrdQueryRowView, RrdQueryView } from "./client/query-views";
import type { RrdSchemaView } from "./client/schema-views";
import { callLog } from "./connection/call-log.ts";
import type { TransactionMutation, VectorQuantizationMethod } from "./model";

/*
 * Authenticated RRD session views.
 *
 * RRFlow's Rust SDK (`rrd-client` + `rrd-contract`) owns every RRD wire type
 * and validates each response inside the Tauri process. These interfaces are
 * Connectome view models: the bounded projections `src-tauri/src/rrd/view.rs`
 * serializes for the Database, Vectors, and Storage lenses, and those its
 * `effect`, `history` and `quantization` modules serialize for changes,
 * backups, exports, the changefeed, the audit chain and quantized search
 * generations. The operator credential and the session bearer never cross
 * into the webview; a pending change, a proposed lifecycle step and a held
 * export cross only as opaque handles.
 */

export interface RrdReference {
	kind: string;
	id: string;
}

/**
 * The session policy the engine granted. The native client renews the session
 * before the idle limit passes and opens a new one before the absolute limit,
 * timed on its own monotonic clock, so no expiry instant crosses the boundary.
 */
export interface RrdSessionView {
	idle_timeout_ms: number;
	absolute_timeout_ms: number;
}

export interface RrdCapabilityView {
	name: string;
	contract_version: number;
	status: string;
	limitation: string | null;
}

export interface RrdInstalledEngramView {
	project_id: string;
	engram_id: string;
	instance_id: string;
}

export interface RrdServiceView {
	implementation: string;
	implementation_version: string;
	instance: string;
	deployment_form: string;
	storage_profile: string;
	endpoint_presentation: string;
	installed_engram: RrdInstalledEngramView | null;
	configuration_revision: number;
	configuration_sha256: string;
	capabilities: RrdCapabilityView[];
}

export interface RrdTaskSummaryView {
	task_id: string;
	title: string;
	status: string;
	task_cursor: number;
	known_at_cursor: number;
}

export interface RrdPromptFlightSummaryView {
	flight_id: string;
	status: string;
	provider: string;
	context_mode: string;
	flight_cursor: number;
	known_at_cursor: number;
}

export interface RrdWorkbenchSnapshotView {
	scope: string;
	after_cursor: number;
	truncated: boolean;
	flights: RrdPromptFlightSummaryView[];
}

export interface RrdPromptFlightLaunchView {
	flight_id: string;
	status: string;
	provider: string;
	context_mode: string;
	flight_cursor: number;
	known_at_cursor: number;
	event_count: number;
	idempotent_replay: boolean;
}

export interface RrdPromptFlightEventView {
	ordinal: number;
	at_unix_ms: number;
	elapsed_ms: number;
	stage: string;
	label: string;
	detail: string;
}

export interface RrdFlightReadCounts {
	keys_examined: number;
	key_budget: number;
	point_reads: number;
	range_scans: number;
	values_decoded: number;
	decoded_bytes: number;
}

export interface RrdPromptFlightDetailView {
	scope: string;
	retrieval_cursor: number;
	valid_at: number;
	detail_cursor: number;
	detail_reads: RrdFlightReadCounts;
	context_reads: RrdFlightReadCounts | null;
	stages: {
		kind: string;
		status: string;
		access_path?: string;
		exact: boolean;
		reason: string;
		decision_sha256: string;
	}[];
	uses: { rank: number; reference: RrdReference; score: number; evidence: string[] }[];
	flight_id: string;
	status: string;
	provider: string;
	context_mode: string;
	prompt: string;
	acceptance_marker: string | null;
	cohort_sha256: string;
	created_at_unix_ms: number;
	flight_cursor: number;
	known_at_cursor: number;
	event_count: number;
	context_items: number;
	context_output_bytes: number;
	elapsed_ms: number;
	events: RrdPromptFlightEventView[];
}

export interface RrdConnectionView {
	endpoint: string;
	instance: string;
	principal: string;
	connected_at_unix_ms: number;
	session: RrdSessionView;
	service: RrdServiceView;
}

export type {
	RrdQueryIndexEnsuredView,
	RrdQueryIndexEnsureRequest,
	RrdQueryIndexView,
} from "./client/query-indexes";
export type { RrdSchemaCategory, RrdSchemaDomain, RrdSchemaView } from "./client/schema-views";

/** The engine's `QueryTransactionResult` for one transaction program. */
export interface RrdQueryProgramResult {
	canonical_program: string;
	transaction_id: string;
	read_cursor: number;
	state: "open" | "committed" | "aborted" | "expired";
	mutation_count: number;
	commit?: {
		operation_sha256: string;
		mutation_count: number;
		first_runtime_cursor?: number;
		last_runtime_cursor?: number;
		idempotent_replay: boolean;
	};
}

export interface RrdTableView {
	name: string;
	model: string;
	mode: string;
}

export interface RrdModelView {
	id: string;
	kind: string;
	property_count: number;
	required_property_count: number;
	constraint_count: number;
}

export interface RrdNodeView {
	id: string;
	kind: string;
	key: string;
	label: string;
	valid_from_unix_ms: number;
	properties: Record<string, string>;
	/** Index into `RrdGraphView.clusters`. */
	cluster: number;
}

/**
 * A group of records linked more densely to each other than to the rest of
 * the engram. Connectome computes clusters from the relations to color the
 * graph; they are not engram data.
 */
export interface RrdClusterView {
	id: number;
	size: number;
	/** The member with the most relations, which names the cluster. */
	anchor: string;
	label: string;
}

export interface RrdEdgeView {
	id: string;
	kind: string;
	from: string;
	to: string;
}

export interface RrdGraphView {
	valid_at_unix_ms: number;
	known_at_cursor: number;
	nodes: RrdNodeView[];
	edges: RrdEdgeView[];
	/** Records and relations the engine holds; it may send fewer, the most linked first. */
	records_total?: number;
	relations_total?: number;
	/** Largest first. */
	clusters: RrdClusterView[];
}

export interface RrdSectionView {
	id: string;
	authority: string;
	coverage: string;
	row_count: number;
	known_at_cursor: number;
}

export interface RrdDatabaseView {
	observed_at_unix_ms: number;
	runtime_cursor: number;
	schema_revision: number | null;
	tables: RrdTableView[];
	models: RrdModelView[];
	graph: RrdGraphView;
	sections: RrdSectionView[];
}

export type {
	RrdQueryAnalysisView,
	RrdQueryExecutionView,
	RrdQueryPlanCandidateView,
	RrdQueryPlanView,
	RrdQueryReadEvidenceView,
	RrdQueryReadPathView,
	RrdQueryRowView,
	RrdQueryValue,
	RrdQueryView,
} from "./client/query-views";

export interface RrdNamedVectorView {
	name: string;
	field: string;
	kind: string;
	dimensions: number;
	metric: string;
	memory_tier: string;
	embedding_model: string | null;
	embedding_model_digest: string | null;
}

export interface RrdCollectionView {
	collection_id: string;
	generation: number;
	updated_at_unix_ms: number;
	configuration_sha256: string;
	payload_indexes: number;
	vectors: RrdNamedVectorView[];
}

export interface RrdVectorCollectionsView {
	revision: number;
	collections: RrdCollectionView[];
}

/** Safe native projection of the Rust knowledge-tree contract. Secret values
 * and project/scope selection never enter these renderer requests. */
export interface RrdKnowledgeEndpointView {
	id: string;
	class: "vector_store";
	kind: "local" | "self_hosted" | "subscription" | "api";
	endpoint: { kind: "url"; url: string };
	service_id: string;
	manifest_sha256: string | null;
	credential: { provider: string; name: string } | null;
	placement: string | null;
	footprint: {
		memory_bytes: number;
		gpu: { kind: "none" } | { kind: "required"; memory_bytes: number };
	};
	limits: { max_concurrency: number; timeout_ms: number; max_input_bytes: number };
}

export type RrdKnowledgePathBindingView =
	| { kind: "group" }
	| { kind: "native"; collection_id: string; vector_name: string }
	| {
			kind: "external";
			provider_id: string;
			endpoint: RrdKnowledgeEndpointView;
			namespace: string | null;
			index: string | null;
			collection: string | null;
	  };

export interface RrdKnowledgePathView {
	id: string;
	name: string;
	parent_id: string | null;
	binding: RrdKnowledgePathBindingView;
}

export interface RrdKnowledgeTreeView {
	id: string;
	name: string;
	paths: RrdKnowledgePathView[];
}

export interface RrdKnowledgeTreeCatalogueView {
	contract_version: number;
	project_id: string;
	scope: string;
	revision: number;
	trees: RrdKnowledgeTreeView[];
}

export interface RrdReplaceKnowledgeTreesRequest {
	expected_instance: string;
	expected_revision: number;
	trees: RrdKnowledgeTreeView[];
}

export interface RrdReplaceKnowledgeTreesView {
	catalogue: RrdKnowledgeTreeCatalogueView;
	idempotent_replay: boolean;
}

export interface RrdPointView {
	reference: RrdReference;
	subject: RrdReference;
	source_cursor: number;
	value_kind: string;
	dimensions: number;
	norm: number;
	preview: number[];
	payload: Record<string, string>;
}

export interface RrdVectorPointsView {
	collection_id: string;
	vector_name: string;
	known_at_cursor: number;
	keys_examined: number;
	points: RrdPointView[];
	next_after: RrdReference | null;
	truncated: boolean;
}

export interface RrdHitView {
	reference: RrdReference;
	subject: RrdReference;
	score: number;
	source_cursor: number;
}

export interface RrdVectorSearchView {
	query: RrdReference;
	access_path: string;
	exact: boolean;
	known_at_cursor: number;
	keys_examined: number;
	/** Vectors the search read at full precision. */
	canonical_candidates: number;
	/** Candidates the engine's plan expected to score. */
	selected_candidates: number;
	/** Candidates the exact scorer reranked; 0 for an exact search. */
	exact_rerank: number;
	/** Points written after the generation, searched exactly beside it. */
	overlay_candidates: number;
	/** The quantized generation an approximate search read. */
	selected_generation: number | null;
	loaded_artifact_bytes: number;
	hits: RrdHitView[];
}

/** One quantized search generation of a named vector. */
export interface RrdGenerationView {
	artifact_id: string;
	collection_id: string;
	vector_name: string;
	method: VectorQuantizationMethod;
	state: "ready" | "active" | "retired";
	generation: number;
	source_cursor: number;
	indexed_vectors: number;
	packed_vector_bytes: number;
	full_precision_vector_bytes: number;
	auxiliary_bytes: number;
	maximum_compression_ratio: number;
	configuration_sha256: string;
	artifact_sha256: string;
	object_sha256: string;
	object_length: number;
	built_at_unix_ms: number;
	lifecycle_revision: number;
}

/** The generations of one named vector, by artifact and then newest first. */
export interface RrdQuantizationsView {
	collection_id: string;
	vector_name: string;
	lifecycle_revision: number;
	generations: RrdGenerationView[];
	/** The engine returned as many as were asked for; there may be more. */
	truncated: boolean;
}

/** One lifecycle step as the webview proposes it. */
export type RrdQuantizationStep =
	| {
			step: "build";
			collection_id: string;
			vector_name: string;
			method: VectorQuantizationMethod;
	  }
	| { step: "activate" | "retire"; artifact_id: string; generation: number };

/**
 * A lifecycle step held natively under `handle`. `request` is exactly what
 * applying it sends, scope and key budget included.
 */
export interface RrdQuantizationProposalView {
	handle: string;
	step: RrdQuantizationStep["step"];
	operation: string;
	request: Record<string, unknown>;
}

export interface RrdQuantizationAppliedView {
	step: RrdQuantizationStep["step"];
	generation: RrdGenerationView;
	/** The engine had already applied this step and returned its recorded result. */
	idempotent_replay: boolean;
	/** For a build: the vector versions it encoded and the keys it read. */
	selected_versions: number | null;
	keys_examined: number | null;
}

/** One side of a comparison, without the query point, timed natively. */
export interface RrdComparedSearchView {
	search: RrdVectorSearchView;
	round_trip_ms: number;
}

/** Exact and approximate search for one example, side by side. */
export interface RrdVectorCompareView {
	query: RrdReference;
	top_k: number;
	exact: RrdComparedSearchView;
	/** Absent when the engine refused to search approximately. */
	approximate: RrdComparedSearchView | null;
	/** The engine's reason, when it refused. */
	approximate_refusal: string | null;
	/** Approximate hits that are exact neighbours, counting ties at the cut. */
	matched: number;
	recall: number | null;
	/** Both searches read the engram at the same cursor. */
	same_cursor: boolean;
}

export interface RrdMapPointView {
	reference: RrdReference;
	subject: RrdReference;
}

export interface RrdMapLinkView {
	/** Indexes into `RrdVectorMapView.points`; `to` is among `from`'s nearest. */
	from: number;
	to: number;
	/** 1 for the nearest neighbour. */
	rank: number;
	score: number;
}

/** Every drawn point with its nearest neighbours from the engine's exact search. */
export interface RrdVectorMapView {
	collection_id: string;
	vector_name: string;
	points: RrdMapPointView[];
	links: RrdMapLinkView[];
	/** Neighbours requested for each point. */
	neighbours: number;
	/** The collection holds more points than the map draws. */
	truncated: boolean;
	/** Points whose value kind cannot be searched by example. */
	unsearchable: number;
	searches: number;
	exact: boolean;
	keys_examined: number;
	known_at_cursor_min: number;
	known_at_cursor_max: number;
	elapsed_ms: number;
}

/** Progress of a similarity-map build, streamed while its searches run. */
export interface RrdVectorMapProgressView {
	/** Exact searches finished. */
	searched: number;
	/** Exact searches the map needs: one per searchable point. */
	total: number;
	/**
	 * The points the map draws, sent once with the first message, so a lens can
	 * resolve its records to points before the searches finish.
	 */
	points: RrdMapPointView[] | null;
	/** The collection holds more points than the map draws. */
	truncated: boolean;
}

export interface RrdVectorArtifactView {
	kind: string;
	projection_id: string;
	generation: number;
	source_cursor: number;
	object_length: number;
	media_type: string;
	published_at_unix_ms: number;
}

export type RrdMetricUnit = "count" | "bytes" | "ratio";

export interface RrdMetricView {
	id: string;
	label: string;
	unit: RrdMetricUnit;
	value: number;
	/** Ceiling for a fill gauge, such as a cache capacity or a flush trigger. */
	limit: number | null;
	/** Cumulative since the engine process opened its store. */
	cumulative: boolean;
}

export interface RrdMetricGroupView {
	id: string;
	label: string;
	metrics: RrdMetricView[];
	notes: string[];
}

/** The engine's process-local storage observation; not part of the read stamp. */
export interface RrdPhysicalStorageView {
	observed_at_unix_ms: number;
	profile: string;
	evidence_level: string;
	headline: RrdMetricView[];
	groups: RrdMetricGroupView[];
	/** rrflowCLD's state, when the engine reported it. */
	cold_tier?: RrdColdTierStateView;
}

/** rrflowCLD as typed state, so a view never reads meaning out of a note. */
export interface RrdColdTierStateView {
	enabled: boolean;
	pending: boolean;
	through_cursor: number;
	files: number;
	/** Why publication stopped, in plain words, when it has. */
	stopped: string | null;
}

export interface RrdStorageView {
	observed_at_unix_ms: number;
	storage_profile: string;
	backend: string;
	runtime_cursor: number;
	claim_sequence: number;
	control_sequence: number;
	catalogue_revision: number;
	schema_revision: number | null;
	runtime_manifest_sha256: string;
	change_head_cursor: number;
	oldest_retained_cursor: number | null;
	retention_leases: number;
	retention_pins: number;
	vector_artifacts: RrdVectorArtifactView[];
	query_indexes: RrdQueryIndexView[];
	physical: RrdPhysicalStorageView;
}

/** What one mutation writes, as a preview or a change row renders it. */
export interface RrdMutationView {
	/** The mutation's wire name, such as `put_record` or `retire_data`. */
	operation: string;
	/** `kind:id` for a record or relation; the event kind; `schema`. */
	target: string;
	/** A relation's `from → to`, or the subject the mutation attaches to. */
	subject: string | null;
	properties: Record<string, string>;
}

/** The read-your-writes snapshot behind a preview: its read stamp and size. */
export interface RrdProspectiveView {
	valid_at_unix_ms: number;
	known_at_cursor: number;
	schema_revision: number;
	read_manifest_sha256: string;
	selected_versions: number;
	keys_examined: number;
	entries: number;
}

/**
 * A previewed change waiting for the operator. Commit it with `handle` and the
 * `operation_sha256` shown; the native process commits exactly the previewed
 * mutations. A newer preview on the same connection replaces it.
 */
export interface RrdChangePreviewView {
	handle: string;
	operation_sha256: string;
	read_cursor: number;
	mutations: RrdMutationView[];
	prospective: RrdProspectiveView;
	timeout_ms: number;
}

export interface RrdCommitReceiptView {
	operation_sha256: string;
	mutation_count: number;
	first_claim_sequence: number;
	last_claim_sequence: number;
	runtime_commit_sha256: string | null;
	first_runtime_cursor: number | null;
	last_runtime_cursor: number | null;
	/** The engine answered with the receipt of a commit it had already made. */
	idempotent_replay: boolean;
}

export interface RrdChangeView {
	cursor: number;
	commit_sha256: string;
	commit_ordinal: number;
	at_unix_ms: number;
	actor: string;
	family: "data" | "claim";
	mutation: RrdMutationView;
	change_sha256: string;
	previous_change_sha256: string | null;
}

export interface RrdChangesView {
	requested_after_cursor: number;
	through_cursor: number;
	head_cursor: number;
	has_more: boolean;
	validation_method: string;
	change_reads: number;
	proof_nodes: number;
	changes: RrdChangeView[];
}

export interface RrdChangesFollowView {
	/** No change arrived before the wait ended. */
	timed_out: boolean;
	waited_ms: number;
	page: RrdChangesView;
}

export interface RrdAuditRecordView {
	sequence: number;
	at_unix_ms: number;
	principal: string | null;
	/** The security action, such as `transaction_commit`. */
	action: string;
	/** `kind:id` segments joined by `/`. */
	resource: string;
	request_id: string;
	operation_id: string;
	phase: "authorized" | "completed";
	decision: "allowed" | "denied" | "failed";
	status_code: number;
	audit_sha256: string;
	previous_audit_sha256: string | null;
}

export interface RrdAuditView {
	requested_after_sequence: number;
	through_sequence: number;
	chain_anchor_sha256: string | null;
	chain_head_sha256: string | null;
	records: RrdAuditRecordView[];
}

/**
 * The installed engram's authority record. The engine contract still names it
 * "engram" (`EngramSnapshot`, read with `engram-read`); Connectome presents it
 * as an engram. Every field is the engine's own.
 */
export interface RrdEngramActivityPolicyView {
	idle_after_ms: number;
	stale_after_ms: number;
	neglected_after_ms: number;
}

export interface RrdEngramAuthorityResourceView {
	id: string;
	/** The resource kind, such as `project`, `instance` or `node`. */
	kind: string;
	parent_ids: string[];
	name: string;
	spec_sha256: string;
	desired: { generation: number; spec_sha256: string; updated_at_unix_ms: number } | null;
	observed: {
		generation: number;
		/** `pending`, `ready`, `degraded`, `failed` or `retired`. */
		status: string;
		observed_at_unix_ms: number;
		evidence_sha256: string;
		error: string | null;
	} | null;
	secret_reference_ids: string[];
	created_at_unix_ms: number;
	updated_at_unix_ms: number;
}

export interface RrdEngramAuthorityReceiptView {
	id: string;
	resource_id: string;
	operation_id: string;
	lease_epoch: number;
	/** `desired_accepted`, `assigned`, `applied`, `observed`, `completed` or `failed`. */
	boundary: string;
	at_unix_ms: number;
	evidence_sha256: string;
}

export interface RrdEngramAuthorityView {
	catalogue_sha256: string;
	resources: RrdEngramAuthorityResourceView[];
	receipts: RrdEngramAuthorityReceiptView[];
	idempotency_binding_count: number;
}

export interface RrdEngramInstanceView {
	id: string;
	desired: {
		generation: number;
		/** `running`, `stopped` or `absent`. */
		phase: string;
		deployment_ref: string;
		version: string;
		configuration_sha256: string;
		updated_at_unix_ms: number;
	};
	observed: {
		generation: number;
		/**
		 * `unknown`, `provisioning`, `starting`, `running`, `stopping`, `stopped`,
		 * `deleting`, `absent` or `failed`.
		 */
		phase: string;
		version: string | null;
		process_id: number | null;
		observed_at_unix_ms: number;
		evidence_sha256: string | null;
		error: string | null;
	};
	activity: {
		last_meaningful_runtime_at_unix_ms: number | null;
		last_heartbeat_at_unix_ms: number | null;
		/** `unknown`, `active`, `idle`, `stale` or `neglected`. */
		class: string;
		evaluated_at_unix_ms: number;
	};
}

export interface RrdEngramOperationView {
	id: string;
	instance_id: string;
	/** `provision`, `start`, `stop`, `restart`, `upgrade` or `delete`. */
	kind: string;
	desired_generation: number;
	request_sha256: string;
	/** `pending`, `leased`, `prepared`, `applied`, `succeeded`, `failed` or `superseded`. */
	state: string;
	attempts: number;
	created_at_unix_ms: number;
	updated_at_unix_ms: number;
	lease: {
		owner: string;
		epoch: number;
		acquired_at_unix_ms: number;
		expires_at_unix_ms: number;
	} | null;
	receipts: {
		/** `prepared`, `applied`, `completed` or `failed`. */
		boundary: string;
		lease_epoch: number;
		at_unix_ms: number;
		evidence_sha256: string;
	}[];
	error: string | null;
}

export interface RrdEngramView {
	format_version: number;
	id: string;
	revision: number;
	created_at_unix_ms: number;
	updated_at_unix_ms: number;
	activity_policy: RrdEngramActivityPolicyView;
	authority: RrdEngramAuthorityView;
	instances: RrdEngramInstanceView[];
	/** In the engine's own order. */
	operations: RrdEngramOperationView[];
	idempotency_binding_count: number;
}

export interface RrdArchiveView {
	archive_sha256: string;
	action_count: number;
	standalone_claims: number;
	runtime_commits: number;
	runtime_mutations: number;
	payload_bytes: number;
	claim_sequence: number;
	runtime_cursor: number;
}

/** How a backup carries one family of engram state. */
export interface RrdCoverageView {
	family: string;
	coverage: "included" | "referenced_only" | "rebuild_required" | "excluded";
}

export interface RrdBackupView {
	backup_sha256: string;
	label: string;
	created_at_unix_ms: number;
	application_complete: boolean;
	archive: RrdArchiveView;
	coverage: RrdCoverageView[];
}

export interface RrdBackupsView {
	revision: number;
	catalogue_sha256: string;
	archives_verified: boolean;
	backups: RrdBackupView[];
}

export interface RrdBackupCreatedView {
	backup: RrdBackupView;
	catalogue_revision: number;
	catalogue_sha256: string;
	idempotent_replay: boolean;
}

/** A backup restored into its own verified root; the engram is not replaced. */
export interface RrdRestoreView {
	backup_sha256: string;
	restore_id: string;
	inventory: RrdArchiveView;
	reopened: boolean;
	idempotent_replay: boolean;
}

/** A verified export the native process holds until it is saved. */
export interface RrdArtifactView {
	handle: string;
	media_type: string;
	file_name: string;
	bytes: number;
	sha256: string;
}

export interface RrdQueryExportView {
	artifact: RrdArtifactView;
	profile: string;
	canonical_query: string;
	known_at_cursor: number;
	schema_revision: number;
	read_manifest_sha256: string;
	rows: number;
	columns: number;
	row_groups: number;
	elapsed_micros: number;
}

export interface RrdAuditExportView {
	artifact: RrdArtifactView;
	requested_after_sequence: number;
	through_sequence: number;
	record_count: number;
	chain_anchor_sha256: string | null;
	chain_head_sha256: string | null;
}

export interface RrdSavedArtifactView {
	path: string;
	bytes: number;
	sha256: string;
}

/** What a live subscription follows. */
export type RrdLiveStream =
	| { kind: "changes" }
	| { kind: "query"; query: string; parameters?: QueryParameters };

export interface RrdLiveView {
	handle: string;
	stream: "changes" | "query";
	/** The cursor the subscription delivers after. */
	after_cursor: number;
	/** Engine-observed identity version to retain with a query continuation cursor. */
	result_identity_version: number | null;
	/** A live query's first result, read at `after_cursor`, when opened without a cursor. */
	first: RrdQueryView | null;
}

export interface RrdRowChangeView {
	before: RrdQueryRowView;
	after: RrdQueryRowView;
}

/**
 * Why a subscription was attached to a connection: first opened, resumed after
 * a lost connection or a session renewal, or continued by a new subscription
 * after the session was replaced.
 */
export type RrdLiveAttachment = "opened" | "reconnected" | "renewed" | "replaced";

/**
 * One live event, in cursor order. A change never repeats; after a reconnect a
 * live-query delta can overlap the one before it, so rows apply by identity.
 */
export type RrdLiveEventView =
	| {
			event: "subscribed";
			reason: RrdLiveAttachment;
			generation: number;
			acknowledged_cursor: number;
			head_cursor: number;
	  }
	| { event: "changes"; from_cursor: number; through_cursor: number; page: RrdChangesView }
	| {
			event: "rows";
			from_cursor: number;
			through_cursor: number;
			head_cursor: number;
			added: RrdQueryRowView[];
			updated: RrdRowChangeView[];
			removed: RrdQueryRowView[];
	  }
	/** Closed by the operator (`message` is null) or stopped by a failure. */
	| { event: "ended"; message: string | null; retryable: boolean };

export interface RrdConnectRequest {
	/** Loopback HTTP origin of the RRD service. */
	endpoint: string;
	/** Instance identity confirmed by the public capability handshake. */
	instance: string;
	/** Installed operator credential file; read only by the native process. */
	credential_path: string;
}

export interface RrdVectorPointsRequest {
	collection_id: string;
	vector_name: string;
	after: RrdReference | null;
	limit: number;
}

export interface RrdVectorMapRequest {
	collection_id: string;
	vector_name: string;
}

export interface RrdVectorSearchRequest {
	collection_id: string;
	vector_name: string;
	example: RrdReference;
	top_k: number;
}

export interface RrdLaunchObserveFlightRequest {
	prompt: string;
	context_mode?: "fresh" | "pruned";
	acceptance_marker?: string;
}

export interface RrdReadPromptFlightRequest {
	flight_id: string;
}

export interface RrdExternalPathProbeRequest {
	path: string;
}

export interface RrdExternalPathProbeView {
	path: string;
	connected: boolean;
	is_directory: boolean | null;
	size_bytes: number | null;
	modified_at_unix_ms: number | null;
	message: string | null;
}

export interface RrdWriteExternalTextFileRequest {
	path: string;
	content: string;
	create_parent_dirs: boolean;
}

export interface RrdVectorCompareRequest {
	collection_id: string;
	vector_name: string;
	example: RrdReference;
	/** Neighbours to compare, not counting the query point. */
	top_k: number;
	/** Candidates the approximate search reranks exactly: more than `top_k`. */
	exact_rerank: number;
}

/**
 * Where the engine's parser refused a query a command sent: `offset` counts
 * UTF-16 code units into the query, and `reason` is the parser's own words.
 */
export interface RrdQueryError {
	offset: number;
	reason: string;
}

/**
 * A failed native RRD command. `retryable` is the engine's own classification:
 * it marks a transient storage conflict retryable, such as a diagnostic read
 * that requests landing meanwhile kept changing. `query` locates a parse
 * refusal of the query the command sent.
 */
export class RrdCommandError extends Error {
	readonly retryable: boolean;
	readonly query: RrdQueryError | null;

	constructor(message: string, retryable: boolean, query: RrdQueryError | null = null) {
		super(message);
		this.name = "RrdCommandError";
		this.retryable = retryable;
		this.query = query;
	}
}

/** Whether a failure is the engine asking to be asked again later. */
export function isRetryable(error: unknown): boolean {
	return error instanceof RrdCommandError && error.retryable;
}

/** Where the engine refused a query, when a failure is that refusal. */
export function queryRefusal(error: unknown): RrdQueryError | null {
	return error instanceof RrdCommandError ? error.query : null;
}

/** A native command's failure as an `Error`. */
function commandError(error: unknown): Error {
	if (typeof error === "object" && error !== null && "message" in error) {
		const retryable = "retryable" in error && error.retryable === true;
		const query =
			"query" in error && typeof error.query === "object" && error.query !== null
				? (error.query as RrdQueryError)
				: null;
		return new RrdCommandError(String(error.message), retryable, query);
	}
	return error instanceof Error ? error : new Error(String(error));
}

/**
 * Invokes a native RRD command, turning its error into an `Error`, and records
 * the call in this window's call log when the person has turned it on.
 */
export async function call<T>(command: string, args?: InvokeArgs): Promise<T> {
	const startedAt = Date.now();
	const clock = performance.now();
	try {
		const answer = await invoke<T>(command, args);
		callLog.record(command, startedAt, performance.now() - clock, null);
		return answer;
	} catch (error) {
		const failure = commandError(error);
		callLog.record(command, startedAt, performance.now() - clock, {
			message: failure.message,
			retryable: isRetryable(failure),
		});
		throw failure;
	}
}

export async function probeExternalPath(
	request: RrdExternalPathProbeRequest,
): Promise<RrdExternalPathProbeView> {
	if (!isTauri()) {
		return {
			path: request.path,
			connected: false,
			is_directory: null,
			size_bytes: null,
			modified_at_unix_ms: null,
			message: "Path probing requires native Connectome",
		};
	}
	return call<RrdExternalPathProbeView>("probe_external_path", { request });
}

export async function writeExternalTextFile(
	request: RrdWriteExternalTextFileRequest,
): Promise<void> {
	if (!isTauri()) {
		throw new Error("External file writes require native Connectome");
	}
	await call<void>("write_external_text_file", { request });
}

/** One authenticated RRD session held by Connectome's native process. */
export class RrdSessionClient {
	constructor(readonly profile: string) {}
	private call<T>(command: string, args?: InvokeArgs): Promise<T> {
		return call<T>(command, { ...args, profile: this.profile });
	}

	private requireNative() {
		if (!isTauri()) {
			throw new Error("Authenticated RRD sessions require the native Connectome client");
		}
	}

	async connect(request: RrdConnectRequest): Promise<RrdConnectionView> {
		this.requireNative();
		const connection = await this.call<RrdConnectionView>("rrd_connect", { request });
		if (
			connection.instance !== request.instance ||
			connection.service.instance !== request.instance
		) {
			throw new Error("RRD session changed the requested instance identity");
		}
		return connection;
	}

	/** The live native session, if one survives from an earlier visit. */
	async current(): Promise<RrdConnectionView | null> {
		this.requireNative();
		return this.call<RrdConnectionView | null>("rrd_session");
	}

	async configuration(request: ConfigurationCommand): Promise<ConfigurationReply> {
		this.requireNative();
		return this.call<ConfigurationReply>("rrd_configuration", { request });
	}

	async attunement(request: AttunementCommand): Promise<AttunementReply> {
		this.requireNative();
		return this.call<AttunementReply>("rrd_attunement", { request });
	}

	async task(request: TaskCommand): Promise<TaskReply> {
		this.requireNative();
		return this.call<TaskReply>("rrd_task", { request });
	}

	async capabilities(): Promise<RrdServiceView> {
		this.requireNative();
		return this.call<RrdServiceView>("rrd_capabilities");
	}

	async workbenchSnapshot(afterCursor: number): Promise<RrdWorkbenchSnapshotView> {
		this.requireNative();
		return this.call<RrdWorkbenchSnapshotView>("rrd_workbench_snapshot", { afterCursor });
	}

	async launchObserveFlight(
		request: RrdLaunchObserveFlightRequest,
	): Promise<RrdPromptFlightLaunchView> {
		this.requireNative();
		return this.call<RrdPromptFlightLaunchView>("rrd_launch_observe_flight", { request });
	}

	async readPromptFlight(
		request: RrdReadPromptFlightRequest,
	): Promise<RrdPromptFlightDetailView> {
		this.requireNative();
		return this.call<RrdPromptFlightDetailView>("rrd_read_prompt_flight", { request });
	}

	async schema(): Promise<RrdSchemaView> {
		this.requireNative();
		return this.call<RrdSchemaView>("rrd_schema");
	}

	async database(): Promise<RrdDatabaseView> {
		this.requireNative();
		return this.call<RrdDatabaseView>("rrd_database");
	}

	async storage(): Promise<RrdStorageView> {
		this.requireNative();
		return this.call<RrdStorageView>("rrd_storage");
	}

	async physicalStorage(): Promise<RrdPhysicalStorageView> {
		this.requireNative();
		return this.call<RrdPhysicalStorageView>("rrd_physical_storage");
	}

	/** The installed engram's record: its instances and their operations. */
	/** The engram's own record, or null while the engine's cluster control has made none. */
	async engram(): Promise<RrdEngramView | null> {
		this.requireNative();
		return this.call<RrdEngramView | null>("rrd_engram_read");
	}

	async query(query: string, parameters: QueryParameters = {}): Promise<RrdQueryView> {
		this.requireNative();
		return this.call<RrdQueryView>("rrd_query", { request: { query, parameters } });
	}

	/**
	 * Runs one rrflowQL transaction program (`TABLE`, `DROP TABLE`,
	 * `MUTATE $name`), which commits or cancels in this one call. A pending
	 * previewed change is discarded first: both use the session's one
	 * transaction.
	 */
	async queryProgram(
		program: string,
		mutationBindings: Record<string, TransactionMutation> = {},
	): Promise<RrdQueryProgramResult> {
		this.requireNative();
		return this.call<RrdQueryProgramResult>("rrd_query_program", {
			request: { program, mutation_bindings: mutationBindings },
		});
	}

	async knowledgeTrees(expectedInstance: string): Promise<RrdKnowledgeTreeCatalogueView> {
		this.requireNative();
		return this.call<RrdKnowledgeTreeCatalogueView>("rrd_knowledge_trees", {
			request: { expected_instance: expectedInstance },
		});
	}

	async replaceKnowledgeTrees(
		request: RrdReplaceKnowledgeTreesRequest,
	): Promise<RrdReplaceKnowledgeTreesView> {
		this.requireNative();
		return this.call<RrdReplaceKnowledgeTreesView>("rrd_replace_knowledge_trees", { request });
	}

	async vectorCollections(): Promise<RrdVectorCollectionsView> {
		this.requireNative();
		return this.call<RrdVectorCollectionsView>("rrd_vector_collections");
	}

	async vectorPoints(request: RrdVectorPointsRequest): Promise<RrdVectorPointsView> {
		this.requireNative();
		return this.call<RrdVectorPointsView>("rrd_vector_points", { request });
	}

	async vectorSearch(request: RrdVectorSearchRequest): Promise<RrdVectorSearchView> {
		this.requireNative();
		return this.call<RrdVectorSearchView>("rrd_vector_search", { request });
	}

	/**
	 * Nearest neighbours of every drawn point; one exact engine search each.
	 * `onProgress` hears each finished search while the map builds.
	 */
	async vectorMap(
		request: RrdVectorMapRequest,
		onProgress?: (progress: RrdVectorMapProgressView) => void,
	): Promise<RrdVectorMapView> {
		this.requireNative();
		const progress = new Channel<RrdVectorMapProgressView>();
		if (onProgress) progress.onmessage = onProgress;
		return this.call<RrdVectorMapView>("rrd_vector_map", { request, onProgress: progress });
	}

	/** The quantized search generations of one named vector. */
	async vectorQuantizations(
		collectionId: string,
		vectorName: string,
	): Promise<RrdQuantizationsView> {
		this.requireNative();
		return this.call<RrdQuantizationsView>("rrd_vector_quantizations", {
			request: { collection_id: collectionId, vector_name: vectorName },
		});
	}

	/**
	 * Holds a lifecycle step natively and returns the exact request applying it
	 * sends; nothing reaches the engine. A newer proposal replaces it.
	 */
	async proposeQuantization(step: RrdQuantizationStep): Promise<RrdQuantizationProposalView> {
		this.requireNative();
		return this.call<RrdQuantizationProposalView>("rrd_vector_quantization_propose", {
			request: step,
		});
	}

	/**
	 * Applies a proposed step exactly as proposed. Applying it again after a
	 * failure whose outcome is unknown returns the engine's recorded result.
	 */
	async applyQuantization(
		proposal: RrdQuantizationProposalView,
	): Promise<RrdQuantizationAppliedView> {
		this.requireNative();
		return this.call<RrdQuantizationAppliedView>("rrd_vector_quantization_apply", {
			request: { handle: proposal.handle },
		});
	}

	/** Defines a query index; the engine checks the definition and builds it. */
	async ensureQueryIndex(request: RrdQueryIndexEnsureRequest): Promise<RrdQueryIndexEnsuredView> {
		this.requireNative();
		return this.call<RrdQueryIndexEnsuredView>("rrd_query_index_ensure", { request });
	}

	async discardQuantization(handle: string): Promise<void> {
		this.requireNative();
		await this.call<void>("rrd_vector_quantization_discard", { handle });
	}

	/** Exact and approximate search for one stored example, side by side. */
	async vectorCompare(request: RrdVectorCompareRequest): Promise<RrdVectorCompareView> {
		this.requireNative();
		return this.call<RrdVectorCompareView>("rrd_vector_compare", { request });
	}

	/**
	 * Previews a data change inside a new transaction; nothing is committed. A
	 * newer preview on this connection replaces it. The native process checks
	 * each mutation against the contract before anything reaches the engine.
	 */
	async previewChange(
		mutations: TransactionMutation[],
		validAt?: number,
	): Promise<RrdChangePreviewView> {
		this.requireNative();
		return this.call<RrdChangePreviewView>("rrd_change_preview", {
			request: { mutations, valid_at: validAt },
		});
	}

	/** Commits a previewed change exactly as previewed, under the digest shown. */
	async commitChange(preview: RrdChangePreviewView): Promise<RrdCommitReceiptView> {
		this.requireNative();
		return this.call<RrdCommitReceiptView>("rrd_change_commit", {
			request: { handle: preview.handle, operation_sha256: preview.operation_sha256 },
		});
	}

	async discardChange(handle: string): Promise<void> {
		this.requireNative();
		await this.call<void>("rrd_change_discard", { handle });
	}

	/** Changes after `afterCursor`, at most 256 per page. */
	async changes(afterCursor: number, limit: number): Promise<RrdChangesView> {
		this.requireNative();
		return this.call<RrdChangesView>("rrd_changes", {
			request: { after_cursor: afterCursor, limit },
		});
	}

	/** Waits up to `waitTimeoutMs` (at most 5000) for changes after `afterCursor`. */
	async followChanges(
		afterCursor: number,
		limit: number,
		waitTimeoutMs: number,
	): Promise<RrdChangesFollowView> {
		this.requireNative();
		return this.call<RrdChangesFollowView>("rrd_changes_follow", {
			request: { after_cursor: afterCursor, limit, wait_timeout_ms: waitTimeoutMs },
		});
	}

	/** Audit records after `afterSequence`, at most 512 per page. */
	async audit(afterSequence: number, limit: number): Promise<RrdAuditView> {
		this.requireNative();
		return this.call<RrdAuditView>("rrd_audit", {
			request: { after_sequence: afterSequence, limit },
		});
	}

	async exportAudit(afterSequence: number, limit: number): Promise<RrdAuditExportView> {
		this.requireNative();
		return this.call<RrdAuditExportView>("rrd_audit_export", {
			request: { after_sequence: afterSequence, limit },
		});
	}

	/** Runs `query` as a Parquet export; the file stays native until saved. */
	async exportQuery(
		query: string,
		parameters: QueryParameters = {},
	): Promise<RrdQueryExportView> {
		this.requireNative();
		return this.call<RrdQueryExportView>("rrd_query_export", {
			request: { query, parameters },
		});
	}

	/** Saves a held export where the operator chooses; `null` when cancelled. */
	async saveArtifact(handle: string): Promise<RrdSavedArtifactView | null> {
		this.requireNative();
		return this.call<RrdSavedArtifactView | null>("rrd_artifact_save", { handle });
	}

	async backups(verifyArchives = false): Promise<RrdBackupsView> {
		this.requireNative();
		return this.call<RrdBackupsView>("rrd_backups", {
			request: { verify_archives: verifyArchives },
		});
	}

	async createBackup(label: string): Promise<RrdBackupCreatedView> {
		this.requireNative();
		return this.call<RrdBackupCreatedView>("rrd_backup_create", { request: { label } });
	}

	/** Restores a backup into its own verified root beside the engram. */
	async restoreBackup(backupSha256: string): Promise<RrdRestoreView> {
		this.requireNative();
		return this.call<RrdRestoreView>("rrd_backup_restore", {
			request: { backup_sha256: backupSha256 },
		});
	}

	/**
	 * Opens a live subscription; `onEvent` hears its events until it is closed
	 * or ends. Without `afterCursor`, changes start at the engram's head and a
	 * live query runs once first, its result returned as `first`.
	 * Query continuation also requires the identity version observed with that cursor.
	 */
	async openLive(
		stream: RrdLiveStream,
		onEvent: (event: RrdLiveEventView) => void,
		afterCursor?: number,
		resultIdentityVersion?: number,
	): Promise<RrdLiveView> {
		this.requireNative();
		const events = new Channel<RrdLiveEventView>();
		events.onmessage = onEvent;
		return this.call<RrdLiveView>("rrd_live_open", {
			request: {
				stream,
				after_cursor: afterCursor,
				result_identity_version: resultIdentityVersion,
			},
			onEvent: events,
		});
	}

	async closeLive(handle: string): Promise<void> {
		this.requireNative();
		await this.call<void>("rrd_live_close", { handle });
	}

	async disconnect(): Promise<void> {
		this.requireNative();
		await this.call<void>("rrd_disconnect");
	}
}

/** The query cache key for a profile's engine session. */
export const sessionQueryKey = (profile: string) => ["rrd-session", profile] as const;
