import { LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { Button } from "../Button";
import { statusButton, statusCheck, statusFace, statusStack } from "./StatusButton.styles";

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
      className={cn(statusButton({ secondary: (props.variant ?? "secondary") === "secondary" }), className)}
      data-status={status}
      aria-busy={status === "pending" || undefined}
      disabled={disabled || status !== "idle"}
    >
      <span className={statusStack()}>
        <span className={statusFace({ face: "idle" })}>{children}</span>
        <span className={statusFace({ face: "pending" })} aria-hidden="true">
          <LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" />
        </span>
        <span className={statusFace({ face: "success" })} aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className={statusCheck()}>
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
