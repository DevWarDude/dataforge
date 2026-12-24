"use client";

import { useState } from "react";
import { ShieldCheck, CheckCircle2, LoaderCircle } from "lucide-react";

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
import { checkSqlSecurity } from "@/lib/analytics/sql-security-health";

export default function SqlSecurityPreview() {
  const [loading, setLoading] = useState(false);
  const [checks, setChecks] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function runVerification() {
    setLoading(true);
    setChecks([]);
    setError(null);

    try {
      setChecks(await checkSqlSecurity());
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Security verification failed.",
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
            <ShieldCheck size={20} aria-hidden="true" />
          </div>

          <div>
            <h1 className="font-semibold">DataForge</h1>
            <p className="text-xs text-muted-foreground">
              SQL security verification
            </p>
          </div>
        </div>

        <ThemeControls />
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Query execution security</CardTitle>
          <CardDescription>
            Verify database isolation and SQL execution restrictions.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <Button onClick={runVerification} disabled={loading}>
            {loading ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <ShieldCheck />
            )}

            {loading ? "Verifying..." : "Run security tests"}
          </Button>

          <div aria-live="polite" className="space-y-3">
            {checks.map((check) => (
              <div
                key={check}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-4"
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2
                    size={18}
                    className="text-success"
                    aria-hidden="true"
                  />

                  <span className="text-sm font-medium">{check}</span>
                </div>

                <Badge variant="success">Passed</Badge>
              </div>
            ))}

            {error && (
              <div
                role="alert"
                className="space-y-2 rounded-lg border border-destructive/30 p-4"
              >
                <Badge variant="destructive">Failed</Badge>

                <p className="break-words text-sm text-destructive">{error}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
