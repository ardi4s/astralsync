// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { StatLedger } from "./StatLedger";
import { cell, figure, ledger } from "./StatLedger.styles";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

afterEach(cleanup);

const stats = [
  { label: "Bookmarks", to: "/bookmarks", value: 10 },
  { label: "History", to: "/history", value: 1204 },
  { label: "Open tabs", to: "/tabs", value: 0 },
  { label: "Browsers", to: "/devices", value: undefined },
];

function renderLedger() {
  return render(
    <MemoryRouter>
      <StatLedger stats={stats} />
    </MemoryRouter>,
  );
}

describe("StatLedger", () => {
  it("is one navigation landmark with a link per count, named by value and label", () => {
    renderLedger();
    expect(screen.getByRole("navigation", { name: "Overview summary" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "10 Bookmarks" }).getAttribute("href")).toBe("/bookmarks");
    expect(screen.getByRole("link", { name: "1,204 History" }).getAttribute("href")).toBe("/history");
    expect(screen.getByRole("link", { name: "0 Open tabs" }).getAttribute("href")).toBe("/tabs");
  });

  it("shows a dash while a count is loading", () => {
    renderLedger();
    expect(screen.getByRole("link", { name: "— Browsers" }).getAttribute("href")).toBe("/devices");
  });
});

describe("StatLedger styles", () => {
  const classes = (value: string) => value.split(/\s+/);

  it("has no card, border or rule", () => {
    for (const value of [ledger(), cell()]) {
      expect(classes(value).filter((name) => /(^|:)(border|shadow-glass|glass-)/.test(name) && !/^shadow-focus|focus-visible/.test(name))).toEqual([]);
    }
  });

  it("is a rounded press target", () => {
    expect(classes(cell())).toEqual(expect.arrayContaining(["rounded-cover", "active:bg-field"]));
  });
});

describe("StatLedger figures", () => {
  const classes = (value: string) => value.split(/\s+/);

  it("centres the number and its label, and makes the number bold", () => {
    expect(classes(cell())).toEqual(expect.arrayContaining(["items-center", "text-center"]));
    expect(classes(figure())).toEqual(expect.arrayContaining(["font-bold", "text-phone-stat"]));
  });

  it("steps long counts down so they stay inside their cell", () => {
    expect(classes(figure({ size: "four" }))).toContain("text-[32px]/[44px]");
    expect(classes(figure({ size: "long" }))).toContain("text-[25px]/[44px]");
  });
});
