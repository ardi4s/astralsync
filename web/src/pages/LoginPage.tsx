import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { BrandMark } from "../components/app/BrandMark";
import { Button } from "../components/ui/Button";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export function LoginPage() {
  const { me, loading, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (me) return <Navigate to={next} replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(next, { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        setError("Email or password is incorrect.");
      } else {
        setError(caught instanceof Error ? caught.message : "Login failed. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="as-standalone">
      <div className="as-login">
        <div className="as-share__brand">
          <BrandMark size={24} />
          <span className="as-brand__name">AstralSync</span>
        </div>

        <div className="as-login__panel" data-large-controls="">
          <p className="as-kicker">Self-hosted vault</p>
          <h1 className="as-login__title">Sign in</h1>
          <p className="as-login__description">
            Your credentials are exchanged for an HttpOnly session cookie and never stored in the
            browser.
          </p>

          <form className="as-login__form" data-stretch-buttons="" onSubmit={handleSubmit}>
            <div className="as-field">
              <label className="as-label" htmlFor="login-email">
                Email
              </label>
              <input
                id="login-email"
                className="as-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                autoFocus
                required
                aria-invalid={error ? "true" : undefined}
              />
            </div>

            <div className="as-field">
              <label className="as-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                className="as-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? "login-error" : undefined}
              />
              {error && (
                <p className="as-error" id="login-error" role="alert">
                  {error}
                </p>
              )}
            </div>

            <Button variant="primary" type="submit" disabled={submitting || loading}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="as-login__footer">One operator. No cloud account.</p>
        </div>
      </div>
    </div>
  );
}
