/**
 * Tells the extension's own bookmark writes apart from the user's.
 *
 * During a run every event is held. When the run ends, events for items the run
 * itself wrote are dropped; an event for anything else means the user changed
 * something meanwhile, and another run is due. Afterwards the IDs the run wrote
 * stay known for a short while, because the browser may deliver their events late.
 * There is no time window in which user edits are ignored.
 */
export class OwnWrites {
  private running = false;
  private held: string[] = [];
  private own = new Set<string>();
  private lateUntil = new Map<string, number>();
  private readonly lateMs: number;
  private readonly now: () => number;

  constructor(options: { lateMs?: number; now?: () => number } = {}) {
    this.lateMs = options.lateMs ?? 10_000;
    this.now = options.now ?? (() => Date.now());
  }

  begin(): void {
    this.running = true;
    this.held = [];
    this.own = new Set();
  }

  /** Call for every item the run creates, edits, moves or removes. */
  wrote(id: string): void {
    this.own.add(id);
  }

  /** Ends the run. Returns true when the user changed something while it ran. */
  end(): boolean {
    this.running = false;
    const until = this.now() + this.lateMs;
    for (const id of this.own) this.lateUntil.set(id, until);
    const userChanged = this.held.some((id) => !this.own.has(id));
    this.held = [];
    this.own = new Set();
    return userChanged;
  }

  /** A bookmark event arrived. Returns true when it should schedule a sync. */
  shouldSync(id: string): boolean {
    if (this.running) {
      this.held.push(id);
      return false;
    }
    const until = this.lateUntil.get(id);
    if (until !== undefined) {
      if (this.now() <= until) return false;
      this.lateUntil.delete(id);
    }
    return true;
  }
}
