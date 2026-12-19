/*
 * A reader for Server-Sent Events (SSE), the simple text format servers use to
 * push a stream of messages over one HTTP response.
 *
 * On the wire it looks like this (a blank line ends each message):
 *
 *     data: {"type":"delta","text":"Hello "}
 *
 *     data: {"type":"done"}
 *
 * Why not the browser's built-in `EventSource`? It can only send GET requests
 * with no body, and our draft endpoint is a POST. So we read the response body
 * ourselves with `fetch` and parse the format here.
 *
 * The hard part is that the network does NOT deliver whole messages. One chunk
 * may hold half a line, or three messages and the start of a fourth. The parser
 * therefore keeps a buffer and only acts on COMPLETE lines. Multi-byte
 * characters (an "é", an emoji) can also be cut in the middle between chunks,
 * which is why we decode with `{ stream: true }`: the decoder remembers the
 * unfinished bytes until the rest arrive.
 */

// Finds the first line ending in `text`. SSE allows "\n", "\r\n" and "\r".
function findLineEnd(text: string, streamEnded: boolean): { index: number; length: number } | null {
  const match = /\r\n|\n|\r/.exec(text);
  if (match === null) {
    return null;
  }
  // A "\r" at the very end might be the first half of "\r\n" whose second half
  // is still on its way. Wait for more data instead of cutting the line early.
  const endsBuffer = match.index + match[0].length === text.length;
  if (match[0] === '\r' && endsBuffer && !streamEnded) {
    return null;
  }
  return { index: match.index, length: match[0].length };
}

// Yields the `data` of each complete message, in order. Stops when the stream
// ends. If the consumer stops early, the underlying stream is cancelled.
export async function* readSseData(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string, void, undefined> {
  const reader = body.getReader();
  const decoder = new TextDecoder();

  let buffer = '';
  // A message can have several `data:` lines. They are joined with "\n".
  let dataLines: string[] = [];

  try {
    let streamEnded = false;
    while (!streamEnded) {
      const { done, value } = await reader.read();
      if (done) {
        streamEnded = true;
        buffer += decoder.decode();
      } else {
        buffer += decoder.decode(value, { stream: true });
      }

      let lineEnd = findLineEnd(buffer, streamEnded);
      while (lineEnd !== null) {
        const line = buffer.slice(0, lineEnd.index);
        buffer = buffer.slice(lineEnd.index + lineEnd.length);

        if (line === '') {
          // A blank line ends the message. Messages with no data (such as a
          // keep-alive) produce nothing.
          if (dataLines.length > 0) {
            yield dataLines.join('\n');
            dataLines = [];
          }
        } else if (!line.startsWith(':')) {
          // A line starting with ":" is a comment. Servers send them as
          // keep-alives, and we ignore them.
          const colonIndex = line.indexOf(':');
          const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
          let fieldValue = colonIndex === -1 ? '' : line.slice(colonIndex + 1);
          // One space after the colon is part of the format, not of the value.
          if (fieldValue.startsWith(' ')) {
            fieldValue = fieldValue.slice(1);
          }
          // Other fields (event, id, retry) exist in the format, but our
          // contract only uses `data`.
          if (field === 'data') {
            dataLines.push(fieldValue);
          }
        }

        lineEnd = findLineEnd(buffer, streamEnded);
      }
    }
    // Anything left in `dataLines` here is a message that never got its blank
    // line, so the stream was cut off mid-message. The format says to discard it.
  } finally {
    // Runs on normal end, on error, and when the consumer stops early. Cancelling
    // tells the server "stop sending" and frees the connection.
    try {
      await reader.cancel();
    } catch {
      // The stream may already be closed or broken. Nothing left to clean up.
    }
  }
}
