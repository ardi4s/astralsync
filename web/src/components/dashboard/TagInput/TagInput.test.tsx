// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { TagInput } from "./TagInput";

afterEach(cleanup);

function Harness({ initial = [] as string[], suggestions = [] as string[] }) {
  const [tags, setTags] = useState(initial);
  const [draft, setDraft] = useState("");
  return (
    <>
      <label htmlFor="t">Tags</label>
      <TagInput id="t" tags={tags} onTagsChange={setTags} draft={draft} onDraftChange={setDraft} suggestions={suggestions} />
      <output data-testid="tags">{tags.join("|")}</output>
    </>
  );
}

const field = () => screen.getByLabelText("Tags") as HTMLInputElement;
const saved = () => screen.getByTestId("tags").textContent;

describe("TagInput", () => {
  it("adds a normalised tag on Enter and clears the field", () => {
    render(<Harness />);
    fireEvent.change(field(), { target: { value: "UX Research" } });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(saved()).toBe("ux-research");
    expect(field().value).toBe("");
  });

  it("splits a pasted list on commas and keeps the unfinished part typed", () => {
    render(<Harness />);
    fireEvent.change(field(), { target: { value: "design, tools,read" } });
    expect(saved()).toBe("design|tools");
    expect(field().value).toBe("read");
  });

  it("adds what is typed when the field loses focus", () => {
    render(<Harness />);
    fireEvent.change(field(), { target: { value: "later" } });
    fireEvent.blur(field());
    expect(saved()).toBe("later");
  });

  it("does not add a duplicate, and Backspace on an empty field removes the last tag", () => {
    render(<Harness initial={["design", "tools"]} />);
    fireEvent.change(field(), { target: { value: "Design" } });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(saved()).toBe("design|tools");
    fireEvent.keyDown(field(), { key: "Backspace" });
    expect(saved()).toBe("design");
  });

  it("removes a tag with its labelled button", () => {
    render(<Harness initial={["design", "tools"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove tag design" }));
    expect(saved()).toBe("tools");
  });

  const chips = () => screen.queryAllByRole("button", { name: /^Add tag / }).map((b) => b.getAttribute("aria-label"));

  it("shows existing tags as tappable chips under the field, always, with no system list", () => {
    const { container } = render(<Harness suggestions={["design", "reading"]} />);
    expect(chips()).toEqual(["Add tag design", "Add tag reading"]);
    expect(container.querySelector("datalist")).toBeNull();
    expect(field().getAttribute("list")).toBeNull();
    expect(screen.getByText("Your tags (2)")).toBeTruthy();
  });

  it("adds a tag with one tap, and the chip leaves the offer", () => {
    render(<Harness suggestions={["design", "reading"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Add tag design" }));
    expect(saved()).toBe("design");
    expect(chips()).toEqual(["Add tag reading"]);
  });

  it("narrows to what is typed, and a tap replaces the typed part", () => {
    render(<Harness suggestions={["design", "docs", "reading"]} />);
    fireEvent.change(field(), { target: { value: "DE" } });
    expect(chips()).toEqual(["Add tag design"]);
    expect(screen.getByText("Matching tags (1)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add tag design" }));
    expect(saved()).toBe("design");
    expect(field().value).toBe("");
  });

  it("offers every tag, not a sample, and nothing when nothing matches", () => {
    const many = Array.from({ length: 60 }, (_, i) => `tag${i}`);
    render(<Harness suggestions={many} />);
    expect(chips()).toHaveLength(60);
    expect(screen.getByText("Your tags (60)")).toBeTruthy();
    fireEvent.change(field(), { target: { value: "tag5" } });
    // tag5 and tag50 to tag59.
    expect(chips()).toHaveLength(11);
    fireEvent.change(field(), { target: { value: "zzz" } });
    expect(chips()).toEqual([]);
    expect(screen.queryByText(/Matching tags/)).toBeNull();
  });
});
