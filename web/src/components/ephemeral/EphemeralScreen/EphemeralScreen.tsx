import type { ReactNode } from "react";
import {
  empty,
  emptyText,
  emptyTitle,
  screen,
  skeleton,
  skeletonIcon,
  skeletonLine,
  skeletonRow,
  skeletonText,
} from "./EphemeralScreen.styles";

export function EphemeralScreen({ children }: { children: ReactNode }) {
  return <div className={screen()}>{children}</div>;
}

/** Loading placeholder with the same rows as the list. */
export function EphemeralSkeleton({ rows }: { rows: number }) {
  return (
    <div className={skeleton()} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <div className={skeletonRow()} key={index}>
          <span className={skeletonIcon()} />
          <span className={skeletonText()}>
            <span className={skeletonLine()} />
            <span className={skeletonLine({ short: true })} />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Empty state; `children` (one button) follow the text. */
export function EphemeralEmpty({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className={empty()}>
      <p className={emptyTitle()}>{title}</p>
      <p className={emptyText()}>{text}</p>
      {children}
    </div>
  );
}
