// @vitest-environment jsdom
import { SYNC_ENGINE_STATE_CHANNEL } from "@frontend/worker/sync/sync-engine-state.channel";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reload = vi.fn();
const replace = vi.fn();

const stubLocation = () => {
	reload.mockReset();
	replace.mockReset();
	Object.defineProperty(window, "location", {
		value: { ...window.location, reload, replace },
		configurable: true,
	});
};

/** A service worker as the browser hands it over: its state, and the events the page listens to. */
class FakeWorker extends EventTarget {
	state: ServiceWorkerState = "installing";
	postMessage = vi.fn();
	become(state: ServiceWorkerState) {
		this.state = state;
		this.dispatchEvent(new Event("statechange"));
	}
}

class FakeRegistration extends EventTarget {
	installing: FakeWorker | null = null;
	waiting: FakeWorker | null = null;
	update = vi.fn(async () => undefined);
}

const stubServiceWorker = (registration: FakeRegistration | null, controller: object | null = {}) =>
	Object.defineProperty(navigator, "serviceWorker", {
		value: {
			controller,
			getRegistration: async () => registration ?? undefined,
			getRegistrations: async () => (registration ? [registration] : []),
			addEventListener: vi.fn(),
		},
		configurable: true,
	});

describe("requireUpdate (the server answered 426 UPDATE_REQUIRED)", () => {
	beforeEach(() => {
		vi.resetModules();
		sessionStorage.clear();
		stubLocation();
		stubServiceWorker(null);
	});

	it("takes the new version the first time the server asks", async () => {
		const { requireUpdate, useUpdateRequired } = await import("./app-update");
		requireUpdate();
		await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
		expect(useUpdateRequired.getState().isRequired).toBe(false);
	});

	it("says Update needed instead of looping when the reload did not help", async () => {
		sessionStorage.setItem("app.update.reloadedAt", String(Date.now()));
		const { requireUpdate, useUpdateRequired } = await import("./app-update");
		requireUpdate();
		expect(reload).not.toHaveBeenCalled();
		expect(useUpdateRequired.getState().isRequired).toBe(true);
	});

	it("reloads on its own again once two minutes have passed", async () => {
		sessionStorage.setItem("app.update.reloadedAt", String(Date.now() - 3 * 60_000));
		const { requireUpdate } = await import("./app-update");
		requireUpdate();
		await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
	});
});

describe("a new version on its way (the strip says downloading, then ready)", () => {
	beforeEach(() => vi.resetModules());

	it("says it is downloading, then ready", async () => {
		stubServiceWorker(null);
		const { followNewVersion, useNewVersion } = await import("./app-update");
		const registration = new FakeRegistration();
		followNewVersion(registration);
		expect(useNewVersion.getState().stage).toBe("none");

		const worker = new FakeWorker();
		registration.installing = worker;
		registration.dispatchEvent(new Event("updatefound"));
		expect(useNewVersion.getState().stage).toBe("downloading");

		registration.waiting = worker;
		worker.become("installed");
		expect(useNewVersion.getState().stage).toBe("ready");
	});

	it("says ready at once for a version that finished downloading earlier", async () => {
		stubServiceWorker(null);
		const { followNewVersion, useNewVersion } = await import("./app-update");
		const registration = new FakeRegistration();
		registration.waiting = new FakeWorker();
		followNewVersion(registration);
		expect(useNewVersion.getState().stage).toBe("ready");
	});

	it("says nothing on the very first install, which is no update", async () => {
		stubServiceWorker(null, null);
		const { followNewVersion, useNewVersion } = await import("./app-update");
		const registration = new FakeRegistration();
		followNewVersion(registration);
		registration.installing = new FakeWorker();
		registration.dispatchEvent(new Event("updatefound"));
		expect(useNewVersion.getState().stage).toBe("none");
	});
});

describe("isMidTask (no update while something is in hand)", () => {
	beforeEach(() => {
		vi.resetModules();
		document.body.innerHTML = "";
	});

	it("goes ahead on a page with nothing in hand", async () => {
		const { isMidTask } = await import("./app-update");
		document.body.innerHTML = "<main><h1>Journal</h1><button>Add</button></main>";
		expect(isMidTask()).toBe(false);
	});

	it("waits while a dialog or drawer is open, every form's way of opening", async () => {
		const { isMidTask } = await import("./app-update");
		document.body.innerHTML = '<div role="dialog" aria-modal="true"><h2>New entry</h2></div>';
		expect(isMidTask()).toBe(true);
	});

	it("waits while a field is being typed in, but not for a focused checkbox", async () => {
		const { isMidTask } = await import("./app-update");
		document.body.innerHTML = '<input id="name" /><input id="tick" type="checkbox" />';
		document.getElementById("tick")?.focus();
		expect(isMidTask()).toBe(false);
		document.getElementById("name")?.focus();
		expect(isMidTask()).toBe(true);
	});

	it("waits while something typed is still on screen, after the field lost focus", async () => {
		const { isMidTask } = await import("./app-update");
		document.body.innerHTML = '<textarea id="note"></textarea><button id="elsewhere">x</button>';
		const note = document.querySelector("textarea");
		if (!note) throw new Error("no textarea");
		note.value = "Today I learned";
		note.dispatchEvent(new Event("input", { bubbles: true }));
		document.getElementById("elsewhere")?.focus();
		expect(isMidTask()).toBe(true);

		note.value = "";
		expect(isMidTask()).toBe(false);
		note.value = "again";
		note.dispatchEvent(new Event("input", { bubbles: true }));
		note.remove();
		expect(isMidTask()).toBe(false);
	});

	it("waits while a team switch is on its way (the switch gate is closed)", async () => {
		const { isMidTask } = await import("./app-update");
		const { switchGate } = await import("@frontend/utils/switch_gate");
		switchGate.close();
		expect(isMidTask()).toBe(true);
		switchGate.open();
		expect(isMidTask()).toBe(false);
	});

	it("waits while the DataWorker pushes or uploads", async () => {
		const { isMidTask } = await import("./app-update");
		const worker = new BroadcastChannel(SYNC_ENGINE_STATE_CHANNEL);
		try {
			worker.postMessage({ isRunning: true });
			await vi.waitFor(() => expect(isMidTask()).toBe(true));
			worker.postMessage({ isRunning: false });
			await vi.waitFor(() => expect(isMidTask()).toBe(false));
			worker.postMessage({ uploadsInFlight: 2 });
			await vi.waitFor(() => expect(isMidTask()).toBe(true));
			worker.postMessage({ uploadsInFlight: 0 });
			await vi.waitFor(() => expect(isMidTask()).toBe(false));
		} finally {
			worker.close();
		}
	});

	it("stops waiting for a worker that went quiet (ended mid-cycle by a sign-out)", async () => {
		const { isMidTask } = await import("./app-update");
		const worker = new BroadcastChannel(SYNC_ENGINE_STATE_CHANNEL);
		try {
			worker.postMessage({ isRunning: true });
			await vi.waitFor(() => expect(isMidTask()).toBe(true));
			vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 6 * 60_000 });
			expect(isMidTask()).toBe(false);
		} finally {
			vi.useRealTimers();
			worker.close();
		}
	});
});

describe("taking a new version without a click", () => {
	let registration: FakeRegistration;
	let worker: FakeWorker;

	beforeEach(() => {
		vi.resetModules();
		vi.useFakeTimers();
		sessionStorage.clear();
		document.body.innerHTML = "";
		stubLocation();
		registration = new FakeRegistration();
		worker = new FakeWorker();
		stubServiceWorker(registration);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	const downloadNewVersion = () => {
		registration.installing = worker;
		registration.dispatchEvent(new Event("updatefound"));
		registration.installing = null;
		registration.waiting = worker;
		worker.become("installed");
	};

	it("takes it once it has downloaded, on a page with nothing in hand", async () => {
		const { followNewVersion, useNewVersion } = await import("./app-update");
		followNewVersion(registration);
		downloadNewVersion();
		await vi.advanceTimersByTimeAsync(4_500);
		expect(worker.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
		expect(useNewVersion.getState().stage).toBe("updating");
		await vi.advanceTimersByTimeAsync(3_000);
		expect(reload).toHaveBeenCalledTimes(1);
	});

	it("waits while a form is open and keeps out of its way, then takes it once it has closed", async () => {
		const { followNewVersion, useNewVersion } = await import("./app-update");
		document.body.innerHTML = '<div id="form" role="dialog" aria-modal="true"></div>';
		followNewVersion(registration);
		downloadNewVersion();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(worker.postMessage).not.toHaveBeenCalled();
		expect(useNewVersion.getState()).toMatchObject({ stage: "ready", isHeld: true });

		document.getElementById("form")?.remove();
		await vi.advanceTimersByTimeAsync(4_500);
		expect(worker.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
	});

	it("does not reload again and again when the last one did not take: Update stays on the strip", async () => {
		sessionStorage.setItem("app.update.autoAt", String(Date.now()));
		const { followNewVersion, useNewVersion } = await import("./app-update");
		followNewVersion(registration);
		downloadNewVersion();
		await vi.advanceTimersByTimeAsync(10_000);
		expect(worker.postMessage).not.toHaveBeenCalled();
		expect(useNewVersion.getState()).toMatchObject({ stage: "ready", isHeld: false });
	});
});

describe("resetApp (the way out when the saved app is broken)", () => {
	beforeEach(() => {
		vi.resetModules();
		stubLocation();
	});

	it("unregisters the service worker and empties Cache Storage only, then opens the app", async () => {
		const registration = Object.assign(new FakeRegistration(), {
			unregister: vi.fn(async () => true),
		});
		Object.defineProperty(navigator, "serviceWorker", {
			value: { getRegistrations: async () => [registration] },
			configurable: true,
		});
		const deleted: string[] = [];
		vi.stubGlobal("caches", {
			keys: async () => ["workbox-precache-v2", "pictures"],
			delete: async (name: string) => {
				deleted.push(name);
				return true;
			},
		});
		localStorage.setItem("kept", "yes");
		const stages: string[] = [];

		const { resetApp } = await import("./app-update");
		await resetApp({ onStage: (stage) => stages.push(stage) });

		expect(registration.unregister).toHaveBeenCalledTimes(1);
		expect(deleted).toEqual(["workbox-precache-v2", "pictures"]);
		expect(localStorage.getItem("kept")).toBe("yes");
		expect(stages).toEqual(["resetting", "opening"]);
		expect(replace).toHaveBeenCalledWith("/");
		vi.unstubAllGlobals();
	});
});
