import { describe, expect, it } from "vitest";
import { swipeContent, swipeLayer } from "./SwipeRow.styles";

const classes = (value: string) => value.split(/\s+/);

describe("swipe row styles", () => {
  it("a grouped row is transparent until a swipe opens it", () => {
    const grouped = classes(swipeContent({ grouped: true }));
    expect(grouped).toEqual(
      expect.arrayContaining(["bg-transparent", "group-data-[state=edit]/swipe:bg-bg-subtle", "group-data-[state=delete]/swipe:bg-bg-subtle"]),
    );
    expect(classes(swipeContent())).toContain("bg-bg");
  });

  it("the action layers default to neutral and danger, with green and red tones", () => {
    expect(classes(swipeLayer({ side: "edit" }))).toContain("bg-bg-subtle");
    expect(classes(swipeLayer({ side: "delete", tone: "danger" }))).toContain("bg-danger-bg");
    expect(classes(swipeLayer({ side: "edit", tone: "green" }))).toContain("bg-ios-green");
    expect(classes(swipeLayer({ side: "delete", tone: "red" }))).toContain("bg-ios-red");
  });
});
