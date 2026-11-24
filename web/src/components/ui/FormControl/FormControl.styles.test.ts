import { describe, expect, it } from "vitest";
import { formControl } from "./FormControl.styles";

const classes = (value: string) => value.split(/\s+/);

describe("form control styles", () => {
  it("is 13px on the web, 16px on touch and 14px in a large-controls panel", () => {
    const list = classes(formControl());
    expect(list).toEqual(
      expect.arrayContaining([
        "web:text-[13px]",
        "coarse:text-[16px]",
        "web:in-data-large-controls:text-[14px]",
        "web:in-data-large-controls:h-(--control-height-lg)",
      ]),
    );
  });
});
