import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Every selector that blurs what is behind it must also appear in the file's
 * `prefers-reduced-transparency` block (in any `pwa/` stylesheet except glass.css, whose utilities are checked one by one below), where it drops to a solid surface or
 * loses the blur. Steering requires a fallback for every glass rule.
 */
const dir = join(dirname(fileURLToPath(import.meta.url)), "pwa");

function normalise(selector: string): string {
  return selector.replace(/\s+/g, " ").trim();
}

/** Selectors of every rule whose body sets a `backdrop-filter` from a token. */
function blurSelectors(css: string): string[] {
  const out: string[] = [];
  const rule = /([^{}]+)\{([^{}]*)\}/g;
  for (const match of css.matchAll(rule)) {
    if (!/(?<!-webkit-)backdrop-filter:\s*var\(/.test(match[2])) continue;
    const head = match[1].replace(/\/\*[\s\S]*?\*\//g, "");
    for (const selector of head.split(",")) {
      const cleaned = normalise(selector);
      if (cleaned && !cleaned.startsWith("@") && !cleaned.includes("as-glass-lite")) out.push(cleaned);
    }
  }
  return out;
}

const sources = readdirSync(dir)
  .filter((name) => name.endsWith(".css") && name !== "glass.css")
  .map((name) => [name, readFileSync(join(dir, name), "utf8")] as const);

/** Text from the first `prefers-reduced-transparency` query to the end, per file. */
const fallback = normalise(
  sources
    .map(([, css]) => {
      const start = css.indexOf("prefers-reduced-transparency");
      return start === -1 ? "" : css.slice(start);
    })
    .join("\n"),
);

/** `@utility name { … }` blocks with their full nested body. */
function utilityBlocks(css: string): [string, string][] {
  const out: [string, string][] = [];
  for (const match of css.matchAll(/@utility\s+([a-z0-9-]+)\s*\{/g)) {
    let depth = 1;
    let index = (match.index ?? 0) + match[0].length;
    const start = index;
    while (depth > 0 && index < css.length) {
      if (css[index] === "{") depth += 1;
      else if (css[index] === "}") depth -= 1;
      index += 1;
    }
    out.push([match[1], css.slice(start, index - 1)]);
  }
  return out;
}

describe("pwa glass utilities", () => {
  const utilities = utilityBlocks(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), "pwa", "glass.css"), "utf8"),
  );

  it("defines the glass materials", () => {
    expect(utilities.map(([name]) => name)).toEqual(
      expect.arrayContaining(["glass-card", "glass-thick", "glass-thin", "glass-chrome"]),
    );
  });

  for (const [name, body] of utilities) {
    it(`${name}: blurs, and falls back to a solid surface`, () => {
      expect(body).toMatch(/(?<!-webkit-)backdrop-filter:\s*var\(/);
      expect(body).toContain("-webkit-backdrop-filter");
      expect(body).toContain(
        "@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))",
      );
      const noSupport = body.slice(body.indexOf("@supports not"));
      expect(noSupport).toContain("background: var(--color-surface)");
      expect(body).toContain("prefers-reduced-transparency: reduce");
      const reduced = body.slice(body.indexOf("prefers-reduced-transparency: reduce"));
      expect(reduced).toContain("background: var(--color-surface)");
      expect(reduced).toMatch(/(?<!-webkit-)backdrop-filter:\s*none/);
    });
  }
});

describe("glass fallbacks", () => {
  it("reads the pwa stylesheets", () => {
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.every(([, css]) => css.length > 0)).toBe(true);
  });

  for (const [file, css] of sources) {
    const selectors = blurSelectors(css);
    if (selectors.length === 0) continue;

    it(`${file}: every blurred selector has a prefers-reduced-transparency fallback`, () => {
      expect(selectors.filter((selector) => !fallback.includes(selector))).toEqual([]);
    });
  }
});

describe("liquid glass refraction (pwa/refraction.css)", () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "pwa", "refraction.css"), "utf8");

  it("only bends the backdrop where the engine, the user and the root class allow it", () => {
    expect(css).toContain("@supports (backdrop-filter: url(#as-lens-probe))");
    expect(css).toContain("prefers-reduced-transparency: no-preference");
    expect(css).toContain("html.as-refract:not(.as-glass-lite) [data-refract]");
  });

  it("targets data attributes, never styling classes", () => {
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/\.as-(tabbar|navbar|select-toolbar)/);
  });
});
