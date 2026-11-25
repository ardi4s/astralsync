import { describe, expect, it } from "vitest";
import { emptyPanel, errorAlert, loadingRow } from "./StateViews.styles";

const classes = (value: string) => value.split(/\s+/);

describe("state view styles", () => {
  it("makes the empty panel a bordered card on the web only", () => {
    const panel = classes(emptyPanel());
    expect(panel).toEqual(expect.arrayContaining(["web:bg-surface", "web:border", "web:rounded-md"]));
    expect(panel.some((name) => name.includes("glass"))).toBe(false);
  });

  it("colors the error alert from danger tokens", () => {
    expect(classes(errorAlert())).toEqual(expect.arrayContaining(["border-danger", "bg-danger-bg", "text-danger-text"]));
  });

  it("leaves the shimmer background to the legacy class", () => {
    expect(classes(loadingRow()).some((c) => c.startsWith("bg-"))).toBe(false);
  });
});
