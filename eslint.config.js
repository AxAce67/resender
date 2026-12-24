import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist", "node_modules", "supabase"] },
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
