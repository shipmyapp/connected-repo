import { env } from "@frontend/configs/env.config";
import { usePushToggle } from "@frontend/hooks/use-push-toggle";
import { pushStandingOf } from "@frontend/lib/notifications/notification_prefs";

/** Push on this device: the switch (`usePushToggle`) and how it stands (`pushStandingOf`). */
export const usePushStanding = () => {
	const push = usePushToggle();
	const standing = pushStandingOf({
		isConfigured: Boolean(env.VITE_FIREBASE_VAPID_KEY && env.VITE_FIREBASE_API_KEY),
		isOn: push.isOn,
		needsInstallFirst: push.needsInstallFirst,
		permission: typeof Notification === "undefined" ? null : Notification.permission,
	});
	return { ...push, standing };
};
