// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SiteAvatar } from "./SiteAvatar";

afterEach(cleanup);

describe("SiteAvatar", () => {
  it("shows the host's first letter without an icon", () => {
    const { container } = render(<SiteAvatar url="https://github.com/x" />);
    expect(container.textContent).toBe("G");
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows the icon when there is one", () => {
    const { container } = render(<SiteAvatar url="https://github.com/x" icon="/api/bookmarks/1/favicon" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/api/bookmarks/1/favicon");
    expect(container.textContent).toBe("");
  });

  it("falls back to the letter when the icon fails to load", () => {
    const { container } = render(<SiteAvatar url="https://github.com/x" icon="/broken" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("G");
  });
});
