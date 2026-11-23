import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Every selector that blurs what is behind it must also appear in the file's
 * `prefers-reduced-transparency` block (in any ios stylesheet), where it drops to a solid surface or
 * loses the blur. Steering requires a fallback for every glass rule.
 */
const dir = join(dirname(fileURLToPath(import.meta.url)), "ios");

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
  .filter((name) => name.endsWith(".css"))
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

describe("glass fallbacks", () => {
  it("reads the iOS stylesheets", () => {
    expect(sources.length).toBeGreaterThan(5);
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
