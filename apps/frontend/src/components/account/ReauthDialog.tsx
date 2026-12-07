import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Alert } from "@connected-repo/ui-mui/feedback/Alert";
import {
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
} from "@connected-repo/ui-mui/feedback/Dialog";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { TextField } from "@connected-repo/ui-mui/form/TextField";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { useBackCloses } from "@connected-repo/ui-mui/utils/use_back_closes";
import { env } from "@frontend/configs/env.config";
import { captureSentryException } from "@frontend/instrumentation";
import { authCopy } from "@frontend/modules/auth/auth.copy";
import { passwordErrorText } from "@frontend/modules/auth/lib/password-errors";
import { authClient } from "@frontend/utils/auth.client";
import { type FormEvent, useState } from "react";

export type ReauthResume = "delete-account" | "export-data";

/**
 * "Confirm it's you": a sensitive act needs a recent sign-in (ADR-047).
 * With Google or Apple the person signs in again with the provider and comes
 * back to the same dialog (`/profile?resume=…`); with a password
 * (`credential`) they type it here and carry on in place (`onSignedIn`).
 */
export function ReauthDialog({
	open,
	providers,
	resume,
	email,
	onClose,
	onSignedIn,
}: {
	open: boolean;
	providers: string[];
	resume: ReauthResume;
	email: string | null;
	onClose: () => void;
	onSignedIn: () => void;
}) {
	useBackCloses(open, onClose);
	const [password, setPassword] = useState("");
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);
	const callbackURL = `${env.VITE_USER_APP_URL || window.location.origin}/profile?resume=${resume}`;
	const hasGoogle = providers.includes("google");
	const hasApple = providers.some((p) => p.startsWith("apple"));
	const hasPassword = providers.includes("credential") && Boolean(email);
	// A refused or failed start (no provider keys, a wrong origin, the
	// network) used to leave a button that did nothing (from MPI 1ece99fe).
	const signInWith = async (provider: "google" | "apple") => {
		setBusy(true);
		setProblem(null);
		try {
			const { data, error } = await authClient.signIn.social({ provider, callbackURL });
			if (error || !data?.url) throw error ?? new Error("No sign-in address");
			// Better Auth's client is on its way to the provider.
		} catch (error) {
			void captureSentryException(error, {
				level: "warning",
				tags: { area: "auth", step: "reauth_social_start" },
			});
			setProblem(provider === "google" ? authCopy.googleDidNotStart : authCopy.appleDidNotStart);
			setBusy(false);
		}
	};

	const confirmWithPassword = async (event: FormEvent) => {
		event.preventDefault();
		if (!email) return;
		setBusy(true);
		setProblem(null);
		const { error } = await authClient.signIn
			.email({ email, password, rememberMe: true })
			.catch(() => ({ error: { status: 0 } }));
		setBusy(false);
		if (error) {
			setProblem(passwordErrorText(error, "That didn't work. Try again."));
			return;
		}
		setPassword("");
		onSignedIn();
	};

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
			<DialogTitle sx={{ fontWeight: 700 }}>Confirm it's you</DialogTitle>
			<DialogContent>
				<Typography color="text.secondary">
					{hasPassword
						? "For your safety, enter your password before this."
						: hasGoogle || hasApple
							? "For your safety, sign in again before this. You'll come back here."
							: "For your safety, sign in again before this. Sign out and sign in again, then try once more."}
				</Typography>
				{problem && (
					<Alert severity="error" role="alert" sx={{ mt: 2 }}>
						{problem}
					</Alert>
				)}
				{hasPassword && (
					<Box
						component="form"
						onSubmit={confirmWithPassword}
						aria-label="Confirm with your password"
						sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 2 }}
					>
						<TextField
							label="Password"
							type="password"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							autoComplete="current-password"
							required
							fullWidth
						/>
						<Button type="submit" variant="contained" disabled={busy}>
							{busy ? "Signing in…" : "Sign in again"}
						</Button>
					</Box>
				)}
				<Stack spacing={1} sx={{ mt: 2 }}>
					{hasGoogle && (
						<Button
							variant={hasPassword ? "outlined" : "contained"}
							disabled={busy}
							onClick={() => void signInWith("google")}
						>
							Continue with Google
						</Button>
					)}
					{hasApple && (
						<Button
							variant={hasPassword ? "outlined" : "contained"}
							disabled={busy}
							onClick={() => void signInWith("apple")}
						>
							Continue with Apple
						</Button>
					)}
				</Stack>
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2 }}>
				<Button onClick={onClose} color="inherit" sx={{ minHeight: 44 }}>
					Cancel
				</Button>
			</DialogActions>
		</Dialog>
	);
}
