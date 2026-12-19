/// <reference types="vite/client" />

// Describes the environment variables this app reads. Vite only exposes
// variables whose names start with VITE_ to browser code.
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
