/** The vault's Library page for one folder ("stash" is the Stash), for "Save and open". */
export function libraryUrl(serverUrl: string, folderId: string): string {
  const base = serverUrl.replace(/\/+$/, "");
  return `${base}/bookmarks?folder=${encodeURIComponent(folderId || "stash")}`;
}
