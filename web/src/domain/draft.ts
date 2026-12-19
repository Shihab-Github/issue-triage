import { z } from 'zod';

/*
 * The events the backend sends while it writes a draft reply.
 *
 * A draft is not one response but a STREAM of small events, so the reviewer sees
 * the text appear as the model writes it instead of staring at a spinner. Each
 * event is a JSON object, and its `type` field says which kind it is.
 *
 * `z.discriminatedUnion('type', [...])` reads `type` first and then checks only
 * the matching shape. That gives precise error messages, and TypeScript narrows
 * the result: inside `if (event.type === 'delta')`, `event.text` exists.
 */
export const draftEventSchema = z.discriminatedUnion('type', [
  // A piece of the reply. The pieces joined in order form the whole text.
  z.object({ type: z.literal('delta'), text: z.string() }),
  // The reply is complete. Without this event, the stream did NOT finish.
  z.object({ type: z.literal('done') }),
  // The server gave up part-way through.
  z.object({ type: z.literal('error'), message: z.string() }),
]);
export type DraftEvent = z.infer<typeof draftEventSchema>;
