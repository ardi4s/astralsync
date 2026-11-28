/** "Showing the latest 500 of 688 visits." when the list is shorter than the vault; otherwise nothing. */
export function historyNote(shown: number, total: number | undefined): string | null {
  if (total === undefined || total <= shown) return null;
  return `Showing the latest ${shown} of ${total} visits.`;
}
