import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "../../../lib/cn";
import { selectCheckbox, selectHit } from "./SelectBox.styles";

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  look?: "plain" | "round";
};

/** The layout morph names (`data-vt`, `data-vt-class`) pass through as plain attributes. */
export const SelectCheckbox = forwardRef<HTMLInputElement, CheckboxProps>(function SelectCheckbox(
  { look = "plain", className, ...props },
  ref,
) {
  return <input ref={ref} type="checkbox" className={cn(selectCheckbox({ look }), className)} {...props} />;
});

/** The padded square around a round checkbox in a list row, card or tile. */
export function SelectBox({
  checked,
  title,
  onChange,
  kind = "row",
  vt,
}: {
  checked: boolean;
  title: string;
  onChange: () => void;
  kind?: "row" | "chip";
  /** Morph name, so the box slides in when select mode starts. */
  vt?: string;
}) {
  return (
    <label className={selectHit({ kind })} data-vt={vt} data-vt-class={vt ? "bm-check" : undefined}>
      <SelectCheckbox look="round" checked={checked} onChange={onChange} aria-label={`Select ${title}`} />
    </label>
  );
}
