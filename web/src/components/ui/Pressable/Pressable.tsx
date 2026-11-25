import { motion, type HTMLMotionProps } from "motion/react";
import { forwardRef } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../../lib/cn";
import { usePress } from "../../../lib/usePress";
import { PushLink } from "../PushLink";
import { pressable } from "./Pressable.styles";

/** A `<button>` that scales down while pressed on the phone layout (usePress). */
export const PressButton = forwardRef<HTMLButtonElement, HTMLMotionProps<"button">>(function PressButton(
  { className, type = "button", disabled, ...props },
  ref,
) {
  const press = usePress(Boolean(disabled));
  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      className={cn(pressable(), className)}
      {...press}
      {...props}
    />
  );
});

const MotionLink = motion.create(Link);

/** A router `Link` that scales down while pressed on the phone layout. */
export function PressLink({ className, ...props }: React.ComponentProps<typeof MotionLink>) {
  const press = usePress();
  return <MotionLink className={cn(pressable(), className)} {...press} {...props} />;
}

/** An `<article>` (bookmark card or tile) that scales down while pressed on the phone layout. */
export function PressArticle({ className, ...props }: HTMLMotionProps<"article">) {
  const press = usePress();
  return <motion.article className={cn(pressable(), className)} {...press} {...props} />;
}

const MotionPushLink = motion.create(PushLink);

/** A link that plays the phone push transition and scales down while pressed. */
export function PressPushLink({ className, ...props }: React.ComponentProps<typeof MotionPushLink>) {
  const press = usePress();
  return <MotionPushLink className={cn(pressable(), className)} {...press} {...props} />;
}
