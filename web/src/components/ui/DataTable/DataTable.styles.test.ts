import { describe, expect, it } from "vitest";
import { linkAction, row, table, td, th } from "./DataTable.styles";

const classes = (value: string) => value.split(/\s+/);

describe("data table styles", () => {
  it("scrolls inside its wrapper and sticks the header only where it fits", () => {
    expect(classes(table())).toContain("min-w-[720px]");
    expect(classes(th())).toEqual(expect.arrayContaining(["min-[1200px]:sticky", "min-[1200px]:top-(--topbar-height)"]));
  });

  it("drops the last row's bottom hairline through the row group", () => {
    expect(classes(row())).toContain("group/row");
    expect(classes(td())).toContain("group-last/row:[border-bottom:0]");
  });

  it("grows the open link to a 44px target on touch", () => {
    expect(classes(linkAction())).toEqual(expect.arrayContaining(["coarse:min-h-11", "coarse:min-w-11"]));
  });
});
