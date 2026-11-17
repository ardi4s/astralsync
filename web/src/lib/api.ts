import type {
  BookmarkListResponse,
  CreateBookmarkInput,
  CreateBookmarkResponse,
  DevicesResponse,
  Folder,
  HistoryResponse,
  MeResponse,
  OverviewResponse,
  PairingCodeResponse,
  PromoteResponse,
  TabsResponse,
} from "./types";

let csrfToken: string | null = null;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type ErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
  };
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  headers.set("accept", "application/json");

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? ((await response.json()) as T | ErrorEnvelope)
    : null;

  if (!response.ok) {
    const envelope = payload as ErrorEnvelope | null;
    throw new ApiError(
      response.status,
      envelope?.error?.code ?? "request_failed",
      envelope?.error?.message ?? `Request failed with status ${response.status}`,
    );
  }

  return payload as T;
}

async function mutation<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!csrfToken) {
    await getMe();
  }
  const headers = new Headers(init.headers);
  if (csrfToken) {
    headers.set("x-csrf-token", csrfToken);
  }
  return request<T>(path, { ...init, headers });
}

export async function getMe(): Promise<MeResponse> {
  const me = await request<MeResponse>("/api/auth/me");
  csrfToken = me.csrfToken;
  return me;
}

export async function login(token: string): Promise<MeResponse> {
  const me = await request<MeResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
  csrfToken = me.csrfToken;
  return me;
}

export async function logout(): Promise<void> {
  await mutation("/api/auth/logout", { method: "POST" });
  csrfToken = null;
}

export async function getOverview(): Promise<OverviewResponse> {
  return request<OverviewResponse>("/api/overview");
}

export async function getBookmarks(params: {
  q?: string;
  folderId?: string;
}): Promise<BookmarkListResponse> {
  const search = new URLSearchParams();
  if (params.q?.trim()) search.set("q", params.q.trim());
  if (params.folderId) search.set("folder", params.folderId);
  const suffix = search.size > 0 ? `?${search.toString()}` : "";
  return request<BookmarkListResponse>(`/api/bookmarks${suffix}`);
}

export async function getFolders(): Promise<{ folders: Folder[] }> {
  return request<{ folders: Folder[] }>("/api/folders");
}

export async function createBookmark(
  input: CreateBookmarkInput,
): Promise<CreateBookmarkResponse> {
  return mutation<CreateBookmarkResponse>("/api/bookmarks", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getHistory(): Promise<HistoryResponse> {
  return request<HistoryResponse>("/api/history?limit=100");
}

export async function promoteHistory(id: string): Promise<PromoteResponse> {
  return mutation<PromoteResponse>(`/api/history/${encodeURIComponent(id)}/promote`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getTabs(): Promise<TabsResponse> {
  return request<TabsResponse>("/api/tabs");
}

export async function promoteTab(id: string): Promise<PromoteResponse> {
  return mutation<PromoteResponse>(`/api/tabs/${encodeURIComponent(id)}/promote`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getDevices(): Promise<DevicesResponse> {
  return request<DevicesResponse>("/api/devices");
}

export async function createPairingCode(): Promise<PairingCodeResponse> {
  return mutation<PairingCodeResponse>("/api/devices/pairing-code", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function revokeDevice(id: string): Promise<void> {
  await mutation(`/api/devices/${encodeURIComponent(id)}`, { method: "DELETE" });
}
