import type { ReactNode } from "react";
import { AlertCircle, Inbox } from "lucide-react";
import { Button } from "../Button";
import {
  emptyActions,
  emptyBody,
  emptyDescription,
  emptyIcon,
  emptyPanel,
  emptyTitle,
  errorAlert,
  errorBody,
  loadingList,
  loadingRow,
} from "./StateViews.styles";

export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className={loadingList()} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <div className={`${loadingRow()} as-skeleton--shimmer`} key={index} />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className={emptyPanel()}>
      <div className={emptyBody()}>
        <span className={emptyIcon()} aria-hidden="true">
          <Inbox size={18} />
        </span>
        <h2 className={emptyTitle()}>{title}</h2>
        <p className={emptyDescription()}>{description}</p>
        {action ? <div className={emptyActions()}>{action}</div> : null}
      </div>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className={errorAlert()} role="alert">
      <AlertCircle size={16} aria-hidden="true" />
      <div className={errorBody()}>
        <span>{message}</span>
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </div>
    </div>
  );
}
