import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const pageExtensions = ["tsx", "ts", "jsx", "js"];
  if (phase === PHASE_DEVELOPMENT_SERVER) pageExtensions.unshift("dev.tsx");

  return {
    output: "standalone",
    poweredByHeader: false,
    devIndicators: false,
    pageExtensions,
    turbopack: { root: process.cwd() },
  };
}
