import { defineConfig } from 'vite';

// Every address is relative, so the site also works from a folder of its own.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
