import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { withQuery } from "./pageSearch";

/**
 * The page filter lives in `?q=`, so the desktop top-bar search and a phone's
 * in-page search bar edit the same value and it survives reload and back.
 */
export function useUrlQuery(): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const setQuery = useCallback(
    (value: string) => {
      setParams(
        (current) => {
          const next = withQuery(`?${current.toString()}`, value);
          return new URLSearchParams(next);
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [query, setQuery];
}
