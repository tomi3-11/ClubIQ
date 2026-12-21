import type { NextConfig } from "next";

export default {
  output: "standalone",
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
} satisfies NextConfig;
