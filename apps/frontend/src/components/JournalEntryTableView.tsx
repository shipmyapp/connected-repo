import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { type DataColumn, DataTable } from "@connected-repo/ui-mui/table/DataTable";
import type { FileSelectAll } from "@connected-repo/zod-schemas/file.zod";
import type { JournalEntrySelectAll } from "@connected-repo/zod-schemas/journal_entry.zod";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import { Tooltip } from "@mui/material";
import { useMemo } from "react";

interface JournalEntryTableViewProps {
	entries: JournalEntrySelectAll[];
	onEntryClick: (entryId: string) => void;
	attachments?: Record<string, FileSelectAll[]>;
}

function TableThumbnailItem({ attachment }: { attachment: FileSelectAll }) {
	const url = attachment.thumbnailCdnUrl || attachment.cdnUrl;
	if (!url) return null;

	return (
		<Box
			component="img"
			src={url}
			alt={attachment.fileName}
			sx={{
				width: 24,
				height: 24,
				borderRadius: 0.5,
				objectFit: "cover",
				border: "1px solid",
				borderColor: "divider",
			}}
		/>
	);
}

function MultipleTableThumbnails({ attachments }: { attachments: FileSelectAll[] }) {
	const images = attachments.filter(
		(a) => a.mimeType.startsWith("image/") || a.type === "attachment",
	);
	if (images.length === 0) return null;

	return (
		<Stack direction="row" spacing={0.25}>
			{images.slice(0, 3).map((img) => (
				<TableThumbnailItem key={img.id} attachment={img} />
			))}
			{images.length > 3 && (
				<Typography
					variant="caption"
					sx={{ alignSelf: "center", opacity: 0.6, fontSize: "0.65rem" }}
				>
					+{images.length - 3}
				</Typography>
			)}
		</Stack>
	);
}

type JournalEntryRow = JournalEntrySelectAll & { attachments: FileSelectAll[] };

const truncateContent = (content: string, maxLength = 100) => {
	if (content.length <= maxLength) return content;
	return `${content.substring(0, maxLength)}...`;
};

const formatDate = (date: number | string | Date) =>
	new Date(date).toLocaleDateString(undefined, {
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});

function DateCell({ entry }: { entry: JournalEntryRow }) {
	const attachmentCount = entry.attachments.length;
	return (
		<Box
			sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}
		>
			<Box component="span">{formatDate(entry.createdAt)}</Box>
			{attachmentCount > 0 && (
				<Tooltip title={`${attachmentCount} attachments`}>
					<Box sx={{ display: "flex", alignItems: "center", color: "text.secondary", ml: 1 }}>
						<AttachFileIcon sx={{ fontSize: 16, transform: "rotate(45deg)" }} />
						<Box component="span" sx={{ fontSize: "0.75rem", fontWeight: 600 }}>
							{attachmentCount}
						</Box>
					</Box>
				</Tooltip>
			)}
		</Box>
	);
}

const columns: DataColumn<JournalEntryRow>[] = [
	{
		id: "attachments",
		header: "",
		width: 90,
		cell: (entry) => <MultipleTableThumbnails attachments={entry.attachments} />,
	},
	{
		id: "prompt",
		header: "Prompt",
		minWidth: 160,
		value: (entry) => entry.prompt || "Journal Entry",
	},
	{
		id: "content",
		header: "Entry Preview",
		flex: 2,
		minWidth: 200,
		value: (entry) => entry.content,
		cell: (entry) => (
			<Box sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
				{truncateContent(entry.content)}
			</Box>
		),
	},
	{
		id: "createdAt",
		header: "Date",
		width: 200,
		value: (entry) => entry.createdAt,
		cell: (entry) => <DateCell entry={entry} />,
	},
];

export function JournalEntryTableView({
	entries,
	onEntryClick,
	attachments = {},
}: JournalEntryTableViewProps) {
	const rows = useMemo<JournalEntryRow[]>(
		() => entries.map((entry) => ({ ...entry, attachments: attachments[entry.id] ?? [] })),
		[entries, attachments],
	);

	return (
		<DataTable
			label="Journal entries"
			columns={columns}
			data={rows}
			density="comfortable"
			toolbar={false}
			initialSort={{ id: "createdAt", desc: true }}
			onRowClick={(entry) => onEntryClick(entry.id)}
		/>
	);
}
