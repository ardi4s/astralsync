// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import { PromoteButton } from "./PromoteButton";
import { promoteButton } from "./PromoteButton.styles";

beforeAll(installMatchMedia);
afterEach(cleanup);

describe("PromoteButton", () => {
  it("promotes on press, named by what it promotes", () => {
    const onPromote = vi.fn();
    render(<PromoteButton name="Go by Example" onPromote={onPromote} />);
    fireEvent.click(screen.getByRole("button", { name: "Promote Go by Example to Inbox" }));
    expect(onPromote).toHaveBeenCalledTimes(1);
  });

  it("is busy and disabled while working", () => {
    render(<PromoteButton name="Go by Example" onPromote={() => {}} pending />);
    const button = screen.getByRole("button", { name: "Promote Go by Example to Inbox" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
  });

  it("says it is saved once done, and cannot be pressed again", () => {
    const onPromote = vi.fn();
    render(<PromoteButton name="Go by Example" onPromote={onPromote} done />);
    const button = screen.getByRole("button", { name: "Go by Example saved to Inbox" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onPromote).not.toHaveBeenCalled();
  });

  it("is green until it is done, then quiet", () => {
    expect(promoteButton().split(/\s+/)).toEqual(expect.arrayContaining(["bg-live", "text-on-live", "rounded-full"]));
    expect(promoteButton({ done: true }).split(/\s+/)).toContain("bg-field");
    expect(promoteButton({ shape: "round" }).split(/\s+/)).toContain("size-9");
  });
});
