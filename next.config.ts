import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const applicationPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "media-src 'none'",
].join("; ");

const workerPolicy = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "connect-src 'self'",
  "worker-src 'self'",
].join("; ");

const securityHeaders = [
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "no-referrer",
  },
  {
    key: "X-DNS-Prefetch-Control",
    value: "off",
  },
  {
    key: "Permissions-Policy",
    value: [
      "camera=()",
      "microphone=()",
      "geolocation=()",
      "payment=()",
      "usb=()",
      "serial=()",
      "hid=()",
      "bluetooth=()",
      "display-capture=()",
    ].join(", "),
  },
];

export default function config(phase: string): NextConfig {
  const isDevelopment = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    poweredByHeader: false,

    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },

    async headers() {
      if (isDevelopment) {
        return [
          {
            source: "/:path*",
            headers: securityHeaders,
          },
        ];
      }

      return [
        {
          source: "/:path*",
          headers: [
            ...securityHeaders,
            {
              key: "Content-Security-Policy",
              value: applicationPolicy,
            },
          ],
        },
        {
          source: "/duckdb/engine.worker.js",
          headers: [
            {
              key: "Content-Security-Policy",
              value: workerPolicy,
            },
          ],
        },
        {
          source: "/monaco-workers/:path*",
          headers: [
            {
              key: "Content-Security-Policy",
              value: workerPolicy,
            },
          ],
        },
      ];
    },
  };
}
