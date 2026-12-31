import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist", "node_modules", "supabase"] },
  {
    files: ["functions/src/**/*.js", "functions/test/**/*.mjs", "scripts/**/*.mjs"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: Object.fromEntries([
        "AbortSignal", "Blob", "Buffer", "CompressionStream", "DecompressionStream", "FormData", "Response",
        "TextDecoder", "TextEncoder", "URL", "URLSearchParams", "atob", "btoa", "console",
        "crypto", "fetch", "process", "setTimeout"
      ].map((name) => [name, "readonly"]))
    },
    rules: { "no-unused-vars": ["error", { ignoreRestSiblings: true }] }
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended
    ],
    plugins: {
      "react-refresh": reactRefresh
    },
    rules: {
      // Warnings only, until the existing code is rewritten
      "react-hooks/set-state-in-effect": "warn",
      "react-refresh/only-export-components": "warn"
    }
  }
);
