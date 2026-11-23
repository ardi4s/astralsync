import { useEffect, useState } from "react";
import { BookmarkPlus, Download, ExternalLink, Eye, RefreshCw, Settings, Upload } from "lucide-react";
import {
  DEFAULT_CONFIG,
  getConfig,
  getStatus,
  normalizeServerUrl,
  type ExtensionConfig,
  type SyncStatus,
} from "../../src/lib/config";
import type { PreviewItem } from "../../src/lib/sync/engine";

const ACTION_LABEL: Record<PreviewItem["action"], string> = {
  create: "Add",
  update: "Change",
  move: "Move",
  delete: "Delete",
  reorder: "Reorder",
};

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

  const [deciding, setDeciding] = useState(false);
  const [preview, setPreview] = useState<{ items: PreviewItem[]; vault: number; browser: number } | null>(null);
  const [confirmOnce, setConfirmOnce] = useState<"push-once" | "pull-once" | null>(null);

  async function loadPreview() {
    setNotice("");
    const reply = (await browser.runtime.sendMessage({ type: "preview" })) as {
      ok: boolean;
      items?: PreviewItem[];
      pending?: { vault: number; browser: number };
      message?: string;
    };
    if (!reply.ok) {
      setNotice(reply.message ?? "Could not preview the sync.");
      return;
    }
    setPreview({ items: reply.items ?? [], vault: reply.pending?.vault ?? 0, browser: reply.pending?.browser ?? 0 });
  }

  async function runOnce(type: "push-once" | "pull-once") {
    setSyncing(true);
    setConfirmOnce(null);
    setPreview(null);
    try {
      setStatus((await browser.runtime.sendMessage({ type })) as SyncStatus);
    } finally {
      setSyncing(false);
    }
  }

  async function decide(type: "approve-review" | "cancel-review") {
    setDeciding(true);
    setNotice("");
    try {
      const next = (await browser.runtime.sendMessage({ type })) as SyncStatus;
      setStatus(next);
      if (type === "cancel-review") setNotice("Nothing was changed. Bookmark sync waits until you press Sync now.");
    } finally {
      setDeciding(false);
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
            {status?.review ? "Needs review" : status?.ok ? "Connected" : connected ? "Needs attention" : "Not paired"}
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
        <p className={status && !status.ok && !status.review ? "error" : "muted"} style={{ margin: 0 }}>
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

      {status?.review ? (
        <section className="panel review" aria-labelledby="review-title">
          <p id="review-title" style={{ margin: 0, fontWeight: 600 }}>
            Review this bookmark sync
          </p>
          <dl className="review__counts mono">
            <div>
              <dt>To delete</dt>
              <dd>{status.review.deletes}</dd>
            </div>
            <div>
              <dt>To add</dt>
              <dd>{status.review.additions}</dd>
            </div>
            <div>
              <dt>Allowed without review</dt>
              <dd>{status.review.limit}</dd>
            </div>
          </dl>
          <p className="muted" style={{ margin: 0 }}>
            Apply once makes these changes in this browser and in your vault. Deleted bookmarks stay
            in Recently deleted in the dashboard for 90 days. Cancel changes nothing.
          </p>
          <div className="actions">
            <button
              className="button primary"
              type="button"
              disabled={deciding}
              onClick={() => void decide("approve-review")}
            >
              {deciding ? "Working…" : "Apply once"}
            </button>
            <button className="button" type="button" disabled={deciding} onClick={() => void decide("cancel-review")}>
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      {status?.pending && status.pending.vault + status.pending.browser > 0 && !status.review ? (
        <p className="muted" role="status" style={{ margin: 0 }}>
          {status.pending.vault + status.pending.browser} bookmark changes are waiting. Press Sync now to
          apply them, or Preview to see them.
        </p>
      ) : null}

      {status?.retryAt && !status.ok ? (
        <p className="muted" role="status" style={{ margin: 0 }}>
          Trying again automatically at{" "}
          {new Date(status.retryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Sync now
          tries at once.
        </p>
      ) : null}

      {status?.ignored ? (
        <p className="muted" style={{ margin: 0 }}>
          {status.ignored} item{status.ignored === 1 ? " is" : "s are"} not synced
          {status.ignoredReasons?.[0] ? `, mostly ${status.ignoredReasons[0].text}` : ""}.{" "}
          <button className="link" type="button" onClick={openOptions}>
            Details
          </button>
        </p>
      ) : null}

      {preview ? (
        <section className="panel" aria-labelledby="preview-title">
          <div className="row">
            <p id="preview-title" style={{ margin: 0, fontWeight: 600 }}>
              Planned changes
            </p>
            <button className="button" type="button" onClick={() => setPreview(null)}>
              Close
            </button>
          </div>
          <p className="mono muted" style={{ margin: 0 }}>
            {preview.vault} in the vault · {preview.browser} in this browser
          </p>
          {preview.items.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Nothing to sync.
            </p>
          ) : (
            <ul className="preview">
              {preview.items.slice(0, 50).map((item, index) => (
                <li key={index}>
                  <span className="mono muted">{item.side === "vault" ? "Vault" : "Browser"}</span>{" "}
                  {ACTION_LABEL[item.action]} {item.kind} <strong>{item.title || "(untitled)"}</strong>
                </li>
              ))}
              {preview.items.length > 50 ? <li className="muted">and {preview.items.length - 50} more</li> : null}
            </ul>
          )}
        </section>
      ) : null}

      {confirmOnce ? (
        <section className="panel review" aria-labelledby="once-title">
          <p id="once-title" style={{ margin: 0, fontWeight: 600 }}>
            {confirmOnce === "push-once" ? "Push this browser to the vault?" : "Pull the vault into this browser?"}
          </p>
          <p className="muted" style={{ margin: 0 }}>
            {confirmOnce === "push-once"
              ? "The vault and your other browsers are brought to this browser's sync folder. Changes made elsewhere since the last sync are undone."
              : "This browser's sync folder is brought to the vault. Changes made here since the last sync are undone."}{" "}
            Large changes still wait for your review.
          </p>
          <div className="actions">
            <button className="button primary" type="button" onClick={() => void runOnce(confirmOnce)}>
              {confirmOnce === "push-once" ? "Push once" : "Pull once"}
            </button>
            <button className="button" type="button" onClick={() => setConfirmOnce(null)}>
              Cancel
            </button>
          </div>
        </section>
      ) : null}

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
        <button className="button" type="button" onClick={() => void loadPreview()} disabled={syncing || !connected}>
          <Eye size={15} aria-hidden="true" />
          Preview
        </button>
        <button
          className="button"
          type="button"
          onClick={() => setConfirmOnce("push-once")}
          disabled={syncing || !connected}
        >
          <Upload size={15} aria-hidden="true" />
          Push once
        </button>
        <button
          className="button"
          type="button"
          onClick={() => setConfirmOnce("pull-once")}
          disabled={syncing || !connected}
        >
          <Download size={15} aria-hidden="true" />
          Pull once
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
