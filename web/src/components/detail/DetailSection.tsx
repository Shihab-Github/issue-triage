import { useId, type ReactNode } from 'react';

type DetailSectionProps = {
  title: string;
  // Optional one-line help text shown under the title.
  description?: string;
  children: ReactNode;
};

/*
 * A titled block of the detail pane.
 *
 * `useId` creates an id that is unique and stable for this component instance.
 * The <section> points at its own heading with aria-labelledby, so screen reader
 * users can jump between named regions ("AI classification", "Possible
 * duplicates", ...) instead of wading through one long page.
 */
export default function DetailSection({ title, description, children }: DetailSectionProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="text-sm font-semibold text-slate-900">
        {title}
      </h3>
      {description !== undefined && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}
