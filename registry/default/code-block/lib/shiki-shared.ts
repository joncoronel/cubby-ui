import type { JSX } from "react";
import type { ShikiTransformer } from "shiki/core";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { Fragment } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { bundledLanguages, type BundledLanguage } from "shiki/langs";
import { createHighlightLinesTransformer } from "./transformers/highlight-lines";
import { createDiffTransformer } from "./transformers/diff";
import { createFocusTransformer } from "./transformers/focus";

// Global highlighter promise (per Shiki Next.js docs pattern)
// Define without await as a global variable to reference from components
// https://shiki.style/packages/next
const highlighter = createHighlighterCore({
  themes: [
    import("shiki/themes/github-light.mjs"),
    import("shiki/themes/github-dark.mjs"),
  ],
  langs: [], // Load languages on-demand for optimal performance
  engine: createJavaScriptRegexEngine(), // Smaller bundle, faster startup than WASM
});

// Shiki's built-in no-op grammars. These have no entry in `bundledLanguages`
// (there is no module for them); `codeToHast` handles them directly.
// Used for fenced blocks with no language (file trees, plain output) so they
// still render in a real <pre> rather than collapsing into inline code.
const PLAINTEXT_LANGS = new Set(["text", "txt", "plaintext", "plain", "ansi"]);

const BASE_TRANSFORMERS: ShikiTransformer[] = [
  {
    name: "remove-background",
    pre(node) {
      delete node.properties.style;
    },
    code(node) {
      delete node.properties.style;
    },
  },
  {
    name: "fix-empty-lines",
    line(node) {
      // Ensure empty lines have a space to maintain height
      // Shiki creates empty .line spans for blank lines which collapse
      if (!node.children || node.children.length === 0) {
        node.children = [{ type: "text", value: " " }];
      }
    },
  },
];

export interface HighlightOptions {
  highlightLines?: number[] | string;
  showDiff?: boolean;
  focusLines?: number[] | string;
}

function isBundledLanguage(lang: string): lang is BundledLanguage {
  return Object.hasOwn(bundledLanguages, lang);
}

async function highlightWithLang(
  code: string,
  requestedLang: string,
  options?: HighlightOptions,
) {
  // Await the global highlighter promise (per Shiki Next.js docs)
  const instance = await highlighter;

  // Unknown languages render as plain text rather than failing.
  let lang = PLAINTEXT_LANGS.has(requestedLang) ? requestedLang : "text";

  if (isBundledLanguage(requestedLang)) {
    lang = requestedLang;
    // `bundledLanguages` maps each name and alias to a lazy `import()` that
    // every bundler can split into its own chunk (a template-string import of
    // `shiki/langs/${lang}.mjs` only resolves under webpack/Turbopack).
    // `getLoadedLanguages()` lists aliases too, so "sh" after "bash" is a no-op.
    if (!instance.getLoadedLanguages().includes(lang)) {
      const langModule = await bundledLanguages[requestedLang]();
      await instance.loadLanguage(langModule.default);
    }
  }

  // Build transformers array based on options
  const transformers: ShikiTransformer[] = [...BASE_TRANSFORMERS];

  if (options?.highlightLines) {
    transformers.push(createHighlightLinesTransformer(options.highlightLines));
  }

  if (options?.showDiff) {
    transformers.push(createDiffTransformer());
  }

  if (options?.focusLines) {
    transformers.push(createFocusTransformer(options.focusLines));
  }

  const out = instance.codeToHast(code, {
    lang,
    themes: {
      light: "github-light",
      dark: "github-dark",
    },
    defaultColor: "light-dark()",
    transformers,
  });

  return toJsxRuntime(out, { Fragment, jsx, jsxs }) as JSX.Element;
}

export async function highlight(
  code: string,
  lang: BundledLanguage,
  options?: HighlightOptions,
) {
  try {
    return await highlightWithLang(code, lang, options);
  } catch {
    // Grammar failed to load or highlight: render the raw code.
    return jsx("pre", { children: code }) as JSX.Element;
  }
}
