import { Alert } from "@connected-repo/ui-mui/feedback/Alert";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { withAllEmail } from "@connected-repo/zod-schemas/notifications/notifications";
import { usePwaInstallCtx } from "@frontend/components/notifications/PwaInstallHost";
import { mayAskNow, useAsksStore } from "@frontend/lib/asks/asks.store";
import { nextWay } from "@frontend/lib/notifications/notification_prefs";
import { useNotificationPreferences } from "@frontend/lib/notifications/use-notification-preferences";
import { usePushStanding } from "@frontend/lib/notifications/use-push-standing";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const LABEL = {
	push: "Turn on notifications",
	email: "Email me instead",
	email_too: "Email me too",
} as const;

/**
 * "Get notified", where a person waits on someone else (MyPropInfo, Kosh): one
 * line and one button offering the next way they lack (`nextWay`), gone once
 * it is on. The push offer is the template's push ask (root ADR-043): shown
 * only when the ladder lets it show now (marked shown, so the dashboard banner
 * does not ask again this visit), and Not now snoozes it on the account. When
 * push may not be asked now, email is offered instead, if it is off and can
 * reach the person; its Not now hides it for this visit.
 */
export function GetNotified({ why }: { why: string }) {
	const push = usePushStanding();
	const prefs = useNotificationPreferences();
	const pwa = usePwaInstallCtx();
	const [isPushAskDue, setIsPushAskDue] = useState(false);
	const [isDismissed, setIsDismissed] = useState(false);

	useEffect(() => {
		// As the dashboard's banner: only a browser that has not decided yet (a
		// person who turned push off here keeps it off), or an iPhone that must
		// install first.
		const isUndecided =
			push.needsInstallFirst ||
			(typeof Notification !== "undefined" && Notification.permission === "default");
		if (!isUndecided) return;
		let isLive = true;
		void mayAskNow("push").then((isDue) => {
			if (isLive) setIsPushAskDue(isDue);
		});
		return () => {
			isLive = false;
		};
	}, [push.needsInstallFirst]);

	const way =
		isDismissed || !prefs.isOnline ? null : nextWay(push.standing, prefs.view, isPushAskDue);
	useEffect(() => {
		if (way === "push") useAsksStore.getState().markShown("push");
	}, [way]);
	if (!way) return null;

	const act = async () => {
		if (way === "push") {
			if (push.needsInstallFirst) {
				void useAsksStore.getState().record("push", "pending_install");
				await pwa.install().catch(() => toast.error("Couldn't open the install prompt."));
				return;
			}
			await push.toggle(true);
			setIsDismissed(true);
			return;
		}
		if (!prefs.view) return;
		prefs.save(withAllEmail(prefs.view.preferences, true));
		toast.success("Email is on. Change it any time on your profile.");
		setIsDismissed(true);
	};
	const notNow = () => {
		if (way === "push") void useAsksStore.getState().record("push", "snoozed");
		setIsDismissed(true);
	};

	return (
		<Alert
			severity="info"
			sx={{ borderRadius: 2 }}
			data-testid="get-notified"
			action={
				<Stack direction="row" spacing={1}>
					<Button color="inherit" size="small" onClick={notNow}>
						Not now
					</Button>
					<Button
						variant="outlined"
						size="small"
						disabled={push.pending !== null || prefs.isSaving}
						onClick={() => void act()}
					>
						{way === "push" && push.needsInstallFirst ? "Install app" : LABEL[way]}
					</Button>
				</Stack>
			}
		>
			{why}
		</Alert>
	);
}
