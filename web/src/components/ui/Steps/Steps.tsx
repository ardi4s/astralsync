import type { ReactNode } from "react";
import { steps } from "./Steps.styles";

export function Steps({ framed = false, children }: { framed?: boolean; children: ReactNode }) {
  return <ol className={steps({ framed })}>{children}</ol>;
}
