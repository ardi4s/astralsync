export type Owner = {
  id: string;
  name: string;
};

export type Folder = {
  id: string;
  name: string;
  parentId: string | null;
  systemKind: "bar" | "menu" | "other" | "mobile" | "inbox" | "custom";
  count: number;
};

export type TagSource = "manual" | "ai";

export type BookmarkTag = {
  name: string;
  source: TagSource;
};

export type Bookmark = {
  id: string;
  title: string;
  url: string;
  description: string;
  faviconUrl: string;
  coverUrl: string;
  folderId: string;
  folderName: string;
  tags: BookmarkTag[];
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type HistoryEvent = {
  id: string;
  url: string;
  title: string;
  visitedAt: string;
  deviceId: string;
  deviceName: string;
};

export type ActiveTab = {
  id: string;
  url: string;
  title: string;
  deviceId: string;
  deviceName: string;
  lastSeenAt: string;
  active: boolean;
};

export type Device = {
  id: string;
  name: string;
  browser: string;
  platform: string;
  lastSeenAt: string | null;
  online: boolean;
  capabilities: string[];
};

export type BookmarkListResponse = {
  bookmarks: Bookmark[];
  folders: Folder[];
  total: number;
};

export type HistoryResponse = {
  events: HistoryEvent[];
};

export type TabsResponse = {
  tabs: ActiveTab[];
};

export type DevicesResponse = {
  devices: Device[];
};

export type OverviewResponse = {
  counts: {
    bookmarks: number;
    history: number;
    tabs: number;
    devices: number;
  };
  recentBookmarks: Bookmark[];
  recentHistory: HistoryEvent[];
  devices: Device[];
  lastSyncAt: string | null;
};

export type MeResponse = {
  owner: Owner;
  csrfToken: string;
  demo: boolean;
};

export type CreateBookmarkInput = {
  url: string;
  title?: string;
  folderId?: string;
};

export type UpdateBookmarkInput = {
  title: string;
  description: string;
  folderId: string;
  tags: { name: string; source: string }[];
};

export type CreateBookmarkResponse = {
  bookmark: Bookmark;
  created: boolean;
};

export type PromoteResponse = {
  bookmark: Bookmark;
  created: boolean;
};

export type PairingCodeResponse = {
  code: string;
  expiresAt: string;
};

export type GetBookmarksParams = {
  q?: string;
  folderId?: string;
  sort?: string;
};
