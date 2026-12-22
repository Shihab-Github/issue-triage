import { useAnnouncerStore } from '../store/announcerStore';

/*
 * The one place where announcements are spoken.
 *
 * It is a "live region": an element a screen reader watches. When its text
 * changes, the new text is read aloud without moving the user's focus.
 *   - role="status" means "polite": wait until the reader has finished speaking.
 *     (Failures use role="alert" instead, which interrupts.)
 *   - It must exist in the page BEFORE the text changes, or the first message
 *     is missed. So it is always rendered, empty at first.
 *   - `sr-only` hides it visually (without `display: none`, which would hide it
 *     from screen readers too).
 *   - `key={id}` makes React build a fresh element for every message, so even a
 *     repeated sentence counts as a change.
 */
export default function Announcer() {
  const message = useAnnouncerStore((state) => state.message);
  const id = useAnnouncerStore((state) => state.id);

  return (
    <div role="status" className="sr-only">
      <p key={id}>{message}</p>
    </div>
  );
}
