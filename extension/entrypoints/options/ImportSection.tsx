import { useId, useRef, useState } from "react";
import { FileUp, Undo2 } from "lucide-react";
import {
  applyImport,
  importMessage,
  ImportError,
  previewImport,
  skipLines,
  undoImport,
  type ImportPreview,
  type ImportResult,
} from "../../src/lib/importer";
import type { ExtensionConfig } from "../../src/lib/config";

type Step =
  | { name: "idle" }
  | { name: "reading" }
  | { name: "preview"; preview: ImportPreview }
  | { name: "applying"; preview: ImportPreview }
  | { name: "done"; result: ImportResult }
  | { name: "undone"; bookmarks: number };

function messageFor(error: unknown): string {
  return error instanceof ImportError ? error.message : importMessage("server");
}

/**
 * Import a bookmarks file into the vault. The file goes to the vault with this
 * browser's device key; nothing is written into the browser. Paired browsers get
 * the bookmarks through sync, inside their sync folder.
 */
export function ImportSection({ config }: { config: ExtensionConfig }) {
  const input = useRef<HTMLInputElement>(null);
  const formatId = useId();
  const [step, setStep] = useState<Step>({ name: "idle" });
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState("");
  const [error, setError] = useState("");

  async function read(next: File, chosen: string, notice = "") {
    setError("");
    setStep({ name: "reading" });
    try {
      const preview = await previewImport(config, next, { format: chosen || undefined });
      setFormat(chosen);
      setStep({ name: "preview", preview });
      if (notice) setError(notice);
    } catch (failure) {
      setStep({ name: "idle" });
      setError(messageFor(failure));
    }
  }

  function choose(files: FileList | null) {
    const picked = files?.[0];
    if (!picked) return;
    setFile(picked);
    void read(picked, "");
    if (input.current) input.current.value = "";
  }

  async function apply(preview: ImportPreview) {
    setError("");
    setStep({ name: "applying", preview });
    try {
      setStep({ name: "done", result: await applyImport(config, preview.previewId) });
    } catch (failure) {
      if (failure instanceof ImportError && failure.code === "preview_expired" && file) {
        await read(file, format, "The preview had expired, so the file was read again. Check it and import.");
        return;
      }
      setStep({ name: "preview", preview });
      setError(messageFor(failure));
    }
  }

  async function undo(result: ImportResult) {
    setError("");
    try {
      const undone = await undoImport(config, result.id);
      setStep({ name: "undone", bookmarks: undone.bookmarks });
    } catch (failure) {
      setError(messageFor(failure));
    }
  }

  const busy = step.name === "reading" || step.name === "applying";
  const paired = Boolean(config.deviceToken);
  const status =
    step.name === "reading"
      ? "Reading the file…"
      : step.name === "applying"
        ? "Importing…"
        : step.name === "done"
          ? `Imported ${step.result.bookmarks} bookmarks.`
          : step.name === "undone"
            ? `Moved ${step.bookmarks} bookmarks to Recently deleted.`
            : "";

  return (
    <section className="panel" aria-labelledby="import-heading" id="import">
      <h2 id="import-heading">Import bookmarks</h2>
      <p className="muted">
        Bring in a bookmarks file from another browser or app (HTML, XBEL, JSON or CSV). It is read by your vault
        and placed in a new folder; sync then brings it into this browser's sync folder.
      </p>
      <input ref={input} type="file" hidden aria-label="Bookmarks file" onChange={(event) => choose(event.target.files)} />
      <div className="row">
        <button type="button" className="primary" disabled={busy || !paired} onClick={() => input.current?.click()}>
          <FileUp size={16} aria-hidden="true" /> Choose a file
        </button>
        {!paired ? <span className="muted">Pair this browser first.</span> : null}
      </div>

      <p className="status" role="status" aria-live="polite">
        {status}
      </p>
      {error ? (
        <p className="status bad" role="alert">
          {error}
        </p>
      ) : null}

      {step.name === "preview" || step.name === "applying" ? (
        <div className="field" data-testid="import-preview">
          <label htmlFor={formatId}>File format</label>
          <select
            id={formatId}
            value={format || step.preview.format.id}
            disabled={step.name === "applying"}
            onChange={(event) => file && void read(file, event.target.value)}
          >
            {step.preview.formats.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <p className="muted">{format ? "Chosen by you." : "Detected from the file."}</p>
          <p className="mono" data-testid="import-counts">
            {step.preview.counts.new} new bookmarks, {step.preview.counts.folders} folders, {step.preview.counts.tags} tags
          </p>
          {skipLines(step.preview.counts.skipped).length > 0 ? (
            <ul className="steps">
              {skipLines(step.preview.counts.skipped).map((line) => (
                <li key={line}>Skipped: {line}</li>
              ))}
            </ul>
          ) : null}
          {step.preview.counts.new === 0 ? <p className="muted">There is nothing new to import from this file.</p> : null}
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={step.name === "applying" || step.preview.counts.new === 0}
              onClick={() => void apply(step.preview)}
            >
              Import {step.preview.counts.new} bookmarks
            </button>
            <button type="button" disabled={step.name === "applying"} onClick={() => setStep({ name: "idle" })}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {step.name === "done" ? (
        <div className="field" data-testid="import-done">
          <p>
            Imported {step.result.bookmarks} bookmarks and {step.result.folders} {step.result.folders === 1 ? "folder" : "folders"}
            . They are in a new folder in the vault.
          </p>
          <div className="row">
            <button type="button" onClick={() => void undo(step.result)}>
              <Undo2 size={16} aria-hidden="true" /> Undo this import
            </button>
          </div>
          <p className="muted">Undo moves these bookmarks to Recently deleted, where they stay for 90 days.</p>
        </div>
      ) : null}
    </section>
  );
}
