import { describe, expect, it } from "vitest";
import { cardFrame, cardSurface } from "./CardSurface.styles";

const tokens = (value: string) => value.split(/\s+/);

describe("phone card layers", () => {
  it("puts the elevation on the frame, with the squircle drawn by the engine only", () => {
    expect(tokens(cardFrame)).toEqual(
      expect.arrayContaining(["pwa:rounded-cover", "pwa:corner-squircle-native", "pwa:shadow-card"]),
    );
    expect(tokens(cardFrame)).not.toContain("pwa:corner-squircle");
  });

  it("puts the fill, the clip and the masked squircle on the surface, and never an outer shadow", () => {
    const surface = tokens(cardSurface());
    expect(surface).toEqual(
      expect.arrayContaining(["pwa:bg-card", "pwa:overflow-hidden", "pwa:corner-squircle", "pwa:shadow-card-rim", "web:contents"]),
    );
    expect(surface).not.toContain("pwa:shadow-card");
  });

  it("has no border: spacing and the shadow separate the cards", () => {
    expect(`${cardFrame} ${cardSurface()}`).not.toMatch(/border/);
  });
});
