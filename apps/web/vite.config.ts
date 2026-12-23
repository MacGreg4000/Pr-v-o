import { brand } from '@preveo/ui-tokens';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  define: { __BUILT_AT__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    { name: 'app-name', transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', brand.appName) },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'icon-light.svg', 'shield.svg', 'shield-light.svg'],
      manifest: {
        name: brand.appName, short_name: brand.appName, lang: 'fr', start_url: '/', display: 'standalone',
        theme_color: brand.color, background_color: brand.night,
        icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' })).concat({ src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }),
      },
      // Jamais de réponse de l'API en cache ; le moteur PDF est chargé à la demande.
      workbox: { navigateFallbackDenylist: [/^\/api/, /^\/mcp/, /^\/\.well-known/], globIgnores: ['**/pdf-*.js', 'push-sw.js'], importScripts: ['push-sw.js'], runtimeCaching: [] },
    }),
  ],
  // Les polices restent des fichiers : la politique de sécurité refuse les polices incluses dans le CSS.
  build: { assetsInlineLimit: 0 },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:3000' } },
});
