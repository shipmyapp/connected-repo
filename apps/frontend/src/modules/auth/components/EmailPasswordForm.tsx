import { Alert } from "@connected-repo/ui-mui/feedback/Alert";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { TextField } from "@connected-repo/ui-mui/form/TextField";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { PASSWORD_MIN_LENGTH } from "@connected-repo/zod-schemas/account.zod";
import {
	needsEmailConfirmation,
	passwordErrorText,
} from "@frontend/modules/auth/lib/password-errors";
import { authClient } from "@frontend/utils/auth.client";
import { detectUserTimezone } from "@frontend/utils/timezone.utils";
import { type FormEvent, useState } from "react";

type Mode = "signIn" | "signUp" | "forgot";

type Notice = { tone: "success" | "error" | "info"; text: string; resendTo?: string };

/**
 * Sign in, create an account, or ask for a new password, with an email address
 * (ADR-020; from Kosh 0532177). `appOrigin` is where the emailed links land;
 * `callbackURL` is where a signed-in person goes (the dashboard, or an AI
 * app's waiting authorize request).
 */
export const EmailPasswordForm = ({
	appOrigin,
	callbackURL,
}: {
	appOrigin: string;
	callbackURL: string;
}) => {
	const [mode, setMode] = useState<Mode>("signIn");
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState<Notice | null>(null);

	const verifiedURL = `${appOrigin}/auth/verified`;

	const switchTo = (next: Mode) => {
		setMode(next);
		setNotice(null);
	};

	// One navigation, a replace: Back from the app must not return to sign-in.
	const goIn = () => window.location.replace(callbackURL);

	const resend = async (to: string) => {
		setBusy(true);
		const { error } = await authClient.sendVerificationEmail({
			email: to,
			callbackURL: verifiedURL,
		});
		setBusy(false);
		setNotice(
			error
				? { tone: "error", text: passwordErrorText(error, "Couldn't send a new link. Try again.") }
				: { tone: "info", text: `We've sent a new link to ${to}. It works for one hour.` },
		);
	};

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		setBusy(true);
		setNotice(null);
		const address = email.trim();

		if (mode === "forgot") {
			const { error } = await authClient.requestPasswordReset({
				email: address,
				redirectTo: `${appOrigin}/auth/reset-password`,
			});
			setBusy(false);
			// The same words whether or not the address has an account.
			setNotice(
				error?.status === 429
					? { tone: "error", text: passwordErrorText(error, "") }
					: {
							tone: "info",
							text: `If ${address} has an account, a link to set a new password is on its way. It works for one hour.`,
						},
			);
			return;
		}

		if (mode === "signUp") {
			const { data, error } = await authClient.signUp.email({
				name: name.trim(),
				email: address,
				password,
				timezone: detectUserTimezone() ?? "Etc/UTC",
				themeSetting: "system",
				journalReminderTimes: [],
				callbackURL: verifiedURL,
			});
			if (error) {
				setBusy(false);
				setNotice({
					tone: "error",
					text: passwordErrorText(error, "Couldn't create your account. Try again."),
				});
				return;
			}
			// Signed in at once where no confirmation is asked (development, tests).
			if (data?.token) {
				goIn();
				return;
			}
			setBusy(false);
			setPassword("");
			setMode("signIn");
			setNotice({
				tone: "success",
				text: `Check ${address} for a link to confirm it. Then you're in.`,
				resendTo: address,
			});
			return;
		}

		// No `callbackURL`: with one, Better Auth's client starts a navigation of
		// its own, which the replace below would abort.
		const { error } = await authClient.signIn.email({ email: address, password, rememberMe: true });
		if (error) {
			setBusy(false);
			setNotice(
				needsEmailConfirmation(error)
					? {
							tone: "info",
							text: `Confirm ${address} first. We've emailed you a link.`,
							resendTo: address,
						}
					: { tone: "error", text: passwordErrorText(error, "Sign-in didn't work. Try again.") },
			);
			return;
		}
		goIn();
	};

	const submitLabel = {
		signIn: busy ? "Signing in…" : "Sign in",
		signUp: busy ? "Creating your account…" : "Create account",
		forgot: busy ? "Sending…" : "Email me a link",
	}[mode];

	return (
		<Box
			component="form"
			onSubmit={submit}
			aria-label={
				mode === "signUp"
					? "Create an account"
					: mode === "forgot"
						? "Set a new password"
						: "Sign in with email"
			}
			sx={{ display: "flex", flexDirection: "column", gap: 1.5, width: "100%" }}
		>
			{notice && (
				<Alert
					severity={notice.tone}
					role={notice.tone === "error" ? "alert" : "status"}
					action={
						notice.resendTo ? (
							<Button
								size="small"
								color="inherit"
								disabled={busy}
								onClick={() => notice.resendTo && resend(notice.resendTo)}
							>
								Send again
							</Button>
						) : undefined
					}
				>
					{notice.text}
				</Alert>
			)}

			{mode === "signUp" && (
				<TextField
					label="Your name"
					value={name}
					onChange={(e) => setName(e.target.value)}
					autoComplete="name"
					required
					fullWidth
				/>
			)}
			<TextField
				label="Email"
				type="email"
				value={email}
				onChange={(e) => setEmail(e.target.value)}
				autoComplete="email"
				required
				fullWidth
			/>
			{mode !== "forgot" && (
				<TextField
					label="Password"
					type="password"
					value={password}
					onChange={(e) => setPassword(e.target.value)}
					autoComplete={mode === "signUp" ? "new-password" : "current-password"}
					helperText={mode === "signUp" ? `At least ${PASSWORD_MIN_LENGTH} characters.` : undefined}
					slotProps={{
						htmlInput: { minLength: mode === "signUp" ? PASSWORD_MIN_LENGTH : undefined },
					}}
					required
					fullWidth
				/>
			)}

			<Button type="submit" variant="contained" size="large" fullWidth disabled={busy}>
				{submitLabel}
			</Button>

			<Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
				{mode === "signIn" ? (
					<>
						<Button size="small" onClick={() => switchTo("signUp")}>
							Create an account
						</Button>
						<Button size="small" onClick={() => switchTo("forgot")}>
							Forgot password?
						</Button>
					</>
				) : (
					<Button size="small" onClick={() => switchTo("signIn")}>
						Back to sign in
					</Button>
				)}
			</Box>
		</Box>
	);
};
