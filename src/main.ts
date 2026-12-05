import './style.css';
import Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { PetManager } from './core/PetManager';
import { createGameConfig } from './game/config';
import { SoundManager } from './managers/SoundManager';
import { UIController } from './ui/UIController';
import { maybeShowSpeechDebug } from './ui/speechDebug';
import { setDogGiftDevForce } from './data/dogGifts';
import { setWeatherDevOverride } from './data/weather';
import { setNewYearDevOverride } from './data/newYear';
import { setHolidayDevOverride } from './data/holidays';

/** 註冊 PWA Service Worker，偵測新版本時顯示底部可點擊更新提示條 */
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    const banner = document.getElementById('pwa-update-banner');
    if (banner) {
      banner.classList.remove('hidden');
    }
  },
  onOfflineReady() {
    console.info('[PWA] 遊戲資源已快取完成，支援完全離線遊玩！');
  }
});

async function bootstrap(): Promise<void> {
  const container = document.getElementById('game-container');
  if (!container) {
    throw new Error('找不到 #game-container 元素');
  }

  // 綁定 PWA 新版本更新提示條點擊事件
  const updateBanner = document.getElementById('pwa-update-banner');
  updateBanner?.addEventListener('click', () => {
    void updateSW(true);
  });

  // 1. 初始化寵物管理器並讀取 IndexedDB 存檔、結算離線時間（含離線不死掉保底）
  const petManager = new PetManager();
  const offlineSummary = await petManager.init();

  // 開發用：網址加上 ?unlockDogs 一次解鎖全部狗狗（僅 npm run dev 生效，正式版會被移除）
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('unlockDogs')) {
    const { getRunBuddyCandidates } = await import('./data/runBuddies');
    for (const dog of getRunBuddyCandidates()) {
      petManager.recordSeenEncounter(dog.id);
    }
    console.info('[DEV] 已解鎖全部狗狗');
  }

  // 開發用：?unlockOutfits 解鎖全部服裝、?outfit=<id> 直接穿上（僅 npm run dev 生效）
  if (import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search);
    if (params.has('unlockOutfits')) {
      petManager.unlockAllOutfitsForDev();
      console.info('[DEV] 已解鎖全部服裝');
    }
    const outfitParam = params.get('outfit');
    if (outfitParam) {
      const res = petManager.equipOutfit(outfitParam as never);
      console.info(`[DEV] 穿上服裝 ${outfitParam}：${res.success ? '成功' : res.message}`);
    }
    // ?holiday=christmas|none 強制開啟／關閉節日活動，?giftday 強制今天可以收到聖誕禮物
    const holidayParam = params.get('holiday');
    if (holidayParam === 'christmas' || holidayParam === 'none' || params.has('giftday')) {
      setHolidayDevOverride(
        holidayParam === 'christmas' || holidayParam === 'none' ? holidayParam : params.has('giftday') ? 'christmas' : null,
        params.has('giftday')
      );
      console.info(`[DEV] 節日活動：${holidayParam ?? 'christmas'}${params.has('giftday') ? '（禮物日）' : ''}`);
    }
    // ?newyear=eve|day|midnight：強制跨年煙火／新年紅包日／模擬跨過午夜
    const newYear = params.get('newyear');
    if (newYear === 'eve' || newYear === 'day' || newYear === 'midnight') {
      setNewYearDevOverride(newYear);
    }
    // ?weather=snow|rain|sakura|none：強制窗外天氣
    const weather = params.get('weather');
    if (weather === 'snow' || weather === 'rain' || weather === 'sakura' || weather === 'none') {
      setWeatherDevOverride(weather);
    }
    // ?dogGift：狗狗有空就叼小禮物來（忽略冷卻、每日次數與機率）
    if (params.has('dogGift')) {
      setDogGiftDevForce(true);
      console.info('[DEV] 狗狗小禮物：立即觸發模式');
    }
    // ?toy=squeaky|golden 解鎖丟玩具追逐用的啾啾骨頭／傳說黃金球
    const toyParam = params.get('toy');
    if (toyParam === 'squeaky' || toyParam === 'golden') {
      petManager.unlockFetchToyForDev(toyParam);
      console.info(`[DEV] 解鎖玩具 ${toyParam}`);
    }
    if (params.has('unlockRooms')) {
      petManager.unlockAllRoomsForDev();
      console.info('[DEV] 已解鎖全部 9 間房間');
    }
    const roomParam = params.get('room');
    if (roomParam) {
      const res = petManager.buyOrEquipRoom(roomParam as never);
      console.info(`[DEV] 切換房間 ${roomParam}：${res.success ? '成功' : res.message}`);
    }
  }

  // 2. 初始化 8-bit Web Audio 音效系統並綁定 iOS 首次觸控自動解鎖
  const soundManager = new SoundManager(petManager.getState().isMuted);
  soundManager.bindAutoUnlock();
  maybeShowSpeechDebug();

  // 3. 建立 Phaser 遊戲實例（pixelArt: true, roundPixels: true）
  const game = new Phaser.Game(createGameConfig(container));

  // 3-1. iOS 視窗尺寸校正：旋轉、回前台、容器尺寸變化時，
  //      把被推走的頁面捲回原點，並讓 Phaser 重新量測畫布，避免畫面縮小／偏移
  const fixViewport = (): void => {
    window.scrollTo(0, 0);
    requestAnimationFrame(() => game.scale.refresh());
  };
  window.visualViewport?.addEventListener('resize', fixViewport);
  window.addEventListener('orientationchange', () => window.setTimeout(fixViewport, 300));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') fixViewport();
  });
  // 直接監聽 #game-container 實際大小變化（底部按鈕切換、Safe Area 變動都會即時同步）
  if (typeof ResizeObserver !== 'undefined') {
    const stageObserver = new ResizeObserver(() => {
      game.scale.refresh();
    });
    stageObserver.observe(container);
  }

  // 4. 建立 UI 控制器
  const ui = new UIController(petManager, soundManager, game);

  // 5. 透過 registry 分享管理器、Toast 與飄字回呼給各 Phaser 場景
  game.registry.set('petManager', petManager);
  game.registry.set('soundManager', soundManager);
  game.registry.set('onToast', (msg: string) => ui.showToast(msg));
  game.registry.set(
    'onFloatingText',
    (text: string, tone: 'good' | 'coin' | 'warn' = 'good', rx = 0.5, ry = 0.55) => {
      ui.spawnFloatingText(text, tone, rx, ry);
    }
  );

  // 6. 若有明顯的離線經過時間，顯示歡迎回來摘要
  if (offlineSummary) {
    const poopMsg =
      offlineSummary.newPoops > 0 ? `，地板多了 ${offlineSummary.newPoops} 坨大便！` : '！';
    ui.showToast(`歡迎回來！過了 ${offlineSummary.elapsedMinutes} 分鐘${poopMsg}`);
  }

  // 7. 手機 PWA 切換背景／前台時自動存檔、暫停／恢復音效與打呼排程、補算離線時間並同步日夜背景
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') {
      soundManager.setPageVisible(false);
      await petManager.save();
    } else if (document.visibilityState === 'visible') {
      game.events.emit('refresh-daynight');
      const summary = await petManager.syncFromBackground();
      soundManager.setPageVisible(true);
      if (summary && (summary.elapsedMinutes >= 10 || summary.newPoops > 0)) {
        const poopMsg =
          summary.newPoops > 0 ? `，地板多了 ${summary.newPoops} 坨大便！` : '！';
        ui.showToast(`回來囉！經過了 ${summary.elapsedMinutes} 分鐘${poopMsg}`);
      }
    }
  });

  window.addEventListener('pagehide', () => {
    soundManager.setPageVisible(false);
    void petManager.save();
  });
}

void bootstrap();
