// Decides whether the mock backend should run.
//
//   VITE_USE_MOCKS=true   -> always on (also in production builds, for demos)
//   VITE_USE_MOCKS=false  -> always off (use a real backend)
//   not set               -> on in development, off in production builds
function shouldUseMocks(): boolean {
  const setting = import.meta.env.VITE_USE_MOCKS;
  if (setting === 'true') {
    return true;
  }
  if (setting === 'false') {
    return false;
  }
  return import.meta.env.DEV;
}

export async function enableMocking(): Promise<void> {
  if (!shouldUseMocks()) {
    return;
  }

  // Imported only when needed, so the mock code never loads when it is off.
  const { worker } = await import('./browser');

  await worker.start({
    // Requests with no handler (Vite's own files, images) go through untouched.
    onUnhandledFrame: 'bypass',
  });
}
