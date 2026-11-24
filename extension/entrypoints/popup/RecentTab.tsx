import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { getConfig, type ExtensionConfig } from "../../src/lib/config";
import { loadRecent, promote, type RecentItem } from "../../src/lib/recent";
import { isPaired } from "../../src/lib/vault";

function host(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function ago(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

type Mark = { state: "saved" | "exists" | "failed"; text: string };

export function RecentTab({ onOpenOptions }: { onOpenOptions: () => void }) {
  const [config, setConfig] = useState<ExtensionConfig | null>(null);
  const [items, setItems] = useState<RecentItem[] | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, Mark>>({});

  useEffect(() => {
    void (async () => {
      const current = await getConfig();
      setConfig(current);
      if (!isPaired(current)) return;
      const result = await loadRecent({ config: current });
      if (result.ok) setItems(result.items);
      else setProblem(result.message);
    })();
  }, []);

  async function promoteItem(item: RecentItem) {
    setBusy(item.id);
    try {
      const result = await promote(item);
      setMarks((current) => ({
        ...current,
        [item.id]:
          result.status === "failed"
            ? { state: "failed", text: result.message }
            : { state: result.status, text: result.message },
      }));
      if (result.status !== "failed") void browser.runtime.sendMessage({ type: "after-save" }).catch(() => undefined);
    } finally {
      setBusy(null);
    }
  }

  if (config && !isPaired(config)) {
    return (
      <section className="stack">
        <p className="muted">Pair this browser with your vault to see history and open tabs.</p>
        <button className="button primary" type="button" onClick={onOpenOptions}>
          Open Options
        </button>
      </section>
    );
  }
  if (problem) {
    return (
      <p className="error" role="alert">
        <strong>Failed.</strong> {problem}
      </p>
    );
  }
  if (!items) {
    return (
      <p className="muted" role="status">
        Loading…
      </p>
    );
  }
  if (items.length === 0) {
    const off = config && !config.syncHistory && !config.syncTabs;
    return (
      <section className="stack">
        <p className="muted" role="status">
          {off
            ? "History and open tabs are off in this browser, and no other browser has sent any. Turn them on in Options."
            : "Nothing here yet. History and open tabs appear after a browser sends them."}
        </p>
        {off ? (
          <button className="button" type="button" onClick={onOpenOptions}>
            Open Options
          </button>
        ) : null}
      </section>
    );
  }

  return (
    <ul className="recent" aria-label="Recent history and open tabs">
      {items.map((item) => {
        const mark = marks[item.id];
        return (
          <li key={`${item.kind}-${item.id}`} className="recent__item">
            <div className="recent__text">
              <span className="recent__title">{item.title || host(item.url)}</span>
              <span className="recent__meta mono muted">
                {host(item.url)} · {item.kind === "tab" ? "Open tab" : "History"} · {item.deviceName} · {ago(item.at)}
              </span>
              {mark && mark.state === "failed" ? (
                <span className="error" role="alert">
                  Failed. {mark.text}
                </span>
              ) : null}
            </div>
            {mark && mark.state !== "failed" ? (
              <span className="recent__done" role="status">
                <Check size={14} aria-hidden="true" />
                {mark.state === "saved" ? "Saved" : "Already saved"}
              </span>
            ) : (
              <button
                className="button"
                type="button"
                disabled={busy === item.id}
                aria-label={`Promote ${item.title || host(item.url)}`}
                onClick={() => void promoteItem(item)}
              >
                {busy === item.id ? "Saving…" : "Promote"}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
