"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Database,
  LoaderCircle,
  RefreshCw,
  Search,
  TriangleAlert,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DataGrid } from "./data-grid";
import { DatasetSchema } from "./dataset-schema";

import type { Dataset } from "@/lib/analytics/dataset-import";
import {
  DEFAULT_PAGE_SIZE,
  MAX_SEARCH_LENGTH,
  getDatasetPage,
  type DatasetPage,
  type DatasetSort,
} from "@/lib/analytics/dataset-query";

type PageRequest = {
  offset: number;
  search?: string;
  sort?: DatasetSort;
};

type PageOutcome =
  | { request: PageRequest; page: DatasetPage }
  | { request: PageRequest; error: string };

const numberFormat = new Intl.NumberFormat("en-NG");

function withSearch(request: PageRequest, value: string): PageRequest {
  const search = value.trim();

  if ((request.search ?? "") === search) {
    return request;
  }

  return {
    ...request,
    offset: 0,
    search: search || undefined,
  };
}

export function DatasetExplorer({ dataset }: { dataset: Dataset }) {
  const [searchInput, setSearchInput] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const [request, setRequest] = useState<PageRequest>({
    offset: 0,
  });

  const [outcome, setOutcome] = useState<PageOutcome | null>(null);

  const current = outcome?.request === request ? outcome : null;

  const loading = current === null;

  const searchPending = searchInput.trim() !== (request.search ?? "");

  const busy = loading || searchPending;

  const page = current && "page" in current ? current.page : null;

  const error = current && "error" in current ? current.error : null;

  const displayed =
    outcome && "page" in outcome && (loading || outcome === current)
      ? outcome
      : null;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setRequest((previous) => withSearch(previous, searchInput));
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      try {
        const result = await getDatasetPage(dataset, {
          offset: request.offset,
          limit: DEFAULT_PAGE_SIZE,
          sort: request.sort,
          search: request.search,
        });

        if (!cancelled) {
          setOutcome({
            request,
            page: result,
          });
        }
      } catch {
        if (!cancelled) {
          setOutcome({
            request,
            error: "Unable to retrieve dataset records.",
          });
        }
      }
    }

    void loadPage();

    return () => {
      cancelled = true;
    };
  }, [dataset, request]);

  function handleSort(columnIndex: number) {
    if (busy) return;

    setRequest((previous) => {
      const currentSort = previous.sort;
      let sort: DatasetSort | undefined;

      if (currentSort?.columnIndex !== columnIndex) {
        sort = { columnIndex, direction: "asc" };
      } else if (currentSort.direction === "asc") {
        sort = { columnIndex, direction: "desc" };
      }

      return {
        ...previous,
        offset: 0,
        sort,
      };
    });
  }

  function clearSearch() {
    setSearchInput("");
    setRequest((previous) => withSearch(previous, ""));
    searchRef.current?.focus();
  }

  const firstRow = page && page.rows.length > 0 ? page.offset + 1 : 0;

  const lastRow =
    page && page.rows.length > 0 ? page.offset + page.rows.length : 0;

  return (
    <section className="df-dataset-explorer flex min-w-0 flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-lg border bg-card">
            <Database size={20} className="text-primary" aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Data explorer</p>

            <h1
              title={dataset.name}
              className="truncate text-xl font-semibold tracking-tight"
            >
              {dataset.name}
            </h1>
          </div>
        </div>

        <Badge variant="primary" className="uppercase">
          {dataset.format}
        </Badge>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="min-w-0 rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total rows</p>

          <p className="mt-2 font-mono text-lg font-medium">
            {numberFormat.format(dataset.rowCount)}
          </p>
        </div>

        <div className="min-w-0 rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">Columns</p>

          <p className="mt-2 font-mono text-lg font-medium">
            {numberFormat.format(dataset.columnCount)}
          </p>
        </div>

        <div className="col-span-2 min-w-0 rounded-lg border bg-card p-4 sm:col-span-1">
          <p className="text-xs text-muted-foreground">File size</p>

          <p className="mt-2 font-mono text-lg font-medium">
            {dataset.sizeBytes >= 1024 * 1024
              ? `${(dataset.sizeBytes / (1024 * 1024)).toFixed(2)} MiB`
              : `${(dataset.sizeBytes / 1024).toFixed(2)} KiB`}
          </p>
        </div>
      </div>

      <DatasetSchema dataset={dataset} />

      <div className="df-dataset-records min-w-0 overflow-hidden rounded-lg border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">Dataset records</h2>

            <Badge variant="outline">Read only</Badge>
          </div>

          <form
            role="search"
            aria-label="Search dataset"
            className="w-full sm:w-64"
            onSubmit={(event) => {
              event.preventDefault();

              setRequest((previous) => withSearch(previous, searchInput));
            }}
          >
            <div className="relative">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              />

              <Input
                ref={searchRef}
                value={searchInput}
                maxLength={MAX_SEARCH_LENGTH}
                autoComplete="off"
                spellCheck={false}
                aria-label="Search all dataset columns"
                placeholder="Search dataset..."
                onChange={(event) => setSearchInput(event.target.value)}
                className="pl-9 pr-10"
              />

              {searchInput.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Clear search"
                  onClick={clearSearch}
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                >
                  <X />
                </Button>
              )}
            </div>
          </form>
        </div>

        {loading && !displayed && (
          <div
            role="status"
            className="flex min-h-56 flex-col items-center justify-center gap-3"
          >
            <LoaderCircle
              size={24}
              className="animate-spin text-primary"
              aria-hidden="true"
            />

            <p className="text-xs text-muted-foreground">
              Retrieving dataset records...
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex min-h-56 flex-col items-center justify-center gap-4 p-6 text-center"
          >
            <TriangleAlert
              size={24}
              className="text-destructive"
              aria-hidden="true"
            />

            <p className="text-sm text-muted-foreground">{error}</p>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setRequest((previous) => ({ ...previous }))}
            >
              <RefreshCw />
              Retry
            </Button>
          </div>
        )}

        {displayed && (
          <DataGrid
            dataset={dataset}
            page={displayed.page}
            sort={displayed.request.sort}
            busy={busy}
            onSort={handleSort}
            emptyMessage={
              displayed.request.search
                ? "No records match your search."
                : undefined
            }
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <div aria-live="polite" className="space-y-1">
            <p className="font-mono text-xs text-muted-foreground">
              {busy
                ? "Updating records..."
                : page
                  ? `${numberFormat.format(firstRow)}-${numberFormat.format(lastRow)} of ${numberFormat.format(page.totalRows)} rows`
                  : "Dataset pagination"}
            </p>

            {!busy && request.search && page && (
              <p className="text-[10px] text-muted-foreground">
                {numberFormat.format(page.totalRows)} matching
                {page.totalRows === 1 ? " record" : " records"}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy || request.offset === 0}
              onClick={() =>
                setRequest((previous) => ({
                  ...previous,
                  offset: Math.max(0, previous.offset - DEFAULT_PAGE_SIZE),
                }))
              }
            >
              <ChevronLeft />
              Previous
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={busy || !page?.hasMore}
              onClick={() =>
                setRequest((previous) => ({
                  ...previous,
                  offset: previous.offset + DEFAULT_PAGE_SIZE,
                }))
              }
            >
              Next
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
