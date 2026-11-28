import { describe, expect, it } from "vitest";
import { item } from "../../app/StashRail/StashRail.styles";
import { cards } from "../BookmarkCards/BookmarkCards.styles";
import { grid, body } from "../BookmarkGrid/BookmarkGrid.styles";

const tokens = (value: string) => value.split(/\s+/);

describe("phone card lists are wider than the page gutter", () => {
  it("run 12px past it on each side in the Card and Grid layouts, so the edge gap equals the gap between cards", () => {
    expect(tokens(cards())).toContain("pwa:-mx-3");
    expect(tokens(grid())).toContain("pwa:-mx-3");
    expect(tokens(cards())).toContain("pwa:gap-3");
    expect(tokens(grid())).toContain("gap-3");
  });

  it("give the Grid text 10px of side padding on the phone, so a 21-character host fits at 11px", () => {
    expect(tokens(body())).toContain("pwa:px-2.5");
  });

  it("make the Stash card 164px wide", () => {
    expect(tokens(item())).toContain("w-[164px]");
  });
});

describe("phone cards are one size", () => {
  it("reserve two title lines in every layout and the Card body's full height", async () => {
    const { body: cardBody, title: cardTitle } = await import("../BookmarkCards/BookmarkCards.styles");
    const { title: gridTitle } = await import("../BookmarkGrid/BookmarkGrid.styles");
    const { title: railTitle } = await import("../../app/StashRail/StashRail.styles");
    expect(tokens(cardBody())).toContain("pwa:min-h-[168px]");
    expect(tokens(cardTitle())).toContain("pwa:min-h-[40px]");
    expect(tokens(gridTitle())).toContain("pwa:min-h-[36px]");
    expect(tokens(railTitle())).toContain("min-h-[42px]");
  });
});
