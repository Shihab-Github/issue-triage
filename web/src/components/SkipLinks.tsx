import { focusDetail, focusQueue } from '../lib/focusTargets';

const LINK_CLASSES =
  'rounded bg-inverse px-3 py-2 text-sm font-medium text-on-inverse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/*
 * "Skip to ..." links: the first things a keyboard user can reach.
 *
 * Without them, getting from the top of the page to the queue means pressing Tab
 * through the header, the search box, four filter chips, a drop-down and a
 * checkbox, on every visit. Skip links let people bypass repeated blocks
 * (WCAG 2.4.1, "Bypass Blocks").
 *
 * They are invisible until they receive focus, then appear in the top-left
 * corner. The click handler moves focus by script instead of following the
 * link, so the address bar does not gain a "#fragment".
 */
export default function SkipLinks() {
  return (
    <div className="sr-only focus-within:not-sr-only focus-within:fixed focus-within:top-2 focus-within:left-2 focus-within:z-50 focus-within:flex focus-within:gap-2">
      <a
        href="#issue-queue-listbox"
        className={LINK_CLASSES}
        onClick={(event) => {
          event.preventDefault();
          focusQueue();
        }}
      >
        Skip to issue queue
      </a>
      <a
        href="#issue-detail"
        className={LINK_CLASSES}
        onClick={(event) => {
          event.preventDefault();
          focusDetail();
        }}
      >
        Skip to issue detail
      </a>
    </div>
  );
}
