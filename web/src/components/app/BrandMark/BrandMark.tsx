type BrandMarkProps = {
  size?: number;
  className?: string;
};

export function BrandMark({ size = 24, className }: BrandMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M7 4v16" />
      <path d="M17 4v16" />
      <path d="M7 9h10" strokeDasharray="2 3" />
      <path d="M7 15h10" strokeDasharray="2 3" />
    </svg>
  );
}
