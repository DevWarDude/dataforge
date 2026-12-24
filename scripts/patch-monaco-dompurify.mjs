import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../node_modules/", import.meta.url);

const monaco = JSON.parse(
  await readFile(new URL("monaco-editor/package.json", root), "utf8"),
);

const dompurify = JSON.parse(
  await readFile(new URL("dompurify/package.json", root), "utf8"),
);

if (monaco.version !== "0.58.0") {
  throw new Error("Monaco version changed. Review the DOMPurify patch.");
}

if (dompurify.version !== "3.5.2") {
  throw new Error("Unexpected DOMPurify version. Review the security patch.");
}

const target = new URL(
  "monaco-editor/esm/vs/base/browser/dompurify/dompurify.js",
  root,
);

const replacement = 'export { default } from "dompurify";\n';

const current = await readFile(target, "utf8");

if (current === replacement) {
  console.log("Monaco DOMPurify patch already applied.");
} else {
  if (!current.includes("DOMPurify") || !current.includes("3.4.17")) {
    throw new Error(
      "Unexpected bundled DOMPurify source. Review before patching.",
    );
  }

  await writeFile(target, replacement, "utf8");

  console.log(`Monaco now uses DOMPurify ${dompurify.version}.`);
}
