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
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (me) return <Navigate to={next} replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!token.trim()) {
      setError("Enter the owner bootstrap token.");
      return;
    }

    setSubmitting(true);
    try {
      await login(token.trim());
      navigate(next, { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        setError("That token did not match. Check ASTRALSYNC_ADMIN_TOKEN on the server.");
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

        <div className="as-login__panel">
          <p className="as-kicker">Self-hosted vault</p>
          <h1 className="as-login__title">Sign in to your library</h1>
          <p className="as-login__description">
            Use the bootstrap token from your server configuration. It is exchanged for an HttpOnly
            session cookie.
          </p>

          <form className="as-login__form" onSubmit={handleSubmit}>
            <div className="as-field">
              <label className="as-label" htmlFor="owner-token">
                Owner token
              </label>
              <input
                id="owner-token"
                className="as-input"
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="ASTRALSYNC_ADMIN_TOKEN"
                autoComplete="current-password"
                autoFocus
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? "login-error" : undefined}
              />
              {error ? (
                <p className="as-error" id="login-error" role="alert">
                  {error}
                </p>
              ) : null}
            </div>

            <Button variant="primary" type="submit" disabled={submitting || loading}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="as-login__footer">
            One operator. No cloud account. The token is never stored in the browser.
          </p>
        </div>
      </div>
    </div>
  );
}
