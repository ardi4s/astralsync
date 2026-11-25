// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FolderClipDefs, FolderIcon, FOLDER_KINDS, FOLDER_OUTLINE } from "./FolderIcon";
import { glass, glyph, solid } from "./FolderIcon.styles";

afterEach(cleanup);
const classes = (value: string) => value.split(/\s+/);

describe("FolderIcon", () => {
  it("is decorative and carries its kind", () => {
    const { container } = render(<FolderIcon kind="inbox" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.dataset.kind).toBe("inbox");
  });

  it("draws the solid shape, the frosted layer and the outline as three layers", () => {
    const { container } = render(<FolderIcon />);
    expect(container.querySelectorAll('svg[viewBox="0 0 210 180"]')).toHaveLength(2);
    expect(container.querySelectorAll("i")).toHaveLength(1);
  });

  it("colours by meaning: yellow for the Inbox, green where data moves, blue otherwise", () => {
    expect(FOLDER_KINDS.inbox.tint).toBe("attention");
    expect(FOLDER_KINDS.browsers.tint).toBe("live");
    expect(FOLDER_KINDS.devices.tint).toBe("live");
    expect(FOLDER_KINDS.folder.tint).toBe("primary");
    expect(classes(solid({ tint: "attention" }))).toContain("fill-attention");
    expect(classes(glyph({ tint: "live" }))).toContain("text-on-live");
  });

  it("gives the glass a solid fallback for no blur, reduced transparency and glass-lite", () => {
    const list = classes(glass());
    expect(list).toEqual(
      expect.arrayContaining(["no-backdrop:bg-surface", "reduced-transparency:bg-surface", "glass-lite:bg-surface"]),
    );
    expect(list).toContain("[clip-path:url(#as-folder-clip)]");
  });

  it("clips the glass to the same outline it draws", () => {
    const { container } = render(<FolderClipDefs />);
    expect(container.querySelector("#as-folder-clip path")?.getAttribute("d")).toBe(FOLDER_OUTLINE);
  });
});
