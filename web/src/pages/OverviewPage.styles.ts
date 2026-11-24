import { cva } from "class-variance-authority";

export { muted, section, sectionDescription, sectionHeader, sectionTitle, stack } from "../components/ui/Section/Section.styles";
export {
  recentIcon,
  recentItem,
  recentList,
  recentMain,
  recentTime,
  recentTitle,
  recentUrl,
} from "../components/ui/RecentList/RecentList.styles";
export { status, statusDot } from "../components/ui/StatusDot/StatusDot.styles";

/**
 * Overview. Two markups: the PWA home (stat tiles and inset lists, rendered at
 * ≤960px) and the web dashboard (stat strip, two columns).
 */

// ---- PWA ----
export const home = cva("grid gap-6 pb-6");

export const homeStats = cva("grid grid-cols-2 gap-2");

export const homeStat = cva([
  "min-w-0 px-4 py-3 border border-solid border-glass-edge rounded-lg",
  "glass-card shadow-glass-card",
]);

export const homeStatValue = cva(
  "m-0 text-[22px]/[28px] font-semibold tracking-[-0.88px] tabular-nums",
);

export const homeStatLabel = cva("m-0 text-[13px]/[18px] text-text-secondary");

// ---- Web ----
export const page = cva("grid gap-8");

export const stats = cva([
  "grid grid-cols-4 border border-solid border-border rounded-md bg-surface",
  "max-[1200px]:grid-cols-2 max-[600px]:grid-cols-1",
  "pwa:border-glass-edge pwa:rounded-lg pwa:glass-card pwa:shadow-glass-card",
]);

export const grid = cva([
  "grid grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)] [align-items:start] gap-8",
  "max-[1200px]:grid-cols-[minmax(0,1fr)]",
]);

export const deviceList = cva("grid border-t border-solid border-t-border");

export const deviceRow = cva(
  "flex min-h-12 items-center justify-between gap-3 border-b border-solid border-b-border-subtle",
);

export const deviceMain = cva("flex min-w-0 items-center gap-2");

export const deviceName = cva(
  "overflow-hidden text-[14px]/[20px] text-ellipsis whitespace-nowrap",
);

export const timeline = cva("grid gap-4 border-l border-solid border-l-border pl-4");

export const timelineItem = cva([
  "relative grid gap-1",
  "before:absolute before:top-[6px] before:left-[calc(-1*var(--space-4)-3px)] before:size-1.5",
  "before:rounded-full before:border before:border-solid before:border-border-strong before:bg-bg",
]);

export const rowTitle = cva(
  "overflow-hidden text-[14px]/[20px] font-medium text-text text-ellipsis whitespace-nowrap",
);

export const rowMeta = cva("text-[13px]/[18px] text-text-muted");

export const quickPanel = cva("border border-solid border-border rounded-md bg-surface p-6");

export const quickHeader = cva("inline-flex items-center justify-between gap-2");

export const quickLinks = cva("mt-3 grid gap-2");
