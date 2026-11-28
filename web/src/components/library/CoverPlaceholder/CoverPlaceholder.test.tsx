// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CoverPlaceholder } from "./CoverPlaceholder";

afterEach(cleanup);

describe("CoverPlaceholder", () => {
  it("writes the name, hidden from assistive tech, with the palette's text colour", () => {
    const { container } = render(<CoverPlaceholder name="Exness" shape="tile" />);
    const box = container.querySelector<HTMLElement>("[data-cover-placeholder]");
    expect(box?.textContent).toBe("Exness");
    expect(box?.getAttribute("aria-hidden")).toBe("true");
    expect(box?.style.color).toMatch(/^var\(--geist-cover-[a-z]+-fg\)$/);
    expect(box?.style.background).toContain("radial-gradient");
  });

  it("uses the same palette for the same name in either shape", () => {
    const a = render(<CoverPlaceholder name="Google" shape="tile" />);
    const first = a.container.querySelector("[data-cover-placeholder]")?.getAttribute("data-cover-placeholder");
    cleanup();
    const b = render(<CoverPlaceholder name="Google" shape="card" />);
    const second = b.container.querySelector("[data-cover-placeholder]")?.getAttribute("data-cover-placeholder");
    expect(first).toBe(second);
  });

  it("sets Geist Mono Bold for an address and Geist heavy for a name", () => {
    const address = render(<CoverPlaceholder name="10.27.3.228" shape="tile" />);
    const addressClass = address.container.querySelector("span")?.className ?? "";
    expect(addressClass).toContain("font-mono");
    expect(addressClass).toContain("font-bold");
    cleanup();
    const name = render(<CoverPlaceholder name="Exness" shape="tile" />);
    const nameClass = name.container.querySelector("span")?.className ?? "";
    expect(nameClass).toContain("font-heavy");
    expect(nameClass).not.toContain("font-mono");
  });

  it("gives the two shapes the sizes of a real cover", () => {
    const tile = render(<CoverPlaceholder name="Exness" shape="tile" />);
    expect(tile.container.firstElementChild?.className).toContain("aspect-[16/10]");
    cleanup();
    const card = render(<CoverPlaceholder name="Exness" shape="card" />);
    expect(card.container.firstElementChild?.className).toContain("h-[140px]");
  });
});
