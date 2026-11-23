import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { cn } from "../../../lib/cn";
import { springEase } from "../../../lib/motion";
import { roll, rollChar, rollDigit, rollStrip } from "./RollingNumber.styles";

export type RollCell = { key: string; digit: number | null; char: string };

/**
 * Splits a formatted number into cells keyed from the right, so the ones digit
 * stays the same column when the number grows ("9" → "10" rolls the 9, adds a 1).
 */
export function rollCells(text: string): RollCell[] {
  const chars = [...text];
  return chars.map((char, index) => {
    const fromRight = chars.length - 1 - index;
    return { key: `c${fromRight}`, digit: /[0-9]/.test(char) ? Number(char) : null, char };
  });
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ROLL_SECONDS = 0.7;
const ROLL_EASE = springEase("smooth");

/** Higher digits start a touch later, like a counter: 0, 30 ms, then 60 ms. */
export function rollDelay(positionFromRight: number): number {
  if (positionFromRight <= 0) return 0;
  return positionFromRight === 1 ? 0.03 : 0.06;
}

/** Where a strip sits for a digit: it is ten lines tall, so each digit is 10%. */
export function rollOffset(digit: number): string {
  return `${-digit * 10}%`;
}

/**
 * Odometer-style number: every digit is a 0–9 strip that slides to its value.
 * `value` is preformatted (e.g. "1,204"); a non-numeric placeholder ("—") shows
 * as text. Going from the placeholder to a number rolls up from zero once;
 * a page that mounts with a value shows it at once. Screen readers get the
 * plain value; reduced motion snaps.
 */
export function RollingNumber({ value, className }: { value: string; className?: string }) {
  const numeric = /\d/.test(value);
  const reduced = useReducedMotion();
  const wasNumeric = useRef(numeric);
  // Strips that mount right after the placeholder start at 0 and roll up once.
  const fromPlaceholder = numeric && !wasNumeric.current;
  useEffect(() => {
    wasNumeric.current = numeric;
  }, [numeric]);

  if (!numeric) return <span className={cn(roll(), className)}>{value}</span>;

  return (
    <span className={cn(roll(), className)} aria-label={value} role="img">
      {rollCells(value).map((cell, index, cells) =>
        cell.digit === null ? (
          <span key={cell.key} className={rollChar()} aria-hidden="true">
            {cell.char}
          </span>
        ) : (
          <span key={cell.key} className={rollDigit()} aria-hidden="true">
            <motion.span
              className={rollStrip()}
              initial={fromPlaceholder ? { y: rollOffset(0) } : false}
              animate={{ y: rollOffset(cell.digit) }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: ROLL_SECONDS, ease: ROLL_EASE, delay: rollDelay(cells.length - 1 - index) }
              }
            >
              {DIGITS.map((digit) => (
                <span key={digit}>{digit}</span>
              ))}
            </motion.span>
          </span>
        ),
      )}
    </span>
  );
}
