import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, normalizeServerUrl } from "./config";

describe("extension config", () => {
  it("defaults to bookmark sync only", () => {
    expect(DEFAULT_CONFIG.syncBookmarks).toBe(true);
    expect(DEFAULT_CONFIG.syncHistory).toBe(false);
    expect(DEFAULT_CONFIG.syncTabs).toBe(false);
  });

  it("normalizes a trailing slash from the server URL", () => {
    expect(normalizeServerUrl(" https://vault.example.com/// ")).toBe("https://vault.example.com");
  });

  it("never ships a default device token", () => {
    expect(DEFAULT_CONFIG.deviceToken).toBe("");
  });
});
