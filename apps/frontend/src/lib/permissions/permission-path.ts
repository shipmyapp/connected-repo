/**
 * One path through the permissions: the device, the browser and whether the
 * app is installed decide what is asked first, so the person never has to
 * work that out. Where the feature needs the installed app to work at all, the
 * app is installed first; where the browser's own permission is enough, the
 * permission is asked first and the install is offered after
 * (`install-after.tsx`). From MyPropInfo 26fa78c1 by way of Kosh 1f80dfb.
 */

/** What a person may be asked to allow. */
export type PermissionKind = "push";

/** What the ask does first on this device. */
type PermissionPath = "INSTALL_FIRST" | "ASK";

type Device = { isIOS: boolean; isStandalone: boolean };

/**
 * Notifications on an iPhone or iPad come only to the app on the Home Screen
 * (Safari has no Web Push), so there the app is installed first; elsewhere
 * the browser's own permission is enough.
 */
export function permissionPathFor(kind: PermissionKind, device: Device): PermissionPath {
	if (kind === "push" && device.isIOS && !device.isStandalone) return "INSTALL_FIRST";
	return "ASK";
}

/**
 * Whether to offer the app right after a permission was allowed in the
 * browser: not inside the app, not where it is installed here already, and
 * only where this browser has a way to install it.
 */
export function offersInstallAfter(
	device: Device & { installedHere: boolean; canInstall: boolean },
): boolean {
	return !device.isStandalone && !device.installedHere && device.canInstall;
}
