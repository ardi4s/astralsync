import type { ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { action, count, heading, homeSection, title } from "./HomeSection.styles";

export function HomeSection({
  title: name,
  count: total,
  action: link,
  className,
  children,
}: {
  title: string;
  /** A count next to the title (yellow on the phone); hidden at zero. */
  count?: number;
  /** The link on the right, for example "See all". */
  action?: ReactNode;
  /** Layout classes from the page, such as the web grid span. */
  className?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <section className={cn(homeSection(), className)} aria-label={name}>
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
