import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

export type ErrorScreenProps = {
	title: string;
	detail?: string;
} & (
	| {
			actionLabel: string;
			/** A full page load on purpose: after an error the router's state is not trusted. */
			actionHref: string;
			actions?: never;
	  }
	| {
			/**
			 * The app's own way out, in place of the link (the user app passes its
			 * `RecoveryActions`, which take a new version before reloading). This
			 * package never imports app code.
			 */
			actions: ReactNode;
			actionLabel?: never;
			actionHref?: never;
	  }
);

/** A whole-page error, never a blank screen (route errors and 404s). */
export const ErrorScreen = ({
	title,
	detail,
	actionLabel,
	actionHref,
	actions,
}: ErrorScreenProps) => (
	<Box
		sx={{
			minHeight: "100vh",
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			bgcolor: "background.default",
			px: 2,
		}}
	>
		<Stack spacing={2} sx={{ alignItems: "center", textAlign: "center", maxWidth: 420 }}>
			<Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
				{title}
			</Typography>
			{detail && (
				<Typography variant="body1" color="textSecondary">
					{detail}
				</Typography>
			)}
			{actions ?? (
				<Button href={actionHref} variant="contained" sx={{ mt: 1, minHeight: 44 }}>
					{actionLabel}
				</Button>
			)}
		</Stack>
	</Box>
);
