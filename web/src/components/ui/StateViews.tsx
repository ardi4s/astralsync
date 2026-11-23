import type { ReactNode } from "react";
import { AlertCircle, Inbox } from "lucide-react";
import { Button } from "./Button";

export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="as-loading-list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="as-skeleton as-skeleton--block as-skeleton--shimmer" key={index} />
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
    <div className="as-empty-panel">
      <div className="as-empty">
        <span className="as-device-row__icon" aria-hidden="true">
          <Inbox size={18} />
        </span>
        <h2 className="as-empty__title">{title}</h2>
        <p className="as-empty__description">{description}</p>
        {action ? <div className="as-cluster">{action}</div> : null}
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
    <div className="as-alert as-alert--danger" role="alert">
      <AlertCircle size={16} aria-hidden="true" />
      <div className="as-stack as-stack--tight">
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
