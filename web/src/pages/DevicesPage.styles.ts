import { cva } from "class-variance-authority";

/**
 * Devices. The vault panel is a web-only note (hidden on the phone); the
 * paired browsers are `components/devices/*`.
 */
export const vault = cva("rounded-md border border-solid border-border bg-surface p-6 pwa:hidden");

export const vaultRow = cva("inline-flex items-center justify-between gap-4");

export const vaultInfo = cva("inline-flex items-center gap-2");

export const vaultTitle = cva("text-ui font-medium text-text");

export const vaultHelp = cva("text-ui-sm text-text-secondary");

export const help = cva("text-ui-sm text-text-secondary");
