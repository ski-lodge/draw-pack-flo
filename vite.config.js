import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 4180,
    proxy: {
      '/api': 'http://127.0.0.1:8090',
      '/_': 'http://127.0.0.1:8090',
    },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'PRISM · 全息典藏拆包台',
        short_name: 'PRISM 典藏',
        description: 'NFC 玩具联名多 IP 全息典藏拆包与 3D 赏卡展台',
        theme_color: '#070b09',
        background_color: '#070b09',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // 仅预缓存核心代码与艺术字体，避免首次打开强行下载全套卡图
        globPatterns: ['**/*.{js,css,html,woff2,svg}'],
        cleanupOutdatedCaches: true,
        // 放行 PocketBase 云存档接口与独立运营后台，绝不被前端路由拦截
        navigateFallbackDenylist: [/^\/api\//, /^\/_\//, /^\/admin(?:\/|$)/, /^\/assets\//],
        // 卡图、缩略图、GIF、MP4 与 BGM/语音/SFX MP3（含后台 /api/files/ 上传素材）统一采用「缓存优先 + Range 206 支持」
        runtimeCaching: [
          {
            urlPattern: /\/(?:assets|api\/files)\/.*\.(?:webp|png|jpg|jpeg|gif|mp4|webm|mp3|wav|ogg|m4a)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'prism-media-v2',
              rangeRequests: true,
              expiration: {
                maxEntries: 800,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 365 天
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          pixi: ['pixi.js'],
        },
      },
    },
  },
});
