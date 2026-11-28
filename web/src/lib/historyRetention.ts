/** The choices offered for how long history is kept, in days. The server accepts 1 to 365. */
export const RETENTION_PRESETS = [1, 7, 30, 90] as const;

export function retentionLabel(days: number): string {
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/**
 * The options of the control: the presets, plus the current value when it is not one of them
 * (the server's own default can be, for example, 60 days), so the control always shows the truth.
 */
export function retentionOptions(current: number | undefined): Array<{ value: string; label: string }> {
  const days: number[] = [...RETENTION_PRESETS];
  if (current !== undefined && !days.includes(current)) {
    days.push(current);
    days.sort((a, b) => a - b);
  }
  return days.map((d) => ({ value: String(d), label: retentionLabel(d) }));
}
