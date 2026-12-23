"use client";

import { useState, type ReactNode } from "react";
import {
  Database,
  HardDrive,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ThemeControls } from "@/components/theme/theme-controls";
import { cn } from "@/lib/utils";

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col bg-background md:h-dvh md:overflow-hidden">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-md focus:bg-card focus:p-3"
      >
        Skip to workspace
      </a>

      {/* Application header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b bg-card px-3 py-3 sm:px-5 md:min-h-[var(--header-height)] md:py-2">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={mobileSidebarOpen ? "Hide datasets" : "Show datasets"}
            aria-expanded={mobileSidebarOpen}
            aria-controls="dataset-sidebar"
            onClick={() => setMobileSidebarOpen((open) => !open)}
          >
            {mobileSidebarOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
          </Button>

          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden md:inline-flex"
            aria-label={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            aria-expanded={!sidebarCollapsed}
            aria-controls="dataset-sidebar"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            {sidebarCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>

          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Database size={18} aria-hidden="true" />
            </div>

            <div>
              <p className="font-semibold tracking-tight">DataForge</p>
              <p className="text-[11px] text-muted-foreground">
                Analytics workspace
              </p>
            </div>
          </div>
        </div>

        <ThemeControls />
      </header>

      {/* Workspace layout */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside
          id="dataset-sidebar"
          aria-label="Dataset sidebar"
          className={cn(
            "flex-col border-b border-sidebar-border bg-sidebar text-sidebar-foreground",
            "md:flex md:shrink-0 md:overflow-y-auto md:border-r md:border-b-0",
            mobileSidebarOpen ? "flex" : "hidden",
            sidebarCollapsed
              ? "md:w-[var(--sidebar-collapsed-width)]"
              : "md:w-[var(--sidebar-width)]",
          )}
        >
          <div
            className={cn(
              "flex flex-1 flex-col",
              sidebarCollapsed && "md:hidden",
            )}
          >
            <div className="flex items-center justify-between border-b px-4 py-4">
              <h2 className="text-xs font-semibold tracking-wide">Datasets</h2>

              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                0
              </span>
            </div>

            <div className="px-5 py-8 text-center">
              <div className="mx-auto mb-4 grid size-10 place-items-center rounded-lg border bg-muted">
                <Database
                  size={18}
                  className="text-muted-foreground"
                  aria-hidden="true"
                />
              </div>

              <p className="text-xs font-medium">No datasets</p>

              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Imported datasets will appear here.
              </p>
            </div>
          </div>

          {sidebarCollapsed && (
            <div className="hidden justify-center p-3 md:flex">
              <div
                title="No datasets loaded"
                className="grid size-9 place-items-center rounded-md border bg-muted text-muted-foreground"
              >
                <Database size={18} aria-hidden="true" />
                <span className="sr-only">No datasets loaded</span>
              </div>
            </div>
          )}
        </aside>

        {/* Main workspace */}
        <main
          id="workspace-main"
          tabIndex={-1}
          className="min-w-0 flex-1 md:overflow-y-auto"
        >
          {children}
        </main>
      </div>

      {/* Workspace status bar */}
      <footer className="flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-card px-4 py-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <HardDrive size={13} aria-hidden="true" />
          <span>Local workspace</span>
        </div>

        <div className="flex items-center gap-4">
          <span>0 datasets</span>
          <span>DataForge v0.1.0</span>
        </div>
      </footer>
    </div>
  );
}
