import { describe, expect, it } from "vitest";
import { navBarButton } from "./NavBarButton.styles";

const classes = (value: string) => value.split(/\s+/);

describe("nav bar button styles", () => {
  it("tints the text in the navigation bar, except for destructive actions", () => {
    expect(classes(navBarButton())).toContain("pwa:in-data-navbar-side:not-disabled:text-ios-tint-text");
    const destructive = classes(navBarButton({ destructive: true }));
    expect(destructive).toContain("text-danger-text");
    expect(destructive).not.toContain("pwa:in-data-navbar-side:not-disabled:text-ios-tint-text");
  });

  it("drops the padding of an icon-only button", () => {
    expect(classes(navBarButton({ icon: true }))).toContain("p-0");
    expect(classes(navBarButton({ icon: false }))).toContain("px-2");
  });

  it("fades on press: 100 ms on the web, 200 ms on the PWA unless asked", () => {
    expect(classes(navBarButton())).toContain("web:[transition:opacity_100ms_var(--ease-out)]");
    expect(classes(navBarButton())).toContain("pwa:[transition:opacity_200ms_var(--ease-out)]");
    expect(classes(navBarButton({ transition: "always" }))).toContain("[transition:opacity_100ms_var(--ease-out)]");
  });

  it("makes the finishing action heavier", () => {
    expect(classes(navBarButton({ strong: true }))).toContain("font-[600]");
  });
});
