import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { queryClient } from './api/queryClient';
import { enableMocking } from './mocks/enable';

const rootElement = document.getElementById('root');

if (rootElement === null) {
  throw new Error('Could not find the #root element. Check index.html.');
}

async function start(root: HTMLElement): Promise<void> {
  // The mock backend must be running BEFORE the app renders. Otherwise the
  // app could send its first request before the mock is ready to answer it.
  try {
    await enableMocking();
  } catch (error) {
    // If the mock cannot start (for example the browser blocks service
    // workers), still show the app. Its requests will then fail visibly.
    console.warn('The mock backend could not be started.', error);
  }

  createRoot(root).render(
    <StrictMode>
      {/* Makes the query cache available to every component below. */}
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );
}

void start(rootElement);
