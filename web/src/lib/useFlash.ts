import { useCallback, useEffect, useRef, useState } from "react";

/** A value that clears itself after `ms`, e.g. the id of the row that just succeeded. */
export function useFlash<T>(ms = 1600): [T | null, (value: T) => void] {
  const [value, setValue] = useState<T | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flash = useCallback(
    (next: T) => {
      setValue(next);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setValue(null), ms);
    },
    [ms],
  );
  return [value, flash];
}
