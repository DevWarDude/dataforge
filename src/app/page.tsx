import { Database } from "lucide-react";
import { ThemeControls } from "@/components/theme/theme-controls";

const tokens = [
  { name: "Background", className: "bg-background" },
  { name: "Surface", className: "bg-card" },
  { name: "Primary", className: "bg-primary" },
  { name: "Secondary", className: "bg-secondary" },
  { name: "Muted", className: "bg-muted" },
  { name: "Accent", className: "bg-accent" },
  { name: "Success", className: "bg-success" },
  { name: "Warning", className: "bg-warning" },
  { name: "Destructive", className: "bg-destructive" },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-10 px-5 py-10 sm:px-8 sm:py-16">
      <header className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Database size={20} aria-hidden="true" />
          </div>

          <div>
            <h1 className="text-lg font-semibold tracking-tight">DataForge</h1>
            <p className="text-xs text-muted-foreground">Design foundation</p>
          </div>
        </div>

        <ThemeControls />
      </header>

      <section className="space-y-4">
        <p className="font-mono text-xs text-primary">DESIGN SYSTEM / 01</p>

        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Your data. Your browser.
          <br />
          Your control.
        </h2>

        <p className="max-w-xl leading-relaxed text-muted-foreground">
          A privacy-first workspace for exploring, querying, transforming and
          visualizing data.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-medium">Colour tokens</h2>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {tokens.map(({ name, className }) => (
            <div
              key={name}
              className="overflow-hidden rounded-lg border bg-card"
            >
              <div className={`h-20 border-b ${className}`} />
              <p className="px-3 py-3 text-xs font-medium">{name}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-medium">Data typography</h2>

        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[440px] text-left text-xs">
            <thead className="border-b bg-muted text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Column</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Example</th>
              </tr>
            </thead>

            <tbody className="divide-y">
              <tr>
                <td className="px-4 py-3">product_id</td>
                <td className="px-4 py-3 font-mono text-primary">INTEGER</td>
                <td className="px-4 py-3 font-mono">1024</td>
              </tr>
              <tr>
                <td className="px-4 py-3">product_name</td>
                <td className="px-4 py-3 font-mono text-primary">VARCHAR</td>
                <td className="px-4 py-3 font-mono">Keyboard</td>
              </tr>
              <tr>
                <td className="px-4 py-3">unit_price</td>
                <td className="px-4 py-3 font-mono text-primary">DECIMAL</td>
                <td className="px-4 py-3 font-mono">129.99</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
