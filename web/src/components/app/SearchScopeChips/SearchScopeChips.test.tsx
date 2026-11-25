// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import { SearchScopeChips } from "./SearchScopeChips";

beforeAll(installMatchMedia);
afterEach(cleanup);

describe("SearchScopeChips", () => {
  it("marks the chosen scope as pressed and the others not", () => {
    render(<SearchScopeChips value="history" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "History" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "All" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("reports the scope you tap", () => {
    const onChange = vi.fn();
    render(<SearchScopeChips value="all" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Tabs" }));
    expect(onChange).toHaveBeenCalledWith("tabs");
  });
});
