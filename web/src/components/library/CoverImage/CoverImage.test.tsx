// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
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

  it("shows the site name on a colour mesh for a cover-less bookmark on the phone", () => {
    const { container } = render(
      <CoverLink url="https://my.exness.com/" coverUrl="" title="Example" mobile shape="tile" vt="bmc-2" siteName="Exness" />,
    );
    expect(container.querySelector("a")).not.toBeNull();
    expect(container.querySelector("[data-cover-placeholder]")?.textContent).toBe("Exness");
    expect(container.querySelector("img")).toBeNull();
  });

  it("falls back to the host when the server sent no site name", () => {
    const { container } = render(
      <CoverLink url="https://www.example.com/a" coverUrl="" title="Example" mobile shape="card" vt="bmc-3" />,
    );
    expect(container.querySelector("[data-cover-placeholder]")?.textContent).toBe("example.com");
  });

  it("swaps a cover that fails to load for the placeholder on the phone", () => {
    const { container } = render(
      <CoverLink url="https://example.com" coverUrl="/broken.jpg" title="Example" mobile shape="tile" vt="bmc-4" siteName="Example" />,
    );
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    fireEvent.error(img as HTMLImageElement);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[data-cover-placeholder]")?.textContent).toBe("Example");
  });

  it("keeps the quiet icon box on the web, with no mesh", () => {
    const { container } = render(
      <CoverLink url="https://example.com" coverUrl="" title="Example" mobile={false} shape="tile" vt="bmc-5" siteName="Example" />,
    );
    expect(container.querySelector("[data-cover-placeholder]")).toBeNull();
    expect(container.querySelector("a svg")).not.toBeNull();
  });
});
