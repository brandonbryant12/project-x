import { cn } from '@repo/ui';

/** Daylight Studio page frame: 16/24/32 gutters, 1240px wide cap or 780px focused reading cap. */
export const Page = ({
  children,
  className,
  width = 'wide',
}: {
  readonly children: React.ReactNode;
  readonly className?: string;
  readonly width?: 'wide' | 'reading';
}) => (
  <div
    className={cn(
      'mx-auto w-full animate-page-enter px-4 py-6 md:px-6 md:py-8 xl:px-8',
      width === 'wide' ? 'max-w-[1240px]' : 'max-w-[780px]',
      className,
    )}
  >
    {children}
  </div>
);

/**
 * Clean workspace page header. Opens directly with `<h1>` (zero pre-heading eyebrows
 * per gemini-frontend-design). Keeps `eyebrow` prop typed for backwards compatibility
 * without rendering uppercase kickers.
 */
export const PageHeader = ({
  title,
  description,
  actions,
}: {
  readonly title: React.ReactNode;
  readonly description?: React.ReactNode;
  readonly actions?: React.ReactNode;
  readonly eyebrow?: React.ReactNode;
}) => (
  <header className="mb-8 flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
    <div className="grid gap-1.5">
      <h1 className="font-display text-display font-bold tracking-[-0.03em] text-ink">{title}</h1>
      {description ? <p className="max-w-2xl text-body text-ink-2">{description}</p> : null}
    </div>
    {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
  </header>
);
