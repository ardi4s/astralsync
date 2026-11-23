type KeyLike = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey"> & { target: EventTarget | null };

function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.tagName !== "string") return false;
  if (element.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName);
}

/** "/" focuses the top-bar search, unless you are already typing somewhere. */
export function isSearchShortcut(event: KeyLike): boolean {
  if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return false;
  return !isTyping(event.target);
}
