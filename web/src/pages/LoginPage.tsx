import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { StandaloneCard, StandaloneScreen } from "../components/app/StandaloneScreen";
import { cn } from "../lib/cn";
import { field, fieldError, formControl, label } from "../components/ui/FormControl";
import { footer, form, input } from "./LoginPage.styles";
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
    <StandaloneScreen>
      <StandaloneCard
        kickerText="Self-hosted vault"
        heading="Sign in"
        text="Signing in sets an HttpOnly session cookie that lasts 7 days. Your password is not stored in the browser."
      >
        <form className={form()} data-stretch-buttons="" onSubmit={handleSubmit}>
          <div className={field()}>
            <label className={label()} htmlFor="login-email">
              Email
            </label>
            <input
              id="login-email"
              className={cn(formControl(), input())}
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

          <div className={field()}>
            <label className={label()} htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              className={cn(formControl(), input())}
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
              <p className={fieldError()} id="login-error" role="alert">
                {error}
              </p>
            )}
          </div>

          <Button variant="primary" type="submit" disabled={submitting || loading}>
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className={footer()}>One operator. No cloud account.</p>
      </StandaloneCard>
    </StandaloneScreen>
  );
}
