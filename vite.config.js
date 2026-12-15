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
        // 放行 PocketBase 云存档接口与管理后台，绝不被前端路由拦截
        navigateFallbackDenylist: [/^\/api\//, /^\/_\//],
        // 卡图、缩略图、GIF 与 MP4 采用「缓存优先」：下载一次永久本地秒开
        runtimeCaching: [
          {
            urlPattern: /\/assets\/.*\.(?:webp|png|jpg|jpeg|gif|mp4|webm)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'prism-card-media-v1',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 60 * 60 * 24 * 90, // 90 天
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
