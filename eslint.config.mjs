import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["Backend/**", "Frontend/**", ".next/**", "next-env.d.ts"]),
  { files: ["**/*.{js,mjs,ts,tsx}"], extends: [js.configs.recommended] },
  tseslint.configs.recommended,
  { files: ["src/**/*.{ts,tsx}"], extends: [next.configs["core-web-vitals"]] },
  {
    files: ["tests/api/*.mjs"],
    languageOptions: { globals: { fetch: "readonly", process: "readonly", AbortSignal: "readonly" } },
  },
]);
