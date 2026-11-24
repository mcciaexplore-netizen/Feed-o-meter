import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // Components must use src/lib/api, never fetch() directly.
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "Use the typed functions in src/lib/api instead of fetch()." },
      ],
    },
  },
  {
    // The API layer and the mock are the only places allowed to call fetch.
    files: ["src/lib/api/**", "src/lib/realtime/**", "src/mock/**", "scripts/**", "e2e/**"],
    rules: { "no-restricted-globals": "off" },
  },
  globalIgnores([".next/**", ".next-preview/**", "out/**", "build/**", "next-env.d.ts", ".mock-data/**", "docs/**"]),
]);

export default eslintConfig;
