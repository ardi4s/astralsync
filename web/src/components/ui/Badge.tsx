import type { ReactNode } from "react";

type BadgeProps = {
  children: ReactNode;
  variant?: "neutral" | "info" | "success" | "warning" | "danger" | "ai";
};

export function Badge({ children, variant = "neutral" }: BadgeProps) {
  const className = variant === "neutral" ? "as-badge" : `as-badge as-badge--${variant}`;
  return <span className={className}>{children}</span>;
}
