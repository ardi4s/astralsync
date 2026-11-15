import { useEffect, useState } from "react";
import { BookmarkPlus, ExternalLink, RefreshCw, Settings } from "lucide-react";
import {
  DEFAULT_CONFIG,
  getConfig,
  getStatus,
  normalizeServerUrl,
  type ExtensionConfig,
  type SyncStatus,
} from "../../src/lib/config";

export function Popup() {
  const [config, setConfig] = useState<ExtensionConfig>(DEFAULT_CONFIG);
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    void Promise.all([getConfig(), getStatus()]).then(([nextConfig, nextStatus]) => {
      setConfig(nextConfig);
      setStatus(nextStatus);
    });
  }, []);

  async function sync(clearNotice = true) {
    setSyncing(true);
    if (clearNotice) setNotice("");
    try {
      const next = (await browser.runtime.sendMessage({ type: "sync-now" })) as SyncStatus;
      setStatus(next);
    } finally {
      setSyncing(false);
    }
  }

  async function saveTab() {
    setSaving(true);
    setNotice("");
    try {
      const result = (await browser.runtime.sendMessage({ type: "save-current-tab" })) as {
        ok: boolean;
        created?: boolean;
        title?: string;
        message?: string;
      };
      if (!result.ok) throw new Error(result.message ?? "Could not save this tab.");
      setNotice(
        result.created
          ? `Saved “${result.title}” to Inbox.`
          : `“${result.title}” is already in your vault.`,
      );
      // Refresh counts without clearing the save confirmation.
      void sync(false).catch(() => {});
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save this tab.");
    } finally {
      setSaving(false);
    }
  }

  function openOptions() {
    void browser.runtime.openOptionsPage();
  }

  const connected = Boolean(config.deviceToken && config.serverUrl);
  const serverUrl = normalizeServerUrl(config.serverUrl);

  return (
    <main className="popup">
      <div className="brand">
        <svg
          width="22"
          height="22"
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
        <span className={`dot ${connected ? "ok" : "bad"}`} style={{ marginLeft: "auto" }} />
      </div>

      <section className="panel" aria-live="polite">
        <div className="row">
          <span style={{ fontWeight: 600 }}>
            {status?.ok ? "Connected" : connected ? "Needs attention" : "Not paired"}
          </span>
          <span className="mono muted">
            {status?.syncedAt
              ? new Date(status.syncedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Never"}
          </span>
        </div>
        <p className={status && !status.ok ? "error" : "muted"} style={{ margin: 0 }}>
          {status?.message ??
            (connected
              ? "Run a sync to check the server."
              : "Pair this browser from Options to start syncing.")}
        </p>
        {status?.ok ? (
          <div className="row mono muted">
            <span>{status.bookmarkCount ?? 0} bookmarks</span>
            <span>{status.tabCount ?? 0} tabs</span>
            <span>{status.historyCount ?? 0} history</span>
          </div>
        ) : null}
      </section>

      {notice ? (
        <p className="status muted" role="status">
          {notice}
        </p>
      ) : null}

      <div className="actions">
        <button
          className="button primary"
          type="button"
          onClick={saveTab}
          disabled={saving || !connected}
        >
          <BookmarkPlus size={15} aria-hidden="true" />
          {saving ? "Saving…" : "Save this tab"}
        </button>
        <button
          className="button"
          type="button"
          onClick={() => void sync()}
          disabled={syncing || !connected}
        >
          <RefreshCw size={15} aria-hidden="true" />
          {syncing ? "Syncing…" : "Sync now"}
        </button>
        <button className="button" type="button" onClick={openOptions}>
          <Settings size={15} aria-hidden="true" />
          Options
        </button>
      </div>

      {connected ? (
        <a className="button" href={`${serverUrl}/`} target="_blank" rel="noreferrer">
          <ExternalLink size={15} aria-hidden="true" />
          Open dashboard
        </a>
      ) : null}

      <p className="mono muted" style={{ margin: 0 }}>
        {serverUrl || "No server configured"}
      </p>
    </main>
  );
}
