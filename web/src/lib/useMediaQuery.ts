import { useSyncExternalStore } from "react";

/** Narrow enough that the sidebar becomes a drawer and a bottom tab bar appears. */
export const MOBILE_SHELL_QUERY = "(max-width: 960px)";
/** Phone width: tables give way to lists and dialogs become bottom sheets. */
export const PHONE_QUERY = "(max-width: 640px)";
/** A finger, not a mouse, is the main pointer. */
export const COARSE_QUERY = "(pointer: coarse)";

function subscribe(query: string, onChange: () => void): () => void {
  const media = window.matchMedia(query);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => subscribe(query, onChange),
    () => window.matchMedia(query).matches,
    () => false,
  );
}
