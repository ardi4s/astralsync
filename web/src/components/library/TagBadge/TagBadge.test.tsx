// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { tagHue } from "../../../lib/tagColor";
import { TagBadge } from "./TagBadge";

afterEach(cleanup);

describe("TagBadge", () => {
  it("colours a tag by its name, with the paired ink", () => {
    const { container } = render(<TagBadge name="design" />);
    const badge = container.firstElementChild as HTMLElement;
    const hue = tagHue("design");
    expect(badge.textContent).toBe("design");
    expect(badge.dataset.tagHue).toBe(hue);
    expect(badge.className).toContain(`bg-tag-${hue}`);
    expect(badge.className).toContain(`text-on-tag-${hue}`);
  });

  it("gives two different tags their own colours when their hues differ", () => {
    const names = ["design", "tools", "reading", "go", "react", "docs", "web"];
    const hues = new Set(names.map(tagHue));
    expect(hues.size).toBeGreaterThan(2);
  });
});
