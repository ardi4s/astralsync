import { describe, expect, it } from "vitest";
import {
  GRID_COLUMNS_KEY,
  GRID_DEFAULT,
  GRID_MAX,
  GRID_MIN,
  LAYOUT_KEY,
  clampGridColumns,
  effectiveLayout,
  parseLayout,
  readGridColumns,
  readLayout,
  readStoredLayout,
  writeGridColumns,
  writeLayout,
} from "./layout";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const throwing = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

describe("parseLayout", () => {
  it("accepts every known layout", () => {
    for (const layout of ["table", "list", "card", "grid"]) {
      expect(parseLayout(layout)).toBe(layout);
    }
  });

  it("falls back to table for unknown, empty or missing values", () => {
    expect(parseLayout("masonry")).toBe("table");
    expect(parseLayout("")).toBe("table");
    expect(parseLayout(null)).toBe("table");
    expect(parseLayout(undefined)).toBe("table");
  });
});

describe("clampGridColumns", () => {
  it("keeps in-range whole numbers", () => {
    expect(clampGridColumns(GRID_MIN)).toBe(GRID_MIN);
    expect(clampGridColumns(5)).toBe(5);
    expect(clampGridColumns(GRID_MAX)).toBe(GRID_MAX);
  });

  it("clamps out-of-range values to the slider bounds", () => {
    expect(clampGridColumns(0)).toBe(GRID_MIN);
    expect(clampGridColumns(-3)).toBe(GRID_MIN);
    expect(clampGridColumns(99)).toBe(GRID_MAX);
  });

  it("rounds fractions", () => {
    expect(clampGridColumns(4.6)).toBe(5);
    expect(clampGridColumns(3.2)).toBe(3);
  });

  it("accepts numeric strings, as range inputs and storage produce", () => {
    expect(clampGridColumns("6")).toBe(6);
    expect(clampGridColumns(" 7 ")).toBe(7);
  });

  it("uses the default for anything that is not a finite number", () => {
    for (const bad of ["", "   ", "abc", NaN, Infinity, null, undefined, {}]) {
      expect(clampGridColumns(bad)).toBe(GRID_DEFAULT);
    }
  });
});

describe("layout persistence", () => {
  it("round-trips the layout", () => {
    const storage = fakeStorage();
    writeLayout("grid", storage);
    expect(storage.data.get(LAYOUT_KEY)).toBe("grid");
    expect(readLayout(storage)).toBe("grid");
  });

  it("ignores a corrupted stored layout", () => {
    expect(readLayout(fakeStorage({ [LAYOUT_KEY]: "<script>" }))).toBe("table");
  });

  it("round-trips grid columns and clamps what it writes", () => {
    const storage = fakeStorage();
    writeGridColumns(6, storage);
    expect(readGridColumns(storage)).toBe(6);
    writeGridColumns(100, storage);
    expect(storage.data.get(GRID_COLUMNS_KEY)).toBe(String(GRID_MAX));
  });

  it("defaults the column count when nothing or junk is stored", () => {
    expect(readGridColumns(fakeStorage())).toBe(GRID_DEFAULT);
    expect(readGridColumns(fakeStorage({ [GRID_COLUMNS_KEY]: "lots" }))).toBe(GRID_DEFAULT);
    expect(readGridColumns(fakeStorage({ [GRID_COLUMNS_KEY]: "40" }))).toBe(GRID_MAX);
  });

  it("does not throw when storage is blocked", () => {
    expect(readLayout(throwing)).toBe("table");
    expect(readGridColumns(throwing)).toBe(GRID_DEFAULT);
    expect(() => writeLayout("card", throwing)).not.toThrow();
    expect(() => writeGridColumns(3, throwing)).not.toThrow();
  });

  it("falls back to defaults with no storage at all", () => {
    expect(readLayout(null)).toBe("table");
    expect(readGridColumns(null)).toBe(GRID_DEFAULT);
  });
});

describe("effectiveLayout", () => {
  it("swaps table for list on narrow screens only", () => {
    expect(effectiveLayout("table", true)).toBe("list");
    expect(effectiveLayout("table", false)).toBe("table");
  });

  it("leaves the other layouts alone", () => {
    for (const layout of ["list", "card", "grid"] as const) {
      expect(effectiveLayout(layout, true)).toBe(layout);
      expect(effectiveLayout(layout, false)).toBe(layout);
    }
  });
});

describe("default layout without a stored choice", () => {
  it("starts a phone on the list and a wide screen on the table", () => {
    expect(effectiveLayout(null, true)).toBe("list");
    expect(effectiveLayout(null, false)).toBe("table");
  });

  it("reports no stored layout when none, or junk, is stored", () => {
    expect(readStoredLayout(fakeStorage())).toBeNull();
    expect(readStoredLayout(fakeStorage({ [LAYOUT_KEY]: "masonry" }))).toBeNull();
    expect(readStoredLayout(throwing)).toBeNull();
    expect(readStoredLayout(null)).toBeNull();
  });

  it("returns an explicit choice, including table", () => {
    expect(readStoredLayout(fakeStorage({ [LAYOUT_KEY]: "table" }))).toBe("table");
    expect(readStoredLayout(fakeStorage({ [LAYOUT_KEY]: "grid" }))).toBe("grid");
  });
});
