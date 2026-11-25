import tokensJson from "../../../packages/design-tokens/tokens.json";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { formControl } from "../components/ui/FormControl/FormControl.styles";

/**
 * Phone shape system (≤960px): controls are capsules, large shapes use the radius
 * scale, and `corner-squircle` never lands on a capsule (it turns a 999px radius
 * into a rounded square).
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

describe("radius scale", () => {
  const rounded = (tokensJson as { rounded: Record<string, string> }).rounded;
  const css = readFileSync(join(here, "../../../packages/design-tokens/src/spacing.css"), "utf8");

  for (const [token, variable] of [
    ["phone-cover", "--radius-cover"],
    ["phone-hero", "--radius-hero"],
    ["phone-sheet", "--radius-sheet"],
  ] as const) {
    it(`${variable} in spacing.css matches ${token} in tokens.json`, () => {
      const match = new RegExp(`${variable}:\\s*([^;]+);`).exec(css);
      expect(match?.[1].trim()).toBe(rounded[token]);
    });
  }

  it("keeps the order of the scale: cover < hero < sheet", () => {
    const px = (key: string) => Number.parseInt(rounded[key], 10);
    expect(px("phone-cover")).toBeLessThan(px("phone-hero"));
    expect(px("phone-hero")).toBeLessThan(px("phone-sheet"));
  });
});

describe("capsules", () => {
  it("text fields are capsules on the phone", () => {
    expect(formControl().split(/\s+/)).toContain("pwa:rounded-full");
  });

  it("never carry corner-squircle in the same class string", () => {
    const offenders: string[] = [];
    const literal = /(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
    for (const file of walk(src).filter((path) => /\.(styles\.ts|tsx)$/.test(path) && !path.includes(".test."))) {
      for (const match of readFileSync(file, "utf8").matchAll(literal)) {
        const value = match[2];
        if (value.includes("corner-squircle") && /(^|[\s:])rounded-full(\s|$)/.test(value)) {
          offenders.push(`${file.replace(src, "src")}: ${value.slice(0, 80)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("defines corner-squircle behind @supports, and no capsule rule uses it", () => {
    const css = readFileSync(join(here, "pwa/shape.css"), "utf8");
    expect(css).toContain("@utility corner-squircle");
    expect(css).toMatch(/@supports \(corner-shape: squircle\)\s*\{\s*corner-shape: squircle;/);
  });
});

type Compiler = { build(candidates: string[]): string };

describe("large shapes", () => {
  it("every file that rounds a shape with the cover, hero or sheet radius also uses corner-squircle", () => {
    // Same radius, different corner shape reads as two different sizes side by side
    // (Home covers against Library cards). A shape on the radius scale is a squircle.
    const offenders = walk(src)
      .filter((path) => /\.styles\.ts$/.test(path) && !path.includes(".test."))
      .filter((file) => {
        const text = readFileSync(file, "utf8");
        return /rounded-(cover|hero|sheet)/.test(text) && !text.includes("corner-squircle");
      })
      .map((file) => file.replace(src, "src"));
    expect(offenders).toEqual([]);
  });
});

describe("squircle in engines without corner-shape (WebKit)", () => {
  const css = readFileSync(join(here, "pwa", "shape.css"), "utf8");
  const fallback = (name: string) => {
    const start = css.indexOf(`@utility ${name} {`);
    const end = css.indexOf("\n}\n", start);
    return css.slice(start, end);
  };

  it("masks the shape and zeroes the circular radius, which would otherwise cut the squircle back", () => {
    for (const [name, token] of [
      ["corner-squircle", "--radius-cover"],
      ["corner-squircle-hero", "--radius-hero"],
    ] as const) {
      const body = fallback(name);
      expect(body).toContain("@supports not (corner-shape: squircle)");
      expect(body).toMatch(/border-radius:\s*0 !important/);
      expect(body).toContain("-webkit-mask-box-image: url(\"data:image/svg+xml");
      expect(body).toContain(`/ var(${token}) / 0 stretch`);
    }
  });

  it("keeps the native-only utility free of the mask", () => {
    const body = fallback("corner-squircle-native");
    expect(body).not.toContain("mask");
    expect(body).not.toContain("border-radius");
  });

  it("never puts the mask on a shape with an outer shadow, which a mask would clip", () => {
    const offenders: string[] = [];
    const literal = /(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
    for (const file of walk(src).filter((path) => /\.(styles\.ts|tsx)$/.test(path) && !path.includes(".test."))) {
      for (const match of readFileSync(file, "utf8").matchAll(literal)) {
        const value = match[2];
        const masked = /(^|[\s:])corner-squircle(-hero)?(\s|$)/.test(value);
        if (masked && /(^|[\s:])shadow-(float|float-deep|glass|glass-card|glass-sheet)(\s|$)/.test(value)) {
          offenders.push(`${file.replace(src, "src")}: ${value.slice(0, 80)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("shape utilities compile", async () => {
  const nodeModule = "@tailwindcss/node";
  const { compile } = (await import(/* @vite-ignore */ nodeModule)) as {
    compile: (css: string, options: { base: string; onDependency: (path: string) => void }) => Promise<Compiler>;
  };
  const entry = join(here, "global.css");
  const compiler = await compile(readFileSync(entry, "utf8"), { base: here, onDependency: () => {} });
  const css = compiler.build(["rounded-cover", "rounded-hero", "rounded-sheet", "pwa:corner-squircle", "pwa:rounded-full"]);

  it("maps the scale to the radius variables", () => {
    expect(css).toContain("border-radius: var(--radius-cover)");
    expect(css).toContain("border-radius: var(--radius-hero)");
    expect(css).toContain("border-radius: var(--radius-sheet)");
  });

  it("applies the squircle only at ≤960px and only where the engine supports it", () => {
    const media = css.indexOf("@media (max-width: 960px)", css.indexOf("@layer utilities"));
    const supports = css.indexOf("@supports (corner-shape: squircle)", media);
    const rule = css.indexOf(".pwa\\:corner-squircle", supports);
    expect(media).toBeGreaterThan(-1);
    expect(supports).toBeGreaterThan(media);
    expect(rule).toBeGreaterThan(supports);
    expect(css.slice(rule, rule + 80)).toContain("corner-shape: squircle");
  });
});
