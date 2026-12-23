import { WorkspaceProvider } from "@/components/providers/workspace-provider";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { WorkspaceContent } from "@/components/workspace/workspace-content";

export default function Home() {
  return (
    <WorkspaceProvider>
      <WorkspaceShell>
        <WorkspaceContent />
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}
