import type { z } from 'zod';

/*
 * Two different things can go wrong when we talk to the backend, and the UI
 * will want to treat them differently. So each gets its own error class.
 */

// The request itself failed: the server answered with an error status
// (404, 500, ...), or the network was unreachable (status 0).
export class ApiError extends Error {
  // Fields are declared explicitly instead of with constructor parameter
  // shorthand (`constructor(public status: number)`), because our tsconfig
  // enables "erasableSyntaxOnly", which forbids that shorthand.
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// The request worked, but the answer does not match the contract. Seeing this
// error means the backend and the dashboard disagree about the data shape.
export class ContractError extends Error {
  readonly path: string;
  readonly zodError: z.ZodError;

  constructor(path: string, zodError: z.ZodError) {
    super(`The response from ${path} does not match the API contract.`);
    this.name = 'ContractError';
    this.path = path;
    this.zodError = zodError;
  }
}

// A stream that started fine but did not finish: the server reported a failure
// part-way through, or the connection closed before the last event arrived.
// It is separate from ApiError because the HTTP status was a success (200); the
// failure happened later, which a status code cannot express.
export class StreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StreamError';
  }
}
