import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { BrandMark } from "../components/app/BrandMark";
import { Button } from "../components/ui/Button";
import { field, formControl, label } from "../components/ui/FormControl";
import { ApiError, getDemoLogin } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cn } from "../lib/cn";
import { APP_VERSION } from "../lib/version";
import {
  alert,
  alertIcon,
  brand,
  brandName,
  brandTile,
  card,
  column,
  demo,
  demoAccount,
  demoLabel,
  demoNote,
  demoTitle,
  demoValue,
  description,
  fields,
  footer,
  form,
  header,
  hint,
  input,
  mono,
  note,
  reveal,
  screen,
  secret,
  secretInput,
  spinner,
  submit,
  title,
} from "./LoginPage.styles";

export function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

/** Which field a failed sign-in points at. */
type Problem = { message: string; email?: boolean; password?: boolean };

/** The message and the fields to mark for an error from `login`. */
export function signInProblem(caught: unknown): Problem {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return { message: "Email or password is incorrect.", email: true, password: true };
    // The server says how long to wait ("Too many failed sign-in attempts. Try again in 12 min.").
    if (caught.status === 429) return { message: caught.message || "Too many attempts. Try again later." };
    if (caught.status >= 500) return { message: "The server could not sign you in. Try again in a moment." };
  }
  if (caught instanceof TypeError) return { message: "Can't reach the server. Check your connection and try again." };
  return { message: caught instanceof Error && caught.message ? caught.message : "Sign-in failed. Try again." };
}

/** "Anything you change is reset every hour." from the server's reset interval; null says nothing. */
export function demoResetNote(minutes: number): string | null {
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  if (minutes === 60) return "Anything you change is reset every hour.";
  if (minutes % 60 === 0) return `Anything you change is reset every ${minutes / 60} hours.`;
  return `Anything you change is reset every ${minutes} minutes.`;
}

export function LoginPage() {
  const { me, loading, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  // Only a public demo server answers; everywhere else this is a 404 and nothing is shown.
  const demoQuery = useQuery({ queryKey: ["auth", "demo"], queryFn: getDemoLogin, retry: false, staleTime: Infinity });
  const demoLogin = demoQuery.data ?? null;

  if (me) return <Navigate to={next} replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!email.trim()) {
      setProblem({ message: "Enter your email address.", email: true });
      emailRef.current?.focus();
      return;
    }
    if (!password) {
      setProblem({ message: "Enter your password.", password: true });
      passwordRef.current?.focus();
      return;
    }
    setProblem(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(next, { replace: true });
    } catch (caught) {
      const found = signInProblem(caught);
      setProblem(found);
      // A wrong password is the usual cause: put the cursor back in it, selected, ready to retype.
      // After the message has rendered, so the focus change does not interrupt this update.
      if (found.password) {
        requestAnimationFrame(() => {
          passwordRef.current?.focus();
          passwordRef.current?.select();
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function trackCapsLock(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(event.getModifierState?.("CapsLock") ?? false);
  }

  const describedBy = (own: string | false) => [own, problem ? "login-error" : false].filter(Boolean).join(" ") || undefined;

  return (
    <div className={screen()} data-flat-controls="">
      <main className={column()}>
        <div className={brand()}>
          <span className={brandTile()}>
            <BrandMark size={28} />
          </span>
          <span className={brandName()}>AstralSync</span>
        </div>

        <section className={card()} aria-labelledby="login-title">
          <div className={header()}>
            <h1 className={title()} id="login-title">
              Sign in to your vault
            </h1>
            <p className={description()}>Enter your email and password below.</p>
          </div>

          {demoLogin ? (
            <section className={demo()} aria-labelledby="login-demo-title">
              <h2 className={demoTitle()} id="login-demo-title">
                Demo account
              </h2>
              <dl className={demoAccount()}>
                <dt className={demoLabel()}>Email</dt>
                <dd className={demoValue()}>{demoLogin.email}</dd>
                <dt className={demoLabel()}>Password</dt>
                <dd className={demoValue()}>{demoLogin.password}</dd>
              </dl>
              {demoResetNote(demoLogin.resetMinutes) ? <p className={demoNote()}>{demoResetNote(demoLogin.resetMinutes)}</p> : null}
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEmail(demoLogin.email);
                  setPassword(demoLogin.password);
                  setProblem(null);
                  passwordRef.current?.focus();
                }}
              >
                Use demo account
              </Button>
            </section>
          ) : null}

            <form className={form()} data-large-controls="" data-stretch-buttons="" onSubmit={handleSubmit} noValidate>
              <div className={fields()}>
                <div className={field()}>
                  <label className={label()} htmlFor="login-email">
                    Email
                  </label>
                  <input
                    ref={emailRef}
                    id="login-email"
                    name="email"
                    className={cn(formControl(), input())}
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                  autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                    aria-invalid={problem?.email ? "true" : undefined}
                    aria-describedby={describedBy(false)}
                  />
                </div>

                <div className={field()}>
                  <label className={label()} htmlFor="login-password">
                    Password
                  </label>
                  <div className={secret()}>
                    <input
                      ref={passwordRef}
                      id="login-password"
                      name="password"
                      className={cn(formControl(), input(), secretInput())}
                      type={shown ? "text" : "password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      onKeyDown={trackCapsLock}
                      onKeyUp={trackCapsLock}
                      onBlur={() => setCapsLock(false)}
                      placeholder="Enter your password"
                    autoComplete="current-password"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={problem?.password ? "true" : undefined}
                      aria-describedby={describedBy(capsLock && "login-caps")}
                    />
                    <button
                      type="button"
                      className={reveal()}
                      aria-label={shown ? "Hide password" : "Show password"}
                      aria-controls="login-password"
                      aria-pressed={shown}
                      onClick={() => {
                        setShown((value) => !value);
                        passwordRef.current?.focus();
                      }}
                    >
                      {shown ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    </button>
                  </div>
                  {capsLock ? (
                    <p className={hint()} id="login-caps" aria-live="polite">
                      Caps Lock is on.
                    </p>
                  ) : null}
                </div>
              </div>

              {problem ? (
                <p className={alert()} id="login-error" role="alert">
                  <AlertCircle className={alertIcon()} size={16} aria-hidden="true" />
                  {problem.message}
                </p>
              ) : null}

              <Button className={submit()} variant="primary" size="lg" type="submit" disabled={loading} aria-busy={submitting || undefined}>
                {submitting ? (
                  <>
                    <Loader2 className={spinner()} size={16} aria-hidden="true" />
                    Signing in…
                  </>
                ) : (
                  "Sign in"
                )}
              </Button>
            </form>

          <p className={note()}>You stay signed in on this browser for 7 days.</p>
        </section>

        <p className={footer()}>
          <span className={mono()}>{window.location.host}</span>
          <span aria-hidden="true">·</span>
          <span>
            AstralSync <span className={mono()}>v{APP_VERSION}</span>
          </span>
        </p>
      </main>
    </div>
  );
}
