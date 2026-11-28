import type { ReactNode } from "react";
import { AlertCircle, Inbox as StashIcon } from "lucide-react";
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
        <div className={loadingRow()} key={index} />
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
          <StashIcon size={18} />
        </span>
        <h2 className={emptyTitle()}>{title}</h2>
        <p className={emptyDescription()}>{description}</p>
        {action ? <div className={emptyActions()}>{action}</div> : null}
      </div>
    </div>
  );
}

/**
 * An empty panel with its own icon. `children` (usually one button) sit right
 * after the description, with no wrapper.
 */
export function EmptyPanel({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className={emptyPanel()}>
      <div className={emptyBody()}>
        <span className={emptyIcon()} aria-hidden="true">
          {icon}
        </span>
        <h2 className={emptyTitle()}>{title}</h2>
        <p className={emptyDescription()}>{description}</p>
        {children}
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
