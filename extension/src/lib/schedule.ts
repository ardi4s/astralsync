/**
 * When to try again after a failed sync. Pure, so it can be tested.
 *
 * Each failure in a row doubles the wait, from one minute up to an hour. A
 * success resets it. The owner pressing Sync now, or the browser coming back
 * online, ignores the wait.
 */

export type Backoff = {
  failures: number;
  /** Epoch ms before which automatic runs are skipped. 0 when there is no wait. */
  nextAt: number;
  /** navigator.onLine at the last check, to notice the browser coming back. */
  wasOnline: boolean;
};

export const BASE_DELAY_MS = 60_000;
export const MAX_DELAY_MS = 60 * 60_000;

export const NO_BACKOFF: Backoff = { failures: 0, nextAt: 0, wasOnline: true };

export function retryDelay(failures: number): number {
  if (failures <= 0) return 0;
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (failures - 1));
}

export function afterRun(previous: Backoff, ok: boolean, now: number): Backoff {
  if (ok) return { ...NO_BACKOFF, wasOnline: previous.wasOnline };
  const failures = previous.failures + 1;
  return { failures, nextAt: now + retryDelay(failures), wasOnline: previous.wasOnline };
}

export type Trigger = "manual" | "alarm" | "event" | "online";

/** Whether an automatic run may start now. */
export function shouldRun(backoff: Backoff, trigger: Trigger, now: number, online: boolean): boolean {
  if (trigger === "manual") return true;
  if (!online) return false;
  if (trigger === "online" || !backoff.wasOnline) return true; // just came back
  return now >= backoff.nextAt;
}
