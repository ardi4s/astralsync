import { describe, expect, it } from "vitest";
import { MAX_TAGS, MAX_TAG_LENGTH, addTag, normalizeTag, tagSuggestions, withDraft } from "./tags";

describe("normalizeTag", () => {
  it("trims, lowercases and joins words with a hyphen", () => {
    expect(normalizeTag("  UX Research ")).toBe("ux-research");
    expect(normalizeTag("Design")).toBe("design");
    expect(normalizeTag("   ")).toBe("");
  });

  it("stops at the server's length limit", () => {
    expect(normalizeTag("a".repeat(100))).toHaveLength(MAX_TAG_LENGTH);
  });
});

describe("addTag", () => {
  it("adds a new tag at the end", () => {
    expect(addTag(["design"], "Tools")).toEqual({ tags: ["design", "tools"] });
  });

  it("reports a duplicate instead of adding it", () => {
    expect(addTag(["design"], " DESIGN ")).toEqual({ tags: ["design"], duplicate: "design" });
  });

  it("ignores blank input and stops at the limit", () => {
    expect(addTag(["a"], "  ")).toEqual({ tags: ["a"] });
    const full = Array.from({ length: MAX_TAGS }, (_, i) => `t${i}`);
    expect(addTag(full, "one-more").tags).toHaveLength(MAX_TAGS);
  });
});

describe("withDraft", () => {
  it("includes what is still typed, once", () => {
    expect(withDraft(["design"], "reading")).toEqual(["design", "reading"]);
    expect(withDraft(["design"], "design")).toEqual(["design"]);
    expect(withDraft(["design"], "")).toEqual(["design"]);
  });
});

describe("tagSuggestions", () => {
  it("keeps the server's order and leaves out chosen tags", () => {
    const all = [{ name: "design" }, { name: "tools" }, { name: "reading" }];
    expect(tagSuggestions(all, ["tools"])).toEqual(["design", "reading"]);
    expect(tagSuggestions(all, [], 2)).toEqual(["design", "tools"]);
    // No limit by default: every tag of the vault is offered.
    const many = Array.from({ length: 60 }, (_, i) => ({ name: `t${i}` }));
    expect(tagSuggestions(many, [])).toHaveLength(60);
  });
});
