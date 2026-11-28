import { AppWindow, Bookmark, History, Inbox as StashIcon, MonitorSmartphone, PanelsTopLeft, Search, Settings, Share, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { folderIcon, glass, glyph, layer, outline, rim, solid } from "./FolderIcon.styles";

export type FolderKind =
  | "folder"
  | "stash"
  | "bookmarks"
  | "browsers"
  | "history"
  | "tabs"
  | "devices"
  | "share"
  | "deleted"
  | "search"
  | "settings";

type Tint = "primary" | "attention" | "live";

/** Which symbol and colour each kind wears: yellow for what needs a look, green for data moving between planes. */
export const FOLDER_KINDS: Record<FolderKind, { icon: LucideIcon; tint: Tint }> = {
  folder: { icon: Bookmark, tint: "primary" },
  bookmarks: { icon: Bookmark, tint: "primary" },
  stash: { icon: StashIcon, tint: "attention" },
  browsers: { icon: AppWindow, tint: "live" },
  history: { icon: History, tint: "primary" },
  tabs: { icon: PanelsTopLeft, tint: "primary" },
  devices: { icon: MonitorSmartphone, tint: "live" },
  share: { icon: Share, tint: "primary" },
  deleted: { icon: Trash2, tint: "primary" },
  search: { icon: Search, tint: "primary" },
  settings: { icon: Settings, tint: "primary" },
};

/** The folder silhouette (tab on the left, an S-curve down to the right part) and the solid shape behind it. */
export const FOLDER_OUTLINE =
  "M22 10H74C86 10 92 14 98 22L104 31C108 36 112 37 120 37H186C196 37 205 45 205 55V142C205 152 196 160 186 160H22C12 160 4 152 4 142V28C4 18 12 10 22 10Z";
const SOLID =
  "M44 30H97Q97 20 107 20H174Q186 20 186 32V134Q186 148 170 148H44Q30 148 30 134V44Q30 30 44 30Z";
const RIM = "M24 11.6H74C85.5 11.6 91 15.5 96.8 23.2L102.6 32C106.5 37 110.5 38.6 120 38.6H186";

/** Decorative: the name next to it says what it is. */
export function FolderIcon({ kind = "folder", className }: { kind?: FolderKind; className?: string }): ReactNode {
  const { icon: Icon, tint } = FOLDER_KINDS[kind];
  return (
    <span className={cn(folderIcon(), className)} data-kind={kind} aria-hidden="true">
      <svg className={layer()} viewBox="0 0 210 180" focusable="false">
        <path className={solid({ tint })} d={SOLID} />
      </svg>
      <i className={glass()} />
      <svg className={layer()} viewBox="0 0 210 180" focusable="false">
        <path className={outline()} d={FOLDER_OUTLINE} />
        <path className={rim()} d={RIM} />
      </svg>
      <span className={glyph({ tint })}>
        <Icon className="size-full" strokeWidth={2.1} />
      </span>
    </span>
  );
}

/**
 * The clip for the glass layer, normalised to the 210×180 box. Render once near the
 * top of the phone shell; every FolderIcon refers to it by id.
 */
export function FolderClipDefs(): ReactNode {
  return (
    <svg width="0" height="0" className="pointer-events-none absolute" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="as-folder-clip" clipPathUnits="objectBoundingBox">
          <path transform="scale(0.0047619 0.0055556)" d={FOLDER_OUTLINE} />
        </clipPath>
      </defs>
    </svg>
  );
}
