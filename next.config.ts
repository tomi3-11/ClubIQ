import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const development = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    output: "standalone",
    serverExternalPackages: ["pdfkit"],
    outputFileTracingIncludes: {
      "/api/v1/admin/reports/**": ["./node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff"],
    },
    poweredByHeader: false,
    devIndicators: false,
    ...(development ? { pageExtensions: ["dev.tsx", "dev.ts", "tsx", "ts", "jsx", "js"] } : {}),
    allowedDevOrigins: development ? ["localhost", "127.0.0.1"] : undefined,
    turbopack: {
      root: process.cwd(),
      rules: {
        "*.css": { loaders: ["@tailwindcss/turbopack"] },
        // Monaco imports its vendored ESM copy. The npm override alone only updates the lockfile dependency.
        "**/monaco-editor/esm/vs/base/browser/dompurify/dompurify.js": {
          loaders: ["./scripts/monaco-sanitizer.cjs"],
        },
      },
    },
  };
}
