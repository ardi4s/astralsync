import type { ReactNode } from "react";
import { alert, sectionBlock, sectionDescription, sectionTitle } from "./SettingsSection.styles";

type Props = {
  /** Also the id prefix: the heading is `settings-<id>`. */
  id: string;
  title: string;
  description: string;
  /** The phone sub page hides the title (the navigation bar already names it). */
  hideTitle?: boolean;
  children: ReactNode;
};

export function SettingsSection({ id, title, description, hideTitle = false, children }: Props) {
  return (
    <section className={sectionBlock()} aria-labelledby={`settings-${id}`}>
      <div>
        <h2 className={sectionTitle({ hidden: hideTitle })} id={`settings-${id}`}>
          {title}
        </h2>
        <p className={sectionDescription()}>{description}</p>
      </div>
      {children}
    </section>
  );
}

export function SettingsAlert({ children }: { children: ReactNode }) {
  return <div className={alert()}>{children}</div>;
}
