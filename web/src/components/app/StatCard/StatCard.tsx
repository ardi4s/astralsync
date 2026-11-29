import type { ReactNode } from "react";
import { RollingNumber } from "../../ui/RollingNumber";
import { detail, label, statCard, value } from "./StatCard.styles";

type StatCardProps = {
  label: string;
  /** Already formatted; "—" while loading. */
  value: string;
  detail: string;
};

export function StatCard({ label: name, value: text, detail: note }: StatCardProps): ReactNode {
  return (
    <div className={statCard()} data-appear="" data-reveal="">
      <p className={label()}>{name}</p>
      <p className={value()}>
        <RollingNumber value={text} className="[--roll-line:32px]" />
      </p>
      <p className={detail()}>{note}</p>
    </div>
  );
}
