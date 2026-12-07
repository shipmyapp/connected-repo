import { InstallAfterNote } from "@frontend/components/pwa/InstallAfterNote";
import { INSTALL_COPY } from "@frontend/components/pwa/install.copy";
import { markInstallOfferShown, reportInstallTry } from "@frontend/components/pwa/install-record";
import { useAsksStore } from "@frontend/lib/asks/asks.store";
import { getDeviceEnv } from "@frontend/lib/device/device-env";
import { fetchDeviceHere } from "@frontend/lib/device/use-device-here";
import { currentInstallGuide, requestInstall } from "@frontend/utils/install-prompt";
import { toast } from "react-toastify";
import { offersInstallAfter, type PermissionKind } from "./permission-path";

const isOfferedThisVisit = () => useAsksStore.getState().shownThisVisit.install;

/**
 * Right after a permission was allowed in the browser, the app is offered: one
 * toast that says the permission is on (or the caller's own `confirmation`),
 * with Install, which opens the same dialog or steps as the install offer. Not
 * in the app, not where it is installed here, not where this browser cannot
 * install, at most once a visit: it counts as this visit's install offer and
 * starts this device's 48 hours. Returns whether it showed, so the caller
 * confirms the permission itself otherwise. From MyPropInfo 26fa78c1 (part a)
 * by way of Kosh 1f80dfb.
 */
export async function offerInstallAfterGrant(
	kind: PermissionKind,
	confirmation: string = INSTALL_COPY.installAfter[kind],
): Promise<boolean> {
	if (isOfferedThisVisit()) return false;
	const device = getDeviceEnv();
	const guide = currentInstallGuide();
	const here = await fetchDeviceHere();
	const isOffered = offersInstallAfter({
		isIOS: device.isIOS,
		isStandalone: device.isStandalone,
		installedHere: here?.installedHere ?? false,
		canInstall: guide !== "NONE",
	});
	// Checked again: the install offer may have shown while the device was read.
	if (!isOffered || isOfferedThisVisit()) return false;
	markInstallOfferShown();
	reportInstallTry("shown", { guide, via: "after" });
	toast.success(
		({ closeToast }) => (
			<InstallAfterNote
				message={`${confirmation} ${INSTALL_COPY.installAfter.line}`}
				actionLabel={INSTALL_COPY.installAfter.action}
				// The install dialog (or the browser's own) reports its own steps from here.
				onAction={() => void requestInstall()}
				closeToast={closeToast}
			/>
		),
		{ autoClose: 8000 },
	);
	return true;
}
