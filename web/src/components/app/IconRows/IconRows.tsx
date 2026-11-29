import { ChevronRight, MonitorSmartphone, Settings, Trash2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { chevron, copy, note, row, rows } from "../FolderRows/FolderRows.styles";
import { PressPushLink } from "../../ui/Pressable";
import { destination, symbol } from "./IconRows.styles";

export type IconRowKind = "devices" | "deleted" | "settings";
export type IconRow = { to: string; kind: IconRowKind; title: string; subtitle?: string };

const ICONS: Record<IconRowKind, LucideIcon> = {
  devices: MonitorSmartphone,
  deleted: Trash2,
  settings: Settings,
};

/** The same flat row as the folder list, for destinations (More), with a plain symbol instead of a folder. */
export function IconRows({ items, label }: { items: IconRow[]; label: string }): ReactNode {
  return (
    <ul className={rows()} aria-label={label}>
      {items.map((item) => {
        const Icon = ICONS[item.kind];
        return (
          <li key={item.to} data-appear="">
            <PressPushLink className={row()} to={item.to}>
              <span className={symbol()} data-symbol={item.kind} aria-hidden="true">
                <Icon size={24} strokeWidth={1.75} />
              </span>
              <span className={copy()}>
                <span className={destination()}>{item.title}</span>
                {item.subtitle ? <span className={note()}>{item.subtitle}</span> : null}
              </span>
              <ChevronRight size={20} aria-hidden="true" className={chevron()} />
            </PressPushLink>
          </li>
        );
      })}
    </ul>
  );
}
