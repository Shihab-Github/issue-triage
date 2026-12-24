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
    // Where the browser fetches the worker script from. MSW's default is
    // "/mockServiceWorker.js", which is wrong when the site is served from a
    // sub-path such as "/issue-triage/" (the file would be requested from the
    // domain root and not found). BASE_URL is the path Vite built the site for.
    // A service worker controls the pages inside its script's folder, so the
    // worker must live under the same base path as the site.
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },

    // Requests with no handler (Vite's own files, images) go through untouched.
    onUnhandledFrame: 'bypass',
  });
}
