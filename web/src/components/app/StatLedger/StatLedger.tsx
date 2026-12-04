import { motion } from "motion/react";
import type { ReactNode } from "react";
import { formatNumber } from "../../../lib/format";
import { usePress } from "../../../lib/usePress";
import { PushLink } from "../../ui/PushLink";
import { RollingNumber } from "../../ui/RollingNumber";
import { caption, cell, figure, ledger } from "./StatLedger.styles";

export type LedgerStat = {
  label: string;
  /** Where the number leads. */
  to: string;
  /** `undefined` while loading: shows "—". */
  value: number | undefined;
};

const MotionPushLink = motion.create(PushLink);

/** The four counts as one flat, centred row, on the phone and the web. */
export function StatLedger({ stats, className }: { stats: LedgerStat[]; className?: string }): ReactNode {
  const press = usePress();
  return (
    <nav aria-label="Overview summary" className={className}>
      <ul className={ledger()}>
        {stats.map((stat) => {
          const text = typeof stat.value === "number" ? formatNumber(stat.value) : "—";
          return (
            <li key={stat.label} data-appear="" data-reveal="" className="min-w-0">
              <MotionPushLink
                to={stat.to}
                className={cell()}
                aria-label={`${text} ${stat.label}`}
                {...press}
              >
                <span className={figure({ size: text.length <= 3 ? "short" : text.length === 4 ? "four" : "long" })}>
                  <RollingNumber value={text} />
                </span>
                <span className={caption()}>{stat.label}</span>
              </MotionPushLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
