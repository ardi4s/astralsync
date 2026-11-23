import { LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { Button } from "./Button";

export type ButtonStatus = "idle" | "pending" | "success";

type StatusButtonProps = Omit<ComponentProps<typeof Button>, "children"> & {
  status: ButtonStatus;
  children: ReactNode;
  pendingLabel: string;
  successLabel: string;
};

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
  return (
    <Button
      {...props}
      className={cn(
        "as-status-button",
        (props.variant ?? "secondary") === "secondary" && "data-[status=success]:text-success",
        className,
      )}
      data-status={status}
      aria-busy={status === "pending" || undefined}
      disabled={disabled || status !== "idle"}
    >
      <span className="as-status-button__stack">
        <span className="as-status-button__face as-status-button__face--idle">{children}</span>
        <span className="as-status-button__face as-status-button__face--pending" aria-hidden="true">
          <LoaderCircle size={14} className="as-spin" />
        </span>
        <span className="as-status-button__face as-status-button__face--success" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="as-status-button__check">
            <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {successLabel}
        </span>
      </span>
      <span className="as-visually-hidden" aria-live="polite">
        {status === "pending" ? pendingLabel : status === "success" ? successLabel : ""}
      </span>
    </Button>
  );
}
