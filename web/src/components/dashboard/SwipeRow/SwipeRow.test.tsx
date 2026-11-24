// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { SwipeRow } from "./SwipeRow";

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
  Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
});

afterEach(cleanup);

function swipe(element: Element, dx: number) {
  const start = { clientX: 200, clientY: 100 };
  fireEvent.touchStart(element, { touches: [start] });
  for (const step of [0.25, 0.5, 0.75, 1]) {
    fireEvent.touchMove(element, { touches: [{ clientX: start.clientX + dx * step, clientY: start.clientY }] });
  }
  fireEvent.touchEnd(element, { touches: [] });
}

/** The library wiring: a left swipe asks before deleting; it never deletes. */
function Row({ onDelete }: { onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <SwipeRow enabled onSwipeRight={() => {}} onSwipeLeft={() => setAsking(true)}>
        <p>Go by Example</p>
      </SwipeRow>
      {asking ? (
        <div role="alertdialog" aria-label="Delete this bookmark?">
          <button type="button" onClick={onDelete}>
            Delete
          </button>
          <button type="button" onClick={() => setAsking(false)}>
            Cancel
          </button>
        </div>
      ) : null}
    </>
  );
}

describe("SwipeRow", () => {
  it("a left swipe past the commit point asks for confirmation and deletes nothing", () => {
    const onDelete = vi.fn();
    render(<Row onDelete={onDelete} />);
    act(() => swipe(screen.getByText("Go by Example").parentElement!, -140));
    expect(screen.getByRole("alertdialog", { name: "Delete this bookmark?" })).toBeTruthy();
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("a short swipe does nothing; a right swipe edits", () => {
    const onLeft = vi.fn();
    const onRight = vi.fn();
    render(
      <SwipeRow enabled onSwipeLeft={onLeft} onSwipeRight={onRight}>
        <p>Row</p>
      </SwipeRow>,
    );
    const content = screen.getByText("Row").parentElement!;
    act(() => swipe(content, -40));
    expect(onLeft).not.toHaveBeenCalled();
    act(() => swipe(content, 140));
    expect(onRight).toHaveBeenCalledTimes(1);
    expect(onLeft).not.toHaveBeenCalled();
  });
});
