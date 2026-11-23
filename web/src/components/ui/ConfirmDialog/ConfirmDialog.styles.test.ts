import { describe, expect, it } from "vitest";
import { confirmBody } from "./ConfirmDialog.styles";

describe("confirm dialog styles", () => {
  it("reads as secondary text", () => {
    expect(confirmBody()).toBe("text-text-secondary");
  });
});
