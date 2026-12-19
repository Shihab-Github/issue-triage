import { ApiError, ContractError, StreamError } from './errors';

// Turns any error into a sentence a person can read.
export function describeError(error: unknown): string {
  if (error instanceof ContractError) {
    return 'The server sent data the dashboard does not understand. Trying again will not help; the API needs to be fixed.';
  }
  if (error instanceof ApiError || error instanceof StreamError) {
    return error.message;
  }
  return 'Something unexpected went wrong.';
}
