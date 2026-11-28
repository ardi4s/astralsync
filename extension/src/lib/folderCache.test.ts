import { beforeEach, describe, expect, it } from "vitest";
import { FOLDERS_KEY, readFolders, refreshFolders } from "./folderCache";

let store: Record<string, unknown>;
let writes: string[][];

beforeEach(() => {
  store = {
    "astralsync:config": { serverUrl: "https://vault.example.com", deviceToken: "st_x" },
  };
  writes = [];
  (globalThis as unknown as { browser: unknown }).browser = {
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          const list = Array.isArray(keys) ? keys : [keys];
          return Object.fromEntries(list.filter((key) => key in store).map((key) => [key, store[key]]));
        },
        set: async (values: Record<string, unknown>) => {
          writes.push(Object.keys(values));
          Object.assign(store, values);
        },
      },
    },
  };
});

const folder = (id: string, name: string, parentId: string | null = null) => ({
  id,
  name,
  parentId,
  systemKind: "",
  position: 0,
  version: 3,
  count: 2,
});

function serve(folders: unknown[]): typeof fetch {
  return (async () => new Response(JSON.stringify({ folders }), { status: 200 })) as unknown as typeof fetch;
}

describe("refreshFolders", () => {
  it("stores the folders without the fields the menu does not need", async () => {
    await refreshFolders(serve([folder("a", "Stash"), folder("b", "Go", "a")]));
    const cache = await readFolders();
    expect(cache.folders.map((f) => f.name)).toEqual(["Stash", "Go"]);
    expect(cache.folders[0]).not.toHaveProperty("version");
    expect(cache.checkedAt).not.toBeNull();
  });

  it("rewrites the folder list only when it changed", async () => {
    await refreshFolders(serve([folder("a", "Stash")]));
    writes = [];
    await refreshFolders(serve([folder("a", "Stash")]));
    expect(writes.flat()).not.toContain(FOLDERS_KEY);
    await refreshFolders(serve([folder("a", "Stash"), folder("b", "New")]));
    expect(writes.flat()).toContain(FOLDERS_KEY);
  });

  it("keeps the old cache when the vault cannot be reached", async () => {
    await refreshFolders(serve([folder("a", "Stash")]));
    const down = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await refreshFolders(down)).toBeNull();
    expect((await readFolders()).folders).toHaveLength(1);
  });

  it("does nothing before pairing", async () => {
    store["astralsync:config"] = { serverUrl: "https://vault.example.com", deviceToken: "" };
    expect(await refreshFolders(serve([folder("a", "Stash")]))).toBeNull();
    expect((await readFolders()).folders).toEqual([]);
  });
});
