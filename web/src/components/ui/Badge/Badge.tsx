import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { badge, type BadgeVariants } from "./Badge.styles";

type BadgeProps = {
  children: ReactNode;
  variant?: NonNullable<BadgeVariants["variant"]>;
  className?: string;
};

export function Badge({ children, variant = "neutral", className }: BadgeProps) {
  return <span className={cn(badge({ variant }), className)}>{children}</span>;
}
