import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Alert } from "@connected-repo/ui-mui/feedback/Alert";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { TextField } from "@connected-repo/ui-mui/form/TextField";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Paper } from "@connected-repo/ui-mui/layout/Paper";
import { PASSWORD_MIN_LENGTH } from "@connected-repo/zod-schemas/account.zod";
import { TOP_INSET } from "@frontend/components/layout/top-inset";
import { passwordErrorText } from "@frontend/modules/auth/lib/password-errors";
import { authClient } from "@frontend/utils/auth.client";
import { type FormEvent, useState } from "react";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router";

const BROKEN_LINK =
	"This link has expired or was already used. Ask for a new one from the sign-in page.";

/**
 * Where a "set a new password" email link lands (from Kosh 0532177). The API
 * checked the token first and sent it here as `?token=`, or `?error=` when it
 * was spent or too old. Saving ends every session of the account.
 */
export const ResetPasswordPage = () => {
	const [searchParams] = useSearchParams();
	const navigate = useNavigate();
	const token = searchParams.get("token");
	const linkBroken = !token || searchParams.has("error");
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		if (!token) return;
		if (password !== confirm) {
			setProblem("The two passwords don't match.");
			return;
		}
		setBusy(true);
		setProblem(null);
		const { error } = await authClient.resetPassword({ newPassword: password, token });
		setBusy(false);
		if (error) {
			setProblem(passwordErrorText(error, "Couldn't set your password. Try again."));
			return;
		}
		navigate("/auth/login?reset=done", { replace: true });
	};

	return (
		<Box
			sx={{
				minHeight: `calc(100vh - ${TOP_INSET})`,
				display: "grid",
				placeItems: "center",
				p: 2,
			}}
		>
			<Paper
				sx={{
					width: "100%",
					maxWidth: 440,
					p: { xs: 3, md: 5 },
					display: "flex",
					flexDirection: "column",
					gap: 2.5,
					borderRadius: 3,
				}}
			>
				<Typography variant="h5" component="h1" sx={{ fontWeight: 600 }}>
					Set a new password
				</Typography>

				{linkBroken ? (
					<>
						<Alert severity="error" role="alert">
							{BROKEN_LINK}
						</Alert>
						<Button component={RouterLink} to="/auth/login" variant="contained" size="large">
							Back to sign in
						</Button>
					</>
				) : (
					<Box
						component="form"
						onSubmit={submit}
						sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
					>
						{problem && (
							<Alert severity="error" role="alert">
								{problem}
							</Alert>
						)}
						<Typography variant="body2" color="text.secondary">
							Saving signs this account out everywhere, so whoever knew the old password is out too.
						</Typography>
						<TextField
							label="New password"
							type="password"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							autoComplete="new-password"
							helperText={`At least ${PASSWORD_MIN_LENGTH} characters.`}
							slotProps={{ htmlInput: { minLength: PASSWORD_MIN_LENGTH } }}
							required
							fullWidth
						/>
						<TextField
							label="The same password again"
							type="password"
							value={confirm}
							onChange={(e) => setConfirm(e.target.value)}
							autoComplete="new-password"
							required
							fullWidth
						/>
						<Button type="submit" variant="contained" size="large" disabled={busy} fullWidth>
							{busy ? "Saving…" : "Save password"}
						</Button>
					</Box>
				)}
			</Paper>
		</Box>
	);
};
