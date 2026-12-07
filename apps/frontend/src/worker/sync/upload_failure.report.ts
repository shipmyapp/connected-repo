/**
 * An upload that spent its last try is reported to Sentry, which runs on the
 * page only: the DataWorker posts this on its own port (Comlink ignores a
 * message without a call id), and `worker.proxy.ts` hands it to
 * `captureHandledError`. One tab's worker, one report: a BroadcastChannel
 * would have every open tab report it. Nothing a person named or wrote goes
 * with it: the step, the bucket's answer to the PUT (0 when the browser
 * blocked it: CORS or the network), the type and the size. From MyPropInfo
 * 358c2473.
 */
export type UploadStep = "presign" | "put" | "thumbnail";

export interface UploadFailureReport {
	type: "upload-failure";
	part: "main" | "thumbnail";
	step: UploadStep;
	/** The PUT's HTTP status; 0 when the browser blocked it. */
	status?: number;
	contentType: string;
	sizeKb: number;
	attempts: number;
	message: string;
}

/** A failure that knows where in the upload it happened. */
export class UploadStepError extends Error {
	constructor(
		readonly step: UploadStep,
		message: string,
		readonly status?: number,
	) {
		super(message);
		this.name = "UploadStepError";
	}
}

export const isUploadFailureReport = (data: unknown): data is UploadFailureReport =>
	typeof data === "object" &&
	data !== null &&
	(data as { type?: unknown }).type === "upload-failure";
