// Intl.RelativeTimeFormat is built into the browser. It produces phrases such as
// "2 days ago" or "yesterday" and handles the grammar for us.
const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const UNITS: ReadonlyArray<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
  { unit: 'day', seconds: 24 * 60 * 60 },
  { unit: 'hour', seconds: 60 * 60 },
  { unit: 'minute', seconds: 60 },
];

// `now` is passed in (instead of calling Date.now() here) so the function stays
// pure: the same inputs always give the same output.
export function formatRelativeTime(isoTimestamp: string, now: number): string {
  const timestamp = Date.parse(isoTimestamp);
  if (Number.isNaN(timestamp)) {
    return isoTimestamp;
  }

  // Negative when the timestamp is in the past.
  const differenceInSeconds = (timestamp - now) / 1000;

  for (const { unit, seconds } of UNITS) {
    if (Math.abs(differenceInSeconds) >= seconds) {
      return formatter.format(Math.round(differenceInSeconds / seconds), unit);
    }
  }
  return 'just now';
}
