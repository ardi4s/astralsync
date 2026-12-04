// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { StatCards } from "./StatCards";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});
afterEach(cleanup);

function renderCards() {
  return render(
    <MemoryRouter>
      <StatCards
        items={[
          { label: "Bookmarks", to: "/bookmarks", value: 87, note: { text: "56 in Stash" } },
          { label: "History", to: "/history", value: 1452, note: { text: "Latest 2 min ago" } },
          { label: "Browsers", to: "/devices", value: undefined },
        ]}
      />
    </MemoryRouter>,
  );
}

describe("StatCards", () => {
  it("is one navigation landmark with a link per count, named by value, label and note", () => {
    renderCards();
    expect(screen.getByRole("navigation", { name: "Overview summary" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "87 Bookmarks, 56 in Stash" }).getAttribute("href")).toBe("/bookmarks");
    expect(screen.getByRole("link", { name: "1,452 History, Latest 2 min ago" }).getAttribute("href")).toBe("/history");
  });

  it("shows a dash and no note while a count is loading", () => {
    renderCards();
    expect(screen.getByRole("link", { name: "— Browsers" }).getAttribute("href")).toBe("/devices");
  });
});
