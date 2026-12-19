import type { DuplicateCandidate } from '../../domain/issue';
import DetailSection from './DetailSection';

type DuplicatesSectionProps = {
  duplicates: DuplicateCandidate[];
  onOpenIssue: (issueNumber: number) => void;
};

/*
 * Earlier issues the AI thinks are the same problem. The reviewer decides
 * whether they really are: a wrong "duplicate" verdict would close a genuine
 * bug report, so we show the evidence and let a human judge.
 */
export default function DuplicatesSection({ duplicates, onOpenIssue }: DuplicatesSectionProps) {
  // Most similar first. We sort a COPY: `duplicates` came from the query cache,
  // and sorting it in place would change shared data.
  const sortedDuplicates = [...duplicates].sort((a, b) => b.similarity - a.similarity);

  return (
    <DetailSection
      title="Possible duplicates"
      description="Earlier issues that look like this one."
    >
      {sortedDuplicates.length === 0 ? (
        <p className="text-sm text-slate-600">The AI found no likely duplicates.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
          {sortedDuplicates.map((duplicate) => {
            const percentage = Math.round(duplicate.similarity * 100);

            return (
              <li key={duplicate.number} className="flex items-center gap-4 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{duplicate.title}</p>
                  <p className="text-xs text-slate-500">#{duplicate.number}</p>
                </div>

                {/* The bar is decoration. The number beside it carries the
                    meaning, so the bar is hidden from screen readers. */}
                <div className="flex items-center gap-2">
                  <div aria-hidden="true" className="h-1.5 w-20 rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-sky-600"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <span className="w-20 text-right text-xs text-slate-700">
                    {percentage}% similar
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onOpenIssue(duplicate.number);
                  }}
                  className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                >
                  Open #{duplicate.number}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </DetailSection>
  );
}
