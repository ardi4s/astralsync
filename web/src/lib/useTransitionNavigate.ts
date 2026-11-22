import { useCallback } from "react";
import { useNavigate, type NavigateOptions, type To } from "react-router-dom";
import { runNavigation, type NavDir } from "./navTransition";

/**
 * `navigate` wrapped in a push/pop view transition on phones. `dir` is "forward" for
 * a drill-down, "back" for Back and "fade" for tab switches. Falls back to a plain
 * navigation where the View Transitions API is missing.
 */
export function useTransitionNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (to: To, dir: NavDir, options?: NavigateOptions) => {
      runNavigation(() => navigate(to, options), dir);
    },
    [navigate],
  );
}
