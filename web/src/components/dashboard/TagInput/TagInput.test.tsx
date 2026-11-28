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

  it("offers existing tags as suggestions", () => {
    const { container } = render(<Harness suggestions={["design", "reading"]} />);
    expect(field().getAttribute("list")).toBe("t-suggestions");
    const options = [...container.querySelectorAll("datalist option")].map((o) => o.getAttribute("value"));
    expect(options).toEqual(["design", "reading"]);
  });
});
