import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Percorsi relativi: la stessa build funziona su GitHub Pages con qualsiasi nome di repo.
  base: './',
  // Porta fissa: il browser lega i dati all'indirizzo, quindi con un'altra porta l'app sembrerebbe vuota.
  server: { port: 5199, strictPort: true },
  preview: { port: 4199, strictPort: true },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['img/*.jpg', 'apple-touch-icon.png', 'icon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff2}'] },
      manifest: {
        name: 'Spese di viaggio',
        short_name: 'Spese viaggio',
        description: 'Scrivi le spese in chat, i totali si aggiornano da soli.',
        lang: 'it',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
