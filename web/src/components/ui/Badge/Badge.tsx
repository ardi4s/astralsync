import type { ReactNode } from "react";
import { badge, type BadgeVariants } from "./Badge.styles";

type BadgeProps = {
  children: ReactNode;
  variant?: NonNullable<BadgeVariants["variant"]>;
};

export function Badge({ children, variant = "neutral" }: BadgeProps) {
  return <span className={badge({ variant })}>{children}</span>;
}
