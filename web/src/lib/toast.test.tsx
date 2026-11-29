// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ToastProvider, useToast } from "./toast";
import { toast as toastClass, toastIconName, toastPill, toastRegion } from "./toast.styles";

function Trigger({ tone }: { tone?: "info" | "success" | "danger" }) {
  const { notify } = useToast();
  return (
    <button type="button" onClick={() => notify("Copied to clipboard.", tone)}>
      go
    </button>
  );
}

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

afterEach(cleanup);

describe("toasts on sonner", () => {
  it("renders the message inside a polite live region", async () => {
    render(
      <ToastProvider>
        <Trigger tone="success" />
      </ToastProvider>,
    );
    await act(async () => {
      screen.getByText("go").click();
    });
    const message = await screen.findByText("Copied to clipboard.");
    const live = message.closest("[aria-live]");
    expect(live?.getAttribute("aria-live")).toBe("polite");
    expect(screen.getByLabelText("Dismiss notification")).toBeTruthy();
  });

  it("keeps the notify(message, tone) contract and an icon per tone", () => {
    expect(Object.keys(toastIconName).sort()).toEqual(["danger", "info", "success"]);
  });

  it("is a flat card on the web and a glass pill above the tab bar at ≤960px", () => {
    const classes = toastClass().split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["bg-surface-overlay", "pwa:bg-transparent"]));
    const pill = toastPill().split(/\s+/);
    expect(pill).toEqual(expect.arrayContaining(["web:contents", "pwa:glass-thick", "pwa:rounded-full"]));
    expect(pill).not.toContain("glass-thick");
    expect(toastRegion()).toContain("pwa:[--toast-bottom:");
  });
});
