import { useEffect, useState, type FormEvent } from "react";
import { Layers } from "lucide-react";
import { parseTags } from "../lib/saved";
import { defaultFolderName, planTabs, type TabsOutcome } from "../lib/saveTabs";
import { TagsField } from "./TagsField";

/**
 * Asks before saving every web tab of a window into one new folder: how many,
 * what is left out, and what the folder is called. The work itself runs in the
 * background so closing this window does not stop it.
 */
export function SaveAllPanel({
  windowId,
  toast,
  onDone,
}: {
  windowId?: number;
  /** Show the result as a toast in the page. The popup shows it itself. */
  toast: boolean;
  onDone: () => void;
}) {
  const [count, setCount] = useState<{ saveable: number; skipped: number; repeated: number } | null>(null);
  const [name, setName] = useState(defaultFolderName());
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<TabsOutcome | null>(null);
  const [target, setTarget] = useState<number | undefined>(windowId);

  useEffect(() => {
    void (async () => {
      // The popup belongs to the window it was opened in; the background would guess the focused one.
      const resolved = windowId ?? (await browser.windows.getCurrent().catch(() => undefined))?.id;
      setTarget(resolved);
      const tabs = await browser.tabs.query(resolved === undefined ? { currentWindow: true } : { windowId: resolved });
      const plan = planTabs(tabs);
      setCount({ saveable: plan.links.length, skipped: plan.skipped, repeated: plan.repeated });
    })();
  }, [windowId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const reply = (await browser.runtime.sendMessage({ type: "save-all-tabs", name, windowId: target, toast, tags: parseTags(tags) })) as TabsOutcome;
      setOutcome(reply);
    } catch {
      setOutcome({ ok: false, message: "The extension did not answer. Reload it and try again." });
    } finally {
      setBusy(false);
    }
  }

  if (outcome) {
    return (
      <section className="stack" aria-label="Save all tabs">
        {outcome.ok ? (
          <p className="result" role="status" data-testid="save-all-result">
            <strong>Saved.</strong> Added {outcome.saved} {outcome.saved === 1 ? "tab" : "tabs"} to {outcome.folderName}.
            {outcome.existing > 0 ? ` ${outcome.existing} were already saved elsewhere.` : ""}
            {outcome.skipped > 0 ? ` ${outcome.skipped} were not web pages.` : ""}
            {outcome.failed > 0 ? ` ${outcome.failed} could not be saved.` : ""}
          </p>
        ) : (
          <p className="error" role="alert" data-testid="save-all-result">
            <strong>Failed.</strong> {outcome.message}
          </p>
        )}
        <button className="button primary" type="button" onClick={onDone}>
          Done
        </button>
      </section>
    );
  }

  return (
    <form className="stack" onSubmit={submit} aria-label="Save all tabs">
      <h2 className="heading">Save all tabs in this window</h2>
      {count === null ? (
        <p className="muted" role="status">
          Counting tabs…
        </p>
      ) : count.saveable === 0 ? (
        <p className="error" role="alert">
          There are no web pages in this window to save.
        </p>
      ) : (
        <p className="muted" role="status" data-testid="save-all-count">
          {count.saveable} {count.saveable === 1 ? "tab" : "tabs"} will go into one new folder.
          {count.skipped > 0 ? ` ${count.skipped} that are not web pages are left out.` : ""}
          {count.repeated > 0 ? ` ${count.repeated} repeated ${count.repeated === 1 ? "address is" : "addresses are"} saved once.` : ""}
        </p>
      )}
      <div className="field">
        <label htmlFor="tabs-folder">New folder name</label>
        <input
          id="tabs-folder"
          className="input"
          value={name}
          maxLength={200}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <TagsField id="tabs-tags" label="Tags for every tab" value={tags} onChange={setTags} disabled={busy} />
      <div className="actions">
        <button className="button primary" type="submit" disabled={busy || !count?.saveable || !name.trim()}>
          <Layers size={15} aria-hidden="true" />
          {busy ? "Saving…" : count?.saveable ? `Save ${count.saveable} ${count.saveable === 1 ? "tab" : "tabs"}` : "Save"}
        </button>
        <button className="button" type="button" onClick={onDone} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
