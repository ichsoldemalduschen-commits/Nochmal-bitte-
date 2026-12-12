import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'child_process';

const now = new Date();
const isNeutralBuild = process.env.VITE_STARTER_PROFILE === 'neutral';
const buildTimestamp = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}. · ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
let buildCommit = 'dev';
try {
  buildCommit = execSync('git rev-parse --short HEAD').toString().trim();
} catch {
  /* fallback */
}

export default defineConfig({
  base: '/Nochmal-bitte-/',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('node_modules')) {
            if (norm.includes('lucide-react')) return 'vendor-icons';
            if (norm.includes('react')) return 'vendor-react';
            return 'vendor';
          }
          if (norm.includes('/src/core/backoffice/')) return 'zentrale';
          if (norm.includes('/src/plugins/')) return 'plugins';
        }
      }
    }
  },
  define: {
    __BUILD_TIMESTAMP__: JSON.stringify(buildTimestamp),
    __BUILD_COMMIT__: JSON.stringify(buildCommit)
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pwa-192x192.png', 'pwa-512x512.png', 'raccoon-logo.png'],
      workbox: {
        // woff2: Schriften auch ohne Internet
        globPatterns: ['**/*.{js,css,html,woff2}']
      },
      manifest: {
        id: '/Nochmal-bitte-/',
        name: isNeutralBuild ? 'FOCUS.OS Workspace' : 'BANDIT.OS Workspace',
        short_name: isNeutralBuild ? 'FOCUS.OS' : 'BANDIT.OS',
        description: 'Modulares Arbeits-, Projekt- und Fokus-System mit autonomer Sprach-KI',
        theme_color: '#14171D',
        background_color: '#14171D',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/Nochmal-bitte-/',
        scope: '/Nochmal-bitte-/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ],
        shortcuts: [
          {
            name: isNeutralBuild ? 'Sprechen (Begleiter)' : 'Sprechen (Gisela)',
            short_name: 'Sprechen',
            description: 'Sprach-Begleiter sofort öffnen',
            url: './?action=voice',
            icons: [
              {
                src: 'pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png'
              }
            ]
          },
          {
            name: 'Beleg scannen',
            short_name: 'Beleg-Scan',
            description: 'Kassenbon oder Rechnung direkt scannen',
            url: './?action=receipt',
            icons: [
              {
                src: 'pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png'
              }
            ]
          },
          {
            name: 'Einkaufswagen',
            short_name: 'Einkauf',
            description: 'Einkaufsliste direkt öffnen',
            url: './?action=cart',
            icons: [
              {
                src: 'pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png'
              }
            ]
          }
        ],
        share_target: {
          action: './',
          method: 'GET',
          enctype: 'application/x-www-form-urlencoded',
          params: {
            title: 'share_title',
            text: 'share_text',
            url: 'share_url'
          }
        }
      }
    })
  ]
});
