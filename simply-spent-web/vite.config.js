import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Makes the web app installable; only the app shell is cached, never API data.
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'SimplySpent',
        short_name: 'SimplySpent',
        description: 'Every account and every rupee, in one place.',
        theme_color: '#0f6b4f',
        background_color: '#0f100f',
        display: 'standalone',
        icons: [{ src: '/logo.png', sizes: '512x512', type: 'image/png', purpose: 'any' }],
        shortcuts: [{ name: 'Add entry', url: '/?add=1' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}', '**/manrope-latin*.woff2'],
        // The PDF library is large and only needed when a report is downloaded.
        globIgnores: ['**/pdfmake*', '**/vfs_fonts*', 'env.js'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
})
