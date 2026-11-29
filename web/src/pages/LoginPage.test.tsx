// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api";
import { installMatchMedia } from "../test-utils/matchMedia";
import { LoginPage, safeNext, signInProblem } from "./LoginPage";

const login = vi.fn();
vi.mock("../lib/auth", () => ({ useAuth: () => ({ me: null, loading: false, login }) }));

beforeAll(installMatchMedia);
beforeEach(() => login.mockReset());
afterEach(cleanup);

function renderAt(path = "/login") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<p>Signed in page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const email = () => screen.getByLabelText("Email") as HTMLInputElement;
const password = () => screen.getByLabelText("Password", { exact: true }) as HTMLInputElement;
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

describe("LoginPage", () => {
  it("names the server you sign in to", () => {
    renderAt();
    expect(screen.getByRole("heading", { name: "Sign in to your vault" })).toBeTruthy();
    expect(screen.getByText("Enter your email and password below.")).toBeTruthy();
    expect(screen.getByText(window.location.host)).toBeTruthy();
  });

  it("asks for the email first, then the password, and marks only that field", () => {
    renderAt();
    submit();
    expect(screen.getByRole("alert").textContent).toContain("Enter your email address.");
    expect(email().getAttribute("aria-invalid")).toBe("true");
    expect(password().getAttribute("aria-invalid")).toBeNull();
    fireEvent.change(email(), { target: { value: "me@example.com" } });
    submit();
    expect(screen.getByRole("alert").textContent).toContain("Enter your password.");
    expect(password().getAttribute("aria-invalid")).toBe("true");
    expect(login).not.toHaveBeenCalled();
  });

  it("puts the cursor back in the password after a wrong one", async () => {
    login.mockRejectedValueOnce(new ApiError(401, "unauthorized", "bad"));
    renderAt();
    fireEvent.change(email(), { target: { value: " me@example.com " } });
    fireEvent.change(password(), { target: { value: "nope" } });
    submit();
    await screen.findByText("Email or password is incorrect.");
    expect(login).toHaveBeenCalledWith("me@example.com", "nope");
    await waitFor(() => expect(document.activeElement).toBe(password()));
    expect(email().getAttribute("aria-describedby")).toBe("login-error");
  });

  it("goes to the safe next page once signed in", async () => {
    login.mockResolvedValue(undefined);
    renderAt("/login?next=%2Fhistory");
    fireEvent.change(email(), { target: { value: "me@example.com" } });
    fireEvent.change(password(), { target: { value: "right" } });
    submit();
    await waitFor(() => expect(screen.getByText("Signed in page")).toBeTruthy());
  });

  it("shows and hides the password with a toggle button", () => {
    renderAt();
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(password().type).toBe("password");
    fireEvent.click(toggle);
    expect(password().type).toBe("text");
    expect(screen.getByRole("button", { name: "Hide password" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("warns when Caps Lock is on", () => {
    renderAt();
    fireEvent.keyDown(password(), { key: "A", modifierCapsLock: true } as never);
    expect(screen.queryByText("Caps Lock is on.")).toBeTruthy();
  });
});

describe("signInProblem", () => {
  it("passes on the server's wait time when rate limited, and marks no field", () => {
    const problem = signInProblem(new ApiError(429, "rate_limited", "Too many failed sign-in attempts. Try again in 12 min."));
    expect(problem).toEqual({ message: "Too many failed sign-in attempts. Try again in 12 min." });
  });

  it("says when the server cannot be reached or fails", () => {
    expect(signInProblem(new TypeError("Failed to fetch")).message).toMatch(/reach the server/);
    expect(signInProblem(new ApiError(500, "internal", "boom")).message).toMatch(/could not sign you in/);
  });
});

describe("safeNext", () => {
  it("keeps same-site paths and drops everything else", () => {
    expect(safeNext("/history")).toBe("/history");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});
