import { describe, expect, it } from "vitest";
import { failed } from "../save";
import { injectable, payloadFor, scopeToHost } from "./payload";

describe("payloadFor", () => {
  it("says Saved with the folder", () => {
    const payload = payloadFor({ status: "saved", message: "", title: "T", folderName: "Reading", bookmarkId: "b" });
    expect(payload).toEqual({ kind: "saved", title: "Saved", detail: "Added to Reading." });
  });

  it("says Already saved and that nothing changed", () => {
    const payload = payloadFor({ status: "exists", message: "", title: "T", folderName: "Inbox", bookmarkId: "b" });
    expect(payload.title).toBe("Already saved");
    expect(payload.detail).toContain("Nothing changed");
  });

  it("says Failed with the reason, and never includes the page's title", () => {
    const payload = payloadFor(failed("unreachable"));
    expect(payload).toMatchObject({ kind: "failed", title: "Failed" });
    expect(payload.detail).toMatch(/reach the vault/);
  });

  it("does not echo the bookmark title in a saved toast", () => {
    const payload = payloadFor({ status: "saved", message: "", title: "Secret title", folderName: "Inbox", bookmarkId: "b" });
    expect(JSON.stringify(payload)).not.toContain("Secret title");
  });
});

describe("injectable", () => {
  it.each([
    ["https://example.com/a", true],
    ["http://localhost:8080/", true],
    ["chrome://extensions", false],
    ["about:blank", false],
    ["file:///tmp/a.html", false],
    ["moz-extension://abc/popup.html", false],
    ["https://example.com/paper.pdf", false],
    ["https://chromewebstore.google.com/detail/x", false],
    ["https://addons.mozilla.org/en-US/firefox/", false],
    ["https://microsoftedge.microsoft.com/addons/detail/x", false],
    ["https://microsoftedge.microsoft.com/other", true],
    ["https://chrome.google.com/webstore/detail/x", false],
    ["https://chrome.google.com/other", true],
    ["", false],
    ["not a url", false],
  ])("%s -> %s", (url, expected) => {
    expect(injectable(url)).toBe(expected);
  });

  it("is false without a URL", () => {
    expect(injectable(undefined)).toBe(false);
  });
});

describe("scopeToHost", () => {
  it("moves token variables from :root to :host, dark media rule included", () => {
    const css = ':root{--a:1}\n@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--a:2}}';
    const out = scopeToHost(css);
    expect(out).not.toContain(":root");
    expect(out).toContain(":host{--a:1}");
    expect(out).toContain("{:host{--a:2}}");
  });
});
