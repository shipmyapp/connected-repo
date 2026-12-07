import { APP_BUILT_AT } from "./app_version";

/**
 * The server refused this build (426 `UPDATE_REQUIRED`, root ADR-056). `orpc.client.ts` runs on
 * the page and in the DataWorker, which has no DOM and cannot take a new version itself, so the
 * refusal is said on a BroadcastChannel and the page takes the new version
 * (`lib/app-update` `requireUpdate`, wired in `main.tsx`). The context that was refused also
 * stops its own syncing (`isUpdateRequired`): every request it would make is refused too, and
 * an upload would spend its tries.
 *
 * Kept apart from `lib/app-update` so the workers import neither React state nor DOM code.
 */
const UPDATE_REQUIRED_CHANNEL = "update-required";

interface UpdateRequiredMessage {
	type: "update-required";
	/** The refused build: a tab already on a newer one ignores it. */
	build: string;
}

const channel: BroadcastChannel | null =
	typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(UPDATE_REQUIRED_CHANNEL) : null;

let isRequired = false;

/** Whether the server refused this build here: the sync loop stops until the page reloads. */
export const isUpdateRequired = (): boolean => isRequired;

/** The server answered 426: stop syncing in this context and tell the page. */
export function announceUpdateRequired(): void {
	isRequired = true;
	const message: UpdateRequiredMessage = { type: "update-required", build: APP_BUILT_AT };
	try {
		channel?.postMessage(message);
	} catch {
		// Best effort: the page's own next request is refused too.
	}
}

/** The page: calls `onRequired` when this build was refused here or in a worker. */
export function onUpdateRequired(onRequired: () => void): void {
	if (typeof BroadcastChannel === "undefined") return;
	// A second object: a channel never hears its own messages, and the page's
	// client posts on `channel` above.
	const listener = new BroadcastChannel(UPDATE_REQUIRED_CHANNEL);
	listener.onmessage = (event: MessageEvent<UpdateRequiredMessage | undefined>) => {
		if (event.data?.type === "update-required" && event.data.build === APP_BUILT_AT) onRequired();
	};
}
