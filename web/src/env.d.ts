/// <reference types="vite/client" />

// Describes the environment variables this app reads. Vite only exposes
// variables whose names start with VITE_ to browser code.
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  // "true" forces the mock backend on, "false" forces it off. Unset means on
  // in development and off in production builds.
  readonly VITE_USE_MOCKS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
