import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const development = phase === PHASE_DEVELOPMENT_SERVER;
  const pageExtensions = ["tsx", "ts", "jsx", "js"];
  if (development) pageExtensions.unshift("dev.tsx");

  return {
    output: "standalone",
    poweredByHeader: false,
    devIndicators: false,
    allowedDevOrigins: development ? ["localhost", "127.0.0.1"] : undefined,
    pageExtensions,
    turbopack: { root: process.cwd() },
  };
}
