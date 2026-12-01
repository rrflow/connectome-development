import { useState } from "react";
import type { TransactionMutation } from "~/rrflow/model";
import { describeRrdError } from "~/rrflow/runtime";
import type {
	RrdChangePreviewView,
	RrdCommitReceiptView,
	RrdSessionClient,
} from "~/rrflow/session";
import { RecordsChangedEvent } from "~/shared/util/platform/global-events";

export interface ChangeHandle {
	/** The change the engine previewed and holds, waiting for a commit. */
	preview: RrdChangePreviewView | null;
	busy: "preview" | "commit" | null;
	/** Why the last preview or commit failed, in the engine's words. */
	error: string | null;
	/** Previews `mutations`; nothing is written. True when the engine accepted them. */
	propose: (mutations: TransactionMutation[]) => Promise<boolean>;
	/** Commits exactly the previewed change. */
	commit: () => Promise<RrdCommitReceiptView | null>;
	/** Drops the previewed change, if any, and the last error. */
	discard: () => void;
	/** Shows a reason the change could not even be proposed. */
	fail: (reason: string) => void;
}

/**
 * One data change through the engine's two steps: preview, which runs it in
 * a transaction and reports what it would write, then commit, which writes
 * exactly what was previewed under its digest. Views refresh on commit
 * through `RecordsChangedEvent`.
 */
export function useChange(client: RrdSessionClient | null): ChangeHandle {
	const [preview, setPreview] = useState<RrdChangePreviewView | null>(null);
	const [busy, setBusy] = useState<ChangeHandle["busy"]>(null);
	const [error, setError] = useState<string | null>(null);

	const propose = async (mutations: TransactionMutation[]) => {
		if (!client) return false;
		setBusy("preview");
		setError(null);
		setPreview(null);
		try {
			setPreview(await client.previewChange(mutations));
			return true;
		} catch (failure) {
			setError(describeRrdError(failure));
			return false;
		} finally {
			setBusy(null);
		}
	};

	const commit = async () => {
		if (!client || !preview) return null;
		setBusy("commit");
		setError(null);
		try {
			const receipt = await client.commitChange(preview);
			setPreview(null);
			RecordsChangedEvent.dispatch(null);
			return receipt;
		} catch (failure) {
			setError(describeRrdError(failure));
			return null;
		} finally {
			setBusy(null);
		}
	};

	const discard = () => {
		if (client && preview) client.discardChange(preview.handle).catch(() => undefined);
		setPreview(null);
		setError(null);
	};

	const fail = (reason: string) => {
		setPreview(null);
		setError(reason);
	};

	return { preview, busy, error, propose, commit, discard, fail };
}
