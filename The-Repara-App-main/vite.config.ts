import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({mode}) => {
  return {
    plugins: [react(), tailwindcss()],
    // No define/env injection of secret keys here on purpose: GEMINI_API_KEY
    // and RESEND_API_KEY must only ever be read server-side (see server.ts).
    // Injecting them via `define` would bake them in plaintext into the
    // public client bundle for anyone to extract.
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify: file watching is disabled to prevent flickering during agent edits.
      // overlay:false keeps a transient WS reconnect (common behind preview proxies)
      // from blocking the whole preview with a full-screen error.
      hmr: process.env.DISABLE_HMR === 'true' ? false : { overlay: false },
    },
    build: {
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            motion: ['motion'],
            firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
            icons: ['lucide-react'],
          },
        },
      },
    },
  };
});
