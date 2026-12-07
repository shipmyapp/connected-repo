import { Button } from "@connected-repo/ui-mui/form/Button";
import { Box } from "@connected-repo/ui-mui/layout/Box";

/** A toast's words with one act beside them; the toast closes when it is taken. */
export const InstallAfterNote = ({
	message,
	actionLabel,
	onAction,
	closeToast,
}: {
	message: string;
	actionLabel: string;
	onAction: () => void;
	closeToast?: () => void;
}) => (
	<Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
		<Box component="span" sx={{ flex: 1 }}>
			{message}
		</Box>
		<Button
			size="small"
			variant="contained"
			onClick={() => {
				closeToast?.();
				onAction();
			}}
			sx={{ minHeight: 44, flexShrink: 0 }}
		>
			{actionLabel}
		</Button>
	</Box>
);
