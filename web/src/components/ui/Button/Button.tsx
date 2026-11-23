import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../../lib/cn";
import { button, type ButtonVariants } from "./Button.styles";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: NonNullable<ButtonVariants["variant"]>;
  size?: NonNullable<ButtonVariants["size"]>;
};

export function Button({ variant = "secondary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return <button className={cn(button({ variant, size }), "as-press", className)} type={type} {...props} />;
}
