import { forwardRef } from "react";
import { PushLink } from "../PushLink";
import { cn } from "../../../lib/cn";
import { quietLink } from "./QuietLink.styles";

type QuietLinkProps = React.ComponentProps<typeof PushLink>;

export const QuietLink = forwardRef<HTMLAnchorElement, QuietLinkProps>(function QuietLink(
  { className, ...rest },
  ref,
) {
  return <PushLink ref={ref} className={cn(quietLink(), className)} {...rest} />;
});
