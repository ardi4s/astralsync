import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, FolderTree, Link2, RefreshCw, Unplug } from "lucide-react";
import { rootChoices, warningText, type RootChoice, type TreeNode } from "../../src/lib/rootPicker";
import { clearLog, readLog, type LogEntry } from "../../src/lib/syncLog";
import { readFolders } from "../../src/lib/folderCache";
import { ImportSection } from "./ImportSection";
import {
  DEFAULT_CONFIG,
  getConfig,
  getStatus,
  normalizeServerUrl,
  saveConfig,
  type ExtensionConfig,
  type SyncStatus,
  type SyncStrategy,
} from "../../src/lib/config";

type PairResponse = {
  apiKey: string;
  device: { id: string; name: string };
};

function browserName(): string {
  const ua = navigator.userAgent;
  if (ua.includes("Firefox")) return "Firefox";
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("Chrome")) return "Chrome";
  if (ua.includes("Safari")) return "Safari";
  return "Browser";
}

function platformName(): string {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad/i.test(ua)) return "iOS";
  if (/Mac/i.test(ua)) return "macOS";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Linux/i.test(ua)) return "Linux";
  return "Unknown";
}

/** Sync direction choices, in the order of the segmented control. */
const STRATEGIES: Array<{ value: SyncStrategy; label: string; description: string }> = [
  { value: "merge", label: "Both ways", description: "Merge changes from here and elsewhere." },
  { value: "upload", label: "Send only", description: "This browser is the source; changes made elsewhere are undone." },
  { value: "download", label: "Receive only", description: "The vault is the source; changes made here are undone." },
];

export function Options() {
  const [config, setConfig] = useState<ExtensionConfig>(DEFAULT_CONFIG);
  const [serverUrl, setServerUrl] = useState(DEFAULT_CONFIG.serverUrl);
  const [code, setCode] = useState("");
  const [name, setName] = useState(`${browserName()} on ${platformName()}`);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    void getConfig().then((next) => {
      setConfig(next);
      setServerUrl(next.serverUrl);
    });
    void loadRoots();
    void refreshLog();
    void loadFolderInfo();
  }, []);

  // ---- quick save folders ----
  const [folderInfo, setFolderInfo] = useState<{ count: number; checkedAt: string | null } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function loadFolderInfo() {
    const cache = await readFolders();
    setFolderInfo({ count: cache.folders.length, checkedAt: cache.checkedAt });
  }

  async function refreshFolderList() {
    setRefreshing(true);
    try {
      await browser.runtime.sendMessage({ type: "refresh-folders" });
      await loadFolderInfo();
    } finally {
      setRefreshing(false);
    }
  }

  // ---- log ----
  const [log, setLog] = useState<LogEntry[]>([]);
  const [lastStatus, setLastStatus] = useState<SyncStatus | null>(null);

  async function refreshLog() {
    const [entries, status] = await Promise.all([readLog(), getStatus()]);
    setLog(entries.slice(-20).reverse());
    setLastStatus(status);
  }

  function describeEntry(entry: LogEntry): string {
    const when = new Date(entry.at).toLocaleString();
    const pair = (counts?: { vault: number; browser: number }) =>
      counts ? `${counts.vault} vault, ${counts.browser} browser` : "";
    switch (entry.outcome) {
      case "synced":
        return `${when} · synced${entry.once ? ` (${entry.once === "upload" ? "push" : "pull"} once)` : ""} · changes ${pair(entry.changes)}${entry.conflicts ? ` · ${entry.conflicts} refused` : ""}${entry.firstRun ? " · first run" : ""}${entry.resumed ? " · resumed" : ""}`;
      case "planned":
        return `${when} · counted · waiting ${pair(entry.pending)}`;
      case "review":
        return `${when} · stopped for review (${entry.error}) · ${entry.pending?.vault ?? 0} deletions, ${entry.pending?.browser ?? 0} additions`;
      case "paused":
        return `${when} · paused after a cancelled review`;
      case "failed":
        return `${when} · failed (${entry.error ?? "unknown"})`;
    }
  }

  // ---- sync folder ----
  const [choices, setChoices] = useState<RootChoice[]>([]);
  const [rootChosen, setRootChosen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickedId, setPickedId] = useState("");
  const [confirming, setConfirming] = useState<RootChoice | null>(null);

  async function loadRoots() {
    if (!browser.bookmarks?.getTree) return;
    const stored = await browser.storage.local.get(["astralsync:bookmark-root", "astralsync:bookmark-root-chosen"]);
    const current = typeof stored["astralsync:bookmark-root"] === "string" ? stored["astralsync:bookmark-root"] : null;
    setRootChosen(stored["astralsync:bookmark-root-chosen"] === true);
    const tree = (await browser.bookmarks.getTree()) as TreeNode[];
    setChoices(rootChoices(tree, current));
  }

  const currentChoice = choices.find((choice) => choice.current) ?? null;

  async function useRoot(choice: RootChoice) {
    setBusy(true);
    setMessage("");
    try {
      const reply = (await browser.runtime.sendMessage({ type: "choose-root", id: choice.id })) as {
        ok: boolean;
        message?: string;
      };
      if (!reply.ok) throw new Error(reply.message ?? "Could not use that folder.");
      setOk(true);
      setMessage(`Bookmarks now sync in “${choice.path}”.`);
      setConfirming(null);
      setPicking(false);
      await loadRoots();
    } catch (error) {
      setOk(false);
      setMessage(error instanceof Error ? error.message : "Could not use that folder.");
    } finally {
      setBusy(false);
    }
  }

  async function backToDefault() {
    setBusy(true);
    try {
      await browser.runtime.sendMessage({ type: "reset-root" });
      setOk(true);
      setMessage("Bookmarks sync in the AstralSync folder again.");
      await loadRoots();
    } finally {
      setBusy(false);
    }
  }

  async function pair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setOk(false);
    setBusy(true);

    const base = normalizeServerUrl(serverUrl);
    try {
      if (!/^https?:\/\//i.test(base)) {
        throw new Error("Server URL must start with http:// or https://.");
      }
      if (code.trim().length < 6) {
        throw new Error("Enter the one-time pairing code from Devices.");
      }
      if (!name.trim()) throw new Error("Give this browser a name.");

      const response = await fetch(`${base}/api/devices/pair`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          browser: browserName(),
          platform: platformName(),
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(payload?.error?.message ?? `Pairing failed with status ${response.status}.`);
      }

      const result = (await response.json()) as PairResponse;
      const next = { ...config, serverUrl: base, deviceToken: result.apiKey };
      await saveConfig(next);
      setConfig(next);
      setServerUrl(base);
      setCode("");
      setOk(true);
      setMessage(`Paired as ${result.device.name}.`);
      void browser.runtime.sendMessage({ type: "sync-now" });
    } catch (error) {
      setOk(false);
      setMessage(error instanceof Error ? error.message : "Pairing failed.");
    } finally {
      setBusy(false);
    }
  }

  async function testConnection() {
    setBusy(true);
    setMessage("");
    setOk(false);
    const base = normalizeServerUrl(serverUrl);
    try {
      const response = await fetch(`${base}/api/overview`, {
        headers: { accept: "application/json", authorization: `Bearer ${config.deviceToken}` },
      });
      if (!response.ok) throw new Error(`Server returned ${response.status}.`);
      setOk(true);
      setMessage("Connection works. The dashboard API is reachable.");
    } catch (error) {
      setOk(false);
      setMessage(error instanceof Error ? error.message : "Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    const next = { ...config, deviceToken: "" };
    await saveConfig(next);
    setConfig(next);
    setOk(false);
    setMessage("Local device token cleared. Revoke the device on the server separately.");
  }

  async function toggleScope(
    field: "syncBookmarks" | "syncHistory" | "syncTabs",
    label: string,
  ) {
    const next = { ...config, [field]: !config[field] };
    // Update the controlled checkbox in the same event turn; awaiting storage
    // first lets React restore the old value and makes the toggle flicker.
    setConfig(next);
    await saveConfig(next);
    setOk(true);
    setMessage(`${label} ${next[field] ? "enabled" : "disabled"}.`);
    void browser.runtime.sendMessage({ type: "sync-now" });
  }

  async function setStrategy(strategy: SyncStrategy) {
    const next = { ...config, syncStrategy: strategy };
    setConfig(next);
    await saveConfig(next);
    setOk(true);
    setMessage(
      strategy === "merge"
        ? "Bookmarks sync both ways."
        : strategy === "upload"
          ? "This browser now sends only: changes made elsewhere are undone in the vault."
          : "This browser now receives only: changes made here are undone.",
    );
  }

  async function setNotifyOnly(value: boolean) {
    const next = { ...config, notifyOnly: value };
    setConfig(next);
    await saveConfig(next);
    setOk(true);
    setMessage(value ? "Automatic syncs now only count changes. Press Sync now to apply them." : "Automatic syncs apply changes again.");
    void browser.runtime.sendMessage({ type: "sync-now" });
  }

  return (
    <main className="page">
      <div className="brand">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M7 4v16M17 4v16" />
          <path d="M7 9h10M7 15h10" strokeDasharray="2 3" />
        </svg>
        AstralSync
      </div>

      <h1>Extension settings</h1>
      <p className="muted">
        Pair this browser with your self-hosted vault. Pairing exchanges a one-time code for a
        scoped device key.
      </p>

      {message ? (
        <p className={`status ${ok ? "ok" : "bad"}`} role="status">
          {message}
        </p>
      ) : null}

      <section className="panel" aria-labelledby="pair-heading">
        <h2 id="pair-heading">Pair this browser</h2>
        <form className="field" onSubmit={pair}>
          <div className="field">
            <label htmlFor="server-url">Server URL</label>
            <input
              id="server-url"
              type="url"
              value={serverUrl}
              onChange={(event) => setServerUrl(event.target.value)}
              placeholder="https://astral.example.com"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="pair-code">One-time code</label>
            <input
              id="pair-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="123456"
              maxLength={12}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="device-name">Browser name</label>
            <input
              id="device-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div className="row">
            <button className="primary" type="submit" disabled={busy}>
              <Link2 size={16} aria-hidden="true" />
              {busy ? "Pairing…" : "Pair device"}
            </button>
            {config.deviceToken ? (
              <button type="button" onClick={testConnection} disabled={busy}>
                <RefreshCw size={16} aria-hidden="true" /> Test connection
              </button>
            ) : null}
          </div>
        </form>
      </section>

      <section className="panel" aria-labelledby="status-heading">
        <h2 id="status-heading">Current device</h2>
        <p className="muted">
          {config.deviceToken
            ? "This browser has a local device key. The server stores only its hash."
            : "Not paired. Create a code on the Devices page of the dashboard."}
        </p>
        <p className="mono muted">{config.serverUrl}</p>
        <div className="row">
          {config.deviceToken ? (
            <button type="button" onClick={disconnect}>
              <Unplug size={16} aria-hidden="true" /> Clear local token
            </button>
          ) : (
            <span className="status muted">
              <CheckCircle2 size={14} aria-hidden="true" /> Waiting for pairing
            </span>
          )}
        </div>
      </section>

      <section className="panel" aria-labelledby="root-heading">
        <h2 id="root-heading">Sync folder</h2>
        <p className="muted">
          Bookmark sync creates, changes, moves and deletes items only inside this folder. Nothing
          outside it is read or touched.
        </p>
        <p className="mono" data-testid="current-root">
          {currentChoice
            ? `${currentChoice.path} · ${currentChoice.bookmarks} bookmarks, ${currentChoice.folders} folders`
            : "Chosen on the first sync: AstralSync under Other bookmarks."}
        </p>
        {!picking ? (
          <div className="row">
            <button type="button" onClick={() => setPicking(true)} disabled={busy || choices.length === 0}>
              <FolderTree size={16} aria-hidden="true" /> Choose another folder
            </button>
            {rootChosen ? (
              <button type="button" onClick={() => void backToDefault()} disabled={busy}>
                Use the AstralSync folder
              </button>
            ) : null}
          </div>
        ) : (
          <div className="field">
            <label htmlFor="root-folder">Folder to sync</label>
            <select
              id="root-folder"
              value={pickedId}
              onChange={(event) => {
                setPickedId(event.target.value);
                setConfirming(null);
              }}
            >
              <option value="">Select a folder…</option>
              {choices.map((choice) => (
                <option key={choice.id} value={choice.id} disabled={choice.current}>
                  {"\u00a0\u00a0".repeat(choice.depth)}
                  {choice.path.split(" / ").at(-1)}
                  {choice.current ? " (current)" : ""}
                </option>
              ))}
            </select>
            <div className="row">
              <button
                className="primary"
                type="button"
                disabled={!pickedId || busy}
                onClick={() => setConfirming(choices.find((choice) => choice.id === pickedId) ?? null)}
              >
                Continue
              </button>
              <button
                type="button"
                onClick={() => {
                  setPicking(false);
                  setConfirming(null);
                  setPickedId("");
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {confirming ? (
          <div className="root-confirm" role="alertdialog" aria-labelledby="root-confirm-title">
            <p id="root-confirm-title" style={{ margin: 0, fontWeight: 600 }}>
              Sync “{confirming.path}”?
            </p>
            <p className="muted" style={{ margin: 0 }}>
              It holds {confirming.bookmarks} bookmarks in {confirming.folders} folders. The first sync
              adds your vault's folders and bookmarks to it and sends what it holds to the vault.
              Nothing is deleted on that first sync. After it, a bookmark you create, change, move or
              delete in this folder does the same in your vault and in your other browsers.
            </p>
            {confirming.warnings.length > 0 ? (
              <ul className="muted">
                {confirming.warnings.map((warning) => (
                  <li key={warning}>{warningText(warning)}</li>
                ))}
              </ul>
            ) : null}
            <p className="muted" style={{ margin: 0 }}>
              Your current sync folder stays in the browser as it is.
            </p>
            <div className="row">
              <button className="primary" type="button" disabled={busy} onClick={() => void useRoot(confirming)}>
                {busy ? "Switching…" : "Sync this folder"}
              </button>
              <button type="button" onClick={() => setConfirming(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="panel" aria-labelledby="strategy-heading">
        <h2 id="strategy-heading">Sync direction</h2>
        <div className="field">
          <span id="sync-strategy-label">For this browser</span>
          <div
            className="segmented"
            id="sync-strategy"
            role="radiogroup"
            aria-labelledby="sync-strategy-label"
            style={{
              ["--seg-index" as string]: Math.max(0, STRATEGIES.findIndex((item) => item.value === config.syncStrategy)),
              ["--seg-count" as string]: STRATEGIES.length,
            }}
            onKeyDown={(event) => {
              const index = STRATEGIES.findIndex((item) => item.value === config.syncStrategy);
              const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const next = STRATEGIES[(index + step + STRATEGIES.length) % STRATEGIES.length];
              if (!next) return;
              void setStrategy(next.value);
              event.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
            }}
          >
            <span className="segmented__pill" aria-hidden="true" />
            {STRATEGIES.map((item) => (
              <button
                key={item.value}
                type="button"
                role="radio"
                data-value={item.value}
                className="segmented__item"
                aria-checked={config.syncStrategy === item.value}
                tabIndex={config.syncStrategy === item.value ? 0 : -1}
                onClick={() => void setStrategy(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="muted" aria-live="polite">
            {STRATEGIES.find((item) => item.value === config.syncStrategy)?.description}
          </p>
        </div>
        <p className="muted">
          A one-way direction starts after the first sync, which always merges and deletes nothing.
          Large changes still wait for your review.
        </p>
        <label className="check">
          <input
            type="checkbox"
            role="switch"
            className="as-switch"
            checked={config.notifyOnly}
            onChange={() => void setNotifyOnly(!config.notifyOnly)}
          />
          <span>
            <strong>Only tell me about changes</strong>
            <span className="muted">
              {" "}
              Automatic syncs count what is waiting and show it on the toolbar icon. Changes apply when
              you press Sync now.
            </span>
          </span>
        </label>
      </section>

      <section className="panel" aria-labelledby="scope-heading">
        <h2 id="scope-heading">Sync scope</h2>
        <p className="muted">
          Bookmarks sync inside the folder above, by default a dedicated <strong>AstralSync</strong>{" "}
          folder, and are on by default. Tab and history collection are opt-in. Nothing outside the
          sync folder is ever rearranged.
        </p>
        <label className="check">
          <input
            type="checkbox"
            role="switch"
            className="as-switch"
            checked={config.syncBookmarks}
            onChange={() => void toggleScope("syncBookmarks", "Bookmark sync")}
          />
          <span>
            <strong>Bookmarks</strong>
            <span className="muted"> Two-way sync of folders, order and deletions inside the sync folder.</span>
          </span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            role="switch"
            className="as-switch"
            checked={config.syncTabs}
            onChange={() => void toggleScope("syncTabs", "Tab sync")}
          />
          <span>
            <strong>Open tabs</strong>
            <span className="muted"> Opt-in. Send http(s) tabs from non-private windows.</span>
          </span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            role="switch"
            className="as-switch"
            checked={config.syncHistory}
            onChange={() => void toggleScope("syncHistory", "History sync")}
          />
          <span>
            <strong>History</strong>
            <span className="muted"> Opt-in. Imports up to 7 days, then new visits.</span>
          </span>
        </label>
        <p className="mono muted">
          {config.syncHistory
            ? "History collection is on. Private windows are excluded."
            : "History collection is off. Enable it only if you want read-only timeline entries."}
        </p>
      </section>

      <section className="panel" aria-labelledby="quick-heading">
        <h2 id="quick-heading">Quick save</h2>
        <p className="muted">
          Right-click a page or link and choose Save to AstralSync, press the shortcut to save the current
          page to Stash, or type <span className="mono">as</span> in the address bar to search your
          bookmarks. Change the shortcut in your browser's extension shortcut settings.
        </p>
        <p className="mono muted" data-testid="folder-cache">
          {folderInfo
            ? `${folderInfo.count} folders cached${
                folderInfo.checkedAt ? `, refreshed ${new Date(folderInfo.checkedAt).toLocaleTimeString()}` : ", not refreshed yet"
              }`
            : "Reading the folder cache…"}
        </p>
        <div className="row">
          <button type="button" disabled={refreshing || !config.deviceToken} onClick={() => void refreshFolderList()}>
            <RefreshCw size={16} aria-hidden="true" /> {refreshing ? "Refreshing…" : "Refresh folders"}
          </button>
        </div>
      </section>

      <ImportSection config={config} />

      <section className="panel" aria-labelledby="log-heading">
        <h2 id="log-heading">Sync log</h2>
        <p className="muted">
          Kept in this browser only. It records counts and error kinds, never titles or addresses.
        </p>
        {lastStatus?.ignoredReasons?.length ? (
          <div className="field" data-testid="ignored">
            <strong>Not synced</strong>
            <ul className="steps">
              {lastStatus.ignoredReasons.map((line) => (
                <li key={line.reason}>
                  {line.count} {line.text}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {log.length === 0 ? (
          <p className="mono muted">No runs recorded yet.</p>
        ) : (
          <ol className="steps mono" data-testid="sync-log">
            {log.map((entry, index) => (
              <li key={`${entry.at}-${index}`}>{describeEntry(entry)}</li>
            ))}
          </ol>
        )}
        <div className="row">
          <button type="button" onClick={() => void refreshLog()}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              void clearLog().then(refreshLog);
            }}
          >
            Clear log
          </button>
        </div>
      </section>

      <section className="panel" aria-labelledby="help-heading">
        <h2 id="help-heading">How syncing works</h2>
        <ol className="steps">
          <li>
            The extension syncs only the sync folder both ways, including deletions. A run that would
            delete or add many items at once waits for you in the popup.
          </li>
          <li>History and open tabs are opt-in, read-only contributions. They never modify bookmarks.</li>
          <li>Keep (from History or tabs) or share lands in Stash and appears in the AstralSync folder on every paired browser.</li>
          <li>Only URL, title, and timestamps leave the browser. Page content is never read.</li>
        </ol>
      </section>
    </main>
  );
}
