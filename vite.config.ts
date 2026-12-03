import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // PWA: l'app si installa su PC e tablet e si apre anche senza rete
    VitePWA({
      // 03/12/2026: la versione nuova si installa solo dopo «Aggiorna ora» (components/AvvisoAggiornamento.tsx)
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Economato',
        short_name: 'Economato',
        description: 'Gestionale di economato multi-struttura',
        lang: 'it',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#0ca678',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,wasm}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        navigateFallback: '/index.html',
      },
    }),
  ],
  optimizeDeps: {
    // PowerSync contiene worker e WASM: non va pre-ottimizzato
    exclude: ['@powersync/web'],
    // caricate solo al primo Excel/PDF: senza include Vite le scopre a quel clic, le riprepara e la richiesta
    // in corso fallisce con «504 Outdated Optimize Dep» (il file non si scarica)
    include: ['exceljs', 'jspdf', 'jspdf-autotable'],
  },
  worker: {
    format: 'es',
  },
  test: {
    // tests/cloud si salta da solo se manca .env.prova
    include: ['tests/unit/**/*.test.ts', 'tests/cloud/**/*.test.ts'],
    testTimeout: 30_000,
  },
})
