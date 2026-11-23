import { Check, Copy } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EASE_STANDARD, PLAYED, fade } from "../../../lib/motion";
import { useToast } from "../../../lib/toast";
import { Button } from "../Button";
import { copyDone, copyIcons, copyIdle, copyLabel, copyLabels } from "./CopyButton.styles";

type CopyButtonProps = {
  value: string | (() => string | undefined);
  label: string;
  copiedLabel?: string;
  /** Idle icon; defaults to the copy glyph. */
  icon?: ReactNode;
  /** Toast after a successful copy. */
  message?: string;
  /** How long the check stays, in ms. */
  resetAfter?: number;
  variant?: "primary" | "secondary" | "tertiary";
  size?: "sm" | "md";
};

/** Idle icon turns and shrinks away; the check scales in. */
const IDLE_ICON: Variants = {
  off: { opacity: 1, scale: 1, rotate: 0 },
  on: { opacity: 0, scale: 0.4, rotate: 45 },
};
const DONE_ICON: Variants = {
  off: { opacity: 0, scale: 0.4, rotate: -45 },
  on: { opacity: 1, scale: 1, rotate: 0 },
};
/** The label rolls up to the copied label. */
const IDLE_LABEL: Variants = { off: { opacity: 1, y: "0%" }, on: { opacity: 0, y: "-100%" } };
const DONE_LABEL: Variants = { off: { opacity: 0, y: "100%" }, on: { opacity: 1, y: "0%" } };
/** Reduced motion swaps without movement. */
const FADE_ONLY = (visibleWhen: "off" | "on"): Variants => ({
  off: { opacity: visibleWhen === "off" ? 1 : 0 },
  on: { opacity: visibleWhen === "on" ? 1 : 0 },
});

const MOVING = { default: PLAYED.snappy360, opacity: { duration: 0.15, ease: EASE_STANDARD } } as const;

/**
 * Copies to the clipboard and morphs its icon into a check (the old icon turns
 * and shrinks away, the check draws in), with the label rolling to "Copied".
 * The state is announced politely; reduced motion swaps without movement.
 */
export function CopyButton({
  value,
  label,
  copiedLabel = "Copied",
  icon = <Copy size={16} aria-hidden="true" />,
  message = "Copied to clipboard.",
  resetAfter = 2000,
  variant = "secondary",
  size = "md",
}: CopyButtonProps) {
  const { notify } = useToast();
  const reduced = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    const text = typeof value === "function" ? value() : value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      notify(message, "success");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), resetAfter);
    } catch {
      notify("Clipboard access was blocked. Select the text and copy manually.", "danger");
    }
  }

  const state = copied ? "on" : "off";
  const transition = reduced ? fade() : MOVING;

  return (
    <Button variant={variant} size={size} data-copied={copied ? "true" : undefined} onClick={copy}>
      <span className={copyIcons()} aria-hidden="true">
        <motion.span
          className={copyIdle()}
          variants={reduced ? FADE_ONLY("off") : IDLE_ICON}
          initial={false}
          animate={state}
          transition={transition}
        >
          {icon}
        </motion.span>
        <motion.span
          className={copyDone()}
          variants={reduced ? FADE_ONLY("on") : DONE_ICON}
          initial={false}
          animate={state}
          transition={transition}
        >
          <Check size={16} />
        </motion.span>
      </span>
      <span className={copyLabels()}>
        <motion.span
          className={copyLabel()}
          variants={reduced ? FADE_ONLY("off") : IDLE_LABEL}
          initial={false}
          animate={state}
          transition={transition}
        >
          {label}
        </motion.span>
        <motion.span
          className={copyLabel()}
          aria-hidden="true"
          variants={reduced ? FADE_ONLY("on") : DONE_LABEL}
          initial={false}
          animate={state}
          transition={transition}
        >
          {copiedLabel}
        </motion.span>
      </span>
      <span className="as-visually-hidden" aria-live="polite">
        {copied ? copiedLabel : ""}
      </span>
    </Button>
  );
}
