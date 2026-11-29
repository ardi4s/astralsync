type KeyLike = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey"> & { shiftKey?: boolean; target: EventTarget | null };

export function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.tagName !== "string") return false;
  if (element.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName);
}

/** "/" focuses the top-bar search, unless you are already typing somewhere. */
export function isSearchShortcut(event: KeyLike): boolean {
  if (event.key !== "/" || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return false;
  return !isTyping(event.target);
}

/** "?" opens the shortcut list, unless you are typing somewhere. */
export function isHelpShortcut(event: KeyLike): boolean {
  // Some keyboards and tools report Shift+/ as "/" with shift held, others as "?".
  const question = event.key === "?" || (event.key === "/" && event.shiftKey === true);
  if (!question || event.metaKey || event.ctrlKey || event.altKey) return false;
  return !isTyping(event.target);
}
