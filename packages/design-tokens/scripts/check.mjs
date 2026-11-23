#!/usr/bin/env bun
/**
 * Token and visual-literal audit.
 *
 * - tokens.json is structurally complete and light/dark keys stay in parity.
 * - Component aliases resolve to real token groups.
 * - CSS custom properties referenced by the token package are generated.
 * - Hand-written CSS and app/extension source do not introduce raw colors.
 *
 * Browser action badge colors are not CSS and are explicitly marked
 * `token-exception` where they are defined.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const repo = dirname(dirname(root));
const tokens = JSON.parse(readFileSync(join(root, "tokens.json"), "utf8"));
const failures = [];

function fail(message) {
  failures.push(message);
}

function walk(dir, extensions, output = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".output") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, extensions, output);
    else if (extensions.includes(entry.name.slice(entry.name.lastIndexOf(".")))) output.push(path);
  }
  return output;
}

for (const key of ["themes", "typography", "spacing", "rounded", "components", "shadows", "motion", "layout"]) {
  if (!tokens[key] || typeof tokens[key] !== "object") fail(`tokens.json is missing ${key}`);
}

const light = tokens.themes?.light ?? {};
const dark = tokens.themes?.dark ?? {};
const lightKeys = Object.keys(light.colors ?? {}).sort();
const darkKeys = Object.keys(dark.colors ?? {}).sort();
if (lightKeys.join() !== darkKeys.join()) fail("light and dark color keys differ");
if (Object.keys(light.p3 ?? {}).sort().join() !== Object.keys(dark.p3 ?? {}).sort().join()) {
  fail("light and dark p3 keys differ");
}

const colorValues = new Set(
  [...Object.values(light.colors ?? {}), ...Object.values(dark.colors ?? {})]
    .filter((value) => typeof value === "string")
    .map((value) => value.toLowerCase()),
);

function resolveReference(value) {
  const match = /^\{([a-z-]+)\.([a-z0-9-]+)\}$/.exec(value);
  if (!match) return true;
  const [, group, key] = match;
  if (group === "colors") return key in (tokens.themes?.light?.colors ?? {});
  if (group === "typography") return key in (tokens.typography ?? {});
  if (group === "rounded") return key in (tokens.rounded ?? {});
  if (group === "spacing") return key in (tokens.spacing ?? {});
  if (group === "shadows") return key in (tokens.shadows ?? {});
  return false;
}

function checkComponent(valuePath, value) {
  if (typeof value === "string") {
    if (value.startsWith("{") && !resolveReference(value)) {
      fail(`unresolved reference ${value} at components.${valuePath}`);
    }
    if (/^#[0-9a-f]{3,8}$/i.test(value) && !colorValues.has(value.toLowerCase())) {
      fail(`component color ${value} is not a token at components.${valuePath}`);
    }
    return;
  }
  if (Array.isArray(value)) return value.forEach((item, index) => checkComponent(`${valuePath}.${index}`, item));
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) checkComponent(`${valuePath}.${key}`, child);
  }
}

for (const [name, component] of Object.entries(tokens.components ?? {})) {
  checkComponent(name, component);
}

const generatedCss = readFileSync(join(root, "src/raw.css"), "utf8");
const generatedVars = new Set([...generatedCss.matchAll(/--([a-z0-9-]+)\s*:/gi)].map((match) => match[1]));
for (const key of lightKeys) {
  for (const name of [`geist-light-${key}`, `geist-dark-${key}`, `geist-${key}`]) {
    if (!generatedVars.has(name)) fail(`raw.css is missing --${name}`);
  }
}

const tokenCss = walk(join(root, "src"), [".css"]).filter(
  (path) => !path.endsWith("raw.css") && !path.endsWith("p3.css") && !path.endsWith("typography.css"),
);
const packageCss = walk(join(root, "src"), [".css"]);
const definedVars = new Set(generatedVars);
for (const path of packageCss) {
  const text = readFileSync(path, "utf8");
  for (const match of text.matchAll(/--([a-z0-9-]+)\s*:/gi)) definedVars.add(match[1]);
}
for (const path of packageCss) {
  const text = readFileSync(path, "utf8");
  const label = relative(repo, path);
  for (const match of text.matchAll(/var\(--([a-z0-9-]+)/gi)) {
    if (!definedVars.has(match[1])) fail(`${label} references undefined --${match[1]}`);
  }
}

const sourceFiles = [
  ...walk(join(repo, "web/src"), [".ts", ".tsx", ".css"]),
  ...walk(join(repo, "extension/entrypoints"), [".ts", ".tsx", ".css"]),
  ...walk(join(repo, "extension/src"), [".ts", ".tsx", ".css"]),
];
for (const path of sourceFiles) {
  const text = readFileSync(path, "utf8");
  const label = relative(repo, path);
  for (const match of text.matchAll(/#[0-9a-f]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/gi)) {
    const lineStart = text.lastIndexOf("\n", match.index) + 1;
    const lineEnd = text.indexOf("\n", match.index);
    const line = text.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
    if (line.includes("token-exception")) continue;
    const lineNumber = text.slice(0, match.index).split("\n").length;
    fail(`${label}:${lineNumber} raw color ${match[0]}`);
  }
}

/*
 * Tailwind class strings in the web app. The token theme disables the default
 * palette, so these would silently produce nothing; arbitrary color values would
 * bypass the tokens altogether. Both are refused.
 */
const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black";
const COLOR_UTILITIES =
  "bg|text|border(?:-[xytrbl])?|ring|ring-offset|outline|fill|stroke|from|via|to|decoration|shadow|accent|caret|divide|placeholder|inset-shadow";
const paletteClass = new RegExp(
  `(?<![\\w-])(?:[a-z-]+:)*(?:${COLOR_UTILITIES})-(?:${PALETTE})(?:-\\d{2,3})?(?:/\\d+)?(?![\\w-])`,
  "g",
);
const arbitraryColor = new RegExp(
  `(?<![\\w-])(?:[a-z-]+:)*(?:${COLOR_UTILITIES})-\\[(?:#|rgb|hsl|oklch|oklab|lab|lch|color(?:-mix)?\\(|var\\(--geist-)[^\\]]*\\]`,
  "g",
);
const webClassFiles = walk(join(repo, "web/src"), [".ts", ".tsx"]).filter((path) => !/\.test\.tsx?$/.test(path));
for (const path of webClassFiles) {
  const text = readFileSync(path, "utf8");
  const label = relative(repo, path);
  for (const [pattern, kind] of [
    [paletteClass, "default Tailwind palette class"],
    [arbitraryColor, "arbitrary color class"],
  ]) {
    for (const match of text.matchAll(pattern)) {
      const lineNumber = text.slice(0, match.index).split("\n").length;
      fail(`${label}:${lineNumber} ${kind} ${match[0]}`);
    }
  }
}

if (failures.length > 0) {
  console.error(`Token audit failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(
  `Token audit passed: ${lightKeys.length} color keys, ${Object.keys(tokens.components ?? {}).length} components, ` +
    `${tokenCss.length} CSS files, ${sourceFiles.length} source files.`,
);
