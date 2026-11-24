import { cva } from "class-variance-authority";

/** A page section: title row and description, plus the plain stack and muted text helpers. */
export const section = cva("min-w-0");

export const sectionHeader = cva("mb-3 flex flex-wrap items-baseline justify-between gap-2");

export const sectionTitle = cva("text-[16px]/[24px] font-semibold web:text-[14px]/[20px]");

export const sectionDescription = cva("text-[13px]/[18px] text-text-secondary");

export const stack = cva("grid gap-4");

export const muted = cva("text-text-secondary");
