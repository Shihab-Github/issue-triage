import { create } from 'zustand';

/*
 * Text for screen readers only.
 *
 * Sighted users see that an issue left the queue. A screen reader user sees
 * nothing, so something has to SAY it. Any component can call `announce("...")`;
 * the <Announcer> in the page reads the message aloud through a live region.
 *
 * `id` goes up with every message. Two identical messages in a row would
 * otherwise change nothing in the page, and a screen reader only speaks when the
 * page changes.
 */
type AnnouncerState = {
  message: string;
  id: number;
  announce: (message: string) => void;
};

export const useAnnouncerStore = create<AnnouncerState>()((set) => ({
  message: '',
  id: 0,

  announce: (message) => {
    set((state) => ({ message, id: state.id + 1 }));
  },
}));
