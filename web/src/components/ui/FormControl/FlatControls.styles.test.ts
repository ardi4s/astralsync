import { describe, expect, it } from "vitest";
import { button } from "../Button/Button.styles";
import { formControl } from "./FormControl.styles";

describe("[data-flat-controls]", () => {
  it("gives fields and buttons the Geist control radius token on the phone, instead of the capsule", () => {
    expect(formControl()).toContain("pwa:in-data-flat-controls:rounded-sm");
    expect(button()).toContain("pwa:in-data-flat-controls:rounded-sm");
  });
});
