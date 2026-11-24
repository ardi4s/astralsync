import type { ReactNode } from "react";
import { BrandMark } from "../BrandMark";
import { cn } from "../../../lib/cn";
import {
  brand,
  brandName,
  column,
  description,
  kicker,
  panel,
  standalone,
  title,
} from "./StandaloneScreen.styles";

export function StandaloneScreen({
  children,
  className,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn(standalone(), className)} {...rest}>
      {children}
    </div>
  );
}

/** Brand row, then a card with kicker, title and description. */
export function StandaloneCard({
  kickerText,
  heading,
  children,
  text,
}: {
  kickerText: string;
  heading: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className={column()}>
      <div className={brand()}>
        <BrandMark size={24} />
        <span className={brandName()}>AstralSync</span>
      </div>
      <div className={panel()} data-large-controls="">
        <p className={kicker()}>{kickerText}</p>
        <h1 className={title()}>{heading}</h1>
        <p className={description()}>{text}</p>
        {children}
      </div>
    </div>
  );
}
