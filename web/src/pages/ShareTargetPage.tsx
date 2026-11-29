import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Inbox as StashIcon,
  Loader2,
  LockKeyhole,
  Plus,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { BrandMark } from "../components/app/BrandMark";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { TagInput } from "../components/dashboard/TagInput";
import { TagList } from "../components/library/TagList";
import { StandaloneScreen } from "../components/app/StandaloneScreen";
import { Badge } from "../components/ui/Badge";
import { Button, button } from "../components/ui/Button";
import { FolderSelect } from "../components/ui/FolderSelect";
import { mono } from "../components/settings/SettingsSection";
import { TAGS_QUERY_KEY, createBookmark, getFolders, getTags, ApiError } from "../lib/api";
import { useQuery } from "@tanstack/react-query";
import { tagSuggestions, withDraft } from "../lib/tags";
import type { BookmarkTag } from "../lib/types";
import { field, fieldError, formControl, label } from "../components/ui/FormControl";
import { useAuth } from "../lib/auth";
import { CLOSE_AFTER_MS, closeShareWindow, libraryPathFor, type SaveIntent } from "../lib/afterSave";
import {
  errorMessage,
  extractSharedUrl,
  hostname,
  titleFromShare,
} from "../lib/format";
import { actions, brand, brandName, column, description, footnote, panel, shareTitle, status, tagForm, url } from "./ShareTargetPage.styles";

type ShareState = "extracting" | "review" | "saving" | "saved" | "missing" | "unauthorized" | "error";

export function ShareTargetPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { me, loading } = useAuth();

  const [state, setState] = useState<ShareState>("extracting");
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  // What the owner reviews before anything is saved: title, folder and tags.
  const [title, setTitle] = useState("");
  const [folderId, setFolderId] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [alreadySaved, setAlreadySaved] = useState(false);
  const [savedTags, setSavedTags] = useState<BookmarkTag[]>([]);
  const [savedFolder, setSavedFolder] = useState("Stash");
  const [savedTitle, setSavedTitle] = useState("");
  const [failure, setFailure] = useState("");
  const [adding, setAdding] = useState(false);
  const reviewing = state === "review" || state === "saving" || state === "error";
  const allTags = useQuery({ queryKey: TAGS_QUERY_KEY, queryFn: getTags, enabled: reviewing });
  const folders = useQuery({ queryKey: ["folders"], queryFn: getFolders, enabled: reviewing });
  const started = useRef(false);

  useEffect(() => {
    if (loading || started.current) return;
    started.current = true;

    const url = extractSharedUrl(params.get("url"), params.get("text"));
    if (!url) {
      setState("missing");
      return;
    }
    setSharedUrl(url);
    setTitle(titleFromShare(params.get("title"), params.get("text"), url));
    // Nothing is saved yet: the owner reviews the link first (or signs in).
    setState(me ? "review" : "unauthorized");
  }, [loading, me, params]);

  // The button pressed last, for its "Saving…" and "Try again" labels.
  const [intent, setIntent] = useState<SaveIntent>("close");

  async function save(event: FormEvent | undefined, chosen: SaveIntent) {
    event?.preventDefault();
    if (!sharedUrl) return;
    setIntent(chosen);
    const names = withDraft(tags, tagDraft);
    setState("saving");
    setFailure("");
    try {
      const result = await createBookmark({
        url: sharedUrl,
        title: title.trim() || undefined,
        folderId: folderId || undefined,
        tags: names.length ? names.map((name) => ({ name, source: "manual" })) : undefined,
      });
      setAlreadySaved(!result.created);
      setSavedTags(result.bookmark.tags ?? []);
      setSavedFolder(result.bookmark.folderName || "Stash");
      setSavedTitle(result.bookmark.title || title);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
      ]);
      if (chosen === "open") {
        // Save and open: straight to the bookmark in the Library.
        navigate(libraryPathFor(result.bookmark), { replace: true });
        return;
      }
      // Save: show the result for a moment, then close the window the share opened. When the
      // browser refuses (a tab the owner opened by hand), the saved screen simply stays.
      setState("saved");
      window.setTimeout(() => closeShareWindow(), CLOSE_AFTER_MS);
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        setState("unauthorized");
        return;
      }
      setFailure(errorMessage(error));
      setState("error");
    }
  }

  const loginNext = `/login?next=${encodeURIComponent(
    `${location.pathname}${location.search}`,
  )}`;

  const busy = state === "saving";

  return (
    <StandaloneScreen>
      <div className={column()}>
        <div className={brand()}>
          <BrandMark size={24} />
          <span className={brandName()}>AstralSync</span>
          <Badge className="ml-auto">Share target</Badge>
        </div>

        <div className={panel()}>
          {state === "extracting" ? (
            <span className={status()}>
              <Loader2 className="animate-spin motion-reduce:animate-none" size={18} aria-hidden="true" />
              Reading the shared link…
            </span>
          ) : null}

          {state === "review" || state === "saving" || state === "error" ? (
            <>
              <span className={status()} data-state={state === "error" ? "danger" : undefined}>
                {state === "error" ? (
                  <AlertCircle size={18} aria-hidden="true" />
                ) : state === "saving" ? (
                  <Loader2 className="animate-spin motion-reduce:animate-none" size={18} aria-hidden="true" />
                ) : (
                  <StashIcon size={18} aria-hidden="true" />
                )}
                {state === "error" ? "Could not save" : state === "saving" ? "Saving…" : "Review before saving"}
              </span>
              <h1 className={shareTitle()}>Save this link?</h1>
              {sharedUrl ? <code className={url()}>{sharedUrl}</code> : null}
              {state === "error" ? (
                <p className={fieldError()} role="alert">
                  {failure}
                </p>
              ) : null}

              <form className={tagForm()} onSubmit={(event) => void save(event, "close")}>
                <div className={field()}>
                  <label className={label()} htmlFor="share-title">
                    Title
                  </label>
                  <input
                    id="share-title"
                    className={formControl()}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Leave blank to use the page title"
                    disabled={busy}
                  />
                </div>

                <div className={field()}>
                  <label className={label()} htmlFor="share-folder">
                    Folder
                  </label>
                  <FolderSelect
                    id="share-folder"
                    folders={folders.data?.folders ?? []}
                    value={folderId}
                    onChange={setFolderId}
                    defaultLabel="Stash"
                    disabled={busy}
                  />
                </div>

                <div className={field()}>
                  <label className={label()} htmlFor="share-tags">
                    Tags <span className="text-text-secondary">(optional, Enter or comma to add)</span>
                  </label>
                  <TagInput
                    id="share-tags"
                    tags={tags}
                    onTagsChange={setTags}
                    draft={tagDraft}
                    onDraftChange={setTagDraft}
                    suggestions={tagSuggestions(allTags.data?.tags ?? [], tags)}
                  />
                </div>

                <div className={actions()} data-stretch-buttons="">
                  <Button variant="primary" type="submit" disabled={busy || !sharedUrl}>
                    {busy && intent === "close" ? "Saving…" : state === "error" && intent === "close" ? "Try again" : "Save"}
                  </Button>
                  <Button
                    variant="secondary"
                    type="button"
                    disabled={busy || !sharedUrl}
                    onClick={() => void save(undefined, "open")}
                  >
                    {busy && intent === "open" ? "Saving…" : state === "error" && intent === "open" ? "Try again" : "Save and open"}
                  </Button>
                  <Link className={button({ variant: "secondary" })} to="/" aria-disabled={busy}>
                    Cancel
                  </Link>
                </div>
              </form>
            </>
          ) : null}

          {state === "saved" ? (
            <>
              <span className={status()} data-state="saved" role="status">
                <CheckCircle2 size={18} aria-hidden="true" />
                {alreadySaved ? "Already in your vault" : `Saved to ${savedFolder}`}
              </span>
              <h1 className={shareTitle()}>
                {savedTitle || (sharedUrl ? hostname(sharedUrl) : "Bookmark saved")}
              </h1>
              <p className={description()}>
                {alreadySaved
                  ? "This link was already saved, so it was not added again. Any tags you chose were added to it."
                  : "The bookmark is now available on every paired browser."}
              </p>
              {sharedUrl ? <code className={url()}>{sharedUrl}</code> : null}
              {savedTags.length ? (
                <div className={tagForm()}>
                  <TagList tags={savedTags} limit={50} vt="share-tags" />
                </div>
              ) : null}

              <div className={actions()} data-stretch-buttons="">
                <Link className={button({ variant: "primary" })} to="/">
                  Back to dashboard <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className={button({ variant: "secondary" })} to="/bookmarks?folder=stash">
                  <StashIcon size={16} aria-hidden="true" /> Open Stash
                </Link>
              </div>
            </>
          ) : null}

          {state === "missing" ? (
            <>
              <span className={status()} data-state="danger">
                <AlertCircle size={18} aria-hidden="true" />
                No valid link found
              </span>
              <h1 className={shareTitle()}>
                This share did not include an http(s) URL
              </h1>
              <p className={description()}>
                Android sometimes sends only text. AstralSync accepts links that begin with{" "}
                <span className={mono()}>http://</span> or{" "}
                <span className={mono()}>https://</span>. Add the bookmark manually, or share the
                page again from its address bar.
              </p>
              <div className={actions()} data-stretch-buttons="">
                <Button variant="primary" onClick={() => setAdding(true)}>
                  <Plus size={16} aria-hidden="true" /> Add manually
                </Button>
                <Link className={button({ variant: "secondary" })} to="/">
                  Back to dashboard
                </Link>
              </div>
            </>
          ) : null}

          {state === "unauthorized" ? (
            <>
              <span className={status()} data-state="warning">
                <LockKeyhole size={18} aria-hidden="true" />
                Sign in required
              </span>
              <h1 className={shareTitle()}>
                Your session expired before the share arrived
              </h1>
              <p className={description()}>
                The link is still in this address. Sign in, then you can review it and save it.
              </p>
              {sharedUrl ? <code className={url()}>{sharedUrl}</code> : null}
              <div className={actions()} data-stretch-buttons="">
                <Link className={button({ variant: "primary" })} to={loginNext}>
                  Sign in <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className={button({ variant: "secondary" })} to="/">
                  Back to dashboard
                </Link>
              </div>
            </>
          ) : null}

        </div>

        <p className={footnote()}>
          Only the URL, title, and timestamps are stored. Page content is never read.
        </p>
      </div>

      <AddBookmarkDialog
        open={adding}
        onClose={() => setAdding(false)}
        initialUrl={sharedUrl ?? ""}
        initialTitle={title}
      />
    </StandaloneScreen>
  );
}
