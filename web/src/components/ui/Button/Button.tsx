import { motion, type HTMLMotionProps } from "motion/react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../../lib/cn";
import { usePress } from "../../../lib/usePress";
import { button, type ButtonVariants } from "./Button.styles";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: NonNullable<ButtonVariants["variant"]>;
  size?: NonNullable<ButtonVariants["size"]>;
};

export function Button({ variant = "secondary", size = "md", className, type = "button", ...props }: ButtonProps) {
  const press = usePress(Boolean(props.disabled));
  return (
    <motion.button
      className={cn(button({ variant, size }), className)}
      type={type}
      {...press}
      {...(props as HTMLMotionProps<"button">)}
    />
  );
}
