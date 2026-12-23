import { Database, Plus, Upload } from "lucide-react";

import { ThemeControls } from "@/components/theme/theme-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";

export default function UIPreviewPage() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Database size={20} aria-hidden="true" />
          </div>

          <div>
            <h1 className="text-lg font-semibold tracking-tight">DataForge</h1>
            <p className="text-xs text-muted-foreground">Component library</p>
          </div>
        </div>

        <ThemeControls />
      </header>

      <section className="space-y-3">
        <p className="font-mono text-xs text-primary">DESIGN SYSTEM / 02</p>

        <h2 className="text-3xl font-semibold tracking-tight">
          Interface foundations
        </h2>

        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
          Consistent, accessible and reusable components for the DataForge
          analytics workspace.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Buttons</CardTitle>
          <CardDescription>
            Action hierarchy, sizes and disabled states.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button>
              <Upload />
              Import dataset
            </Button>

            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Cancel</Button>
            <Button variant="ghost">Options</Button>
            <Button variant="destructive">Delete</Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small</Button>
            <Button>Default</Button>
            <Button size="lg">Large</Button>

            <Button size="icon" variant="outline" aria-label="Add dataset">
              <Plus />
            </Button>

            <Button disabled>Unavailable</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Inputs</CardTitle>
          <CardDescription>
            Default, disabled and validation states.
          </CardDescription>
        </CardHeader>

        <CardContent className="grid gap-6 sm:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <label htmlFor="dataset" className="text-sm font-medium">
              Dataset name
            </label>
            <Input id="dataset" placeholder="e.g. Sales data" />
          </div>

          <div className="min-w-0 space-y-2">
            <label htmlFor="search" className="text-sm font-medium">
              Search
            </label>
            <Input id="search" type="search" placeholder="Search datasets..." />
          </div>

          <div className="min-w-0 space-y-2">
            <label htmlFor="invalid" className="text-sm font-medium">
              Invalid field
            </label>
            <Input
              id="invalid"
              aria-invalid="true"
              aria-describedby="invalid-error"
              defaultValue="Invalid dataset name"
            />
            <p id="invalid-error" className="text-xs text-destructive">
              Enter a valid dataset name.
            </p>
          </div>

          <div className="min-w-0 space-y-2">
            <label htmlFor="disabled" className="text-sm font-medium">
              Disabled field
            </label>
            <Input id="disabled" disabled placeholder="Unavailable" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Badges</CardTitle>
          <CardDescription>
            Dataset formats and operational statuses.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-wrap items-center gap-3">
          <Badge>CSV</Badge>
          <Badge variant="primary">Parquet</Badge>
          <Badge variant="outline">JSON</Badge>
          <Badge variant="success">Ready</Badge>
          <Badge variant="warning">Processing</Badge>
          <Badge variant="destructive">Failed</Badge>
        </CardContent>
      </Card>
    </main>
  );
}
