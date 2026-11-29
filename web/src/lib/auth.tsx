import { flushSync } from "react-dom";
import { crossFadeTheme } from "./themeFade";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, getMe, login as loginRequest, logout as logoutRequest } from "./api";
import { syncStatusBarColor } from "./statusBar";
import type { MeResponse } from "./types";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "./useMediaQuery";

type AuthContextValue = {
  me: MeResponse | null;
  loading: boolean;
  /** The session check failed for a network reason, not because the user is signed out. */
  unreachable: boolean;
  retry: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    retry: false,
    staleTime: 60_000,
  });

  const login = useCallback(
    async (email: string, password: string) => {
      const me = await loginRequest(email, password);
      queryClient.setQueryData(["me"], me);
      await queryClient.invalidateQueries();
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      queryClient.setQueryData(["me"], null);
      queryClient.clear();
    }
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      me: meQuery.data ?? null,
      loading: meQuery.isLoading,
      // fetch() rejects with a plain error when the network is down; a signed-out
      // server answers with an ApiError (401).
      unreachable: meQuery.isError && !(meQuery.error instanceof ApiError),
      retry: () => void meQuery.refetch(),
      login,
      logout,
    }),
    [login, logout, meQuery],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

export type Theme = "light" | "dark" | "system";

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolved: "light" | "dark";
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function systemTheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem("astralsync-theme");
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    // Storage can be unavailable in private browsing.
  }
  return "system";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readTheme);
  const [system, setSystem] = useState<"light" | "dark">(systemTheme);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystem(media.matches ? "dark" : "light");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    const apply = () => {
      // Set here too (the effect below does the same): the view transition snapshots the new
      // colours right after this callback, before a passive effect would run.
      if (next === "system") delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = next;
      setThemeState(next);
      try {
        localStorage.setItem("astralsync-theme", next);
      } catch {
        // The document still changes for this session.
      }
    };
    // The old and new colours cross-fade (lib/themeFade.ts); without the API, or under reduced
    // motion, the theme changes at once.
    crossFadeTheme(() => flushSync(apply));
  }, []);

  const resolved = theme === "system" ? system : theme;

  useEffect(() => {
    if (theme === "system") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = theme;
    }
  }, [theme]);

  // Keep the status bar the same colour as the page: `--color-bg` as computed
  // for the theme, which differs below and above 960px, so it also runs when the
  // width crosses that line and when the system theme flips.
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  useEffect(() => {
    syncStatusBarColor();
  }, [resolved, mobile]);

  const value = useMemo(() => ({ theme, setTheme, resolved }), [resolved, setTheme, theme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
