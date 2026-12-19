import { draftEventSchema } from '../domain/draft';
import { API_BASE_URL } from './config';
import { ApiError, ContractError, StreamError } from './errors';
import { readSseData } from './sse';

type StreamDraftOptions = {
  // Called with each piece of text as it arrives.
  onDelta: (text: string) => void;
  // Aborting the signal cancels the request and stops the stream.
  signal?: AbortSignal;
};

/*
 * POST /api/issues/{number}/draft: asks the backend to write a reply and streams
 * it back. Resolves when the draft is COMPLETE; throws if it is not.
 *
 * The important rule: a stream only counts as finished if the server's explicit
 * `done` event arrived. A closed connection with no `done` is a failure, because
 * from the client's side a cut-off stream and a finished one both just "end".
 */
export async function streamDraft(issueNumber: number, options: StreamDraftOptions): Promise<void> {
  const path = `/issues/${issueNumber}/draft`;
  const init: RequestInit = {
    method: 'POST',
    headers: { Accept: 'text/event-stream' },
  };
  if (options.signal !== undefined) {
    init.signal = options.signal;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError('Could not reach the server.', 0);
  }

  if (!response.ok) {
    throw new ApiError(
      `The server answered ${response.status} ${response.statusText}.`.trim(),
      response.status,
    );
  }
  if (response.body === null) {
    throw new ApiError('The server sent no data.', response.status);
  }

  let finished = false;

  // `for await` pulls one SSE message at a time from the parser. Breaking out of
  // the loop (or throwing) cancels the underlying stream.
  for await (const data of readSseData(response.body)) {
    let payload: unknown;
    try {
      payload = JSON.parse(data);
    } catch {
      // The event is not even JSON, so there is no shape to compare with the
      // contract. The stream itself is broken.
      throw new StreamError('The server sent a message the dashboard could not read.');
    }

    const parsed = draftEventSchema.safeParse(payload);
    if (!parsed.success) {
      throw new ContractError(path, parsed.error);
    }

    const event = parsed.data;
    if (event.type === 'delta') {
      options.onDelta(event.text);
    } else if (event.type === 'error') {
      throw new StreamError(event.message);
    } else {
      finished = true;
      break;
    }
  }

  if (!finished) {
    throw new StreamError('The connection closed before the draft was finished.');
  }
}
