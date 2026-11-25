// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { installMatchMedia } from "../../../test-utils/matchMedia";
import { IconRows } from "./IconRows";

beforeAll(installMatchMedia);
afterEach(cleanup);

describe("IconRows", () => {
  it("links each destination and shows its line of detail when there is one", () => {
    render(
      <MemoryRouter>
        <IconRows
          label="Destinations"
          items={[
            { to: "/devices", kind: "devices", title: "Devices", subtitle: "2 browsers" },
            { to: "/settings", kind: "settings", title: "Settings" },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /Devices/ }).getAttribute("href")).toBe("/devices");
    expect(screen.getByText("2 browsers")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/settings");
  });
});
