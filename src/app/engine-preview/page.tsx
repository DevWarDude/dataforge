"use client";

import { useState } from "react";
import { Database, Play, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { ThemeControls } from "@/components/theme/theme-controls";
import { checkAnalyticsEngine } from "@/lib/analytics/health";

type HealthResult = Awaited<ReturnType<typeof checkAnalyticsEngine>>;

export default function EnginePreviewPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<HealthResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runTest() {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      setResult(await checkAnalyticsEngine());
    } catch (error) {
      console.error(error);

      setError(
        error instanceof Error
          ? error.message
          : "Unable to initialize analytics engine.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Database size={20} />
          </div>

          <div>
            <h1 className="font-semibold">DataForge</h1>
            <p className="text-xs text-muted-foreground">
              Analytics engine verification
            </p>
          </div>
        </div>

        <ThemeControls />
      </header>

      <Card>
        <CardHeader>
          <CardTitle>DuckDB-Wasm</CardTitle>
          <CardDescription>
            Verify browser-side database initialization and SQL execution.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <pre className="overflow-x-auto rounded-md border bg-muted p-4 font-mono text-xs">
            {"SELECT 40 + 2 AS answer, version() AS version;"}
          </pre>

          <Button onClick={runTest} disabled={loading}>
            {loading ? <LoaderCircle className="animate-spin" /> : <Play />}

            {loading ? "Running verification..." : "Run engine test"}
          </Button>

          <div aria-live="polite">
            {result && (
              <div className="space-y-4 rounded-lg border bg-background p-5">
                <Badge variant="success">Engine operational</Badge>

                <dl className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1">
                    <dt className="text-xs text-muted-foreground">Result</dt>
                    <dd className="font-mono text-xl">{result.answer}</dd>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <dt className="text-xs text-muted-foreground">
                      DuckDB version
                    </dt>
                    <dd className="break-all font-mono text-sm">
                      {result.version}
                    </dd>
                  </div>

                  <div className="space-y-1">
                    <dt className="text-xs text-muted-foreground">Duration</dt>
                    <dd className="font-mono text-xl">{result.duration} ms</dd>
                  </div>
                </dl>
              </div>
            )}

            {error && (
              <div className="space-y-2 rounded-lg border border-destructive/30 p-4">
                <Badge variant="destructive">Engine failed</Badge>
                <p className="break-words text-sm text-destructive">{error}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
