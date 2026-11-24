import { describe, expect, it } from "vitest";
import { pairingCode, pairingValue } from "./PairingCode.styles";

const classes = (value: string) => value.split(/\s+/);

describe("pairing code styles", () => {
  it("keeps the stitched seam: a dashed strong border", () => {
    expect(classes(pairingCode())).toEqual(expect.arrayContaining(["border-dashed", "border-border-strong"]));
  });

  it("sets the code in tabular mono", () => {
    expect(classes(pairingValue())).toEqual(expect.arrayContaining(["font-mono", "tabular-nums"]));
  });
});
