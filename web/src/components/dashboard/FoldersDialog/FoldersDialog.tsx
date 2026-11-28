import { field, fieldError, formControl, label } from "../../ui/FormControl";
import { cn } from "../../../lib/cn";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Folder as FolderIcon, FolderInput, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { createFolder, deleteFolder, getFolders, updateFolder } from "../../../lib/api";
import { errorMessage } from "../../../lib/format";
import { flattenFolders, isSystemFolder, parentChoices } from "../../../lib/folderTree";
import { useToast } from "../../../lib/toast";
import type { Folder } from "../../../lib/types";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { actions, count, list, folderName, manager, nameText, note, panel, row, tools } from "./FoldersDialog.styles";

type Mode =
  | { kind: "create"; parentId: string }
  | { kind: "rename"; folder: Folder }
  | { kind: "move"; folder: Folder }
  | { kind: "delete"; folder: Folder }
  | null;

type Props = {
  open: boolean;
  onClose: () => void;
};

/**
 * Create, rename, move and delete folders. Deleting asks first, inline, so the
 * dialog never stacks a second modal on top of itself.
 */
export function FoldersDialog({ open, onClose }: Props) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [mode, setMode] = useState<Mode>(null);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");

  const foldersQuery = useQuery({ queryKey: ["folders"], queryFn: getFolders, enabled: open });
  const folders = foldersQuery.data?.folders ?? [];
  const rows = flattenFolders(folders);

  useEffect(() => {
    if (!open) setMode(null);
  }, [open]);

  function begin(next: Mode) {
    setMode(next);
    if (!next) return;
    if (next.kind === "create") {
      setName("");
      setParentId(next.parentId);
    } else if (next.kind === "rename") {
      setName(next.folder.name);
    } else if (next.kind === "move") {
      setParentId(next.folder.parentId ?? "");
    }
  }

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["folders"] }),
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
      queryClient.invalidateQueries({ queryKey: ["overview"] }),
    ]);
  }

  const create = useMutation({
    mutationFn: () => createFolder({ name, parentId: parentId || undefined }),
    onSuccess: async (result) => {
      await refresh();
      notify(`Folder “${result.folder.name}” created.`, "success");
      setMode(null);
    },
  });

  const update = useMutation({
    mutationFn: (input: { id: string; name?: string; parentId?: string }) =>
      updateFolder(input.id, { name: input.name, parentId: input.parentId }),
    onSuccess: async (result) => {
      await refresh();
      notify(`Folder “${result.folder.name}” updated.`, "success");
      setMode(null);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteFolder(id),
    onSuccess: async () => {
      await refresh();
      notify("Folder deleted. Its bookmarks are in Stash.", "success");
      setMode(null);
    },
  });

  const error = create.error ?? update.error ?? remove.error;

  function reset() {
    create.reset();
    update.reset();
    remove.reset();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode) return;
    if (mode.kind === "create") {
      create.mutate();
    } else if (mode.kind === "rename") {
      update.mutate({ id: mode.folder.id, name });
    } else if (mode.kind === "move") {
      update.mutate({ id: mode.folder.id, parentId });
    } else if (mode.kind === "delete") {
      remove.mutate(mode.folder.id);
    }
  }

  const pending = create.isPending || update.isPending || remove.isPending;
  const choices = mode?.kind === "move" ? parentChoices(folders, mode.folder.id) : parentChoices(folders, null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Folders"
      description="Folders can nest up to 8 levels. Deleting one moves its bookmarks and subfolders to Stash."
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className={manager()}>
        {mode === null ? (
          <div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                reset();
                begin({ kind: "create", parentId: "" });
              }}
            >
              <FolderPlus size={14} aria-hidden="true" />
              New folder
            </Button>
          </div>
        ) : (
          <form className={panel()} onSubmit={handleSubmit} aria-label="Folder form">
            {mode.kind === "delete" ? (
              <p className={note()}>
                Delete “{mode.folder.name}”? Its {mode.folder.count} bookmark
                {mode.folder.count === 1 ? "" : "s"} and any subfolders move to Stash. You can move them
                back.
              </p>
            ) : null}

            {mode.kind === "create" || mode.kind === "rename" ? (
              <div className={field()}>
                <label className={label()} htmlFor="folder-name">
                  Name
                </label>
                <input
                  id="folder-name"
                  className={cn(formControl())}
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={200}
                  required
                  autoFocus
                />
              </div>
            ) : null}

            {mode.kind === "create" || mode.kind === "move" ? (
              <div className={field()}>
                <label className={label()} htmlFor="folder-parent">
                  {mode.kind === "move" ? `Move “${mode.folder.name}” to` : "Inside"}
                </label>
                <select
                  id="folder-parent"
                  className={cn(formControl())}
                  value={parentId}
                  onChange={(event) => setParentId(event.target.value)}
                >
                  {choices.map((choice) => (
                    <option key={choice.id || "top"} value={choice.id} disabled={choice.disabled}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {error ? (
              <p className={fieldError()} role="alert">
                {errorMessage(error)}
              </p>
            ) : null}

            <div className={actions()}>
              <Button
                variant="tertiary"
                onClick={() => {
                  reset();
                  setMode(null);
                }}
              >
                Cancel
              </Button>
              <Button variant={mode.kind === "delete" ? "danger" : "primary"} type="submit" disabled={pending}>
                {pending ? "Working…" : confirmLabel(mode)}
              </Button>
            </div>
          </form>
        )}

        {foldersQuery.isError ? (
          <p className={fieldError()} role="alert">
            {errorMessage(foldersQuery.error)}
          </p>
        ) : null}

        <ul className={list()} aria-label="All folders">
          {rows.map(({ folder, depth }) => {
            const system = isSystemFolder(folder);
            return (
              <li
                key={folder.id}
                className={row()}
                style={{ paddingInlineStart: `calc(var(--space-2) + ${depth} * var(--space-4))` }}
              >
                <span className={folderName()} data-folder-name="">
                  <FolderIcon size={14} aria-hidden="true" />
                  <span className={nameText()}>{folder.name}</span>
                </span>
                <span className={count()}>{folder.count}</span>
                <span className={tools()}>
                  <Button
                    size="sm"
                    variant="tertiary"
                    aria-label={`New subfolder in ${folder.name}`}
                    title="New subfolder"
                    onClick={() => {
                      reset();
                      begin({ kind: "create", parentId: folder.id });
                    }}
                  >
                    <FolderPlus size={14} aria-hidden="true" />
                  </Button>
                  {system ? null : (
                    <>
                      <Button
                        size="sm"
                        variant="tertiary"
                        aria-label={`Rename ${folder.name}`}
                        title="Rename"
                        onClick={() => {
                          reset();
                          begin({ kind: "rename", folder });
                        }}
                      >
                        <Pencil size={14} aria-hidden="true" />
                      </Button>
                      <Button
                        size="sm"
                        variant="tertiary"
                        aria-label={`Move ${folder.name}`}
                        title="Move"
                        onClick={() => {
                          reset();
                          begin({ kind: "move", folder });
                        }}
                      >
                        <FolderInput size={14} aria-hidden="true" />
                      </Button>
                      <Button
                        size="sm"
                        variant="tertiary"
                        aria-label={`Delete ${folder.name}`}
                        title="Delete"
                        onClick={() => {
                          reset();
                          begin({ kind: "delete", folder });
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Modal>
  );
}

function confirmLabel(mode: NonNullable<Mode>): string {
  switch (mode.kind) {
    case "create":
      return "Create folder";
    case "rename":
      return "Save name";
    case "move":
      return "Move folder";
    case "delete":
      return "Delete folder";
  }
}
