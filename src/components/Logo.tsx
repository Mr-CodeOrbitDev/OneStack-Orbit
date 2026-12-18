interface LogoProps {
  /** Height of the mark in pixels. */
  size?: number;
  /** Show the "OneStack" wordmark next to the mark. */
  wordmark?: boolean;
  className?: string;
}

/** The OneStack mark: three stacked layers. The gradient id is shared on purpose (all copies are identical). */
export function Logo({ size = 28, wordmark = true, className }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" role="img" aria-label="OneStack logo">
        <defs>
          <linearGradient id="os-grad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#818CF8" />
            <stop offset="1" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <path d="M32 6 58 19 32 32 6 19Z" fill="url(#os-grad)" stroke="url(#os-grad)" strokeWidth="2" strokeLinejoin="round" />
        <path d="M6 31 32 44 58 31" stroke="url(#os-grad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6 42 32 55 58 42" stroke="url(#os-grad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity="0.65" />
      </svg>
      {wordmark && (
        <span className="text-xl tracking-tight text-zinc-50">
          <span className="font-medium">One</span>
          <span className="font-extrabold">Stack</span>
        </span>
      )}
    </span>
  );
}
