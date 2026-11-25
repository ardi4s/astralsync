import type {
  BookmarkListResponse,
  CreateBookmarkInput,
  CreateBookmarkResponse,
  CreateFolderInput,
  DeletedBookmarksResponse,
  DevicesResponse,
  Folder,
  GetBookmarksParams,
  HistoryResponse,
  MeResponse,
  OverviewResponse,
  PairingCodeResponse,
  PromoteResponse,
  TabsResponse,
  UpdateBookmarkInput,
  UpdateFolderInput,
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

export async function login(email: string, password: string): Promise<MeResponse> {
  const me = await request<MeResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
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

export async function getBookmarks(params: GetBookmarksParams): Promise<BookmarkListResponse> {
  const search = new URLSearchParams();
  if (params.q?.trim()) search.set("q", params.q.trim());
  if (params.folderId) search.set("folder", params.folderId);
  if (params.sort) search.set("sort", params.sort);
  const suffix = search.size > 0 ? `?${search.toString()}` : "";
  return request<BookmarkListResponse>(`/api/bookmarks${suffix}`);
}

export async function getBookmark(id: string): Promise<{ bookmark: import("./types").Bookmark }> {
  return request<{ bookmark: import("./types").Bookmark }>(`/api/bookmarks/${encodeURIComponent(id)}`);
}

export async function updateBookmark(id: string, input: UpdateBookmarkInput): Promise<{ bookmark: import("./types").Bookmark }> {
  return mutation<{ bookmark: import("./types").Bookmark }>(`/api/bookmarks/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteBookmark(id: string): Promise<void> {
  await mutation(`/api/bookmarks/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getDeletedBookmarks(): Promise<DeletedBookmarksResponse> {
  return request<DeletedBookmarksResponse>("/api/bookmarks/deleted");
}

export async function restoreBookmark(id: string): Promise<{ bookmark: import("./types").Bookmark }> {
  return mutation<{ bookmark: import("./types").Bookmark }>(
    `/api/bookmarks/${encodeURIComponent(id)}/restore`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function bulkDeleteBookmarks(ids: string[]): Promise<{ deleted: number }> {
  return mutation<{ deleted: number }>("/api/bookmarks/bulk-delete", {
    method: "POST",
    body: JSON.stringify({ ids }),
  });
}

export async function fetchBookmarkMetadata(id: string): Promise<void> {
  await mutation(`/api/bookmarks/${encodeURIComponent(id)}/fetch-metadata`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getFolders(): Promise<{ folders: Folder[] }> {
  return request<{ folders: Folder[] }>("/api/folders");
}

export async function createFolder(input: CreateFolderInput): Promise<{ folder: Folder }> {
  return mutation<{ folder: Folder }>("/api/folders", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateFolder(id: string, input: UpdateFolderInput): Promise<{ folder: Folder }> {
  return mutation<{ folder: Folder }>(`/api/folders/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

/** Moves the folder's contents to Inbox before removing it. */
export async function deleteFolder(id: string): Promise<void> {
  await mutation(`/api/folders/${encodeURIComponent(id)}`, { method: "DELETE" });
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
