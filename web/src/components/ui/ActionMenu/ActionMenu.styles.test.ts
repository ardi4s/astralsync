import { describe, expect, it } from "vitest";
import { dropdownChevron, dropdownTrigger, menuItem, menuPopover, sheetAction } from "./ActionMenu.styles";

const classes = (value: string) => value.split(/\s+/);

describe("action menu styles", () => {
  it("makes the popover glass on the PWA only", () => {
    const popover = classes(menuPopover());
    expect(popover).toEqual(expect.arrayContaining(["bg-surface-overlay", "pwa:glass-thick", "pwa:shadow-float-deep", "pwa:rounded-cover"]));
    expect(popover).not.toContain("glass-thick");
  });

  it("colors danger items and their icons from the item, not a modifier class", () => {
    expect(classes(menuItem({ danger: true }))).toEqual(expect.arrayContaining(["text-danger-text", "[&_svg]:text-inherit"]));
    expect(classes(menuItem())).toContain("[&_svg]:text-text-secondary");
    expect(classes(sheetAction({ danger: true }))).toContain("text-danger-text");
  });

  it("turns the dropdown chevron while the trigger is expanded", () => {
    expect(classes(dropdownTrigger())).toContain("group");
    expect(classes(dropdownChevron())).toContain("group-aria-expanded:[transform:rotate(180deg)]");
  });
});
