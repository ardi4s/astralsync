// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import { BottomNav } from "./BottomNav";

beforeAll(installMatchMedia);
afterEach(cleanup);

describe("BottomNav search button", () => {
  it("focuses a search field in the tap itself, so the phone keyboard comes up", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/bookmarks"]}>
        <BottomNav />
      </MemoryRouter>,
    );
    const bridge = container.querySelector('input[type="search"]') as HTMLInputElement;
    expect(bridge).toBeTruthy();
    expect(document.activeElement).not.toBe(bridge);
    fireEvent.click(screen.getByRole("link", { name: "Search" }));
    expect(document.activeElement).toBe(bridge);
  });

  it("keeps the bridge outside the tab bar, which hides itself while a field has focus", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/bookmarks"]}>
        <BottomNav />
      </MemoryRouter>,
    );
    const bridge = container.querySelector('input[type="search"]') as HTMLInputElement;
    expect(bridge.closest("[data-tabbar]")).toBeNull();
    expect(bridge.closest("nav")).toBeNull();
  });

  it("hands the focus to the Search page's own field when it is already open", () => {
    render(
      <MemoryRouter initialEntries={["/search"]}>
        <input id="search-page-input" aria-label="Search the vault" />
        <BottomNav />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Search" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Search the vault"));
  });
});
