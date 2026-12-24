"use client";

import { useState } from "react";
import { Code, Database } from "lucide-react";

import { Button } from "@/components/ui/button";
import { WorkspaceProvider } from "@/components/providers/workspace-provider";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { WorkspaceContent } from "@/components/workspace/workspace-content";
import { SqlWorkspace } from "@/components/sql/sql-workspace";

type WorkspaceView = "data" | "sql";

export default function Home() {
  const [view, setView] = useState<WorkspaceView>("data");

  const [sqlOpened, setSqlOpened] = useState(false);

  function openSql() {
    setSqlOpened(true);
    setView("sql");
  }

  return (
    <WorkspaceProvider>
      <WorkspaceShell
        navigation={
          <nav
            aria-label="Workspace navigation"
            className="flex items-center gap-1 rounded-lg border bg-background p-1"
          >
            <Button
              variant={view === "data" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={view === "data"}
              aria-controls="data-workspace"
              onClick={() => setView("data")}
            >
              <Database size={15} />
              Data Explorer
            </Button>

            <Button
              variant={view === "sql" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={view === "sql"}
              aria-controls="sql-workspace"
              onClick={openSql}
            >
              <Code size={15} />
              SQL Editor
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
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}
