import { describe, expect, it } from "vitest";
import { PLAYED } from "./motion";
import { PRESS_REDUCED_OPACITY, PRESS_SCALE, pressMotion } from "./usePress";

describe("pressMotion", () => {
  it("scales to 0.96 on the phone and springs back", () => {
    const props = pressMotion({ phone: true, reduced: false });
    expect(props.whileTap).toMatchObject({ scale: PRESS_SCALE });
    expect(PRESS_SCALE).toBe(0.96);
    expect(props.transition).toEqual(PLAYED.smooth400);
  });

  it("dims instead of scaling under reduced motion, with no spring", () => {
    const props = pressMotion({ phone: true, reduced: true });
    expect(props.whileTap).toEqual({ opacity: PRESS_REDUCED_OPACITY, transition: { duration: 0.1, ease: "linear" } });
    expect(props.whileTap).not.toHaveProperty("scale");
    expect(props.transition).not.toHaveProperty("type");
  });

  it("does nothing on the web or when disabled", () => {
    expect(pressMotion({ phone: false, reduced: false })).toEqual({});
    expect(pressMotion({ phone: true, reduced: false, disabled: true })).toEqual({});
  });
});
