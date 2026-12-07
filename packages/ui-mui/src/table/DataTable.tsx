import { DataGrid, type GridColDef, type GridValidRowModel } from "@mui/x-data-grid";
import type { ReactNode } from "react";
import { useMemo } from "react";

/** One column. `value` is what the column sorts and searches on, and what shows when there is no `cell`. */
export type DataColumn<T> = {
	id: string;
	header: string;
	value?: (row: T) => string | number | null | undefined;
	cell?: (row: T) => ReactNode;
	/** Defaults to true when the column has a `value`. */
	sortable?: boolean;
	align?: "left" | "center" | "right";
	/** A fixed width in px; otherwise the column shares the free width (`flex`, default 1). */
	width?: number;
	flex?: number;
	minWidth?: number;
};

type DataTableProps<T extends { id: string }> = {
	columns: DataColumn<T>[];
	data: T[];
	initialSort?: { id: string; desc: boolean };
	/** "compact" (default) for the console's dense lists; "comfortable" for an app's own lists. */
	density?: "compact" | "standard" | "comfortable";
	onRowClick?: (row: T) => void;
	/** Shows the search box, column, filter and CSV buttons above the table. Default true. */
	toolbar?: boolean;
	/** Accessible name for the grid. */
	label?: string;
};

const toGridColumn = <T extends { id: string }>(column: DataColumn<T>): GridColDef<T> => {
	const { value, cell } = column;
	return {
		field: column.id,
		headerName: column.header,
		sortable: column.sortable ?? value !== undefined,
		filterable: value !== undefined,
		align: column.align,
		headerAlign: column.align,
		...(column.width === undefined
			? { flex: column.flex ?? 1, minWidth: column.minWidth ?? 120 }
			: { width: column.width }),
		...(value && { valueGetter: (_: unknown, row: T) => value(row) ?? null }),
		...(cell && { renderCell: ({ row }: { row: T }) => cell(row) }),
	};
};

/**
 * MUI X Data Grid (MIT) with shared defaults: sortable, searchable, 25 rows a page, rows as tall as
 * their content, no row selection. Pages describe columns with `DataColumn`, so the grid library
 * stays behind this one file.
 */
export const DataTable = <T extends { id: string } & GridValidRowModel>({
	columns,
	data,
	initialSort,
	density = "compact",
	onRowClick,
	toolbar = true,
	label,
}: DataTableProps<T>) => {
	const gridColumns = useMemo(() => columns.map(toGridColumn), [columns]);
	return (
		<DataGrid<T>
			rows={data}
			columns={gridColumns}
			label={label}
			density={density}
			autoHeight
			getRowHeight={() => "auto"}
			disableRowSelectionOnClick
			disableColumnMenu
			showToolbar={toolbar}
			slotProps={{ toolbar: { printOptions: { disableToolbarButton: true } } }}
			pageSizeOptions={[25, 50, 100]}
			initialState={{
				pagination: { paginationModel: { page: 0, pageSize: 25 } },
				sorting: {
					sortModel: initialSort
						? [{ field: initialSort.id, sort: initialSort.desc ? "desc" : "asc" }]
						: [],
				},
			}}
			onRowClick={onRowClick ? ({ row }) => onRowClick(row) : undefined}
			sx={{
				bgcolor: "background.paper",
				// Rows grow with their content; centre each cell's content and let chips and buttons wrap.
				"& .MuiDataGrid-cell": {
					py: density === "compact" ? 0.75 : 1.25,
					display: "flex",
					alignItems: "center",
					alignContent: "center",
					flexWrap: "wrap",
					gap: 0.5,
				},
				"& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within": { outline: "none" },
				...(onRowClick && { "& .MuiDataGrid-row": { cursor: "pointer" } }),
			}}
		/>
	);
};
