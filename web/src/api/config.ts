// Where the API lives. With the mock backend this is "/api" on the same
// origin. Set VITE_API_BASE_URL (see .env.example) to point somewhere else,
// for example a deployed backend.
//
// This lives in its own file because two places need the exact same value: the
// API client (to send requests) and the mock backend (to intercept them).
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api';
