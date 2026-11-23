import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Link2, RefreshCw, Unplug } from "lucide-react";
import {
  DEFAULT_CONFIG,
  getConfig,
  normalizeServerUrl,
  saveConfig,
  type ExtensionConfig,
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
  }, []);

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

      <section className="panel" aria-labelledby="scope-heading">
        <h2 id="scope-heading">Sync scope</h2>
        <p className="muted">
          Bookmarks use a dedicated <strong>AstralSync</strong> folder under Other Bookmarks and are
          on by default. Tab and history collection are opt-in. The rest of your browser is never
          rearranged.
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
            <span className="muted"> Pull the vault into the AstralSync folder and push local edits.</span>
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

      <section className="panel" aria-labelledby="help-heading">
        <h2 id="help-heading">How syncing works</h2>
        <ol className="steps">
          <li>
            The extension reconciles only the <strong>AstralSync</strong> bookmark folder both ways,
            leaving personal folders untouched.
          </li>
          <li>History and open tabs are opt-in, read-only contributions. They never modify bookmarks.</li>
          <li>Promote or share lands in Inbox and appears in the AstralSync folder on every paired browser.</li>
          <li>Only URL, title, and timestamps leave the browser. Page content is never read.</li>
        </ol>
      </section>
    </main>
  );
}
