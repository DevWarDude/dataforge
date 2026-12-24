"use client";

import dynamic from "next/dynamic";

import { useState } from "react";
import {
  Code,
  Database,
  LayoutDashboard,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  WorkspaceProvider,
  useSavedState,
} from "@/components/providers/workspace-provider";
import { workspaceViewSchema } from "@/lib/persistence/workspace-preferences";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { WorkspaceContent } from "@/components/workspace/workspace-content";

function WorkspaceLoading() {
  return (
    <div
      role="status"
      className="flex min-h-64 items-center justify-center gap-3 text-sm text-muted-foreground"
    >
      <div
        aria-hidden="true"
        className="size-5 animate-spin rounded-full border-2 border-border border-t-primary"
      />
      Loading workspace...
    </div>
  );
}

const SqlWorkspace = dynamic(
  () =>
    import("@/components/sql/sql-workspace").then(
      (module) => module.SqlWorkspace,
    ),
  {
    ssr: false,
    loading: WorkspaceLoading,
  },
);

const VisualQueryBuilder = dynamic(
  () =>
    import("@/components/query-builder/visual-query-builder").then(
      (module) => module.VisualQueryBuilder,
    ),
  {
    ssr: false,
    loading: WorkspaceLoading,
  },
);

const TransformationWorkspace = dynamic(
  () =>
    import("@/components/transformation/transformation-workspace").then(
      (module) => module.TransformationWorkspace,
    ),
  {
    ssr: false,
    loading: WorkspaceLoading,
  },
);

const DashboardWorkspace = dynamic(
  () =>
    import("@/components/dashboard/dashboard-workspace").then(
      (module) => module.DashboardWorkspace,
    ),
  {
    ssr: false,
    loading: WorkspaceLoading,
  },
);

type WorkspaceView =
  "data" | "sql" | "builder" | "transformation" | "dashboard";

const NAVIGATION = [
  {
    id: "data",
    label: "Data Explorer",
    icon: Database,
    panel: "data-workspace",
  },
  {
    id: "sql",
    label: "SQL Editor",
    icon: Code,
    panel: "sql-workspace",
  },
  {
    id: "builder",
    label: "Query Builder",
    icon: SlidersHorizontal,
    panel: "query-workspace",
  },
  {
    id: "transformation",
    label: "Transform",
    icon: Sparkles,
    panel: "transformation-workspace",
  },
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    panel: "dashboard-workspace",
  },
] as const;

function WorkspaceHome() {
  const [view, setView] = useSavedState<WorkspaceView>(
    "activeView",
    "data",
    workspaceViewSchema,
  );

  const [openedViews, setOpenedViews] = useState<
    Partial<Record<WorkspaceView, boolean>>
  >(() => ({
    data: true,
    [view]: true,
  }));

  function openView(nextView: WorkspaceView) {
    setOpenedViews((previous) =>
      previous[nextView] ? previous : { ...previous, [nextView]: true },
    );

    setView(nextView);
  }

  function panelClass(panel: WorkspaceView) {
    return view === panel ? "min-w-0 md:h-full" : "hidden";
  }

  return (
    <WorkspaceShell
      navigation={
        <nav
          aria-label="Workspace navigation"
          className="flex max-w-full flex-wrap items-center gap-1 rounded-lg border bg-background p-1"
        >
          {NAVIGATION.map((item) => {
            const Icon = item.icon;

            return (
              <Button
                key={item.id}
                variant={view === item.id ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={view === item.id}
                aria-controls={item.panel}
                onClick={() => openView(item.id)}
              >
                <Icon size={15} />
                {item.label}
              </Button>
            );
          })}
        </nav>
      }
    >
      <div id="data-workspace" className={panelClass("data")}>
        <WorkspaceContent />
      </div>

      <div id="sql-workspace" className={panelClass("sql")}>
        {openedViews.sql && <SqlWorkspace />}
      </div>

      <div id="query-workspace" className={panelClass("builder")}>
        {openedViews.builder && <VisualQueryBuilder />}
      </div>

      <div
        id="transformation-workspace"
        className={panelClass("transformation")}
      >
        {openedViews.transformation && (
          <TransformationWorkspace onOpenData={() => openView("data")} />
        )}
      </div>

      <div id="dashboard-workspace" className={panelClass("dashboard")}>
        {openedViews.dashboard && (
          <DashboardWorkspace
            active={view === "dashboard"}
            onOpenData={() => openView("data")}
          />
        )}
      </div>
    </WorkspaceShell>
  );
}

export default function Home() {
  return (
    <WorkspaceProvider>
      <WorkspaceHome />
    </WorkspaceProvider>
  );
}
