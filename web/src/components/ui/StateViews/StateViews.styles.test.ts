import { describe, expect, it } from "vitest";
import { emptyPanel, errorAlert, loadingRow } from "./StateViews.styles";

const classes = (value: string) => value.split(/\s+/);

describe("state view styles", () => {
  it("makes the empty panel a card on the PWA only", () => {
    const panel = classes(emptyPanel());
    expect(panel).toEqual(expect.arrayContaining(["bg-surface", "pwa:glass-card", "pwa:border-glass-edge"]));
    expect(panel).not.toContain("glass-card");
  });

  it("colors the error alert from danger tokens", () => {
    expect(classes(errorAlert())).toEqual(expect.arrayContaining(["border-danger", "bg-danger-bg", "text-danger-text"]));
  });

  it("leaves the shimmer background to the legacy class", () => {
    expect(classes(loadingRow()).some((c) => c.startsWith("bg-"))).toBe(false);
  });
});
