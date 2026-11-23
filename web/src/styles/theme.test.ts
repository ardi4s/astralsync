import { describe, expect, it } from "vitest";

/**
 * Compiles the real entry stylesheet with Tailwind and checks that the token
 * theme produces the utilities the components rely on, and nothing from the
 * default Tailwind palette or rem scale.
 */
type Compiler = { build(candidates: string[]): string };

async function compileEntry(): Promise<(candidates: string[]) => string> {
  // Variable specifiers: the app tsconfig has no Node types.
  const fsModule = "node:fs";
  const nodeModule = "@tailwindcss/node";
  const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
    readFileSync: (path: URL, encoding: string) => string;
  };
  const { compile } = (await import(/* @vite-ignore */ nodeModule)) as {
    compile: (css: string, options: { base: string; onDependency: (path: string) => void }) => Promise<Compiler>;
  };
  const entry = new URL("./global.css", import.meta.url);
  const css = readFileSync(entry, "utf8");
  const compiler = await compile(css, { base: new URL(".", entry).pathname, onDependency: () => {} });
  return (candidates) => compiler.build(candidates);
}

function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return "";
  return css.slice(start, css.indexOf("}", start) + 1);
}

describe("Tailwind theme from tokens", async () => {
  const build = await compileEntry();
  const css = build([
    "bg-surface",
    "text-text-muted",
    "border-border",
    "p-4",
    "gap-2",
    "rounded-md",
    "text-label-13",
    "font-medium",
    "shadow-glass",
    "bg-transparent",
    "web:font-medium",
    "pwa:glass-card",
    "pwa:pt-safe",
    "dark:bg-bg",
    "no-scrollbar",
    "bg-zinc-900",
    "text-white",
    "p-[3px]",
  ]);

  it("maps semantic colors to token variables", () => {
    expect(rule(css, ".bg-surface")).toContain("background-color: var(--color-surface)");
    expect(rule(css, ".text-text-muted")).toContain("color: var(--color-text-muted)");
    expect(rule(css, ".bg-transparent")).toContain("transparent");
  });

  it("has no default palette colors", () => {
    expect(css).not.toContain(".bg-zinc-900");
    expect(css).not.toContain(".text-white");
  });

  it("uses the 4px space step and token radii", () => {
    expect(rule(css, ".p-4")).toContain("calc(var(--space-1) * 4)");
    expect(rule(css, ".gap-2")).toContain("calc(var(--space-1) * 2)");
    expect(rule(css, ".rounded-md")).toContain("var(--radius-md)");
  });

  it("maps Geist type roles and weights", () => {
    const label = rule(css, ".text-label-13");
    expect(label).toContain("var(--type-label-13-font-size)");
    expect(label).toContain("var(--type-label-13-line-height)");
    expect(rule(css, ".font-medium")).toContain("var(--font-weight-medium)");
  });

  it("scopes web: and pwa: to the 960px split", () => {
    const web = css.indexOf("@media (min-width: 961px)");
    const pwa = css.indexOf("@media (max-width: 960px)");
    expect(web).toBeGreaterThan(-1);
    expect(pwa).toBeGreaterThan(-1);
    expect(css.indexOf(".web\\:font-medium", web)).toBeGreaterThan(web);
    expect(css.indexOf(".pwa\\:glass-card", pwa)).toBeGreaterThan(pwa);
    expect(css).toContain("padding-top: env(safe-area-inset-top)");
  });

  it("follows data-theme and the system setting for dark:", () => {
    const start = css.indexOf(".dark\\:bg-bg");
    expect(start).toBeGreaterThan(-1);
    const block = css.slice(start, start + 400);
    expect(block).toContain('[data-theme="dark"]');
    expect(css).toContain("prefers-color-scheme: dark");
  });

  it("hides scrollbars with no-scrollbar", () => {
    expect(rule(css, ".no-scrollbar")).toContain("scrollbar-width: none");
    expect(css).toContain("::-webkit-scrollbar");
  });

  it("only self-references theme variables that the token package defines", async () => {
    const fsModule = "node:fs";
    const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ fsModule)) as {
      readFileSync: (path: URL, encoding: string) => string;
      readdirSync: (path: URL) => string[];
    };
    const dir = new URL("../../../packages/design-tokens/src/", import.meta.url);
    const defined = new Set<string>();
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(".css")) continue;
      for (const match of readFileSync(new URL(name, dir), "utf8").matchAll(/(--[a-z0-9-]+)\s*:/g)) {
        defined.add(match[1]);
      }
    }
    const selfRefs = [...css.matchAll(/(--[a-z0-9-]+): var\(\1\);/g)].map((match) => match[1]);
    expect(selfRefs.length).toBeGreaterThan(0);
    expect(selfRefs.filter((name) => !defined.has(name))).toEqual([]);
  });
});
