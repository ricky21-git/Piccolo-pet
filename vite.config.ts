import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/',
  plugins: [
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        'app-icon.png',
        'assets/pet_sheet.png',
        'assets/pet_extra_sheet.png',
        'assets/items_sheet.png',
        'assets/beds_sheet.png',
        // 10 套服裝圖集（globPatterns 也會涵蓋，這裡明確列出確保離線快取）
        'assets/outfits/*.png',
        'icons/btn_feed.png',
        'icons/btn_clean.png',
        'icons/btn_play.png',
        'icons/btn_heal.png',
        'icons/btn_light.png',
        'icons/btn_moon.png',
        'icons/btn_game.png',
        'icons/btn_walk.png',
        'icons/btn_train.png',
        'icons/btn_shop.png',
        'sounds/bark.mp3',
        'sounds/whine.mp3',
        'sounds/growl.mp3',
        'sounds/snore.mp3',
        'sounds/chew.mp3'
      ],
      manifest: {
        name: 'Piccolo寵物',
        short_name: 'Piccolo寵物',
        description: '支援 iOS 與 Android 全螢幕遊玩的 16-bit 復古像素風電子雞 PWA 網頁遊戲',
        theme_color: '#f5deb3',
        background_color: '#f5deb3',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/app-icon.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: '/app-icon.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        // 預快取所有建置產出與素材（含 16-bit 狗狗 MP3 音效），確保完全離線遊玩
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2,mp3}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
      }
    })
  ],
  build: {
    target: 'es2020'
  }
});
