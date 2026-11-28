import { describe, expect, it } from "vitest";
import { tagHue as webTagHue } from "../../../web/src/lib/tagColor";
import { tagHue } from "./tagColor";

describe("tagHue", () => {
  it("matches the dashboard for every tag, so a tag has one colour everywhere", () => {
    for (const name of ["design", "go", "to-read", "ux-research", "reading", "a", "ünïcode", "x".repeat(64)]) {
      expect(tagHue(name)).toBe(webTagHue(name));
    }
  });
});
