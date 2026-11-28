// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Folder } from "../../../lib/types";
import { FolderSelect } from "./FolderSelect";

afterEach(cleanup);

const f = (id: string, name: string, parentId: string | null, position: number, systemKind: Folder["systemKind"] = "custom"): Folder => ({
  id, name, parentId, systemKind, position, version: 1, count: 0,
});

const small = [f("stash", "Stash", null, 0, "stash"), f("imp", "Imported", null, 1), f("sap", "SAP", "imp", 0), f("ip", "SAP IP", "sap", 0)];
const long = [...small, ...Array.from({ length: 6 }, (_, i) => f(`x${i}`, `Extra ${i}`, null, 10 + i))];

type HarnessProps = {
  folders?: Folder[];
  initial?: string;
  defaultLabel?: string | null;
  onSubmit?: (event: FormEvent) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
};

function Harness({ folders = small, initial = "", defaultLabel = "Stash", onSubmit, onKeyDown }: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <form onSubmit={onSubmit} onKeyDown={onKeyDown}>
      <label htmlFor="f">Folder</label>
      <FolderSelect id="f" folders={folders} value={value} onChange={setValue} defaultLabel={defaultLabel ?? undefined} />
      <output data-testid="value">{value}</output>
    </form>
  );
}

const trigger = () => screen.getByLabelText("Folder");
const value = () => screen.getByTestId("value").textContent;
const options = () => screen.getAllByRole("option").map((o) => o.textContent);

describe("FolderSelect", () => {
  it("shows the default choice and stays closed until it is pressed", () => {
    render(<Harness />);
    expect(trigger().textContent).toContain("Stash");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("opens an indented tree, not a list of paths, and marks the chosen row", () => {
    render(<Harness initial="sap" />);
    fireEvent.click(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(options()).toEqual(["Stash", "Imported", "SAP", "SAP IP"]);
    const rows = screen.getAllByRole("option");
    expect(rows.map((r) => (r as HTMLElement).style.paddingLeft)).toEqual(["12px", "12px", "28px", "44px"]);
    expect(rows[2]?.getAttribute("aria-selected")).toBe("true");
    expect(rows[0]?.getAttribute("aria-selected")).toBe("false");
  });

  it("shows a nested choice as its name with where it is", () => {
    render(<Harness initial="ip" />);
    expect(trigger().textContent).toContain("SAP IP");
    expect(trigger().textContent).toContain("in Imported / SAP");
  });

  it("picks with a click, closes, and gives the focus back", () => {
    render(<Harness />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("option", { name: "SAP IP" }));
    expect(value()).toBe("ip");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("works from the keyboard: arrows move, Enter picks and does not submit the form", () => {
    const submit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(<Harness onSubmit={submit} />);
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    expect(screen.getByRole("listbox")).toBeTruthy();
    const list = screen.getByRole("listbox");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "ArrowUp" });
    fireEvent.keyDown(list, { key: "Enter" });
    expect(value()).toBe("imp");
    expect(submit).not.toHaveBeenCalled();
  });

  it("Escape closes the list and does not reach the sheet around it", () => {
    const outside = vi.fn();
    render(<Harness onKeyDown={outside} />);
    fireEvent.click(trigger());
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(outside).not.toHaveBeenCalled();
    // With the list closed, Escape is the sheet's again.
    fireEvent.keyDown(trigger(), { key: "Escape" });
    expect(outside).toHaveBeenCalledTimes(1);
  });

  it("has no search field for a short list, and one for a long list that filters with the path", () => {
    const { unmount } = render(<Harness />);
    fireEvent.click(trigger());
    expect(screen.queryByRole("combobox")).toBeNull();
    unmount();

    render(<Harness folders={long} />);
    fireEvent.click(trigger());
    const search = screen.getByRole("combobox", { name: "Search folders" });
    fireEvent.change(search, { target: { value: "sap ip" } });
    expect(options()).toEqual(["SAP IPImported / SAP"]);
    // Results are flat and carry their path.
    fireEvent.keyDown(search, { key: "Enter" });
    expect(value()).toBe("ip");
  });

  it("says so when nothing matches, and picks nothing on Enter", () => {
    render(<Harness folders={long} />);
    fireEvent.click(trigger());
    const search = screen.getByRole("combobox", { name: "Search folders" });
    fireEvent.change(search, { target: { value: "nothing here" } });
    expect(screen.getByText(/No folder matches/)).toBeTruthy();
    fireEvent.keyDown(search, { key: "Enter" });
    expect(value()).toBe("");
  });

  it("lists Stash as a normal row when there is no default choice", () => {
    render(<Harness defaultLabel={null} initial="stash" />);
    expect(trigger().textContent).toContain("Stash");
    fireEvent.click(trigger());
    expect(options()).toEqual(["Stash", "Imported", "SAP", "SAP IP"]);
    // Its value is the folder's own id, not the empty default.
    fireEvent.click(screen.getByRole("option", { name: "Imported" }));
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("option", { name: "Stash" }));
    expect(value()).toBe("stash");
  });

  it("closes when focus leaves, and pressing the field again closes it", () => {
    render(
      <>
        <Harness />
        <button type="button">Elsewhere</button>
      </>,
    );
    fireEvent.click(trigger());
    fireEvent.blur(screen.getByRole("listbox").parentElement as HTMLElement, { relatedTarget: screen.getByText("Elsewhere") });
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.click(trigger());
    fireEvent.click(trigger());
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
