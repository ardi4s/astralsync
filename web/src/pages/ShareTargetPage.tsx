import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Inbox,
  Loader2,
  LockKeyhole,
  Plus,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { BrandMark } from "../components/app/BrandMark";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { TagInput } from "../components/dashboard/TagInput";
import { TagList } from "../components/library/TagList";
import { StandaloneScreen } from "../components/app/StandaloneScreen";
import { Badge } from "../components/ui/Badge";
import { Button, button } from "../components/ui/Button";
import { mono } from "../components/settings/SettingsSection";
import { TAGS_QUERY_KEY, createBookmark, getTags, ApiError } from "../lib/api";
import { useQuery } from "@tanstack/react-query";
import { tagSuggestions, withDraft } from "../lib/tags";
import type { BookmarkTag, CreateBookmarkResponse } from "../lib/types";
import { field, fieldError, label } from "../components/ui/FormControl";
import { useAuth } from "../lib/auth";
import {
  errorMessage,
  extractSharedUrl,
  hostname,
  titleFromShare,
} from "../lib/format";
import { actions, brand, brandName, column, description, footnote, panel, shareTitle, status, tagForm, url } from "./ShareTargetPage.styles";

type ShareState = "extracting" | "saving" | "saved" | "missing" | "unauthorized" | "error";

export function ShareTargetPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { me, loading } = useAuth();

  const [state, setState] = useState<ShareState>("extracting");
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  const [sharedTitle, setSharedTitle] = useState("");
  const [alreadySaved, setAlreadySaved] = useState(false);
  const [failure, setFailure] = useState("");
  const [adding, setAdding] = useState(false);
  // Tags: the link is saved at once; tags are added to it afterwards, which holds the redirect.
  const [savedTags, setSavedTags] = useState<BookmarkTag[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [tagging, setTagging] = useState<"idle" | "saving" | "saved">("idle");
  const [tagFailure, setTagFailure] = useState("");
  const [holding, setHolding] = useState(false);
  const allTags = useQuery({ queryKey: TAGS_QUERY_KEY, queryFn: getTags, enabled: state === "saved" });
  const started = useRef(false);
  const redirect = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (redirect.current !== null) window.clearTimeout(redirect.current);
    };
  }, []);

  useEffect(() => {
    if (loading || started.current) return;
    started.current = true;

    const url = extractSharedUrl(params.get("url"), params.get("text"));
    if (!url) {
      setState("missing");
      return;
    }

    const title = titleFromShare(params.get("title"), params.get("text"), url);
    setSharedUrl(url);
    setSharedTitle(title);

    if (!me) {
      setState("unauthorized");
      return;
    }

    setState("saving");
    createBookmark({ url, title })
      .then(onSaved)
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          setState("unauthorized");
          return;
        }
        setFailure(errorMessage(error));
        setState("error");
      });
  }, [loading, me, navigate, params, queryClient]);

  function scheduleRedirect(delay: number) {
    if (redirect.current !== null) window.clearTimeout(redirect.current);
    redirect.current = window.setTimeout(() => navigate("/?shared=1", { replace: true }), delay);
  }

  async function onSaved(result: CreateBookmarkResponse) {
    setAlreadySaved(!result.created);
    setSavedTags(result.bookmark.tags ?? []);
    setState("saved");
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
      queryClient.invalidateQueries({ queryKey: ["overview"] }),
    ]);
    scheduleRedirect(1800);
  }

  /** Touching the tag field stops the redirect: the owner is still here. */
  function holdRedirect() {
    if (redirect.current !== null) window.clearTimeout(redirect.current);
    redirect.current = null;
    setHolding(true);
  }

  async function saveTags() {
    if (!sharedUrl) return;
    const names = withDraft(tags, tagDraft);
    if (names.length === 0) return;
    setTagging("saving");
    setTagFailure("");
    try {
      // Saving the same address again adds the tags to the bookmark (R3.11).
      const result = await createBookmark({
        url: sharedUrl,
        title: sharedTitle,
        tags: names.map((name) => ({ name, source: "manual" })),
      });
      setSavedTags(result.bookmark.tags ?? []);
      setTags([]);
      setTagDraft("");
      setTagging("saved");
      await queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
      scheduleRedirect(1200);
    } catch (error: unknown) {
      setTagging("idle");
      setTagFailure(errorMessage(error));
    }
  }

  const loginNext = `/login?next=${encodeURIComponent(
    `${location.pathname}${location.search}`,
  )}`;

  function retry() {
    if (!sharedUrl) return;
    setState("saving");
    setFailure("");
    createBookmark({ url: sharedUrl, title: sharedTitle })
      .then(onSaved)
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          setState("unauthorized");
          return;
        }
        setFailure(errorMessage(error));
        setState("error");
      });
  }

  return (
    <StandaloneScreen>
      <div className={column()}>
        <div className={brand()}>
          <BrandMark size={24} />
          <span className={brandName()}>AstralSync</span>
          <Badge className="ml-auto">Share target</Badge>
        </div>

        <div className={panel()}>
          {state === "extracting" || state === "saving" ? (
            <>
              <span className={status()}>
                <Loader2 className="animate-spin motion-reduce:animate-none" size={18} aria-hidden="true" />
                Saving to Inbox…
              </span>
              <h1 className={shareTitle()}>
                {sharedTitle || "Checking the shared link"}
              </h1>
              <p className={description()}>
                Validating the URL, deduplicating it, and writing one bookmark. This takes a moment.
              </p>
              {sharedUrl ? <code className={url()}>{sharedUrl}</code> : null}
            </>
          ) : null}

          {state === "saved" ? (
            <>
              <span className={status()} data-state="saved">
                <CheckCircle2 size={18} aria-hidden="true" />
                {alreadySaved ? "Already in your vault" : "Saved to Inbox"}
              </span>
              <h1 className={shareTitle()}>
                {sharedTitle || (sharedUrl ? hostname(sharedUrl) : "Bookmark saved")}
              </h1>
              <p className={description()}>
                {alreadySaved
                  ? "This link is already in your vault, so it was not added again."
                  : "The bookmark is now available on every paired browser."}
              </p>
              {sharedUrl ? <code className={url()}>{sharedUrl}</code> : null}

              <form
                className={tagForm()}
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveTags();
                }}
                onFocusCapture={holdRedirect}
                onPointerDownCapture={holdRedirect}
              >
                <div className={field()}>
                  <label className={label()} htmlFor="share-tags">
                    Tags
                  </label>
                  {savedTags.length ? (
                    <TagList tags={savedTags} limit={50} vt="share-tags" />
                  ) : null}
                  <TagInput
                    id="share-tags"
                    tags={tags}
                    onTagsChange={setTags}
                    draft={tagDraft}
                    onDraftChange={setTagDraft}
                    suggestions={tagSuggestions(
                      allTags.data?.tags ?? [],
                      [...tags, ...savedTags.map((tag) => tag.name)],
                    )}
                  />
                </div>
                {tagFailure ? (
                  <p className={fieldError()} role="alert">
                    {tagFailure}
                  </p>
                ) : null}
                {holding ? (
                  <Button
                    variant="secondary"
                    type="submit"
                    disabled={tagging === "saving" || withDraft(tags, tagDraft).length === 0}
                  >
                    {tagging === "saving" ? "Adding tags…" : "Add tags"}
                  </Button>
                ) : null}
              </form>

              <div className={actions()} data-stretch-buttons="">
                <Link className={button({ variant: "primary" })} to="/">
                  Back to dashboard <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className={button({ variant: "secondary" })} to="/bookmarks?folder=inbox">
                  <Inbox size={16} aria-hidden="true" /> Open Inbox
                </Link>
              </div>
              <p className={footnote()} role="status">
                {tagging === "saved"
                  ? "Tags added. Redirecting to your dashboard…"
                  : holding
                    ? "Add tags, or go back when you are done."
                    : "Redirecting to your dashboard… Tap Tags to add some first."}
              </p>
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
                The link is still in this address. Sign in, then AstralSync will finish saving it
                automatically.
              </p>
              {sharedUrl ? <code className={url()}>{sharedUrl}</code> : null}
              <div className={actions()} data-stretch-buttons="">
                <Link className={button({ variant: "primary" })} to={loginNext}>
                  Sign in and save <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className={button({ variant: "secondary" })} to="/">
                  Back to dashboard
                </Link>
              </div>
            </>
          ) : null}

          {state === "error" ? (
            <>
              <span className={status()} data-state="danger">
                <AlertCircle size={18} aria-hidden="true" />
                Could not save
              </span>
              <h1 className={shareTitle()}>
                The server did not accept the bookmark
              </h1>
              <p className={description()}>{failure}</p>
              {sharedUrl ? <code className={url()}>{sharedUrl}</code> : null}
              <div className={actions()} data-stretch-buttons="">
                <Button variant="primary" onClick={retry}>
                  Try again
                </Button>
                <Button variant="secondary" onClick={() => setAdding(true)}>
                  Add manually
                </Button>
                <Link className={button({ variant: "tertiary" })} to="/">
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
        initialTitle={sharedTitle}
      />
    </StandaloneScreen>
  );
}
