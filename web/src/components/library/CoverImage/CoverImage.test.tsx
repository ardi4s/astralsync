// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CoverLink } from "./CoverImage";

afterEach(cleanup);

describe("CoverLink", () => {
  it("carries the morph name and the bm-cover class so its group keeps rounded corners", () => {
    const { container } = render(
      <CoverLink url="https://example.com" coverUrl="/c.jpg" title="Example" mobile={false} shape="card" vt="bmc-1" />,
    );
    const link = container.querySelector("a");
    expect(link?.dataset.vt).toBe("bmc-1");
    expect(link?.dataset.vtClass).toBe("bm-cover");
  });

  it("renders nothing for a cover-less bookmark on the phone", () => {
    const { container } = render(
      <CoverLink url="https://example.com" coverUrl="" title="Example" mobile shape="tile" vt="bmc-2" />,
    );
    expect(container.querySelector("a")).toBeNull();
  });
});
