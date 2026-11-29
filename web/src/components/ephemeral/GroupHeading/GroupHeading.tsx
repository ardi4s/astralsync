import type { ReactNode } from "react";
import { count, heading } from "./GroupHeading.styles";

export function GroupHeading({ children, total }: { children: ReactNode; total?: number }): ReactNode {
  return (
    <h3 className={heading()} data-reveal="">
      {children}
      {total !== undefined ? <span className={count()}>{total}</span> : null}
    </h3>
  );
}
