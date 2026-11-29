import type { ReactNode } from "react";
import { Modal } from "../../ui/Modal";
import { key, keys, list, rowItem } from "./ShortcutsDialog.styles";

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

/** The keyboard shortcuts of the web dashboard. The phone has none, so it never opens there. */
export const SHORTCUTS: Array<{ label: string; keys: string[] }> = [
  { label: "Search this page", keys: ["/"] },
  { label: "Command palette", keys: [MOD, "K"] },
  { label: "Show or hide the sidebar", keys: [MOD, "B"] },
  { label: "This list", keys: ["?"] },
  { label: "Close a dialog or menu", keys: ["Esc"] },
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }): ReactNode {
  return (
    <Modal open={open} title="Keyboard shortcuts" onClose={onClose}>
      <ul className={list()}>
        {SHORTCUTS.map((shortcut) => (
          <li key={shortcut.label} className={rowItem()}>
            <span>{shortcut.label}</span>
            <span className={keys()}>
              {shortcut.keys.map((name) => (
                <kbd key={name} className={key()}>
                  {name}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
