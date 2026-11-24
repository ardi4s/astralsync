import { beforeEach, describe, expect, it } from "vitest";
import { createFolder } from "./folders";

beforeEach(() => {
  (globalThis as unknown as { browser: unknown }).browser = {
    storage: {
      local: {
        get: async () => ({
          "astralsync:config": { serverUrl: "https://vault.example.com/", deviceToken: "st_x" },
        }),
      },
    },
  };
});

const reply = (status: number, body: unknown = {}) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("createFolder", () => {
  it("returns the new folder", async () => {
    const result = await createFolder("Reading", "p1", reply(201, { folder: { id: "n1", name: "Reading", parentId: "p1" } }));
    expect(result).toMatchObject({ ok: true, folder: { id: "n1" } });
  });

  it("sends a trimmed name and a null parent for the top level", async () => {
    let body = "";
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      body = String(init.body);
      return new Response(JSON.stringify({ folder: { id: "n", name: "X", parentId: null } }), { status: 201 });
    }) as unknown as typeof fetch;
    await createFolder("  Reading  ", "", fetchImpl);
    expect(JSON.parse(body)).toEqual({ name: "Reading", parentId: null });
  });

  it.each([
    [409, /already exists/],
    [400, /8 levels/],
    [422, /8 levels/],
    [401, /rejected this browser/],
    [500, /refused or could not/],
  ])("explains a %s in words", async (status, text) => {
    const result = await createFolder("Secret name", null, reply(status));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(text);
      expect(result.message).not.toContain("Secret name");
    }
  });

  it("says the vault cannot be reached", async () => {
    const down = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    const result = await createFolder("X", null, down);
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.message).toMatch(/reach the vault/);
  });
});
