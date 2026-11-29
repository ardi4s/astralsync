/**
 * Motion vocabulary for the app, for the `motion` library. Pure functions, no DOM.
 *
 * `PLAYED` holds the springs as they were felt when they were CSS curves (time
 * compressed, same damping ratio). One spring is still a CSS `linear()` curve,
 * for the few CSS transitions left (`--ease-spring-snappy` in
 * styles/theme/animation.css, produced by `springLinear`; motion.test.ts keeps
 * the two in sync).
 */

export type SpringSpec = { stiffness: number; damping: number; mass: number };

/** One vocabulary for the whole app. Bounce only where the gesture carried momentum. */
export const SPRINGS = {
  /** Settles without overshoot: pills, press release, snap-back. */
  smooth: { stiffness: 260, damping: 32, mass: 1 },
  /** Quick and slightly lively: sheets, tab pill. */
  snappy: { stiffness: 380, damping: 30, mass: 1 },
  /** Visible overshoot. Rare: flicks that carried momentum. */
  bouncy: { stiffness: 300, damping: 18, mass: 1 },
} as const satisfies Record<string, SpringSpec>;

export type SpringName = keyof typeof SPRINGS;

/**
 * Durations in seconds, mirroring `--duration-*` in design-tokens motion.css
 * (motion.test.ts keeps them in sync). The `motion` library takes seconds.
 */
export const DURATIONS = {
  state: 0.15,
  popover: 0.2,
  overlay: 0.3,
  morph: 0.32,
  slide: 0.36,
} as const;

export type DurationName = keyof typeof DURATIONS;

/**
 * The motion scale, in seconds, mirroring `--motion-*` in design-tokens motion.css
 * (motion.test.ts keeps them in sync). micro: press and hover. fast: small reveals.
 * base: transitions. slow: pages and modals.
 */
export const MOTION = { micro: 0.12, fast: 0.2, base: 0.3, slow: 0.45 } as const;

/** Distance (px) a web entrance travels. The phone's springs carry their own travel. */
export const WEB_SHIFT = 6;

/** A `motion` spring transition from one of the presets. */
export function spring(name: SpringName) {
  return { type: "spring", ...SPRINGS[name] } as const;
}

/**
 * The transition to use: the spring normally, an instant change under reduced
 * motion. Pass the result of `useReducedMotion()`.
 */
export function springOrInstant(name: SpringName, reduced: boolean | null) {
  return reduced ? ({ duration: 0 } as const) : spring(name);
}

/** The app's ease-out curve (`--as-ease-out`), as `motion` cubic-bezier points. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/** `--ease-standard`. */
export const EASE_STANDARD = [0.175, 0.885, 0.32, 1.1] as const;
/** `--ease-nav`, the iOS push/pop curve. */
export const EASE_NAV = [0.32, 0.72, 0, 1] as const;

/** Entrance of a row on the first mount of a page, in seconds. */
export const APPEAR_DURATION = 0.2;
/** Reduced-motion fade the entrances use instead of moving. */
export const FADE_REDUCED = 0.14;
/** Press-in time of a pressed control, in seconds. */
export const PRESS_IN = 0.1;

/** A short tween for state changes (opacity, colour); reduced motion makes it instant. */
export function tween(name: DurationName, reduced: boolean | null = false) {
  return { duration: reduced ? 0 : DURATIONS[name], ease: EASE_OUT } as const;
}

/** Position of a unit-step spring (from 0 at rest to 1) after `t` seconds, zero initial velocity. */
export function springPosition(spec: SpringSpec, t: number): number {
  if (t <= 0) return 0;
  const { stiffness, damping, mass } = spec;
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const envelope = Math.exp(-zeta * w0 * t);
    return 1 - envelope * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
  }
  if (zeta === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  const root = w0 * Math.sqrt(zeta * zeta - 1);
  const a = -zeta * w0 + root;
  const b = -zeta * w0 - root;
  return 1 - (a * Math.exp(b * t) - b * Math.exp(a * t)) / (a - b);
}

/** Seconds until the spring stays within `epsilon` of its target. */
export function springSettleTime(spec: SpringSpec, epsilon = 0.001): number {
  const step = 1 / 240;
  let last = 0;
  for (let t = 0; t < 10; t += step) {
    if (Math.abs(1 - springPosition(spec, t)) > epsilon) last = t;
  }
  return last + step;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Samples `spec` into a CSS `linear()` easing that ends exactly on 1. */
export function springLinear(spec: SpringSpec, samples = 32): string {
  const duration = springSettleTime(spec);
  const points: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    points.push(round(springPosition(spec, (duration * i) / (samples - 1))));
  }
  points[0] = 0;
  points[points.length - 1] = 1;
  return `linear(${points.map((p) => (Object.is(p, -0) ? 0 : p)).join(", ")})`;
}

/**
 * A spring shaped for the time the old CSS played it, not its natural settle time.
 * Keeps the damping ratio (so the overshoot is identical) and compresses time by
 * c = natural settle / played: stiffness x c², damping x c.
 */
export function playedSpring(name: SpringName, ms: number) {
  const spec = SPRINGS[name];
  const c = springSettleTime(spec) / (ms / 1000);
  return {
    type: "spring",
    stiffness: Math.round(spec.stiffness * c * c),
    damping: Math.round(spec.damping * c * 10) / 10,
    mass: 1,
  } as const;
}

/** The spring stretched over a whole `duration` tween, as an easing function. 0 and 1 are exact. */
export function springEase(name: SpringName): (t: number) => number {
  const spec = SPRINGS[name];
  const settle = springSettleTime(spec);
  return (t) => (t <= 0 ? 0 : t >= 1 ? 1 : springPosition(spec, t * settle));
}

/** The springs as they were felt with the CSS curves (duration they were played over). */
export const PLAYED = {
  smooth400: playedSpring("smooth", 400),
  snappy380: playedSpring("snappy", 380),
  snappy360: playedSpring("snappy", 360),
  bouncy600: playedSpring("bouncy", 600),
} as const;

/** The reduced-motion fade: linear, `seconds` long (default: the state duration). */
export function fade(seconds: number = DURATIONS.state) {
  return { duration: seconds, ease: "linear" } as const;
}

/** An instant change (reduced motion). */
export const INSTANT = { duration: 0 } as const;

/* ---- Sheets ---- */


export const SHEET_DISMISS_MIN_MS = 120;
export const SHEET_DISMISS_MAX_MS = 240;

/**
 * How long the sheet takes to leave after release. A fast flick (px/ms) covers the
 * remaining distance at the speed of the finger, so the sheet does not slow down.
 */
export function sheetDismissDuration(remaining: number, velocity: number): number {
  if (!(remaining > 0)) return SHEET_DISMISS_MIN_MS;
  if (!(velocity > 0)) return SHEET_DISMISS_MAX_MS;
  const ms = remaining / velocity;
  return Math.round(Math.min(SHEET_DISMISS_MAX_MS, Math.max(SHEET_DISMISS_MIN_MS, ms)));
}

/* ---- Navigation bar ---- */

/** Scroll range (px) over which the large title fades out and shrinks. */
export const LARGE_TITLE_RANGE = [0, 40];
/** Scroll range (px) over which the small bar title fades and rises in. */
export const BAR_TITLE_RANGE = [40, 72];

/** Scroll range (px) over which the scroll-edge layer under the status bar fades in. */
export const SCROLL_EDGE_RANGE = [0, 32];

/** Opacity of the scroll-edge layer for a scroll position: 0 at the top, 1 from `range[1]` on. */
export function scrollEdgeOpacity(scrollY: number, range: number[] = SCROLL_EDGE_RANGE): number {
  const [from, to] = range;
  if (!Number.isFinite(scrollY) || !(to > from)) return 0;
  return Math.min(1, Math.max(0, (scrollY - from) / (to - from)));
}

/* ---- Lists ---- */

/** Rows past this index appear without a delay, so a long list never feels slow. */
export const APPEAR_STAGGER_ROWS = 7;
export const APPEAR_STAGGER_MS = 24;
/** How long after a page mounts new rows still count as "first mount". */
export const APPEAR_WINDOW_MS = 700;

export function appearDelay(index: number): number {
  if (!(index > 0)) return 0;
  return Math.min(index, APPEAR_STAGGER_ROWS) * APPEAR_STAGGER_MS;
}

/** The web's stagger: 30 ms apart, at most 10 rows, so a long table never feels slow. */
export const WEB_STAGGER_ROWS = 10;
export const WEB_STAGGER_MS = 30;

export function webAppearDelay(index: number): number {
  if (!(index > 0)) return 0;
  return Math.min(index, WEB_STAGGER_ROWS) * WEB_STAGGER_MS;
}
