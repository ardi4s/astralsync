import { describe, expect, it } from "vitest";
import { FailsafeError, syncBookmarks, type SyncOptions } from "./engine";
import { DeletionGuardError } from "./serverApi";
import { MemoryStateStore } from "./state";
import { FakeLocal } from "./testing/fakeLocal";
import { FakeServer } from "./testing/fakeServer";

/** Small seeded generator so a failing run can be replayed from its seed. */
function rng(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(list: T[]): T | undefined => list[Math.floor(next() * list.length)],
    chance: (p: number) => next() < p,
  };
}

type Rng = ReturnType<typeof rng>;

const SYSTEM_TITLES = new Set(["Bookmarks bar", "Other bookmarks", "Inbox", "Mobile bookmarks"]);

type Device = { name: string; local: FakeLocal; store: MemoryStateStore; runs: number };

class World {
  server = new FakeServer();
  devices: Device[] = [];
  log: string[] = [];
  /** Addresses that were added and never replaced; with deletions off every one must survive. */
  expectedUrls = new Set<string>();
  approvals = 0;
  private counter = 0;

  constructor(
    private readonly random: Rng,
    private readonly deletes: boolean,
    count = 2,
  ) {
    for (let i = 0; i < count; i++) {
      this.devices.push({ name: `dev${i}`, local: new FakeLocal(), store: new MemoryStateStore(), runs: 0 });
    }
  }

  private unique(prefix: string): string {
    this.counter += 1;
    return `${prefix}${this.counter}`;
  }

  async sync(device: Device, options: Partial<SyncOptions> = {}) {
    const run = () => {
      device.runs += 1;
      return syncBookmarks(
        { local: device.local, server: this.server.api(device.name), store: device.store },
        { deletes: this.deletes, runId: `${device.name}-${device.runs}`, ...options },
      );
    };
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof DeletionGuardError) && !(error instanceof FailsafeError)) throw error;
      // The vault wants the owner's approval for a large deletion; here the owner agrees.
      this.approvals += 1;
      options = { ...options, confirmDeletes: true };
      return run();
    }
  }

  /** One random edit by a person in a browser. */
  browserEdit(device: Device): void {
    const { local } = device;
    const { random } = this;
    const nodes = local.all();
    const folders = nodes.filter((node) => node.kind === "folder");
    const items = nodes.filter((node) => !SYSTEM_TITLES.has(node.title));
    const parentIds = [local.rootId, ...folders.map((folder) => folder.id)];
    const depthOf = (id: string): number => {
      let depth = 0;
      for (let cur = id; cur !== local.rootId; ) {
        depth += 1;
        cur = nodes.find((node) => node.id === cur)?.parent ?? local.rootId;
        if (depth > 20) break;
      }
      return depth;
    };

    const action = random.int(9);
    try {
      if (action <= 1) {
        const parent = random.pick(parentIds)!;
        const title = this.unique("b");
        local.addBookmark(title, `https://example.com/${title}`, parent);
        this.expectedUrls.add(`https://example.com/${title}`);
        this.log.push(`${device.name}: add bookmark ${title}`);
      } else if (action === 2) {
        const parent = random.pick(parentIds.filter((id) => depthOf(id) < 4))!;
        const title = this.unique("f");
        local.addFolder(title, parent);
        this.log.push(`${device.name}: add folder ${title}`);
      } else if (action === 3 && items.length > 0) {
        const node = random.pick(items)!;
        const title = this.unique("r");
        local.rename(node.id, title);
        this.log.push(`${device.name}: rename ${node.title} -> ${title}`);
      } else if (action === 4 && items.length > 0) {
        const node = random.pick(items)!;
        const target = random.pick(parentIds)!;
        local.moveTo(node.id, target, random.int(4));
        this.log.push(`${device.name}: move ${node.title} -> ${target}`);
      } else if (action === 5 && items.length > 0) {
        const node = random.pick(items.filter((n) => n.kind === "bookmark"));
        if (node) {
          const url = `https://example.com/${this.unique("u")}`;
          // Two devices may edit one bookmark's address; only one wins, so edited ones carry no expectation.
          this.expectedUrls.delete(node.url);
          local.setUrl(node.id, url);
          this.log.push(`${device.name}: url ${node.title}`);
        }
      } else if (action === 6 && items.length > 0 && this.deletes) {
        const node = random.pick(items)!;
        local.delete(node.id);
        this.log.push(`${device.name}: delete ${node.title}`);
      } else if (action === 7 && items.length > 0) {
        const node = random.pick(items)!;
        local.moveTo(node.id, node.parent!, random.int(5));
        this.log.push(`${device.name}: reorder ${node.title}`);
      } else if (action === 8) {
        // The user meddles with a system folder.
        const system = random.pick(folders.filter((folder) => SYSTEM_TITLES.has(folder.title)));
        if (system) {
          local.rename(system.id, this.unique("sys"));
          this.log.push(`${device.name}: rename system folder`);
        }
      }
    } catch (error) {
      this.log.push(`${device.name}: edit refused (${(error as Error).message})`);
    }
  }

  /** One random edit in the dashboard. */
  dashboardEdit(): void {
    const { server, random } = this;
    const rows = server.liveRows();
    const custom = rows.filter((row) => row.system === "");
    const folders = rows.filter((row) => row.kind === "folder");
    const depthOf = (id: string | null): number => {
      let depth = 0;
      for (let cur = id; cur !== null; cur = server.rows.get(cur)?.parent ?? null) {
        depth += 1;
        if (depth > 20) break;
      }
      return depth;
    };
    const descendants = (id: string): Set<string> => {
      const out = new Set<string>([id]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const row of rows) {
          if (row.parent && out.has(row.parent) && !out.has(row.id)) {
            out.add(row.id);
            grew = true;
          }
        }
      }
      return out;
    };

    const action = random.int(8);
    if (action <= 1) {
      const folder = random.pick(folders)!;
      const title = this.unique("d");
      server.addBookmark(title, `https://example.com/${title}`, folder.id);
      this.expectedUrls.add(`https://example.com/${title}`);
      this.log.push(`dashboard: add bookmark ${title}`);
    } else if (action === 2) {
      const parent = random.pick(folders.filter((row) => depthOf(row.id) < 4))!;
      const title = this.unique("df");
      server.addFolder(title, parent.id);
      this.log.push(`dashboard: add folder ${title}`);
    } else if (action === 3 && custom.length > 0) {
      const row = random.pick(custom)!;
      server.edit(row.id, { title: this.unique("dr") });
      this.log.push(`dashboard: rename ${row.title}`);
    } else if (action === 4 && custom.length > 0) {
      const row = random.pick(custom)!;
      const blocked = row.kind === "folder" ? descendants(row.id) : new Set<string>();
      const targets = folders.filter(
        (folder) => !blocked.has(folder.id) && depthOf(folder.id) + (row.kind === "folder" ? 2 : 0) < 6,
      );
      const target = random.pick(targets);
      if (target) {
        server.edit(row.id, { parent: target.id });
        this.log.push(`dashboard: move ${row.title} -> ${target.title}`);
      }
    } else if (action === 5 && custom.length > 0 && this.deletes) {
      const row = random.pick(custom)!;
      server.remove(row.id);
      this.log.push(`dashboard: delete ${row.title}`);
    } else if (action === 6 && custom.length > 0) {
      const row = random.pick(custom)!;
      server.touch(row.id);
      this.log.push(`dashboard: touch ${row.title}`);
    } else if (action === 7) {
      const folder = random.pick(folders)!;
      const kids = server
        .liveRows()
        .filter((row) => row.parent === folder.id)
        .map((row) => row.id);
      for (let i = kids.length - 1; i > 0; i--) {
        const j = random.int(i + 1);
        [kids[i], kids[j]] = [kids[j]!, kids[i]!];
      }
      server.reorder(folder.id, kids);
      this.log.push(`dashboard: reorder ${folder.title}`);
    }
  }

  /** Addresses that went missing from the vault. */
  lost(): string[] {
    const have = new Set(this.server.liveRows().map((row) => row.url));
    return [...this.expectedUrls].filter((url) => !have.has(url));
  }

  async converge(): Promise<string | null> {
    for (let pass = 1; pass <= 4; pass++) {
      for (const device of this.devices) await this.sync(device);
      const shapes = this.devices.map((device) => device.local.shape());
      const vault = this.server.shape();
      if (shapes.every((shape) => shape === vault)) return null;
    }
    return [
      `server: ${this.server.shape()}`,
      ...this.devices.map((device) => `${device.name}: ${device.local.shape()}`),
    ].join("\n");
  }
}

async function scenario(seed: number, deletes: boolean, rounds: number): Promise<number> {
  const random = rng(seed);
  const world = new World(random, deletes);
  const failure = await world.converge(); // first run: pull the vault's folders
  expect(failure).toBeNull();

  for (let round = 1; round <= rounds; round++) {
    const edits = 1 + random.int(5);
    for (let i = 0; i < edits; i++) {
      const who = random.int(3);
      if (who === 2) world.dashboardEdit();
      else world.browserEdit(world.devices[who]!);
    }
    const diverged = await world.converge();
    if (diverged) {
      throw new Error(
        `seed ${seed} (deletes ${deletes}) did not converge in round ${round}\n${world.log.slice(-12).join("\n")}\n${diverged}`,
      );
    }
    if (!deletes) {
      const lost = world.lost();
      if (lost.length > 0) {
        throw new Error(`seed ${seed} lost ${lost.join(", ")} in round ${round}\n${world.log.slice(-12).join("\n")}`);
      }
    }
  }
  // The scenario must have done real work.
  const work = world.log.filter((line) => !line.includes("refused")).length;
  expect(work).toBeGreaterThanOrEqual(rounds / 2);
  return work;
}

// CONVERGENCE_SEEDS / CONVERGENCE_ROUNDS widen the search, e.g. 800 and 14 before a release.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEEDS = Number(env.CONVERGENCE_SEEDS ?? 80);
const ROUNDS = Number(env.CONVERGENCE_ROUNDS ?? 8);

describe("convergence", () => {
  it("two browsers and the dashboard end up identical, without deletions", { timeout: 300_000 }, async () => {
    let work = 0;
    for (let seed = 1; seed <= SEEDS; seed++) work += await scenario(seed, false, ROUNDS);
    expect(work).toBeGreaterThan(1500);
  });

  it("two browsers and the dashboard end up identical, with deletions", { timeout: 300_000 }, async () => {
    let work = 0;
    for (let seed = 1; seed <= SEEDS; seed++) work += await scenario(seed, true, ROUNDS);
    expect(work).toBeGreaterThan(1500);
  });
});
