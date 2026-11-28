import { ArrowDownRight, Check, Loader2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { DURATIONS, EASE_OUT } from "../../../lib/motion";
import { usePress } from "../../../lib/usePress";
import { face, promoteButton } from "./PromoteButton.styles";

type PromoteButtonProps = {
  onPromote: () => void;
  pending?: boolean;
  done?: boolean;
  shape?: "pill" | "round";
  /** What is being promoted, for the accessible name: "Keep Go by Example in Stash". */
  name: string;
};

type Stage = "idle" | "pending" | "done";

/** One button, three faces. The face swap is a short fade and scale; reduced motion only fades. */
export function PromoteButton({ onPromote, pending = false, done = false, shape = "pill", name }: PromoteButtonProps): ReactNode {
  const press = usePress(pending || done);
  const reduced = useReducedMotion();
  const stage: Stage = done ? "done" : pending ? "pending" : "idle";
  const label = stage === "done" ? "Kept" : "Keep";
  const motionFace = {
    initial: { opacity: 0, scale: reduced ? 1 : 0.8 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: reduced ? 1 : 0.8 },
    transition: { duration: reduced ? 0 : DURATIONS.state, ease: EASE_OUT },
  } as const;
  return (
    <motion.button
      type="button"
      className={promoteButton({ shape, done })}
      disabled={pending || done}
      aria-busy={pending || undefined}
      aria-label={stage === "done" ? `${name} kept in Stash` : `Keep ${name} in Stash`}
      onClick={onPromote}
      {...press}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={stage} className={face()} {...motionFace}>
          {stage === "pending" ? (
            <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : stage === "done" ? (
            <>
              <Check size={16} strokeWidth={2.4} aria-hidden="true" />
              {shape === "pill" ? label : null}
            </>
          ) : shape === "round" ? (
            <ArrowDownRight size={18} strokeWidth={2.4} aria-hidden="true" />
          ) : (
            label
          )}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}
