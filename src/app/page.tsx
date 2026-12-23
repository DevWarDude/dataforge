import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { EmptyWorkspace } from "@/components/workspace/empty-workspace";

export default function Home() {
  return (
    <WorkspaceShell>
      <EmptyWorkspace />
    </WorkspaceShell>
  );
}
