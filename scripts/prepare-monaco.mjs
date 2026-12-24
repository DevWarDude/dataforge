import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";

const destination = resolve("public/monaco-workers");

mkdirSync(destination, { recursive: true });

await build({
  entryPoints: [
    resolve("node_modules/monaco-editor/esm/vs/editor/editor.worker.js"),
  ],
  outfile: resolve(destination, "editor.worker.js"),
  bundle: true,
  minify: true,
  platform: "browser",
  format: "esm",
  target: "es2022",
  loader: {
    ".wasm": "file",
  },
});

console.log("Monaco editor worker prepared successfully.");
