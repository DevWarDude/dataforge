"use client";

import { useEffect, useRef, useState } from "react";
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import { useTheme } from "next-themes";
import { LoaderCircle } from "lucide-react";

import {
  quoteSqlIdentifier,
  type SqlDatasetBinding,
} from "@/lib/analytics/sql-query";

const environment = globalThis as typeof globalThis & {
  MonacoEnvironment?: monaco.Environment;
};

environment.MonacoEnvironment = {
  getWorker() {
    return new Worker("/monaco-workers/editor.worker.js", { type: "module" });
  },
};

loader.config({ monaco });

const KEYWORDS = [
  "SELECT",
  "FROM",
  "WHERE",
  "GROUP BY",
  "ORDER BY",
  "HAVING",
  "LIMIT",
  "OFFSET",
  "JOIN",
  "LEFT JOIN",
  "INNER JOIN",
  "ON",
  "WITH",
  "AS",
  "DISTINCT",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "COUNT",
  "SUM",
  "AVG",
  "MIN",
  "MAX",
  "COALESCE",
  "CAST",
  "ASC",
  "DESC",
  "NULL",
  "AND",
  "OR",
];

type SqlEditorProps = {
  value: string;
  bindings: SqlDatasetBinding[];
  onChange: (value: string) => void;
  onRun: () => void;
};

export default function SqlEditor({
  value,
  bindings,
  onChange,
  onRun,
}: SqlEditorProps) {
  const { resolvedTheme } = useTheme();

  const [editor, setEditor] =
    useState<monaco.editor.IStandaloneCodeEditor | null>(null);

  const runRef = useRef(onRun);

  useEffect(() => {
    runRef.current = onRun;
  }, [onRun]);

  const handleMount: OnMount = (instance) => {
    setEditor(instance);
  };

  useEffect(() => {
    if (!editor) return;

    const action = editor.addAction({
      id: "dataforge.run-sql",
      label: "Run SQL query",
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
      run: () => runRef.current(),
    });

    return () => action.dispose();
  }, [editor]);

  useEffect(() => {
    if (!editor) return;

    const provider = monaco.languages.registerCompletionItemProvider("sql", {
      triggerCharacters: ["."],

      provideCompletionItems(model, position) {
        if (model !== editor.getModel()) {
          return { suggestions: [] };
        }

        const word = model.getWordUntilPosition(position);

        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };

        const suggestions: monaco.languages.CompletionItem[] = [];

        const seenColumns = new Set<string>();

        for (const binding of bindings) {
          suggestions.push({
            label: binding.tableName,
            kind: monaco.languages.CompletionItemKind.Struct,
            insertText: binding.tableName,
            detail: binding.dataset.name,
            range,
            sortText: `0_${binding.tableName}`,
          });

          for (const column of binding.dataset.columns) {
            const key = column.name.toLowerCase();

            if (seenColumns.has(key)) continue;

            seenColumns.add(key);

            suggestions.push({
              label: column.name,
              kind: monaco.languages.CompletionItemKind.Field,
              insertText: quoteSqlIdentifier(column.name),
              detail: `${binding.tableName} · ${column.type}`,
              range,
              sortText: `1_${column.name}`,
            });
          }
        }

        for (const keyword of KEYWORDS) {
          suggestions.push({
            label: keyword,
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: keyword,
            range,
            sortText: `2_${keyword}`,
          });
        }

        return { suggestions };
      },
    });

    return () => provider.dispose();
  }, [editor, bindings]);

  return (
    <Editor
      height="100%"
      width="100%"
      language="sql"
      theme={resolvedTheme === "dark" ? "vs-dark" : "vs"}
      value={value}
      onChange={(nextValue) => onChange(nextValue ?? "")}
      onMount={handleMount}
      loading={
        <div
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <LoaderCircle size={16} className="animate-spin" />
          Loading SQL editor...
        </div>
      }
      options={{
        ariaLabel: "SQL query editor",
        automaticLayout: true,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        fontSize: 13,
        lineHeight: 22,
        tabSize: 2,
        insertSpaces: true,
        wordWrap: "on",
        wordBasedSuggestions: "off",
        quickSuggestions: {
          other: true,
          comments: false,
          strings: false,
        },
        suggestOnTriggerCharacters: true,
        padding: {
          top: 14,
          bottom: 14,
        },
        overviewRulerLanes: 0,
        renderLineHighlight: "line",
      }}
    />
  );
}
