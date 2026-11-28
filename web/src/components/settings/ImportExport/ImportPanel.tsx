import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Undo2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { applyImport, getFolders, previewImport, undoImport } from "../../../lib/api";
import { cn } from "../../../lib/cn";
import { flattenFolders } from "../../../lib/folderTree";
import { importErrorMessage, skipLines } from "../../../lib/transfer";
import type { ImportPreview, ImportResult } from "../../../lib/types";
import { Button } from "../../ui/Button";
import { button } from "../../ui/Button/Button.styles";
import { field, formControl, label } from "../../ui/FormControl";
import {
  errorText,
  fileName,
  hint,
  panel,
  resultText,
  row,
  sample,
  sampleMeta,
  samples,
  sampleTitle,
  skipList,
  stat,
  statLabel,
  stats,
  statValue,
  summary,
} from "./ImportExport.styles";

type Step =
  | { name: "idle" }
  | { name: "reading" }
  | { name: "preview"; preview: ImportPreview }
  | { name: "applying"; preview: ImportPreview }
  | { name: "done"; result: ImportResult }
  | { name: "undone"; bookmarks: number };

/**
 * Import bookmarks from a file. Choose a file, see what the server found
 * (format, new bookmarks, what is skipped and why), then import. Nothing is
 * written until "Import"; the result has an Undo.
 */
export function ImportPanel() {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const formatId = useId();
  const parentId = useId();

  const [step, setStep] = useState<Step>({ name: "idle" });
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState("");
  const [parent, setParent] = useState("");
  const [error, setError] = useState("");
  const [busyUndo, setBusyUndo] = useState(false);

  const folders = useQuery({ queryKey: ["folders"], queryFn: getFolders });

  async function read(next: File, options: { format?: string; parentId?: string }, notice = "") {
    setError("");
    setStep({ name: "reading" });
    try {
      const preview = await previewImport(next, options);
      setFormat(options.format ?? "");
      setStep({ name: "preview", preview });
      if (notice) setError(notice);
    } catch (failure) {
      setStep({ name: "idle" });
      setError(importErrorMessage(failure));
    }
  }

  function choose(files: FileList | null) {
    const picked = files?.[0];
    if (!picked) return;
    setFile(picked);
    setFormat("");
    void read(picked, { parentId: parent || undefined });
    // The same file can then be chosen again after a change.
    if (inputRef.current) inputRef.current.value = "";
  }

  async function apply(preview: ImportPreview) {
    setError("");
    setStep({ name: "applying", preview });
    try {
      const { import: result } = await applyImport(preview.previewId);
      setStep({ name: "done", result });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
    } catch (failure) {
      const expired = failure instanceof Error && "code" in failure && failure.code === "preview_expired";
      if (expired && file) {
        await read(file, { format: format || undefined, parentId: parent || undefined }, "The preview had expired, so it was read again. Check it and import.");
        return;
      }
      setStep({ name: "preview", preview });
      setError(importErrorMessage(failure));
    }
  }

  async function undo(result: ImportResult) {
    setError("");
    setBusyUndo(true);
    try {
      const { undone } = await undoImport(result.id);
      setStep({ name: "undone", bookmarks: undone.bookmarks });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
    } catch (failure) {
      setError(importErrorMessage(failure));
    } finally {
      setBusyUndo(false);
    }
  }

  function reset() {
    setStep({ name: "idle" });
    setFile(null);
    setFormat("");
    setError("");
  }

  const busy = step.name === "reading" || step.name === "applying";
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

  const folderRows = flattenFolders(folders.data?.folders ?? []).filter((r) => r.folder.systemKind !== "inbox");

  return (
    <div className={panel()}>
      <div className={row()} data-stretch-buttons>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="visually-hidden"
          aria-label="Bookmarks file"
          onChange={(event) => choose(event.target.files)}
          disabled={busy}
          tabIndex={-1}
        />
        <Button
          variant={step.name === "idle" || step.name === "undone" ? "primary" : "secondary"}
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          <FileUp size={16} aria-hidden="true" />
          {step.name === "idle" || step.name === "undone" ? "Choose a file" : "Choose another file"}
        </Button>
      </div>

      <p className="visually-hidden" role="status" aria-live="polite">
        {status}
      </p>
      {status && (step.name === "reading" || step.name === "applying") ? <p className={hint()}>{status}</p> : null}
      {error ? (
        <p className={errorText()} role="alert">
          {error}
        </p>
      ) : null}

      {step.name === "preview" || step.name === "applying" ? (
        <PreviewCard
          preview={step.preview}
          file={file}
          format={format}
          formatId={formatId}
          parentId={parentId}
          parent={parent}
          folderRows={folderRows.map((r) => ({ id: r.folder.id, path: r.path }))}
          busy={step.name === "applying"}
          onFormat={(next) => file && void read(file, { format: next || undefined, parentId: parent || undefined })}
          onParent={(next) => {
            setParent(next);
            if (file) void read(file, { format: format || undefined, parentId: next || undefined });
          }}
          onImport={() => void apply(step.preview)}
          onCancel={reset}
        />
      ) : null}

      {step.name === "done" ? (
        <div className={summary()}>
          <p className={resultText()}>
            Imported <strong>{step.result.bookmarks}</strong> {step.result.bookmarks === 1 ? "bookmark" : "bookmarks"} and{" "}
            {step.result.folders} {step.result.folders === 1 ? "folder" : "folders"}.
            {step.result.duplicates > 0 ? ` ${step.result.duplicates} were already saved in the meantime and were skipped.` : ""}{" "}
            They are in a new folder and reach your paired browsers through sync.
          </p>
          <div className={row()} data-stretch-buttons>
            <Link className={cn(button({ variant: "primary" }))} to={`/bookmarks?folder=${encodeURIComponent(step.result.rootFolderId)}`}>
              Open the folder
            </Link>
            <Button onClick={() => void undo(step.result)} disabled={busyUndo}>
              <Undo2 size={16} aria-hidden="true" />
              Undo this import
            </Button>
          </div>
          <p className={hint()}>Undo moves these bookmarks to Recently deleted, where they stay for 90 days.</p>
        </div>
      ) : null}

      {step.name === "undone" ? (
        <p className={resultText()}>
          Moved {step.bookmarks} bookmarks to Recently deleted. You can restore them there.
        </p>
      ) : null}
    </div>
  );
}

type PreviewCardProps = {
  preview: ImportPreview;
  file: File | null;
  format: string;
  formatId: string;
  parentId: string;
  parent: string;
  folderRows: Array<{ id: string; path: string }>;
  busy: boolean;
  onFormat: (id: string) => void;
  onParent: (id: string) => void;
  onImport: () => void;
  onCancel: () => void;
};

function PreviewCard(props: PreviewCardProps) {
  const { preview, file, busy } = props;
  const { counts } = preview;
  const skipped = skipLines(counts.skipped);
  return (
    <div className={summary()} data-testid="import-preview">
      {file ? <p className={fileName()}>{file.name}</p> : null}

      <div className={field()}>
        <label className={label()} htmlFor={props.formatId}>
          File format
        </label>
        <select
          id={props.formatId}
          className={formControl()}
          value={props.format || preview.format.id}
          onChange={(event) => props.onFormat(event.target.value)}
          disabled={busy}
        >
          {preview.formats.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <p className={hint()}>{props.format ? "Chosen by you." : "Detected from the file."}</p>
      </div>

      <div className={field()}>
        <label className={label()} htmlFor={props.parentId}>
          Import into
        </label>
        <select
          id={props.parentId}
          className={formControl()}
          value={props.parent}
          onChange={(event) => props.onParent(event.target.value)}
          disabled={busy}
        >
          <option value="">Top level</option>
          {props.folderRows.map((item) => (
            <option key={item.id} value={item.id}>
              {item.path}
            </option>
          ))}
        </select>
      </div>

      <dl className={stats()}>
        <Stat label="New bookmarks" value={counts.new} />
        <Stat label="Folders" value={counts.folders} />
        <Stat label="Tags" value={counts.tags} />
      </dl>

      {skipped.length > 0 ? (
        <ul className={skipList()} aria-label="Skipped">
          {skipped.map((line) => (
            <li key={line}>Skipped: {line}</li>
          ))}
        </ul>
      ) : null}

      {preview.samples.length > 0 ? (
        <ul className={samples()} aria-label="First bookmarks in the file">
          {preview.samples.map((item) => (
            <li key={item.url} className={sample()}>
              <span className={sampleTitle()}>{item.title}</span>
              <span className={sampleMeta()}>{item.url}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {counts.new === 0 ? <p className={hint()}>There is nothing new to import from this file.</p> : null}

      <div className={row()} data-stretch-buttons>
        <Button variant="primary" onClick={props.onImport} disabled={busy || counts.new === 0}>
          {busy ? "Importing…" : `Import ${counts.new} bookmarks`}
        </Button>
        <Button variant="tertiary" onClick={props.onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function Stat({ label: text, value }: { label: string; value: number }) {
  return (
    <div className={stat()}>
      <dt className={statLabel()}>{text}</dt>
      <dd className={statValue()}>{value}</dd>
    </div>
  );
}
