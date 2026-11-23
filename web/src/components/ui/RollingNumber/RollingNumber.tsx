import { useEffect, useRef, useState } from "react";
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

/**
 * Odometer-style number: every digit is a 0–9 strip that slides to its value.
 * `value` is preformatted (e.g. "1,204"); a non-numeric placeholder ("—") shows
 * as text. Going from the placeholder to a number rolls up from zero once;
 * a page that mounts with a value shows it at once. Screen readers get the
 * plain value; reduced motion snaps (app.css).
 */
export function RollingNumber({ value }: { value: string }) {
  const numeric = /\d/.test(value);
  const [settled, setSettled] = useState(numeric);
  const wasPlaceholder = useRef(!numeric);

  useEffect(() => {
    if (!numeric) {
      wasPlaceholder.current = true;
      setSettled(false);
      return;
    }
    if (!wasPlaceholder.current) {
      setSettled(true);
      return;
    }
    // Arrived from "—": paint the strips at 0, then roll to the value.
    wasPlaceholder.current = false;
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setSettled(true)));
    return () => cancelAnimationFrame(frame);
  }, [numeric, value]);

  if (!numeric) return <span className={roll({ text: true })}>{value}</span>;

  return (
    <span className={roll()} aria-label={value} role="img">
      {rollCells(value).map((cell) =>
        cell.digit === null ? (
          <span key={cell.key} className={rollChar()} aria-hidden="true">
            {cell.char}
          </span>
        ) : (
          <span key={cell.key} className={rollDigit()} aria-hidden="true">
            <span
              className={rollStrip()}
              style={{ transform: `translateY(calc(-1 * ${settled ? cell.digit : 0} * var(--roll-line)))` }}
            >
              {DIGITS.map((digit) => (
                <span key={digit}>{digit}</span>
              ))}
            </span>
          </span>
        ),
      )}
    </span>
  );
}
