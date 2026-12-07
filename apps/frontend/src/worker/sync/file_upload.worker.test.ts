import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const updateUploadState = vi.fn().mockResolvedValue(undefined);
const getPendingUploads = vi.fn();
vi.mock("../db/files.db", () => ({ filesDb: { getPendingUploads, updateUploadState } }));
vi.mock("../utils/opfs.manager", () => ({
	OPFSManager: { readFile: vi.fn().mockResolvedValue(new Blob([new Uint8Array(4096)])) },
}));
vi.mock("../worker.context", () => ({ getMediaProxy: vi.fn() }));
vi.mock("@frontend/utils/update_required.channel", () => ({ isUpdateRequired: () => false }));
vi.mock("@frontend/utils/orpc.client", () => ({
	orpcFetch: {
		cdn: {
			generateBatchPresignedUrls: vi
				.fn()
				.mockResolvedValue([
					{ signedUrl: "https://bucket.example/put", fetchUrl: "https://cdn.example/x" },
				]),
		},
	},
}));

const { fileUploadWorker } = await import("./file_upload.worker");

const row = (attempts: number) => ({
	id: "01JFILE0000000000000000000",
	fileName: "private name.jpg",
	mimeType: "image/jpeg",
	mainOpfsPath: "files/01JFILE",
	mainUploadState: "failed",
	mainUploadAttempts: attempts,
	mainLastAttemptAt: null,
	thumbnailUploadState: "uploaded_to_cdn",
	thumbnailUploadAttempts: 0,
	thumbnailLastAttemptAt: null,
});

describe("an upload that fails at the bucket", () => {
	const postMessage = vi.fn();
	beforeEach(() => {
		vi.stubGlobal("self", { postMessage });
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 403 })));
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		postMessage.mockClear();
		updateUploadState.mockClear();
	});

	it("tells the page on its last try: the step and status, never the file's name", async () => {
		getPendingUploads.mockResolvedValue([row(4)]);
		await fileUploadWorker.run();
		await vi.waitFor(() => expect(postMessage).toHaveBeenCalled());
		const [report] = postMessage.mock.calls[0] ?? [];
		expect(report).toMatchObject({
			type: "upload-failure",
			part: "main",
			step: "put",
			status: 403,
			contentType: "image/jpeg",
			sizeKb: 4,
			attempts: 5,
		});
		expect(JSON.stringify(report)).not.toContain("private name");
		expect(updateUploadState).toHaveBeenCalledWith(
			row(4).id,
			"main",
			expect.objectContaining({ state: "abandoned" }),
		);
	});

	it("says nothing while tries remain", async () => {
		getPendingUploads.mockResolvedValue([row(1)]);
		await fileUploadWorker.run();
		await vi.waitFor(() =>
			expect(updateUploadState).toHaveBeenCalledWith(
				row(1).id,
				"main",
				expect.objectContaining({ state: "failed" }),
			),
		);
		expect(postMessage).not.toHaveBeenCalled();
	});
});
