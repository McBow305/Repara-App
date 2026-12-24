import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({mode}) => {
  const cdnBase = (process.env.VITE_CDN_URL || '').trim();
  const normalizedBase = cdnBase ? (cdnBase.endsWith('/') ? cdnBase : `${cdnBase}/`) : '/';

  return {
    base: normalizedBase,
    plugins: [react(), tailwindcss()],
    // No define/env injection of secret keys here on purpose: GEMINI_API_KEY
    // and RESEND_API_KEY must only ever be read server-side (see server.ts).
    // Injecting them via `define` would bake them in plaintext into the
    // public client bundle for anyone to extract.
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-router-dom',
        'motion/react',
        'lucide-react',
      ],
    },
    server: {
      host: true,
      // HMR and WebSocket server are disabled in AI Studio preview environment.
      hmr: false,
      ws: false,
    },
    build: {
      sourcemap: false,
      assetsInlineLimit: 4096,
      chunkSizeWarningLimit: 350,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            motion: ['motion'],
            supabase: ['@supabase/supabase-js'],
            icons: ['lucide-react'],
          },
        },
      },
    },
  };
});
