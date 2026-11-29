import { useRef, type ReactNode } from "react";
import { useOverflowEdges } from "../../../lib/useOverflowEdges";
import { PressButton } from "../../ui/Pressable";
import { chip, chips, count } from "./BrowserChips.styles";

/**
 * "Which browser": a row of capsule chips under the title (History, Open tabs, Library)
 * or the search field (Search). The first chip is everything; then one per paired
 * browser with how many rows it has. Nothing renders when no browser has rows, so a
 * page with no data stays quiet. Same look as the Search scope chips.
 */
export function BrowserChips({
  browsers,
  value,
  onChange,
  total,
  allLabel = "All browsers",
}: {
  browsers: Array<{ id: string; name: string; count?: number }>;
  /** id of the chosen browser, "" for all. */
  value: string;
  onChange: (id: string) => void;
  /** Rows across all browsers, shown on the first chip; omit to hide it. */
  total?: number;
  allLabel?: string;
}): ReactNode {
  const list = useRef<HTMLUListElement>(null);
  const edges = useOverflowEdges(list, browsers.map((browser) => `${browser.id}:${browser.count ?? ""}`).join("|"));
  if (browsers.length === 0) return null;
  const all = { id: "", name: allLabel, count: total };
  return (
    <ul
      className={chips()}
      aria-label="Browser"
      ref={list}
      data-fade-start={edges.start ? "true" : undefined}
      data-fade-end={edges.end ? "true" : undefined}
    >
      {[all, ...browsers].map((item) => (
        <li key={item.id || "all"}>
          <PressButton
            type="button"
            className={chip()}
            aria-pressed={value === item.id}
            onClick={() => onChange(item.id)}
          >
            {item.name}
            {item.count !== undefined ? <span className={count()}>{item.count}</span> : null}
          </PressButton>
        </li>
      ))}
    </ul>
  );
}
