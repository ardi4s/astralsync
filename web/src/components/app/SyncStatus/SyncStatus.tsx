import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { springOrInstant } from "../../../lib/motion";
import type { SyncSummary } from "../../../lib/syncStatus";
import { detail, dot, pill, syncStatus } from "./SyncStatus.styles";

/** Sync state under the Home title. A change of state fades the new line in. */
export function SyncStatus({ summary }: { summary: SyncSummary }): ReactNode {
  const reduced = useReducedMotion();
  return (
    <motion.span
      key={summary.tone}
      className={syncStatus()}
      initial={{ opacity: 0, y: reduced ? 0 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springOrInstant("smooth", reduced)}
    >
      {summary.tone === "none" ? null : (
        <span className={pill({ tone: summary.tone })}>
          <span className={dot()} aria-hidden="true" />
          {summary.label}
        </span>
      )}
      <span className={detail()}>{summary.detail}</span>
    </motion.span>
  );
}
