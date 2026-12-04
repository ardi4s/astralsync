import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { formatNumber } from "../../../lib/format";
import type { StatNote } from "../../../lib/overviewStats";
import { PushLink } from "../../ui/PushLink";
import { RollingNumber } from "../../ui/RollingNumber";
import { arrow, cards, cell, dot, figure, head, note as noteClass } from "./StatCards.styles";

export type StatCardItem = {
  label: string;
  /** Where the number leads. */
  to: string;
  /** `undefined` while loading: shows "—". */
  value: number | undefined;
  /** One computed line under the figure; left out while loading. */
  note?: StatNote;
};

export function StatCards({ items, className }: { items: StatCardItem[]; className?: string }): ReactNode {
  return (
    <nav aria-label="Overview summary" className={className}>
      <ul className={cards()}>
        {items.map((item) => {
          const text = typeof item.value === "number" ? formatNumber(item.value) : "—";
          return (
            <li key={item.label} data-appear="" data-reveal="" className="min-w-0 bg-bg">
              <PushLink
                to={item.to}
                className={cell()}
                aria-label={`${text} ${item.label}${item.note ? `, ${item.note.text}` : ""}`}
              >
                <span className={head()}>
                  {item.label}
                  <ArrowUpRight className={arrow()} size={14} aria-hidden="true" />
                </span>
                <span className={figure()} aria-hidden="true">
                  <RollingNumber value={text} />
                </span>
                <span className={noteClass()} aria-hidden="true">
                  {item.note?.tone ? <span className={dot({ tone: item.note.tone })} /> : null}
                  {item.note?.text}
                </span>
              </PushLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
