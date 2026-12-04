type BrandMarkProps = {
  size?: number;
  className?: string;
};

/** The AstralSync logo: the dark one on light pages, the light one on dark pages. */
export function BrandMark({ size = 24, className }: BrandMarkProps) {
  const height = Math.round(size * (1281 / 1356));
  return (
    <>
      <img
        className={`dark:hidden ${className ?? ""}`}
        src="/logo-b.png"
        width={size}
        height={height}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <img
        className={`hidden dark:block ${className ?? ""}`}
        src="/logo-w.png"
        width={size}
        height={height}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    </>
  );
}
