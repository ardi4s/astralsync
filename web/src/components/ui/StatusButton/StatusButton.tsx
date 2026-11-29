import { LoaderCircle } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { EASE_NAV, EASE_STANDARD, PLAYED, fade } from "../../../lib/motion";
import { Button } from "../Button";
import { statusButton, statusCheck, statusFace, statusStack } from "./StatusButton.styles";

export type ButtonStatus = "idle" | "pending" | "success";

type StatusButtonProps = Omit<ComponentProps<typeof Button>, "children"> & {
  status: ButtonStatus;
  children: ReactNode;
  pendingLabel: string;
  successLabel: string;
};

const SHOWN = { opacity: 1, y: "0%" };
const BELOW = { opacity: 0, y: "100%" };
const ABOVE = { opacity: 0, y: "-100%" };

/** Label, then spinner, then check: each face waits below, shows, then leaves upward. */
const FACES: Record<ButtonStatus, Variants> = {
  idle: { idle: SHOWN, pending: ABOVE, success: ABOVE },
  pending: { idle: BELOW, pending: SHOWN, success: ABOVE },
  success: { idle: BELOW, pending: BELOW, success: SHOWN },
};

/** Reduced motion: the faces fade in place. */
function fadeFaces(face: ButtonStatus): Variants {
  return {
    idle: { opacity: face === "idle" ? 1 : 0 },
    pending: { opacity: face === "pending" ? 1 : 0 },
    success: { opacity: face === "success" ? 1 : 0 },
  };
}

const MOVING = { default: PLAYED.snappy360, opacity: { duration: 0.15, ease: EASE_STANDARD } } as const;
const CHECK_LENGTH = 24;

/**
 * Loading to success: the label slides out for a spinner, then a check draws in.
 * All three states share one grid cell, so the button keeps its width. The
 * button is busy (not just disabled) while pending, and the result is announced.
 */
export function StatusButton({
  status,
  children,
  pendingLabel,
  successLabel,
  disabled,
  className = "",
  ...props
}: StatusButtonProps) {
  const reduced = useReducedMotion();
  const transition = reduced ? fade() : MOVING;
  const faceProps = (face: ButtonStatus) => ({
    className: statusFace(),
    variants: reduced ? fadeFaces(face) : FACES[face],
    initial: false as const,
    animate: status,
    transition,
  });
  const success = status === "success";
  return (
    <Button
      {...props}
      className={cn(statusButton({ secondary: (props.variant ?? "secondary") === "secondary" }), className)}
      data-status={status}
      aria-busy={status === "pending" || undefined}
      disabled={disabled || status !== "idle"}
    >
      <span className={statusStack()}>
        <motion.span {...faceProps("idle")}>{children}</motion.span>
        <motion.span {...faceProps("pending")} aria-hidden="true">
          {/* Spins only while pending. The face is always rendered (the faces slide into each other), and
              an idle spinner left running at opacity 0 cost a style recalc per row on every frame. */}
          <LoaderCircle size={14} className={status === "pending" ? "animate-spin motion-reduce:animate-none" : undefined} />
        </motion.span>
        <motion.span {...faceProps("success")} aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className={statusCheck()}>
            <motion.path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ strokeDashoffset: CHECK_LENGTH }}
              animate={{ strokeDashoffset: success ? 0 : CHECK_LENGTH }}
              transition={
                success && !reduced ? { duration: 0.32, ease: EASE_NAV, delay: 0.08 } : { duration: 0 }
              }
            />
          </svg>
          {successLabel}
        </motion.span>
      </span>
      <span className="visually-hidden" aria-live="polite">
        {status === "pending" ? pendingLabel : status === "success" ? successLabel : ""}
      </span>
    </Button>
  );
}
