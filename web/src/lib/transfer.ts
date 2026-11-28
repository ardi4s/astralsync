import { ApiError } from "./api";

/** Why the server skipped a bookmark in the file, in the words the preview uses. */
const SKIP_REASONS: Record<string, string> = {
  already_in_vault: "already in your vault",
  repeated_in_file: "repeated in the file",
  unsupported_scheme: "not an http or https address",
  invalid_url: "not a valid address",
  empty_url: "without an address",
  over_item_limit: "over the limit of 100,000",
};

/** "3 already in your vault", most numerous first. Unknown codes are shown as sent. */
export function skipLines(skipped: Record<string, number>): string[] {
  return Object.entries(skipped)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, count]) => `${count} ${SKIP_REASONS[code] ?? code.replaceAll("_", " ")}`);
}

export type ExportFormat = { id: string; label: string; hint: string };

export const EXPORT_FORMATS: ExportFormat[] = [
  { id: "netscape-html", label: "Bookmarks HTML", hint: "Opens in every browser and most bookmark apps. Keeps folders, tags, notes and dates." },
  { id: "csv", label: "CSV", hint: "A spreadsheet, and Raindrop's import columns. Empty folders are not included." },
  { id: "astralsync-json", label: "AstralSync JSON", hint: "A complete copy of your folders, order, tags, notes and dates, to restore into another AstralSync." },
];

/** The download address. The session cookie signs the request; no token is put in the link. */
export function exportHref(format: string, folderId?: string): string {
  const search = new URLSearchParams({ format });
  if (folderId) search.set("folderId", folderId);
  return `/api/export?${search.toString()}`;
}

/** The message to show for a failed import step. The server's messages are already plain. */
export function importErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Try again.";
}
