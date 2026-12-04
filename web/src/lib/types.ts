export type Owner = {
  id: string;
  name: string;
};

export type Folder = {
  id: string;
  name: string;
  parentId: string | null;
  systemKind: "bar" | "menu" | "other" | "mobile" | "stash" | "custom";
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
  /** Short name of the site from the server ("Exness" for my.exness.com, or the address itself). */
  siteName: string;
  description: string;
  faviconUrl: string;
  coverUrl: string;
  folderId: string;
  folderName: string;
  tags: BookmarkTag[];
  createdAt: string;
  updatedAt: string;
  version: number;
  /** The paired browser that first saved this bookmark; empty for the dashboard and share target. */
  deviceId: string;
  deviceName: string;
};

export type HistoryEvent = {
  id: string;
  url: string;
  title: string;
  visitedAt: string;
  deviceId: string;
  deviceName: string;
  /** A live bookmark already has this address. */
  bookmarked: boolean;
};

export type ActiveTab = {
  id: string;
  url: string;
  title: string;
  deviceId: string;
  deviceName: string;
  lastSeenAt: string;
  active: boolean;
  /** A live bookmark already has this address. */
  bookmarked: boolean;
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

/** The owner's settings (`GET /api/settings`). */
export type AppSettings = {
  /** Visits older than this many days are deleted. */
  historyRetentionDays: number;
};

export type HistoryResponse = {
  events: HistoryEvent[];
  /** Every visit the vault holds, so a list can say "latest 500 of 688". */
  total: number;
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

/** The public demo account, shown on the sign-in page only when the server enables it (R16.11). */
export type DemoLogin = {
  email: string;
  password: string;
  /** How often the demo vault is reset; 0 when the server does not say. */
  resetMinutes: number;
};

export type CreateBookmarkInput = {
  url: string;
  title?: string;
  folderId?: string;
  /** Added to the bookmark; a link that is already saved keeps its tags and gains these. */
  tags?: BookmarkTag[];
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
  /** Only bookmarks with this tag (compared without case). */
  tag?: string;
  sort?: string;
};

/** A tag and how many bookmarks carry it (`GET /api/tags`, most used first). */
export type TagCount = {
  name: string;
  count: number;
};

export type TagsResponse = {
  tags: TagCount[];
};


export type DeletedBookmark = {
  id: string;
  title: string;
  url: string;
  deletedAt: string;
  folderName: string;
  /** false when the old folder is gone; a restore then lands in Stash. */
  folderExists: boolean;
};

export type DeletedBookmarksResponse = {
  bookmarks: DeletedBookmark[];
  retentionDays: number;
};

/** One importer the server knows (`POST /api/import/preview`). */
export type ImportFormat = { id: string; label: string };

export type ImportCounts = {
  folders: number;
  total: number;
  /** Bookmarks the import would add. */
  new: number;
  tags: number;
  /** Reason code to count: `already_in_vault`, `repeated_in_file`, `unsupported_scheme`, ... */
  skipped: Record<string, number>;
};

export type ImportPreview = {
  previewId: string;
  format: ImportFormat;
  /** Every format, for the "Format" menu. */
  formats: ImportFormat[];
  counts: ImportCounts;
  samples: Array<{ title: string; url: string; folder: string }>;
  expiresAt: string;
};

export type ImportResult = {
  id: string;
  rootFolderId: string;
  folders: number;
  bookmarks: number;
  duplicates: number;
};

export type ImportUndone = { bookmarks: number; folders: number };
