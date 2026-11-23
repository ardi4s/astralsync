import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useToast } from "../../../lib/toast";
import { Button } from "../Button";
import { copyButton, copyDone, copyIcons, copyIdle, copyLabel, copyLabels } from "./CopyButton.styles";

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

  return (
    <Button variant={variant} size={size} className={copyButton()} data-copied={copied ? "true" : undefined} onClick={copy}>
      <span className={copyIcons()} aria-hidden="true">
        <span className={copyIdle()}>{icon}</span>
        <span className={copyDone()}>
          <Check size={16} />
        </span>
      </span>
      <span className={copyLabels()}>
        <span className={copyLabel()}>{label}</span>
        <span className={copyLabel({ done: true })} aria-hidden="true">
          {copiedLabel}
        </span>
      </span>
      <span className="as-visually-hidden" aria-live="polite">
        {copied ? copiedLabel : ""}
      </span>
    </Button>
  );
}
