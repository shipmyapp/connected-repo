import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import { useNavigate } from "react-router";

export function JournalEntriesEmptyState() {
	const navigate = useNavigate();

	return (
		<Box
			sx={{
				textAlign: "center",
				py: { xs: 4, md: 8 },
				px: 3,
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
			}}
		>
			<Box
				sx={{
					width: { xs: 128, md: 176 },
					height: { xs: 128, md: 176 },
					mb: 4,
					borderRadius: "50%",
					bgcolor: "primary.lighter",
					color: "primary.main",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				<MenuBookIcon aria-hidden sx={{ fontSize: { xs: 64, md: 88 } }} />
			</Box>

			<Typography
				variant="h4"
				component="h1"
				color="textPrimary"
				gutterBottom
				sx={{ fontWeight: 600, mb: 2 }}
			>
				No Journal Entries Yet
			</Typography>

			<Typography
				variant="body1"
				color="textSecondary"
				sx={{
					mb: 4,
					maxWidth: 500,
					lineHeight: 1.7,
				}}
			>
				Start your journaling journey today. Capture your thoughts, reflect on your experiences, and
				track your personal growth.
			</Typography>

			<Button
				variant="contained"
				size="large"
				onClick={() => navigate("/journal-entries/new")}
				sx={{
					px: 4,
					py: 1.5,
					fontSize: "1rem",
					fontWeight: 600,
					textTransform: "none",
					borderRadius: 2,
				}}
			>
				Create Your First Entry
			</Button>
		</Box>
	);
}
