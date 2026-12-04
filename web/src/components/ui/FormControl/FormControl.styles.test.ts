import { describe, expect, it } from "vitest";
import { formControl } from "./FormControl.styles";

const classes = (value: string) => value.split(/\s+/);

describe("form control styles", () => {
  it("takes its size from the ui type role and the control height tokens, 16px on touch", () => {
    const list = classes(formControl());
    expect(list).toEqual(
      expect.arrayContaining([
        "text-ui",
        "h-(--control-height-md)",
        "coarse:text-[16px]",
        "web:coarse:text-ui",
        "web:in-data-large-controls:h-(--control-height-lg)",
      ]),
    );
    expect(list.filter((c) => /^(web:)?(in-data-large-controls:)?text-\[\d+px\]$/.test(c))).toEqual([]);
  });

  it("is a see-through fill inside a glass sheet, not an opaque slab", () => {
    const list = classes(formControl());
    expect(list).toContain("pwa:in-data-glass-panel:bg-ios-fill-tertiary");
    expect(list).toContain("pwa:in-data-glass-panel:border-glass-edge");
  });
});
