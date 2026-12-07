import { describe, expect, it } from "vitest";
import { offersInstallAfter, permissionPathFor } from "./permission-path";

describe("permissionPathFor", () => {
	it("installs first for notifications on an iPhone outside the app", () => {
		expect(permissionPathFor("push", { isIOS: true, isStandalone: false })).toBe("INSTALL_FIRST");
	});

	it("asks the browser everywhere else", () => {
		expect(permissionPathFor("push", { isIOS: true, isStandalone: true })).toBe("ASK");
		expect(permissionPathFor("push", { isIOS: false, isStandalone: false })).toBe("ASK");
	});
});

describe("offersInstallAfter", () => {
	const browser = { isIOS: false, isStandalone: false, installedHere: false, canInstall: true };

	it("offers the app in a browser that can install it", () => {
		expect(offersInstallAfter(browser)).toBe(true);
	});

	it("not inside the app, where it is installed here, or where nothing installs", () => {
		expect(offersInstallAfter({ ...browser, isStandalone: true })).toBe(false);
		expect(offersInstallAfter({ ...browser, installedHere: true })).toBe(false);
		expect(offersInstallAfter({ ...browser, canInstall: false })).toBe(false);
	});
});
