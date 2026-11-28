import { useEffect, useState } from "react";
import { Download, ExternalLink, Eye, RefreshCw, Settings, Upload } from "lucide-react";
import {
  DEFAULT_CONFIG,
  getConfig,
  getStatus,
  normalizeServerUrl,
  type ExtensionConfig,
  type SyncStatus,
} from "../../src/lib/config";
import type { PreviewItem } from "../../src/lib/sync/engine";
import { takeHeldResult } from "../../src/lib/toast/lastSave";
import { RecentTab } from "./RecentTab";
import { SaveAllPanel } from "../../src/ui/SaveAllPanel";
import { SaveTab } from "./SaveTab";

type TabName = "save" | "recent" | "sync";

const TABS: Array<{ id: TabName; label: string }> = [
  { id: "save", label: "Save" },
  { id: "recent", label: "Recent" },
  { id: "sync", label: "Sync" },
];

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
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<TabName>("save");
  const [savingAll, setSavingAll] = useState(false);

  useEffect(() => {
    void Promise.all([getConfig(), getStatus(), takeHeldResult()]).then(([nextConfig, nextStatus, held]) => {
      setConfig(nextConfig);
      setStatus(nextStatus);
      // A save from a page the toast could not reach: say it here instead.
      if (held) setNotice(`${held.payload.title}. ${held.payload.detail}`);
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

  function openOptions() {
    void browser.runtime.openOptionsPage();
  }

  function onTabKey(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = TABS.findIndex((item) => item.id === tab);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(index + step + TABS.length) % TABS.length];
    if (!next) return;
    setTab(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  const connected = Boolean(config.deviceToken && config.serverUrl);
  const serverUrl = normalizeServerUrl(config.serverUrl);
  const activeIndex = Math.max(0, TABS.findIndex((item) => item.id === tab));

  return (
    <main className="popup">
      <header className="brand">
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
        <span className="brand__name">AstralSync</span>
        <span className="brand__state muted">
          <span className={`dot ${connected ? "ok" : "bad"}`} aria-hidden="true" />
          {status?.review ? "Needs review" : status?.ok ? "Connected" : connected ? "Needs attention" : "Not paired"}
        </span>
        <button className="icon-button" type="button" onClick={openOptions} aria-label="Options">
          <Settings size={16} aria-hidden="true" />
        </button>
      </header>

      {status?.review ? (
        <section className="panel review" aria-labelledby="review-title">
          <p id="review-title" className="strong">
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
          <p className="muted">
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

      {notice ? (
        <p className="status notice" role="status">
          {notice}
        </p>
      ) : null}

      <div
        className="tabs"
        role="tablist"
        aria-label="Popup sections"
        style={{ ["--tab-index" as string]: activeIndex, ["--tab-count" as string]: TABS.length }}
        onKeyDown={onTabKey}
      >
        <span className="tabs__pill" aria-hidden="true" />
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`tab-${item.id}`}
            className="tabs__tab"
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="panel-body" key={tab}>
        {tab === "save" ? (
          savingAll ? (
            <SaveAllPanel toast={false} onDone={() => setSavingAll(false)} />
          ) : (
            <SaveTab onOpenOptions={openOptions} onSaveAll={() => setSavingAll(true)} />
          )
        ) : null}

        {tab === "recent" ? <RecentTab onOpenOptions={openOptions} /> : null}

        {tab === "sync" ? (
          <div className="stack">
            <section className="panel" aria-live="polite">
              <div className="row">
                <span className="strong">
                  {status?.review ? "Needs review" : status?.ok ? "Connected" : connected ? "Needs attention" : "Not paired"}
                </span>
                <span className="mono muted">
                  {status?.syncedAt
                    ? new Date(status.syncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : "Never"}
                </span>
              </div>
              <p className={status && !status.ok && !status.review ? "error" : "muted"}>
                {status?.message ??
                  (connected ? "Run a sync to check the server." : "Pair this browser from Options to start syncing.")}
              </p>
              {status?.ok ? (
                <div className="row mono muted">
                  <span>{status.bookmarkCount ?? 0} bookmarks</span>
                  <span>{status.tabCount ?? 0} tabs</span>
                  <span>{status.historyCount ?? 0} history</span>
                </div>
              ) : null}
            </section>

            {status?.pending && status.pending.vault + status.pending.browser > 0 && !status.review ? (
              <p className="muted" role="status">
                {status.pending.vault + status.pending.browser} bookmark changes are waiting. Press Sync now to
                apply them, or Preview to see them.
              </p>
            ) : null}

            {status?.retryAt && !status.ok ? (
              <p className="muted" role="status">
                Trying again automatically at{" "}
                {new Date(status.retryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Sync now
                tries at once.
              </p>
            ) : null}

            {status?.ignored ? (
              <p className="muted">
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
                  <p id="preview-title" className="strong">
                    Planned changes
                  </p>
                  <button className="button" type="button" onClick={() => setPreview(null)}>
                    Close
                  </button>
                </div>
                <p className="mono muted">
                  {preview.vault} in the vault · {preview.browser} in this browser
                </p>
                {preview.items.length === 0 ? (
                  <p className="muted">Nothing to sync.</p>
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
                <p id="once-title" className="strong">
                  {confirmOnce === "push-once" ? "Push this browser to the vault?" : "Pull the vault into this browser?"}
                </p>
                <p className="muted">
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

            <div className="actions">
              <button
                className="button primary"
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
            </div>
            <p className="muted">
              <button className="link" type="button" onClick={openOptions}>
                Import a bookmarks file
              </button>{" "}
              from another browser or app. It opens Options, because a popup closes when the file chooser opens.
            </p>
          </div>
        ) : null}
      </div>

      <footer className="foot">
        <span className="mono muted foot__url">{serverUrl || "No server configured"}</span>
        {connected ? (
          <a className="link" href={`${serverUrl}/`} target="_blank" rel="noreferrer">
            Open dashboard <ExternalLink size={12} aria-hidden="true" />
          </a>
        ) : null}
      </footer>
    </main>
  );
}
