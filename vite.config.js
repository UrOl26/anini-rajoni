import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// vite-plugin-pwa links ANI's manifest on every page. The translator is its own app with its
// own manifest, so that link has to go there, or it would install as ANI.
const translatorOwnManifest = {
  name: 'translator-own-manifest',
  enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler: (html, ctx) =>
      ctx.path.includes('prevajalnik')
        ? html.replace('<link rel="manifest" href="/anini-rajoni/manifest.webmanifest">', '')
        : html,
  },
};

// Served from GitHub Pages at https://urol26.github.io/anini-rajoni/
export default defineConfig({
  base: '/anini-rajoni/',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon.ico', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'ANI',
        short_name: 'ANI',
        description: 'Kje je čigav nabiralnik.',
        lang: 'sl',
        start_url: '/anini-rajoni/',
        scope: '/anini-rajoni/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F5F6F8',
        theme_color: '#00022D',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,ico}'],
        globIgnores: ['scan-test/**', 'assets/scanTest-*', 'aktivacija/**', 'assets/qrPage-*', 'prevajalnik/**', 'assets/translator-*', 'assets/word-*'],
        navigateFallback: '/anini-rajoni/index.html',
        navigateFallbackDenylist: [/scan-test/, /aktivacija/, /prevajalnik/],
      },
    }),
    translatorOwnManifest,
  ],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        scanTest: 'scan-test/index.html',
        qrPage: 'aktivacija/index.html',
        translator: 'prevajalnik/index.html',
      },
    },
  },
});
