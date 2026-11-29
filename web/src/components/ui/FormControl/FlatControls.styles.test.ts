import { describe, expect, it } from "vitest";
import { button } from "../Button/Button.styles";
import { formControl } from "./FormControl.styles";

describe("[data-flat-controls]", () => {
  it("gives fields and buttons the Geist control radius token on the phone, instead of the capsule", () => {
    expect(formControl()).toContain("pwa:in-data-flat-controls:rounded-sm");
    expect(button()).toContain("pwa:in-data-flat-controls:rounded-sm");
  });
});

describe("[data-flat-controls] border colours", () => {
  it("restores the Geist border tokens on the phone instead of the iOS separator", async () => {
    const fsModule = "node:fs";
    const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const css = readFileSync(new URL("../../../styles/pwa/colors.css", import.meta.url), "utf8");
    const block = css.slice(css.indexOf("[data-flat-controls]"));
    expect(block).toContain("--color-border: var(--geist-gray-alpha-400);");
    expect(block).toContain("--color-border-subtle: var(--geist-gray-alpha-200);");
    expect(block).toContain("--color-border-strong: var(--geist-gray-alpha-600);");
  });
});
