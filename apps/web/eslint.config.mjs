import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";
import tseslint from "@typescript-eslint/eslint-plugin";
import tsparser from "@typescript-eslint/parser";
import confusingBrowserGlobals from "confusing-browser-globals";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals"),
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      "@typescript-eslint": tseslint,
    },
    rules: {
      // Allow the rule to be disabled in comments
      "@typescript-eslint/no-explicit-any": "off",
      // The DOM lib types globals such as `open`, `name`, `close` and
      // `status`, so a local that went missing still typechecks and fails only
      // at runtime. Browser globals are named through `window`.
      "no-restricted-globals": ["error", ...confusingBrowserGlobals],
    },
  },
  {
    // An id list in `.in()` can outgrow the request line and fail with 414.
    // Every caller-sized id list goes through queryInChunks
    // (src/lib/supabase/in-filter.ts), whose callbacks receive `chunk`.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.{ts,tsx}", "src/__tests__/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name='in'][arguments.0.value=/^(id|.+_id)$/][arguments.1.type!='ArrayExpression'][arguments.1.name!='chunk']",
          message:
            "An id list in .in() can exceed the request line (414). Use queryInChunks from '@/lib/supabase/in-filter'.",
        },
        {
          // An easing restated as numbers drifts from the house curve, and a
          // string spelling belongs to one library only.
          selector:
            "Property[key.name=/^(ease|easingPoints)$/] > ArrayExpression, Property[key.name=/^(ease|easingPoints)$/] > TSAsExpression > ArrayExpression, VariableDeclarator[id.name=/EASE/] > ArrayExpression, VariableDeclarator[id.name=/EASE/] > TSAsExpression > ArrayExpression, VariableDeclarator[id.name=/EASE/] > Literal",
          message:
            "Name the curve from `easings` in '@sync/design-tokens/animations' (anime.js: animeEase(easings.x) from '@/lib/anime-ease').",
        },
      ],
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "**/dist/**",
      "build/**",
      ".wrangler/**",
      ".open-next/**",
      "public/ocr/**",
    ],
  },
];

export default eslintConfig;
