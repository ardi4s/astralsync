import { LayoutGrid, LayoutList, LayoutPanelTop, List } from "lucide-react";
import { useRef } from "react";
import type { Layout } from "../../../lib/layout";
import { useSlidingIndicator } from "../../../lib/useSlidingIndicator";
import { SlidingPill } from "../../ui/SlidingPill";
import { layoutButton, layoutPill, layoutToggle } from "./LayoutToggle.styles";

const OPTIONS: { layout: Layout; label: string; Icon: typeof List }[] = [
  { layout: "table", label: "Table view", Icon: List },
  { layout: "list", label: "List view", Icon: LayoutList },
  { layout: "card", label: "Card view", Icon: LayoutPanelTop },
  { layout: "grid", label: "Grid view", Icon: LayoutGrid },
];

export function LayoutToggle({
  layout,
  onChange,
  phone,
}: {
  layout: Layout;
  onChange: (layout: Layout) => void;
  /** A phone has no table. */
  phone: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pill = useSlidingIndicator(ref, '[aria-pressed="true"]', layout);
  return (
    <div className={layoutToggle()} role="group" aria-label="View layout" ref={ref}>
      <SlidingPill className={layoutPill()} rect={pill.rect} animate={pill.animate} />
      {OPTIONS.filter((option) => option.layout !== "table" || !phone).map(({ layout: value, label, Icon }) => (
        <button
          key={value}
          type="button"
          className={layoutButton()}
          aria-pressed={layout === value}
          aria-label={label}
          title={label}
          onClick={() => onChange(value)}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  );
}
