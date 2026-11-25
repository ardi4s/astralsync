import type { ReactNode } from "react";
import { cardSurface } from "./CardSurface.styles";

/** The inner layer of a phone card (see CardSurface.styles.ts). On the web it is `display: contents`. */
export function CardSurface({ children }: { children: ReactNode }): ReactNode {
  return <div className={cardSurface()}>{children}</div>;
}
