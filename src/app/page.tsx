import { WorkspaceProvider } from "@/components/providers/workspace-provider";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { EmptyWorkspace } from "@/components/workspace/empty-workspace";

export default function Home() {
  return (
    <WorkspaceProvider>
      <WorkspaceShell>
        <EmptyWorkspace />
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}
