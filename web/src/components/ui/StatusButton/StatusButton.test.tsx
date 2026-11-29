// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import { StatusButton } from "./StatusButton";

beforeAll(installMatchMedia);
afterEach(cleanup);

function spinners(container: HTMLElement) {
  return container.querySelectorAll(".animate-spin").length;
}

describe("StatusButton", () => {
  it("spins only while pending, so a table of idle buttons runs no animation", () => {
    for (const status of ["idle", "success"] as const) {
      const { container, unmount } = render(
        <StatusButton status={status} pendingLabel="Keeping" successLabel="Kept">
          Keep
        </StatusButton>,
      );
      expect(spinners(container)).toBe(0);
      unmount();
    }
    const { container } = render(
      <StatusButton status="pending" pendingLabel="Keeping" successLabel="Kept">
        Keep
      </StatusButton>,
    );
    expect(spinners(container)).toBe(1);
  });
});
