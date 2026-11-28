import { normalizeServerUrl, type ExtensionConfig } from "./config";
import { isPaired } from "./vault";

/**
 * Import a bookmarks file into the vault (R19). The extension only uploads the
 * file to the server with its device key; it never writes imported bookmarks
 * into the browser. Sync carries them into the sync folder afterwards.
 *
 * Texts shown to the owner are fixed here, never the server's, and never contain
 * an address, a title or a file name.
 */

export type ImportFailCode =
  | "not_paired"
  | "unreachable"
  | "rejected_key"
  | "unknown_format"
  | "unreadable_file"
  | "file_too_large"
  | "empty_file"
  | "preview_expired"
  | "nothing_to_import"
  | "too_deep"
  | "not_found"
  | "already_undone"
  | "server";

const MESSAGES: Record<ImportFailCode, string> = {
  not_paired: "This browser is not paired yet. Pair it above first.",
  unreachable: "Could not reach the vault. Check the server address and your connection.",
  rejected_key: "The vault rejected this browser's key. Pair it again above.",
  unknown_format: "This file is not a supported bookmark export. Choose its format by hand, or try another file.",
  unreadable_file: "The file could not be read as that format. Choose another format, or another file.",
  file_too_large: "The file is larger than the vault's import limit.",
  empty_file: "The file is empty.",
  preview_expired: "The preview expired. Choose the file again.",
  nothing_to_import: "There is nothing new to import from this file.",
  too_deep: "That folder is nested too deeply to import into.",
  not_found: "That import or folder no longer exists in the vault.",
  already_undone: "This import was already undone.",
  server: "The vault refused or could not handle the request.",
};

export function importMessage(code: ImportFailCode): string {
  return MESSAGES[code];
}

export class ImportError extends Error {
  readonly code: ImportFailCode;
  constructor(code: ImportFailCode) {
    super(MESSAGES[code]);
    this.name = "ImportError";
    this.code = code;
  }
}

export type ImportFormat = { id: string; label: string };

export type ImportPreview = {
  previewId: string;
  format: ImportFormat;
  formats: ImportFormat[];
  counts: { folders: number; total: number; new: number; tags: number; skipped: Record<string, number> };
  samples: Array<{ title: string; url: string; folder: string }>;
};

export type ImportResult = { id: string; rootFolderId: string; folders: number; bookmarks: number; duplicates: number };

/** Maps the server's error code and status to one of ours. */
export function failFor(status: number, serverCode: string): ImportFailCode {
  switch (serverCode) {
    case "unknown_format":
    case "unreadable_file":
    case "file_too_large":
    case "preview_expired":
    case "nothing_to_import":
      return serverCode;
    case "conflict":
      return "already_undone";
    case "not_found":
      return "not_found";
  }
  if (status === 401 || status === 403) return "rejected_key";
  if (status === 413) return "file_too_large";
  if (status === 410) return "preview_expired";
  if (status === 404) return "not_found";
  if (status === 409) return "already_undone";
  if (status === 400) return "too_deep"; // only the folder depth check answers 400 once the file is non-empty
  return "server";
}

async function call<T>(
  config: ExtensionConfig,
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<T> {
  if (!isPaired(config)) throw new ImportError("not_paired");
  let response: Response;
  try {
    response = await fetchImpl(`${normalizeServerUrl(config.serverUrl)}${path}`, {
      ...init,
      headers: { accept: "application/json", authorization: `Bearer ${config.deviceToken}`, ...init.headers },
    });
  } catch {
    throw new ImportError("unreachable");
  }
  if (!response.ok) {
    let code = "";
    try {
      code = ((await response.json()) as { error?: { code?: string } }).error?.code ?? "";
    } catch {
      /* not JSON: the status decides */
    }
    throw new ImportError(failFor(response.status, code));
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new ImportError("server");
  }
}

/** Uploads the file and returns what an import would do. Writes nothing. */
export async function previewImport(
  config: ExtensionConfig,
  file: Blob,
  options: { format?: string; parentId?: string } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<ImportPreview> {
  if (file.size === 0) throw new ImportError("empty_file");
  const search = new URLSearchParams();
  if (options.format) search.set("format", options.format);
  if (options.parentId) search.set("parentId", options.parentId);
  const suffix = search.size > 0 ? `?${search.toString()}` : "";
  return call<ImportPreview>(
    config,
    `/api/import/preview${suffix}`,
    { method: "POST", headers: { "content-type": "application/octet-stream" }, body: file },
    fetchImpl,
  );
}

export async function applyImport(
  config: ExtensionConfig,
  previewId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ImportResult> {
  const body = await call<{ import: ImportResult }>(
    config,
    "/api/import",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ previewId }) },
    fetchImpl,
  );
  return body.import;
}

export async function undoImport(
  config: ExtensionConfig,
  id: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ bookmarks: number; folders: number }> {
  const body = await call<{ undone: { bookmarks: number; folders: number } }>(
    config,
    `/api/import/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    fetchImpl,
  );
  return body.undone;
}

const SKIP_REASONS: Record<string, string> = {
  already_in_vault: "already in your vault",
  repeated_in_file: "repeated in the file",
  unsupported_scheme: "not an http or https address",
  invalid_url: "not a valid address",
  empty_url: "without an address",
  over_item_limit: "over the limit of 100,000",
};

/** "3 already in your vault", most numerous first. */
export function skipLines(skipped: Record<string, number>): string[] {
  return Object.entries(skipped)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, count]) => `${count} ${SKIP_REASONS[code] ?? code.replaceAll("_", " ")}`);
}
