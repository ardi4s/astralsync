// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { TagChips } from "./TagChips";

afterEach(cleanup);

describe("TagChips", () => {
  it("links each tag to its bookmarks, with the count in the name", () => {
    render(
      <MemoryRouter>
        <TagChips tags={[{ name: "design", count: 3 }, { name: "to read", count: 1 }]} />
      </MemoryRouter>,
    );
    const design = screen.getByRole("link", { name: "design, 3 bookmarks" });
    expect(design.getAttribute("href")).toBe("/bookmarks?tag=design");
    expect(screen.getByRole("link", { name: "to read, 1 bookmark" }).getAttribute("href")).toBe("/bookmarks?tag=to%20read");
    expect(design.textContent).toBe("#design3");
  });

  it("wraps every tag onto rows, 8px apart both ways, and does not scroll sideways", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ name: `tag-${i}`, count: i + 1 }));
    render(
      <MemoryRouter>
        <TagChips tags={many} />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("link")).toHaveLength(40);
    const list = screen.getByRole("list", { name: "Tags" });
    const classes = list.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["flex-wrap", "gap-2"]));
    expect(classes).not.toContain("overflow-x-auto");
  });

  it("renders nothing without tags", () => {
    const { container } = render(
      <MemoryRouter>
        <TagChips tags={[]} />
      </MemoryRouter>,
    );
    expect(container.innerHTML).toBe("");
  });
});
