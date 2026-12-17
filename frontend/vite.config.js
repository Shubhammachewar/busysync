import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'pwa-192x192.png', 'pwa-512x512.png', 'shop-logo.png'],
      manifest: {
        short_name: "BusySync",
        name: "BusySync Enterprise",
        description: "Busy Accounting Synchronization and Dashboard",
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any maskable"
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable"
          }
        ],
        start_url: "/",
        background_color: "#0f172a",
        theme_color: "#0f172a",
        display: "standalone",
        orientation: "portrait-primary"
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/uploads\//,
          /^\/dist_installer\//,
          /^\/releases\//,
          /^\/socket\.io\//,
          /^\/p\//,
          /^\/passbook\//
        ]
      },
      devOptions: {
        enabled: false,
      }
    })
  ],
  resolve: {
    dedupe: ['react', 'react-dom']
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'zustand']
  },
  server: {
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            if (!res.headersSent) {
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                success: false,
                error: 'Backend Server Offline or Restarting (ECONNREFUSED). Please ensure BusySync backend is running on port 3001.',
                code: 'ECONNREFUSED'
              }));
            }
          });
        }
      },
      '/uploads': {
        target: 'http://localhost:3001',
        changeOrigin: true
      },
      '/dist_installer': {
        target: 'http://localhost:3001',
        changeOrigin: true
      },
      '/releases': {
        target: 'http://localhost:3001',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true
      }
    }
  },
  build: {
    cssCodeSplit: true,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-dom') || id.includes('react-router') || (id.includes('react') && !id.includes('lucide-react') && !id.includes('react-qr-code') && !id.includes('react-hot-toast'))) {
              return 'vendor-react';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('recharts') || id.includes('d3-') || id.includes('victory')) {
              return 'vendor-charts';
            }
            if (id.includes('xlsx')) {
              return 'vendor-xlsx';
            }
            if (id.includes('framer-motion')) {
              return 'vendor-motion';
            }
            if (id.includes('@tanstack/react-query')) {
              return 'vendor-query';
            }
            if (id.includes('html2canvas') || id.includes('jspdf') || id.includes('dompurify')) {
              return 'vendor-export';
            }
            if (id.includes('socket.io')) {
              return 'vendor-socket';
            }
          }
        }
      }
    }
  }
})

