import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import pluginSecurity from "eslint-plugin-security";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  pluginSecurity.configs.recommended,
  {
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "react/no-danger": "warn",
      // Dynamic property lookups on typed Records/Maps are ubiquitous in TS; keep off to avoid noisy false positives.
      "security/detect-object-injection": "off",
    },
  },
  {
    files: ["scripts/**/*.{js,mjs,ts}"],
    rules: {
      // Test fixtures in scripts/ verify rejection of javascript: URLs and read local workspace files.
      "no-script-url": "off",
      "security/detect-non-literal-fs-filename": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Local integrity snapshots of the tree are not source under review.
    "temp/**",
  ]),
]);

export default eslintConfig;
