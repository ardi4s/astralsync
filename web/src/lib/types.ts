export type Owner = {
  id: string;
  name: string;
};

export type Folder = {
  id: string;
  name: string;
  parentId: string | null;
  systemKind: "bar" | "menu" | "other" | "mobile" | "inbox" | "custom";
  position: number;
  version: number;
  count: number;
};

export type CreateFolderInput = {
  name: string;
  /** Omit or "" for the top level. */
  parentId?: string;
};

export type UpdateFolderInput = {
  name?: string;
  /** "" moves the folder to the top level. */
  parentId?: string;
  position?: number;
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
  /** Bookmark sync status the browser last reported; absent until it reports. */
  sync?: DeviceSync;
};

export type DeviceSync = {
  strategy: "merge" | "upload" | "download";
  notifyOnly: boolean;
  pending: number;
  ignored: number;
  needsReview: boolean;
  reportedAt: string;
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


export type DeletedBookmark = {
  id: string;
  title: string;
  url: string;
  deletedAt: string;
  folderName: string;
  /** false when the old folder is gone; a restore then lands in Inbox. */
  folderExists: boolean;
};

export type DeletedBookmarksResponse = {
  bookmarks: DeletedBookmark[];
  retentionDays: number;
};
