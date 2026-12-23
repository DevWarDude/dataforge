"use client";

import { useState } from "react";
import { Database, LoaderCircle, Play } from "lucide-react";

import { ThemeControls } from "@/components/theme/theme-controls";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { checkDatasetImport } from "@/lib/analytics/import-health";

type ImportResult = Awaited<ReturnType<typeof checkDatasetImport>>;

export default function ImportPreviewPage() {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<ImportResult>([]);
  const [error, setError] = useState<string | null>(null);

  async function runTests() {
    setLoading(true);
    setError(null);
    setResults([]);

    try {
      setResults(await checkDatasetImport());
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Dataset verification failed.",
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
            <Database size={20} aria-hidden="true" />
          </div>

          <div>
            <h1 className="font-semibold">DataForge</h1>
            <p className="text-xs text-muted-foreground">
              Dataset import verification
            </p>
          </div>
        </div>

        <ThemeControls />
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Dataset importing</CardTitle>
          <CardDescription>
            Verify CSV, JSON and Parquet importing using real browser-generated
            datasets.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <Button onClick={runTests} disabled={loading}>
            {loading ? <LoaderCircle className="animate-spin" /> : <Play />}

            {loading ? "Running tests..." : "Run import tests"}
          </Button>

          <div className="space-y-3" aria-live="polite">
            {results.map((result) => (
              <div
                key={result.format}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-4"
              >
                <div className="space-y-1">
                  <p className="font-semibold uppercase">{result.format}</p>

                  <p className="font-mono text-xs text-muted-foreground">
                    {result.rows} rows · {result.columns} columns
                  </p>
                </div>

                <Badge variant="success">Passed</Badge>
              </div>
            ))}

            {error && (
              <div
                role="alert"
                className="space-y-2 rounded-lg border border-destructive/30 p-4"
              >
                <Badge variant="destructive">Import failed</Badge>

                <p className="break-words text-sm text-destructive">{error}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
