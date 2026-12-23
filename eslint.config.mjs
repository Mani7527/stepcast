import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const TEXT = "[value=/[A-Za-z]{2}/]:not([value=/^\\s*StepCast\\s*$/])";
const CHILD = ":matches(JSXElement, JSXFragment) > JSXExpressionContainer";
const untranslated = (selector) => ({ selector, message: "Put this text in lib/i18n/en.ts, so that it can be translated." });
const RETURNED = "CallExpression[callee.name=/Effect$/] > ArrowFunctionExpression >";
/** scrollTo() returns a promise in new browsers, which TypeScript doesn't know yet. React takes it for a function that cleans up. */
const returned = (selector) => ({ selector: `${RETURNED} ${selector}`, message: "An Effect must not return what a browser's function returns. Use braces." });

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        returned("ChainExpression.body"),
        returned("CallExpression.body[callee.type='MemberExpression']"),
        // Words people see or hear belong in the dictionaries.
        untranslated(`JSXText${TEXT}`),
        untranslated(`${CHILD} > Literal${TEXT}`),
        untranslated(`${CHILD} > :matches(ConditionalExpression, LogicalExpression) > Literal${TEXT}`),
        untranslated(`JSXAttribute[name.name=/^(alt|title|placeholder|label|aria-(label|description|roledescription|valuetext))$/] Literal${TEXT}`),
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
