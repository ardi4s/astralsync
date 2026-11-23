import { describe, expect, it } from "vitest";
import { SIDEBAR_KEY, isSidebarShortcut, readSidebarOpen, writeSidebarOpen } from "./sidebar";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const key = (overrides: Partial<Parameters<typeof isSidebarShortcut>[0]> = {}) => ({
  key: "b",
  metaKey: false,
  ctrlKey: true,
  altKey: false,
  shiftKey: false,
  target: null,
  ...overrides,
});

describe("sidebar state", () => {
  it("is open by default and remembers being hidden", () => {
    const store = fakeStorage();
    expect(readSidebarOpen(store)).toBe(true);
    writeSidebarOpen(false, store);
    expect(store.data.get(SIDEBAR_KEY)).toBe("collapsed");
    expect(readSidebarOpen(store)).toBe(false);
    writeSidebarOpen(true, store);
    expect(readSidebarOpen(store)).toBe(true);
  });

  it("survives storage that throws", () => {
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readSidebarOpen(throwing)).toBe(true);
    expect(() => writeSidebarOpen(false, throwing)).not.toThrow();
  });
});

describe("isSidebarShortcut", () => {
  it("accepts Ctrl+B and Cmd+B", () => {
    expect(isSidebarShortcut(key())).toBe(true);
    expect(isSidebarShortcut(key({ ctrlKey: false, metaKey: true, key: "B" }))).toBe(true);
  });

  it("ignores plain B and other modifiers", () => {
    expect(isSidebarShortcut(key({ ctrlKey: false }))).toBe(false);
    expect(isSidebarShortcut(key({ shiftKey: true }))).toBe(false);
    expect(isSidebarShortcut(key({ altKey: true }))).toBe(false);
    expect(isSidebarShortcut(key({ key: "k" }))).toBe(false);
  });

  it("leaves rich-text editing alone", () => {
    expect(isSidebarShortcut(key({ target: { isContentEditable: true } as unknown as EventTarget }))).toBe(false);
  });
});
