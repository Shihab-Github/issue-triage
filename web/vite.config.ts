import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

  // The URL path the built site is served from. A site on its own domain lives at
  // "/", but a GitHub Pages project site lives at "/<repository-name>/", and every
  // script, style and image link in the build must start with that path.
  // Set VITE_BASE_PATH when building for such a place (the deploy workflow does).
  base: process.env.VITE_BASE_PATH ?? '/',
});
