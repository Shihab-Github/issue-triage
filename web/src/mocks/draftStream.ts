import type { DraftEvent } from '../domain/draft';
import type { Issue } from '../domain/issue';
import { buildDraftText, splitIntoChunks } from './draftText';

/*
 * Builds the streaming response body of POST /api/issues/{number}/draft.
 *
 * It is separate from the MSW handler so it can be tested on its own, with no
 * service worker involved.
 */

// A model "thinks" before its first word, then writes quickly.
export const FIRST_CHUNK_DELAY_MS = 600;
export const CHUNK_DELAY_MS = 35;

// How the mock can misbehave, so the dashboard's error handling is exercised.
// Which issues misbehave is decided by the issue number, so it is predictable:
//   multiples of 9   the server sends an `error` event part-way through
//   multiples of 13  the connection drops with no `done` event
// Each misbehaves only on the FIRST attempt (see `failedAlready`), so "Try again"
// then succeeds, as it would after a real temporary fault.
export type DraftFailure = 'error-event' | 'dropped-connection' | null;

export function chooseFailure(issueNumber: number, failedAlready: boolean): DraftFailure {
  if (failedAlready) {
    return null;
  }
  if (issueNumber % 9 === 0) {
    return 'error-event';
  }
  if (issueNumber % 13 === 0) {
    return 'dropped-connection';
  }
  return null;
}

// One SSE message: "data: <json>" followed by a blank line.
export function formatSseEvent(event: DraftEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export function createDraftStream(
  issue: Issue,
  failure: DraftFailure,
  timing = { firstChunkDelayMs: FIRST_CHUNK_DELAY_MS, chunkDelayMs: CHUNK_DELAY_MS },
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const chunks = splitIntoChunks(buildDraftText(issue));
  // A failing stream breaks after a few words, which is more realistic (and more
  // visible) than failing immediately.
  const failAfter = Math.min(8, chunks.length - 1);

  // Declared outside `start` so `cancel` can reach it.
  let timer: ReturnType<typeof setTimeout> | undefined;

  return new ReadableStream<Uint8Array>({
    start(controller) {
      let index = 0;

      const sendNext = () => {
        if (failure !== null && index === failAfter) {
          if (failure === 'error-event') {
            const event: DraftEvent = { type: 'error', message: 'The model is overloaded.' };
            controller.enqueue(encoder.encode(formatSseEvent(event)));
          }
          // For a dropped connection we send nothing more: just end the stream
          // without a `done` event.
          controller.close();
          return;
        }

        const chunk = chunks[index];
        if (chunk === undefined) {
          controller.enqueue(encoder.encode(formatSseEvent({ type: 'done' })));
          controller.close();
          return;
        }

        controller.enqueue(encoder.encode(formatSseEvent({ type: 'delta', text: chunk })));
        index += 1;
        timer = setTimeout(sendNext, timing.chunkDelayMs);
      };

      timer = setTimeout(sendNext, timing.firstChunkDelayMs);
    },

    // Called when the client goes away (the user pressed Stop, or switched
    // issue). A real server would stop calling the model here, which saves money.
    cancel() {
      clearTimeout(timer);
    },
  });
}
