// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../lib/api";
import { ToastProvider } from "../../../lib/toast";
import { installMatchMedia } from "../../../test-utils/matchMedia";

const setHistoryRetention = vi.fn();
let stored = 30;

vi.mock("../../../lib/api", async (original) => ({
  ...(await original<typeof import("../../../lib/api")>()),
  getSettings: vi.fn(async () => ({ historyRetentionDays: stored })),
  setHistoryRetention: (...args: unknown[]) => setHistoryRetention(...args),
}));

import { HistoryRetention } from "./HistoryRetention";

beforeAll(installMatchMedia);
beforeEach(() => {
  stored = 30;
  setHistoryRetention.mockReset();
});
afterEach(cleanup);

function renderControl() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <HistoryRetention />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const choice = (name: string) => screen.findByRole("radio", { name });

describe("HistoryRetention", () => {
  it("shows the four choices with the current one selected", async () => {
    renderControl();
    await waitFor(() => expect(screen.getByRole("radio", { name: "30 days" }).getAttribute("aria-checked")).toBe("true"));
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["1 day", "7 days", "30 days", "90 days"]);
    expect(screen.getByRole("radio", { name: "7 days" }).getAttribute("aria-checked")).toBe("false");
  });

  it("changes at once when nothing would be deleted", async () => {
    setHistoryRetention.mockResolvedValue({ historyRetentionDays: 90, deleted: 0 });
    renderControl();
    fireEvent.click(await choice("90 days"));
    await waitFor(() => expect(setHistoryRetention).toHaveBeenCalledWith(90, false));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByText("History is kept for 90 days.")).toBeTruthy();
  });

  it("asks first when older visits would be deleted, and deletes only after the owner agrees", async () => {
    setHistoryRetention
      .mockRejectedValueOnce(new ApiError(409, "confirm_required", "Visits older than 7 days will be deleted: 412 of 688."))
      .mockResolvedValueOnce({ historyRetentionDays: 7, deleted: 412 });
    renderControl();
    fireEvent.click(await choice("7 days"));

    expect(await screen.findByText("Visits older than 7 days will be deleted: 412 of 688.")).toBeTruthy();
    expect(screen.getByText(/cannot be undone/)).toBeTruthy();
    expect(setHistoryRetention).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Delete and keep" }));
    await waitFor(() => expect(setHistoryRetention).toHaveBeenLastCalledWith(7, true));
    expect(await screen.findByText("History is kept for 7 days. Deleted 412 older visits.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("changes nothing when the owner cancels", async () => {
    setHistoryRetention.mockRejectedValueOnce(new ApiError(409, "confirm_required", "Visits older than 1 day will be deleted: 9 of 20."));
    renderControl();
    fireEvent.click(await choice("1 day"));
    await screen.findByText("Visits older than 1 day will be deleted: 9 of 20.");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(setHistoryRetention).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("radio", { name: "30 days" }).getAttribute("aria-checked")).toBe("true");
  });

  it("shows a server default that is not a preset, so the control tells the truth", async () => {
    stored = 60;
    renderControl();
    await waitFor(() => expect(screen.getByRole("radio", { name: "60 days" }).getAttribute("aria-checked")).toBe("true"));
  });
});
