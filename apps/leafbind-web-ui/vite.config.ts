import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-512.png', 'icon-rounded.png', 'fonts/*.ttf'],
      manifest: {
        name: 'Leafbind',
        short_name: 'Leafbind',
        description: 'Read, comment, fill, sign and edit PDFs locally in your browser.',
        theme_color: '#0265DC',
        background_color: '#0F172A',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon-rounded.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
        ],
        file_handlers: [
          {
            action: '/',
            accept: {
              'application/pdf': ['.pdf']
            }
          }
        ]
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,png,svg,ttf,wasm}'],
        runtimeCaching: [
          {
            urlPattern: /\/models\/.*\.rten$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'leafbind-ocr-models',
              expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 365 }
            }
          }
        ]
      }
    })
  ],
  worker: {
    format: 'es'
  },
  build: {
    target: 'es2022',
    outDir: 'dist'
  }
});
