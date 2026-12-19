import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

// The "worker" is a browser Service Worker script (public/mockServiceWorker.js)
// that sits between the page and the network. When the page calls fetch, the
// worker hands the request to our handlers and returns whatever they answer.
export const worker = setupWorker(...handlers);
