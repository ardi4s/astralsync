import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { EXPORT_FORMATS, exportHref, importErrorMessage, skipLines } from "./transfer";

describe("skipLines", () => {
  it("names each reason, most numerous first, and drops zeros", () => {
    expect(skipLines({ unsupported_scheme: 1, already_in_vault: 12, repeated_in_file: 0 })).toEqual([
      "12 already in your vault",
      "1 not an http or https address",
    ]);
  });

  it("shows an unknown code in readable form instead of hiding it", () => {
    expect(skipLines({ some_new_reason: 2 })).toEqual(["2 some new reason"]);
  });

  it("is empty when nothing was skipped", () => {
    expect(skipLines({})).toEqual([]);
  });
});

describe("exportHref", () => {
  it("carries the format and, when set, the folder", () => {
    expect(exportHref("csv")).toBe("/api/export?format=csv");
    expect(exportHref("astralsync-json", "f 1")).toBe("/api/export?format=astralsync-json&folderId=f+1");
  });

  it("offers the three formats the server writes", () => {
    expect(EXPORT_FORMATS.map((f) => f.id)).toEqual(["netscape-html", "csv", "astralsync-json"]);
  });
});

describe("importErrorMessage", () => {
  it("passes the server's message through and hides anything else", () => {
    expect(importErrorMessage(new ApiError(422, "unknown_format", "Not a bookmark file."))).toBe("Not a bookmark file.");
    expect(importErrorMessage(new TypeError("Failed to fetch"))).toBe("Something went wrong. Try again.");
  });
});
