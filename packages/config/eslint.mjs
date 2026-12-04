import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores([
    "**/.next/**",
    "**/.turbo/**",
    "**/next-env.d.ts",
    "**/dist/**",
    "**/coverage/**",
    "playwright-report/**",
    "test-results/**",
  ]),
  {
    files: ["**/*.{js,mjs,cjs,ts,tsx}"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommended],
  },
  {
    files: ["apps/web/**/*.{js,ts,tsx}", "packages/ui/**/*.{js,ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.flat.recommended.rules,
  },
  {
    files: ["apps/web/**/*.{js,ts,tsx}"],
    settings: { next: { rootDir: "apps/web/" } },
    plugins: { "@next/next": next },
    rules: {
      ...next.configs.recommended.rules,
      ...next.configs["core-web-vitals"].rules,
    },
  },
  {
    // Authenticated and revocable API-proxied media in admin CMS & public site must use
    // native <img> rather than /_next/image optimizer proxy (see docs/SECURITY.md & ADR 004).
    files: [
      "apps/web/features/admin/**/*.{ts,tsx}",
      "apps/web/features/public/**/*.{ts,tsx}",
      "apps/web/app/(public)/**/*.{ts,tsx}",
    ],
    rules: {
      "@next/next/no-img-element": "off",
    },
  },
);
