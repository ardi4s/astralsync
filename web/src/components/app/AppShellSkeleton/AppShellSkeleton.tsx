import type { ReactNode } from "react";
import { skeletonBar, skeletonMain, skeletonShell, skeletonSide, skeletonTop } from "./AppShellSkeleton.styles";

export function AppShellSkeleton(): ReactNode {
  return (
    <div className={skeletonShell()} aria-busy="true" aria-label="Loading">
      <div className={skeletonSide()} aria-hidden="true">
        <div className={skeletonBar({ kind: "title" })} />
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className={`${skeletonBar()} mb-3`} />
        ))}
      </div>
      <div>
        <div className={skeletonTop()} aria-hidden="true" />
        <div className={skeletonMain()} aria-hidden="true">
          <div className={skeletonBar({ kind: "title" })} />
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className={skeletonBar({ kind: "row" })} />
          ))}
        </div>
      </div>
    </div>
  );
}
