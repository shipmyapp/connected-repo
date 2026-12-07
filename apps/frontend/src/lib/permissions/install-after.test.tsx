// @vitest-environment jsdom
import { renderWithTheme } from "@frontend/test/render";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const here = vi.hoisted(() => vi.fn());
const device = vi.hoisted(() => ({ isIOS: false, isStandalone: false }));
const guide = vi.hoisted(() => ({ value: "NATIVE" }));
const tries = vi.hoisted(() => vi.fn());
const requestInstall = vi.hoisted(() => vi.fn(async () => "guide"));
const toasts = vi.hoisted(() => vi.fn());

vi.mock("@frontend/lib/device/use-device-here", () => ({ fetchDeviceHere: () => here() }));
vi.mock("@frontend/lib/device/device-env", () => ({ getDeviceEnv: () => device }));
vi.mock("@frontend/utils/install-prompt", () => ({
	currentInstallGuide: () => guide.value,
	requestInstall,
}));
vi.mock("@frontend/components/pwa/install-record", async () => {
	const { useAsksStore } = await import("@frontend/lib/asks/asks.store");
	return {
		markInstallOfferShown: () => useAsksStore.getState().markShown("install"),
		reportInstallTry: tries,
	};
});
vi.mock("@frontend/utils/orpc.client", () => ({ orpcFetch: {} }));
vi.mock("react-toastify", () => ({ toast: { success: toasts } }));

const { offerInstallAfterGrant } = await import("./install-after");
const { useAsksStore } = await import("@frontend/lib/asks/asks.store");

type ToastContent = (props: { closeToast: () => void }) => ReactElement;

/** Draws the toast the last call showed, as react-toastify would. */
const showLastToast = (closeToast = vi.fn()) => {
	const content: ToastContent = toasts.mock.calls.at(-1)?.[0];
	renderWithTheme(content({ closeToast }));
	return closeToast;
};

describe("the app offered after a permission", () => {
	beforeEach(() => {
		useAsksStore.getState().reset();
		toasts.mockReset();
		tries.mockReset();
		requestInstall.mockClear();
		here.mockResolvedValue({ installedHere: false });
		device.isIOS = false;
		device.isStandalone = false;
		guide.value = "NATIVE";
	});

	afterEach(cleanup);

	it("says notifications are on, with Install, once a visit", async () => {
		expect(await offerInstallAfterGrant("push")).toBe(true);
		expect(toasts).toHaveBeenCalledWith(expect.any(Function), { autoClose: 8000 });
		expect(tries).toHaveBeenCalledWith("shown", { guide: "NATIVE", via: "after" });
		const closeToast = showLastToast();
		expect(screen.getByText(/^Notifications are on\. Install the app/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Install" }));
		expect(requestInstall).toHaveBeenCalledTimes(1);
		expect(closeToast).toHaveBeenCalled();
		// It was this visit's install offer.
		expect(await offerInstallAfterGrant("push")).toBe(false);
		expect(toasts).toHaveBeenCalledTimes(1);
	});

	it("keeps the caller's own confirmation", async () => {
		expect(await offerInstallAfterGrant("push", "Daily reminder set for 09:00.")).toBe(true);
		showLastToast();
		expect(screen.getByText(/^Daily reminder set for 09:00\. Install the app/)).toBeTruthy();
	});

	it("stays quiet inside the app, where it is installed here, or where nothing installs", async () => {
		device.isStandalone = true;
		expect(await offerInstallAfterGrant("push")).toBe(false);
		device.isStandalone = false;
		here.mockResolvedValue({ installedHere: true });
		expect(await offerInstallAfterGrant("push")).toBe(false);
		here.mockResolvedValue({ installedHere: false });
		guide.value = "NONE";
		expect(await offerInstallAfterGrant("push")).toBe(false);
		expect(toasts).not.toHaveBeenCalled();
		expect(tries).not.toHaveBeenCalled();
	});

	it("stays quiet when the install offer already showed this visit", async () => {
		useAsksStore.getState().markShown("install");
		expect(await offerInstallAfterGrant("push")).toBe(false);
		expect(toasts).not.toHaveBeenCalled();
	});

	it("offers it with the device unknown (no report yet)", async () => {
		here.mockResolvedValue(null);
		expect(await offerInstallAfterGrant("push")).toBe(true);
	});
});
