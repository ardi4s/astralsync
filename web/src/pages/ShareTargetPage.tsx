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
import { Button } from "../components/ui/Button";
import { createBookmark, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  errorMessage,
  extractSharedUrl,
  hostname,
  titleFromShare,
} from "../lib/format";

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
      .then(async (result) => {
        setAlreadySaved(!result.created);
        setState("saved");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
          queryClient.invalidateQueries({ queryKey: ["overview"] }),
        ]);
        redirect.current = window.setTimeout(() => navigate("/?shared=1", { replace: true }), 1800);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          setState("unauthorized");
          return;
        }
        setFailure(errorMessage(error));
        setState("error");
      });
  }, [loading, me, navigate, params, queryClient]);

  const loginNext = `/login?next=${encodeURIComponent(
    `${location.pathname}${location.search}`,
  )}`;

  function retry() {
    if (!sharedUrl) return;
    setState("saving");
    setFailure("");
    createBookmark({ url: sharedUrl, title: sharedTitle })
      .then(async (result) => {
        setAlreadySaved(!result.created);
        setState("saved");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
          queryClient.invalidateQueries({ queryKey: ["overview"] }),
        ]);
        redirect.current = window.setTimeout(() => navigate("/?shared=1", { replace: true }), 1800);
      })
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
    <div className="as-standalone">
      <div className="as-share">
        <div className="as-share__brand">
          <BrandMark size={24} />
          <span className="as-brand__name">AstralSync</span>
          <span className="as-badge" style={{ marginLeft: "auto" }}>
            Share target
          </span>
        </div>

        <div className="as-share__panel">
          {state === "extracting" || state === "saving" ? (
            <>
              <span className="as-share__status">
                <Loader2 className="animate-spin motion-reduce:animate-none" size={18} aria-hidden="true" />
                Saving to Inbox…
              </span>
              <h1 className="as-share__title" style={{ marginTop: 16 }}>
                {sharedTitle || "Checking the shared link"}
              </h1>
              <p className="as-share__description">
                Validating the URL, deduplicating it, and writing one bookmark. This takes a moment.
              </p>
              {sharedUrl ? <code className="as-share__url">{sharedUrl}</code> : null}
            </>
          ) : null}

          {state === "saved" ? (
            <>
              <span className="as-share__status" data-state="saved">
                <CheckCircle2 size={18} aria-hidden="true" />
                {alreadySaved ? "Already in your vault" : "Saved to Inbox"}
              </span>
              <h1 className="as-share__title" style={{ marginTop: 16 }}>
                {sharedTitle || (sharedUrl ? hostname(sharedUrl) : "Bookmark saved")}
              </h1>
              <p className="as-share__description">
                {alreadySaved
                  ? "That link was already saved. Nothing was duplicated."
                  : "The bookmark is now available on every paired browser."}
              </p>
              {sharedUrl ? <code className="as-share__url">{sharedUrl}</code> : null}
              <div className="as-share__actions" data-stretch-buttons="">
                <Link className="as-button as-button--primary" to="/">
                  Back to dashboard <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className="as-button as-button--secondary" to="/bookmarks?folder=inbox">
                  <Inbox size={16} aria-hidden="true" /> Open Inbox
                </Link>
              </div>
              <p className="as-share__footnote">Redirecting to your dashboard…</p>
            </>
          ) : null}

          {state === "missing" ? (
            <>
              <span className="as-share__status" data-state="danger">
                <AlertCircle size={18} aria-hidden="true" />
                No valid link found
              </span>
              <h1 className="as-share__title" style={{ marginTop: 16 }}>
                This share did not include an http(s) URL
              </h1>
              <p className="as-share__description">
                Android sometimes sends only text. AstralSync accepts links that begin with{" "}
                <span className="as-mono">http://</span> or{" "}
                <span className="as-mono">https://</span>. Add the bookmark manually, or share the
                page again from its address bar.
              </p>
              <div className="as-share__actions" data-stretch-buttons="">
                <Button variant="primary" onClick={() => setAdding(true)}>
                  <Plus size={16} aria-hidden="true" /> Add manually
                </Button>
                <Link className="as-button as-button--secondary" to="/">
                  Back to dashboard
                </Link>
              </div>
            </>
          ) : null}

          {state === "unauthorized" ? (
            <>
              <span className="as-share__status" data-state="warning">
                <LockKeyhole size={18} aria-hidden="true" />
                Sign in required
              </span>
              <h1 className="as-share__title" style={{ marginTop: 16 }}>
                Your session expired before the share arrived
              </h1>
              <p className="as-share__description">
                The link is still in this address. Sign in, then AstralSync will finish saving it
                automatically.
              </p>
              {sharedUrl ? <code className="as-share__url">{sharedUrl}</code> : null}
              <div className="as-share__actions" data-stretch-buttons="">
                <Link className="as-button as-button--primary" to={loginNext}>
                  Sign in and save <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className="as-button as-button--secondary" to="/">
                  Back to dashboard
                </Link>
              </div>
            </>
          ) : null}

          {state === "error" ? (
            <>
              <span className="as-share__status" data-state="danger">
                <AlertCircle size={18} aria-hidden="true" />
                Could not save
              </span>
              <h1 className="as-share__title" style={{ marginTop: 16 }}>
                The server did not accept the bookmark
              </h1>
              <p className="as-share__description">{failure}</p>
              {sharedUrl ? <code className="as-share__url">{sharedUrl}</code> : null}
              <div className="as-share__actions" data-stretch-buttons="">
                <Button variant="primary" onClick={retry}>
                  Try again
                </Button>
                <Button variant="secondary" onClick={() => setAdding(true)}>
                  Add manually
                </Button>
                <Link className="as-button as-button--tertiary" to="/">
                  Back to dashboard
                </Link>
              </div>
            </>
          ) : null}
        </div>

        <p className="as-share__footnote">
          Only the URL, title, and timestamps are stored. Page content is never read.
        </p>
      </div>

      <AddBookmarkDialog
        open={adding}
        onClose={() => setAdding(false)}
        initialUrl={sharedUrl ?? ""}
        initialTitle={sharedTitle}
      />
    </div>
  );
}
