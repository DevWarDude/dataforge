"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnSizingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import type { Dataset } from "@/lib/analytics/dataset-import";
import type {
  DatasetCell,
  DatasetPage,
  DatasetSort,
} from "@/lib/analytics/dataset-query";

const ROW_HEIGHT = 36;
const HEADER_HEIGHT = 40;
const ROW_NUMBER_WIDTH = 64;

const MIN_COLUMN_WIDTH = 80;
const MAX_COLUMN_WIDTH = 600;
const DEFAULT_COLUMN_WIDTH = 180;

type DataGridProps = {
  dataset: Pick<Dataset, "name" | "columns">;
  page: DatasetPage;
  sort?: DatasetSort;
  busy: boolean;
  emptyMessage?: string;
  onSort?: (columnIndex: number) => void;
};

export function DataGrid({
  dataset,
  page,
  sort,
  busy,
  emptyMessage = "This dataset contains no rows.",
  onSort,
}: DataGridProps) {
  "use no memo";

  const scrollRef = useRef<HTMLDivElement>(null);

  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>({});

  const columns = useMemo<ColumnDef<DatasetCell[]>[]>(
    () =>
      dataset.columns.map((column, index) => ({
        id: `column_${index}`,
        accessorFn: (row) => row[index],
        header: column.name,
        size: DEFAULT_COLUMN_WIDTH,
        minSize: MIN_COLUMN_WIDTH,
        maxSize: MAX_COLUMN_WIDTH,
      })),
    [dataset.columns],
  );

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: page.rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    enableSorting: false,
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    state: { columnSizing },
    onColumnSizingChange: setColumnSizing,
  });

  const rows = table.getRowModel().rows;
  const leafColumns = table.getVisibleLeafColumns();
  const headers = table.getLeafHeaders();

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    scrollMargin: HEADER_HEIGHT,
    overscan: 8,
  });

  const columnVirtualizer = useVirtualizer({
    count: leafColumns.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => leafColumns[index].getSize(),
    horizontal: true,
    scrollMargin: ROW_NUMBER_WIDTH,
    overscan: 3,
  });

  useLayoutEffect(() => {
    columnVirtualizer.measure();
  }, [columnSizing, columnVirtualizer]);

  useLayoutEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [page]);

  const virtualRows = rowVirtualizer.getVirtualItems();
  const virtualColumns = columnVirtualizer.getVirtualItems();

  const totalRowHeight = rowVirtualizer.getTotalSize();
  const totalColumnWidth = columnVirtualizer.getTotalSize();

  const paddingTop = virtualRows.length
    ? Math.max(0, virtualRows[0].start - HEADER_HEIGHT)
    : 0;

  const paddingBottom = virtualRows.length
    ? Math.max(
        0,
        totalRowHeight -
          (virtualRows[virtualRows.length - 1].end - HEADER_HEIGHT),
      )
    : totalRowHeight;

  const paddingLeft = virtualColumns.length
    ? Math.max(0, virtualColumns[0].start - ROW_NUMBER_WIDTH)
    : 0;

  const paddingRight = virtualColumns.length
    ? Math.max(
        0,
        totalColumnWidth -
          (virtualColumns[virtualColumns.length - 1].end - ROW_NUMBER_WIDTH),
      )
    : totalColumnWidth;

  const renderedColumnCount =
    1 +
    virtualColumns.length +
    Number(paddingLeft > 0) +
    Number(paddingRight > 0);

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label={`${dataset.name} data table`}
      aria-busy={busy}
      tabIndex={0}
      data-grid-scroll
      className="relative isolate max-h-[60dvh] min-w-0 overflow-auto [overflow-anchor:none]"
    >
      <table
        aria-colcount={leafColumns.length + 1}
        aria-rowcount={page.totalRows + 1}
        className="table-fixed border-separate border-spacing-0 text-left text-xs"
        style={{
          width: totalColumnWidth + ROW_NUMBER_WIDTH,
        }}
      >
        <colgroup>
          <col style={{ width: ROW_NUMBER_WIDTH }} />

          {paddingLeft > 0 && <col style={{ width: paddingLeft }} />}

          {virtualColumns.map((item) => (
            <col
              key={leafColumns[item.index].id}
              style={{ width: item.size }}
            />
          ))}

          {paddingRight > 0 && <col style={{ width: paddingRight }} />}
        </colgroup>

        <thead>
          <tr aria-rowindex={1}>
            <th
              scope="col"
              aria-colindex={1}
              className="sticky top-0 left-0 z-30 h-10 border-r border-b bg-muted px-3 text-right font-mono font-medium text-muted-foreground"
            >
              #
            </th>

            {paddingLeft > 0 && (
              <th
                aria-hidden="true"
                className="sticky top-0 z-20 border-b bg-muted p-0"
              />
            )}

            {virtualColumns.map((item) => {
              const header = headers[item.index];
              const metadata = dataset.columns[item.index];

              const direction =
                sort?.columnIndex === item.index ? sort.direction : undefined;

              const SortIcon =
                direction === "asc"
                  ? ArrowUp
                  : direction === "desc"
                    ? ArrowDown
                    : ArrowUpDown;

              return (
                <th
                  key={header.id}
                  scope="col"
                  aria-colindex={item.index + 2}
                  aria-sort={
                    direction === "asc"
                      ? "ascending"
                      : direction === "desc"
                        ? "descending"
                        : undefined
                  }
                  data-grid-column
                  className="sticky top-0 z-20 h-10 overflow-hidden border-r border-b bg-muted px-3 font-medium"
                >
                  {onSort ? (
                    <button
                      type="button"
                      aria-disabled={busy}
                      aria-label={`${metadata.name}: ${
                        direction === "asc"
                          ? "sort descending"
                          : direction === "desc"
                            ? "restore original order"
                            : "sort ascending"
                      }`}
                      onClick={() => {
                        if (!busy) onSort?.(item.index);
                      }}
                      className="flex w-full min-w-0 cursor-pointer items-center gap-2 pr-3 text-left hover:text-primary aria-disabled:cursor-wait"
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span
                          title={metadata.name}
                          className="truncate leading-4"
                        >
                          {metadata.name}
                        </span>

                        <span
                          title={metadata.type}
                          className="truncate font-mono text-[10px] leading-3 font-normal text-muted-foreground"
                        >
                          {metadata.type}
                        </span>
                      </span>

                      <SortIcon
                        size={14}
                        aria-hidden="true"
                        className={
                          direction
                            ? "shrink-0 text-primary"
                            : "shrink-0 text-muted-foreground"
                        }
                      />
                    </button>
                  ) : (
                    <span className="flex min-w-0 flex-col pr-3">
                      <span
                        title={metadata.name}
                        className="truncate leading-4"
                      >
                        {metadata.name}
                      </span>
                      <span
                        title={metadata.type}
                        className="truncate font-mono text-[10px] leading-3 font-normal text-muted-foreground"
                      >
                        {metadata.type}
                      </span>
                    </span>
                  )}

                  <button
                    type="button"
                    aria-label={`Resize ${metadata.name} (${header.column.getSize()} pixels)`}
                    title="Drag to resize. Double-click to reset."
                    onMouseDown={header.getResizeHandler()}
                    onTouchStart={header.getResizeHandler()}
                    onDoubleClick={() => header.column.resetSize()}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        header.column.resetSize();
                        return;
                      }

                      if (
                        event.key !== "ArrowLeft" &&
                        event.key !== "ArrowRight"
                      ) {
                        return;
                      }

                      event.preventDefault();

                      const delta = event.key === "ArrowLeft" ? -16 : 16;

                      const width = Math.min(
                        MAX_COLUMN_WIDTH,
                        Math.max(
                          MIN_COLUMN_WIDTH,
                          header.column.getSize() + delta,
                        ),
                      );

                      setColumnSizing((previous) => ({
                        ...previous,
                        [header.column.id]: width,
                      }));
                    }}
                    className="group absolute inset-y-0 right-0 flex w-3 touch-none cursor-col-resize items-center justify-center focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-5 w-0.5 rounded-full ${
                        header.column.getIsResizing()
                          ? "bg-primary"
                          : "bg-border group-hover:bg-primary"
                      }`}
                    />
                  </button>
                </th>
              );
            })}

            {paddingRight > 0 && (
              <th
                aria-hidden="true"
                className="sticky top-0 z-20 border-b bg-muted p-0"
              />
            )}
          </tr>
        </thead>

        <tbody>
          {paddingTop > 0 && (
            <tr aria-hidden="true">
              <td
                colSpan={renderedColumnCount}
                style={{ height: paddingTop }}
                className="border-0 p-0"
              />
            </tr>
          )}

          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index];

            return (
              <tr
                key={row.id}
                aria-rowindex={page.offset + row.index + 2}
                data-grid-row
                className="hover:bg-muted/60"
              >
                <th
                  scope="row"
                  aria-colindex={1}
                  style={{ height: ROW_HEIGHT }}
                  className="sticky left-0 z-10 border-r border-b bg-card px-3 text-right font-mono font-normal text-muted-foreground"
                >
                  {page.offset + row.index + 1}
                </th>

                {paddingLeft > 0 && (
                  <td aria-hidden="true" className="border-b p-0" />
                )}

                {virtualColumns.map((item) => {
                  const value = row.original[item.index];

                  return (
                    <td
                      key={leafColumns[item.index].id}
                      aria-colindex={item.index + 2}
                      style={{ height: ROW_HEIGHT }}
                      data-grid-cell
                      className="overflow-hidden border-r border-b px-3 font-mono"
                    >
                      {value == null ? (
                        <span className="italic text-muted-foreground">
                          NULL
                        </span>
                      ) : (
                        <span title={value} className="block truncate">
                          {value}
                        </span>
                      )}
                    </td>
                  );
                })}

                {paddingRight > 0 && (
                  <td aria-hidden="true" className="border-b p-0" />
                )}
              </tr>
            );
          })}

          {paddingBottom > 0 && (
            <tr aria-hidden="true">
              <td
                colSpan={renderedColumnCount}
                style={{ height: paddingBottom }}
                className="border-0 p-0"
              />
            </tr>
          )}

          {rows.length === 0 && (
            <tr>
              <td
                colSpan={renderedColumnCount}
                className="h-32 px-4 text-muted-foreground"
              >
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
