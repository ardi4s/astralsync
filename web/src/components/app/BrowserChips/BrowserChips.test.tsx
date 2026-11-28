// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import { BrowserChips } from "./BrowserChips";

beforeAll(installMatchMedia);
afterEach(cleanup);

const browsers = [
  { id: "a", name: "Dia on Windows", count: 5 },
  { id: "b", name: "Chrome on Windows", count: 2 },
];

describe("BrowserChips", () => {
  it("shows All browsers first, then one chip per browser with its count", () => {
    render(<BrowserChips browsers={browsers} value="" onChange={() => {}} total={7} />);
    const names = screen.getAllByRole("button").map((button) => button.textContent);
    expect(names).toEqual(["All browsers7", "Dia on Windows5", "Chrome on Windows2"]);
  });

  it("marks the chosen browser as pressed", () => {
    render(<BrowserChips browsers={browsers} value="b" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /Chrome on Windows/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /All browsers/ }).getAttribute("aria-pressed")).toBe("false");
  });

  it("reports the id you tap, and \"\" for All browsers", () => {
    const onChange = vi.fn();
    render(<BrowserChips browsers={browsers} value="a" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Chrome on Windows/ }));
    fireEvent.click(screen.getByRole("button", { name: /All browsers/ }));
    expect(onChange.mock.calls).toEqual([["b"], [""]]);
  });

  it("renders nothing when no browser has rows", () => {
    const { container } = render(<BrowserChips browsers={[]} value="" onChange={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it("names the group, so a screen reader knows what the chips filter", () => {
    render(<BrowserChips browsers={browsers} value="" onChange={() => {}} />);
    expect(screen.getByRole("list", { name: "Browser" })).toBeTruthy();
  });
});
