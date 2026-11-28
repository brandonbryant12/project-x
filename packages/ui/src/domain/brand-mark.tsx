import { cn } from '../lib/cn.ts';

/**
 * CatalystArc — crisp Cobalt arc cue for coaching prompts and receipts.
 */
export const CatalystArc = ({
  size = 14,
  className,
}: {
  readonly size?: number;
  readonly className?: string;
}) => (
  <svg
    aria-hidden
    viewBox="0 0 16 16"
    width={size}
    height={size}
    fill="none"
    className={cn('shrink-0 text-primary', className)}
  >
    <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.75" />
    <path
      d="M 8 2.5 A 5.5 5.5 0 0 1 13.5 8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

const MARK_PX = { xs: 18, sm: 24, md: 30, lg: 38 } as const;

/**
 * CatalystMark — Daylight Studio geometric closing arc in Cobalt with a crisp
 * catalyst dot representing the observed moment that unlocks mastery.
 */
export const CatalystMark = ({
  size = 'sm',
  tone = 'brand',
  className,
  label,
}: {
  readonly size?: keyof typeof MARK_PX;
  readonly tone?: 'brand' | 'mono';
  readonly className?: string;
  readonly label?: string;
}) => {
  const px = MARK_PX[size];
  const strokePrimary = tone === 'brand' ? 'var(--color-primary)' : 'currentColor';
  const fillAccent = tone === 'brand' ? 'var(--color-tier-strategic)' : 'currentColor';
  return (
    <svg
      viewBox="0 0 24 24"
      width={px}
      height={px}
      fill="none"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('shrink-0', className)}
    >
      <path
        d="M 17.2 5.4 A 8.2 8.2 0 1 0 19.6 15.2"
        stroke={strokePrimary}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle
        cx="19.5"
        cy="9.5"
        r="2.2"
        fill={fillAccent}
        className="origin-center transition-transform duration-200 ease-settle group-hover/brand:scale-115"
      />
    </svg>
  );
};

const LOCKUP_SIZES = {
  sm: { mark: 'sm' as const, gap: 'gap-2.5', text: 'text-[17px]' },
  md: { mark: 'md' as const, gap: 'gap-3', text: 'text-[20px]' },
  lg: { mark: 'lg' as const, gap: 'gap-3.5', text: 'text-[24px]' },
} as const;

/**
 * BrandLockup — crisp Cobalt mark paired with single-family Plus Jakarta Sans
 * bold wordmark (zero serif italic split, zero uppercase micro-tagline).
 */
export const BrandLockup = ({
  size = 'sm',
  tagline,
  className,
}: {
  readonly size?: keyof typeof LOCKUP_SIZES;
  readonly tagline?: string;
  readonly className?: string;
}) => {
  const s = LOCKUP_SIZES[size];
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap', s.gap, className)}>
      <CatalystMark size={s.mark} />
      <span className="inline-flex flex-col leading-none">
        <span className={cn('font-display font-bold tracking-[-0.025em] text-ink', s.text)}>
          Coaching <span className="text-primary">Catalyst</span>
        </span>
        {tagline ? <span className="mt-1 text-sm font-normal text-ink-3">{tagline}</span> : null}
      </span>
    </span>
  );
};
