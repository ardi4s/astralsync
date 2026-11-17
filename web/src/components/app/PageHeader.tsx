import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
};

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className="as-page-header">
      <div className="as-page-header__copy">
        <h1 className="as-page-title">{title}</h1>
        {description ? <p className="as-page-description">{description}</p> : null}
      </div>
      {actions ? <div className="as-page-actions">{actions}</div> : null}
    </header>
  );
}
