import type { ReactNode } from "react";
import { action, count, heading, homeSection, title } from "./HomeSection.styles";

export function HomeSection({
  title: name,
  count: total,
  action: link,
  children,
}: {
  title: string;
  /** A yellow count next to the title; hidden at zero. */
  count?: number;
  /** The link on the right, for example "See all". */
  action?: ReactNode;
  children: ReactNode;
}): ReactNode {
  return (
    <section className={homeSection()} aria-label={name}>
      <div className={heading()} data-reveal="">
        <h2 className={title()}>
          {name}
          {total ? (
            <span className={count()} aria-label={`${total} to sort`}>
              {total}
            </span>
          ) : null}
        </h2>
        {link ? <div className={action()}>{link}</div> : null}
      </div>
      {children}
    </section>
  );
}
