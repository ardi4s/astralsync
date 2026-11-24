import { normalizeServerUrl, type ExtensionConfig } from "./config";

/** Why a call to the vault failed. Used for result texts, never for logging URLs. */
export type FailCode = "not_paired" | "unreachable" | "rejected_key" | "bad_url" | "not_found" | "server";

const MESSAGES: Record<FailCode, string> = {
  not_paired: "This browser is not paired yet. Pair it in Options.",
  unreachable: "Could not reach the vault. Check the server address and your connection.",
  rejected_key: "The vault rejected this browser's key. Pair it again in Options.",
  bad_url: "Only http and https addresses can be saved.",
  not_found: "That folder no longer exists in the vault.",
  server: "The vault refused or could not handle the request.",
};

export function failMessage(code: FailCode): string {
  return MESSAGES[code];
}

/** A failed call. The message is one of the fixed texts above: no URL, title or server text. */
export class VaultError extends Error {
  readonly code: FailCode;
  readonly status: number;

  constructor(code: FailCode, status = 0) {
    super(MESSAGES[code]);
    this.name = "VaultError";
    this.code = code;
    this.status = status;
  }
}

export function isPaired(config: ExtensionConfig): boolean {
  return Boolean(normalizeServerUrl(config.serverUrl) && config.deviceToken);
}

function codeForStatus(status: number): FailCode {
  if (status === 401 || status === 403) return "rejected_key";
  if (status === 404) return "not_found";
  if (status === 400 || status === 422) return "bad_url";
  return "server";
}

/**
 * One call to the vault with the device key. Throws `VaultError` only; a thrown
 * network error becomes `unreachable`.
 */
export async function vaultFetch<T>(
  config: ExtensionConfig,
  path: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  if (!isPaired(config)) throw new VaultError("not_paired");
  let response: Response;
  try {
    response = await fetchImpl(`${normalizeServerUrl(config.serverUrl)}${path}`, {
      ...init,
      headers: {
        accept: "application/json",
        ...(init.body ? { "content-type": "application/json" } : {}),
        authorization: `Bearer ${config.deviceToken}`,
        ...init.headers,
      },
    });
  } catch {
    throw new VaultError("unreachable");
  }
  if (!response.ok) throw new VaultError(codeForStatus(response.status), response.status);
  try {
    return (await response.json()) as T;
  } catch {
    throw new VaultError("server", response.status);
  }
}

/** Turns anything thrown into a code, so callers never show a raw error text. */
export function codeOf(error: unknown): FailCode {
  return error instanceof VaultError ? error.code : "server";
}
