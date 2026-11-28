import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, type ExtensionConfig } from "./config";
import { saveLink } from "./save";
import { VaultError, codeOf, failMessage } from "./vault";

const paired: ExtensionConfig = { ...DEFAULT_CONFIG, serverUrl: "https://vault.example.com/", deviceToken: "st_secret" };

function reply(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
}

const SECRET_URL = "https://private.example.org/path?token=abc";
const SECRET_TITLE = "My secret title";

describe("saveLink", () => {
  it("reports saved with the folder name", async () => {
    const result = await saveLink(
      { url: SECRET_URL, title: SECRET_TITLE },
      {
        config: paired,
        fetchImpl: reply(201, { created: true, bookmark: { id: "b1", title: SECRET_TITLE, folderName: "Stash" } }),
      },
    );
    expect(result).toMatchObject({ status: "saved", folderName: "Stash", bookmarkId: "b1", message: "Saved to Stash." });
  });

  it("reports exists when the vault already has it", async () => {
    const result = await saveLink(
      { url: SECRET_URL },
      {
        config: paired,
        fetchImpl: reply(200, { created: false, bookmark: { id: "b1", title: "x", folderName: "Reading" } }),
      },
    );
    expect(result).toMatchObject({ status: "exists", message: "Already saved in Reading." });
  });

  it("sends the key, the folder and a trimmed title to the right address", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ created: true, bookmark: { id: "b", title: "t", folderName: "F" } }), {
        status: 201,
      });
    }) as unknown as typeof fetch;
    await saveLink({ url: "https://a.example/x", title: "  hi  ", folderId: "f1" }, { config: paired, fetchImpl });
    expect(seen?.url).toBe("https://vault.example.com/api/bookmarks");
    expect((seen?.init.headers as Record<string, string>).authorization).toBe("Bearer st_secret");
    expect(JSON.parse(String(seen?.init.body))).toEqual({ url: "https://a.example/x", title: "hi", folderId: "f1" });
  });

  const failures: Array<[string, Parameters<typeof saveLink>[1], string]> = [
    ["not paired", { config: { ...paired, deviceToken: "" } }, "not_paired"],
    ["no server address", { config: { ...paired, serverUrl: " " } }, "not_paired"],
    ["unreachable", { config: paired, fetchImpl: (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch }, "unreachable"],
    ["401", { config: paired, fetchImpl: reply(401, {}) }, "rejected_key"],
    ["403", { config: paired, fetchImpl: reply(403, {}) }, "rejected_key"],
    ["400", { config: paired, fetchImpl: reply(400, { error: { message: `bad ${SECRET_URL}` } }) }, "bad_url"],
    ["folder gone", { config: paired, fetchImpl: reply(404, {}) }, "not_found"],
    ["500", { config: paired, fetchImpl: reply(500, {}) }, "server"],
    ["invalid JSON body", { config: paired, fetchImpl: (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch }, "server"],
  ];

  it.each(failures)("fails with a specific reason: %s", async (_name, deps, code) => {
    const result = await saveLink({ url: SECRET_URL, title: SECRET_TITLE }, deps);
    expect(result.status).toBe("failed");
    if (result.status === "failed") {
      expect(result.code).toBe(code);
      expect(result.message).toBe(failMessage(code as never));
    }
  });

  it.each(["chrome://extensions", "file:///etc/passwd", "javascript:alert(1)", "about:blank", "", "not a url"])(
    "refuses %s without calling the vault",
    async (url) => {
      let called = false;
      const fetchImpl = (async () => {
        called = true;
        return new Response("{}");
      }) as unknown as typeof fetch;
      const result = await saveLink({ url }, { config: paired, fetchImpl });
      expect(result).toMatchObject({ status: "failed", code: "bad_url" });
      expect(called).toBe(false);
    },
  );

  it("never puts the URL or the title in a failure message", async () => {
    for (const status of [400, 401, 404, 500]) {
      const result = await saveLink(
        { url: SECRET_URL, title: SECRET_TITLE },
        { config: paired, fetchImpl: reply(status, { error: { message: `${SECRET_URL} ${SECRET_TITLE}` } }) },
      );
      expect(result.message).not.toContain("private.example.org");
      expect(result.message).not.toContain(SECRET_TITLE);
    }
  });
});

describe("codeOf", () => {
  it("keeps the code of a VaultError and maps anything else to server", () => {
    expect(codeOf(new VaultError("rejected_key", 401))).toBe("rejected_key");
    expect(codeOf(new Error("boom"))).toBe("server");
  });
});
