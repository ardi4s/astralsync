import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "theme/density.css"), "utf8");
const phoneType = readFileSync(join(here, "theme/type.css"), "utf8");

const value = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1]?.trim();

describe("desktop density", () => {
  it("gives every control one height and one side padding", () => {
    const heights = ["sm", "md", "lg"].map((s) => value(`--control-height-${s}`));
    const paddings = ["sm", "md", "lg"].map((s) => value(`--control-padding-${s}`));
    expect(new Set(heights).size).toBe(1);
    expect(new Set(paddings).size).toBe(1);
    expect(value("--input-padding-x")).toBe(paddings[0]);
  });

  it("leaves four type sizes on the desktop", () => {
    const sizes = ["title", "heading", "ui", "ui-sm", "meta", "meta-lg"].map((r) => value(`--text-${r}`));
    expect(new Set(sizes).size).toBe(4);
  });

  it("only changes these values at ≥961px, so the phone keeps its own", () => {
    expect(css).toMatch(/@media \(min-width: 961px\)/);
    expect(css.split("@media")[0]).not.toMatch(/--control-height/);
    for (const role of ["title", "heading", "ui", "ui-sm", "meta", "meta-lg"]) {
      expect(phoneType).toContain(`--text-${role}:`);
    }
  });
});
