"use client";

import { useState } from "react";
import { Code, Database, SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { WorkspaceProvider } from "@/components/providers/workspace-provider";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { WorkspaceContent } from "@/components/workspace/workspace-content";
import { SqlWorkspace } from "@/components/sql/sql-workspace";
import { VisualQueryBuilder } from "@/components/query-builder/visual-query-builder";

type WorkspaceView = "data" | "sql" | "builder";

export default function Home() {
  const [view, setView] = useState<WorkspaceView>("data");

  const [sqlOpened, setSqlOpened] = useState(false);
  const [builderOpened, setBuilderOpened] = useState(false);

  function openView(nextView: WorkspaceView) {
    if (nextView === "sql") setSqlOpened(true);
    if (nextView === "builder") setBuilderOpened(true);

    setView(nextView);
  }

  return (
    <WorkspaceProvider>
      <WorkspaceShell
        navigation={
          <nav
            aria-label="Workspace navigation"
            className="flex flex-wrap items-center gap-1 rounded-lg border bg-background p-1"
          >
            <Button
              variant={view === "data" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={view === "data"}
              aria-controls="data-workspace"
              onClick={() => openView("data")}
            >
              <Database size={15} />
              Data Explorer
            </Button>

            <Button
              variant={view === "sql" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={view === "sql"}
              aria-controls="sql-workspace"
              onClick={() => openView("sql")}
            >
              <Code size={15} />
              SQL Editor
            </Button>

            <Button
              variant={view === "builder" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={view === "builder"}
              aria-controls="query-workspace"
              onClick={() => openView("builder")}
            >
              <SlidersHorizontal size={15} />
              Query Builder
            </Button>
          </nav>
        }
      >
        <div
          id="data-workspace"
          className={view === "data" ? "min-w-0 md:h-full" : "hidden"}
        >
          <WorkspaceContent />
        </div>

        <div
          id="sql-workspace"
          className={view === "sql" ? "min-w-0 md:h-full" : "hidden"}
        >
          {sqlOpened && <SqlWorkspace />}
        </div>

        <div
          id="query-workspace"
          className={view === "builder" ? "min-w-0 md:h-full" : "hidden"}
        >
          {builderOpened && <VisualQueryBuilder />}
        </div>
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}
