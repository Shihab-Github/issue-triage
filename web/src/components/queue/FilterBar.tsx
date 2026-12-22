import { LABELS } from '../../domain/issue';
import { hasActiveFilters, type LabelFilter, type StatusFilter } from '../../lib/filterIssues';
import { SEARCH_INPUT_ID } from '../../lib/shortcuts';
import { useUiStore } from '../../store/uiStore';

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusFilter; text: string }> = [
  { value: 'pending', text: 'Pending' },
  { value: 'approved', text: 'Approved' },
  { value: 'rejected', text: 'Rejected' },
  { value: 'all', text: 'All' },
];

// A <select> hands back a plain string. This turns it into a LabelFilter
// without a type cast: anything that is not a known label becomes "all".
function toLabelFilter(value: string): LabelFilter {
  return LABELS.find((label) => label === value) ?? 'all';
}

type FilterBarProps = {
  statusCounts: Record<StatusFilter, number>;
  visibleCount: number;
  totalCount: number;
};

export default function FilterBar({ statusCounts, visibleCount, totalCount }: FilterBarProps) {
  const filters = useUiStore((state) => state.filters);
  const updateFilters = useUiStore((state) => state.updateFilters);
  const clearFilters = useUiStore((state) => state.clearFilters);

  return (
    <div className="space-y-3 border-b border-line bg-surface p-4">
      <div>
        <label htmlFor={SEARCH_INPUT_ID} className="sr-only">
          Search issues
        </label>
        <input
          id={SEARCH_INPUT_ID}
          type="search"
          aria-keyshortcuts="/"
          value={filters.searchText}
          onChange={(event) => {
            updateFilters({ searchText: event.target.value });
          }}
          onKeyDown={(event) => {
            // Esc or Enter hands the keyboard back to the shortcuts. The typed
            // text stays, so j and k now walk through the search results.
            // preventDefault stops the browser's own Esc behaviour for search
            // boxes, which would erase the text.
            if (event.key === 'Escape' || event.key === 'Enter') {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          placeholder="Search title, text, author or #number"
          className="w-full rounded border border-control px-3 py-1.5 text-sm placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-accent"
        />
      </div>

      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
        {STATUS_OPTIONS.map((option) => {
          const isActive = filters.status === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                updateFilters({ status: option.value });
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                isActive
                  ? 'border-inverse bg-inverse text-on-inverse'
                  : 'border-control bg-surface text-fg-soft hover:bg-sunken'
              }`}
            >
              {option.text} {statusCounts[option.value]}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <label htmlFor="label-filter" className="sr-only">
            Filter by label
          </label>
          <select
            id="label-filter"
            value={filters.label}
            onChange={(event) => {
              updateFilters({ label: toLabelFilter(event.target.value) });
            }}
            className="rounded border border-control bg-surface px-2 py-1 text-sm focus-visible:outline-2 focus-visible:outline-accent"
          >
            <option value="all">All labels</option>
            {LABELS.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-2 text-sm text-fg-soft">
          <input
            type="checkbox"
            checked={filters.lowConfidenceOnly}
            onChange={(event) => {
              updateFilters({ lowConfidenceOnly: event.target.checked });
            }}
          />
          Low confidence only
        </label>
      </div>

      <div className="flex items-center justify-between text-xs text-fg-muted">
        {/* role="status" announces changes politely to screen readers. */}
        <p role="status">
          Showing {visibleCount} of {totalCount} issues
        </p>
        {hasActiveFilters(filters) ? (
          <button
            type="button"
            onClick={clearFilters}
            className="font-medium text-link underline hover:text-link-hover"
          >
            Clear filters
          </button>
        ) : null}
      </div>
    </div>
  );
}
