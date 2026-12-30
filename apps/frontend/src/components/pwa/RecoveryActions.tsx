import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { CircularProgress } from "@connected-repo/ui-mui/feedback/CircularProgress";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { type RecoveryStage, reloadToLatest, resetApp } from "@frontend/lib/app-update/app-update";
import { APP_COMMIT, APP_VERSION } from "@frontend/utils/app_version";
import { useEffect, useState } from "react";

/**
 * The ways out of a broken screen (root ADR-056), saying what they are doing, so a person never
 * wonders whether a tap did anything.
 *
 * - Try again takes the new version when there is one (an old build is the usual cause), then
 *   loads `to` or reloads (`reloadToLatest`). Reset app forgets the saved app (service worker and
 *   Cache Storage) and keeps the sign-in and everything not yet synced (`resetApp`).
 * - A tap locks both buttons and a live line names each step. A second tap does nothing.
 * - When nothing has happened after 15 seconds it says so, frees the buttons and puts Reset first.
 * - When the same screen comes back within five minutes of a try, it says so and leads with Reset.
 * - The version and build sit at the foot, so a person and support can tell which app is open.
 */
const STUCK_AFTER_MS = 15_000;
const CAME_BACK_WITHIN_MS = 5 * 60_000;
const MEMORY_KEY = "app.update.recovery";

const STAGE_TEXT: Record<RecoveryStage, string> = {
	checking: "Looking for a new version…",
	installing: "Installing the new version…",
	opening: "Opening the app…",
	resetting: "Clearing the saved app… you stay signed in.",
};

type Memory = { at: number; tries: number };

const readMemory = (): Memory | null => {
	try {
		const raw = sessionStorage.getItem(MEMORY_KEY);
		const parsed: unknown = raw ? JSON.parse(raw) : null;
		if (parsed && typeof parsed === "object" && "at" in parsed && "tries" in parsed) {
			const { at, tries } = parsed;
			if (typeof at === "number" && typeof tries === "number") return { at, tries };
		}
	} catch {
		// Storage blocked: every visit is a first one.
	}
	return null;
};

const remember = () => {
	try {
		const before = readMemory();
		const isRecent = before !== null && Date.now() - before.at < CAME_BACK_WITHIN_MS;
		sessionStorage.setItem(
			MEMORY_KEY,
			JSON.stringify({ at: Date.now(), tries: isRecent ? before.tries + 1 : 1 }),
		);
	} catch {
		// Storage blocked: nothing to remember.
	}
};

export function RecoveryActions({ tryLabel, to }: { tryLabel: string; to?: string }) {
	const [cameBack] = useState(() => {
		const memory = readMemory();
		return memory !== null && Date.now() - memory.at < CAME_BACK_WITHIN_MS;
	});
	const [stage, setStage] = useState<RecoveryStage | null>(null);
	const [isSlow, setIsSlow] = useState(false);
	const isBusy = stage !== null && !isSlow;

	useEffect(() => {
		if (stage === null || isSlow) return;
		const timer = window.setTimeout(() => setIsSlow(true), STUCK_AFTER_MS);
		return () => window.clearTimeout(timer);
	}, [stage, isSlow]);

	const start = (way: "try" | "reset") => {
		if (isBusy) return;
		setIsSlow(false);
		remember();
		if (way === "try") void reloadToLatest(to, { onStage: setStage });
		else void resetApp({ onStage: setStage });
	};

	const leadsWithReset = cameBack || isSlow;
	const isResetting = isBusy && stage === "resetting";
	const isTrying = isBusy && stage !== "resetting";
	const status = isSlow
		? "This is taking longer than it should. Check your connection, then try again or reset the app."
		: stage
			? STAGE_TEXT[stage]
			: cameBack
				? "We tried, but this screen came back. Reset the app: it clears the saved app and keeps you signed in and your unsynced changes."
				: "";

	const tryButton = (
		<Button
			key="try"
			variant={leadsWithReset ? "outlined" : "contained"}
			disabled={isBusy}
			onClick={() => start("try")}
			startIcon={isTrying ? <CircularProgress size={16} color="inherit" /> : undefined}
			sx={{ minHeight: 44, minWidth: 220, borderRadius: 999 }}
		>
			{isTrying && stage ? STAGE_TEXT[stage] : tryLabel}
		</Button>
	);
	const resetButton = (
		<Button
			key="reset"
			variant={leadsWithReset ? "contained" : "outlined"}
			disabled={isBusy}
			onClick={() => start("reset")}
			startIcon={isResetting ? <CircularProgress size={16} color="inherit" /> : undefined}
			sx={{ minHeight: 44, minWidth: 220, borderRadius: 999 }}
		>
			{isResetting ? STAGE_TEXT.resetting : leadsWithReset ? "Reset app" : "Still stuck? Reset app"}
		</Button>
	);

	return (
		<Stack spacing={1.5} sx={{ alignItems: "center", mt: 1 }}>
			<Typography
				component="output"
				aria-live="polite"
				variant="body2"
				sx={{ display: "block", minHeight: "1.4em", maxWidth: 340 }}
			>
				{status}
			</Typography>
			{leadsWithReset ? [resetButton, tryButton] : [tryButton, resetButton]}
			<Typography variant="caption" color="textSecondary" sx={{ pt: 1 }}>
				Version {APP_VERSION}
				{APP_COMMIT ? ` (${APP_COMMIT})` : ""}
			</Typography>
		</Stack>
	);
}
