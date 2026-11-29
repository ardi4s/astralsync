// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import { ErrorBoundary } from "./ErrorBoundary";

function Boom({ explode }: { explode: boolean }) {
  if (explode) throw new Error("boom");
  return <p>fine</p>;
}

describe("ErrorBoundary", () => {
  beforeAll(() => installMatchMedia());

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows a reload screen instead of a blank page when a child throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom explode />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert").textContent).toContain("This page failed to draw");
    expect(screen.getByRole("alert").textContent).toContain("Error: boom");
    expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
  });

  it("recovers when resetKey changes", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary resetKey="/a">
        <Boom explode />
      </ErrorBoundary>,
    );
    rerender(
      <ErrorBoundary resetKey="/b">
        <Boom explode={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("fine")).toBeTruthy();
  });
});
