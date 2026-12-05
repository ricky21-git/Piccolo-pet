/** 「賺金幣」選單中的小遊戲 ID */
export type MiniGameId =
  | 'catch'
  | 'shell'
  | 'memory'
  | 'trick'
  | 'sweep'
  | 'bubble'
  | 'frisbee'
  | 'fishing'
  | 'agility'
  | 'english';

/** 遊戲地點：home 放在「賺金幣」選單，park 放在「散步」出門選單 */
export type MiniGameLocation = 'home' | 'park';

export interface MiniGameConfig {
  id: MiniGameId;
  location: MiniGameLocation;
  emoji: string;
  title: string;
  /** 選單卡片上的一句話說明 */
  desc: string;
  /** 進入遊戲時 HUD 下方的操作提示 */
  hint: string;
  /** 結算視窗標題 */
  resultTitle: string;
  /** 對應的 Phaser 場景 key；尚未實作的遊戲留空，選單會顯示「製作中」 */
  sceneKey?: string;
  /** 單局秒數（用於 HUD 初始顯示） */
  durationSec: number;
  /** 金幣 = 分數 ÷ coinDivisor（無條件捨去） */
  coinDivisor: number;
  happinessDelta: number;
  hungerDelta: number;
  hygieneDelta: number;
}

/** 圖鑑翻牌需要先遇過幾位公園夥伴才解鎖 */
export const MEMORY_UNLOCK_SEEN_COUNT = 3;

/** 泡泡戳戳樂每天可玩次數 */
export const BUBBLE_DAILY_LIMIT = 3;

export const MINI_GAME_CONFIGS: readonly MiniGameConfig[] = [
  {
    id: 'catch',
    location: 'home',
    emoji: '🦴',
    title: '接骨頭',
    desc: '30 秒左右移動，接骨頭和網球、閃開大便',
    hint: '👈 左右滑動或點按左右半邊接骨頭 👉',
    resultTitle: '🏆 時間到！結算結果',
    sceneKey: 'MiniGameScene',
    durationSec: 30,
    coinDivisor: 2,
    happinessDelta: 10,
    hungerDelta: -5,
    hygieneDelta: 0
  },
  {
    id: 'shell',
    location: 'home',
    emoji: '📦',
    title: '找找小狗',
    desc: '5 回合，看清楚小狗躲進哪個紙箱',
    hint: '👀 盯緊小狗躲進的箱子，交換完再點它！',
    resultTitle: '📦 找到你囉！結算結果',
    sceneKey: 'ShellGameScene',
    durationSec: 0,
    coinDivisor: 3,
    happinessDelta: 8,
    hungerDelta: -3,
    hygieneDelta: 0
  },
  {
    id: 'memory',
    location: 'home',
    emoji: '🧩',
    title: '圖鑑翻牌',
    desc: '可選簡單／普通／困難翻牌配對，牌面是你在公園遇過的夥伴',
    hint: '🃏 翻開兩張一樣的牌就能配對！',
    resultTitle: '🧩 翻牌結束！結算結果',
    sceneKey: 'MemoryScene',
    durationSec: 60,
    coinDivisor: 2,
    happinessDelta: 8,
    hungerDelta: -3,
    hygieneDelta: 0
  },
  {
    id: 'trick',
    location: 'home',
    emoji: '🎓',
    title: '才藝口令',
    desc: '記住口令順序再照著按，越來越長；才藝越熟練作答越從容',
    hint: '👀 先看口令，再照順序按下面的按鈕！',
    resultTitle: '🎓 口令考驗結束！結算結果',
    sceneKey: 'TrickScene',
    durationSec: 0,
    coinDivisor: 5,
    happinessDelta: 8,
    hungerDelta: -3,
    hygieneDelta: 0
  },
  {
    id: 'sweep',
    location: 'home',
    emoji: '💩',
    title: '掃大便大作戰',
    desc: '30 秒狂鏟狗狗沿路留下的大便，地上堆到 10 坨就輸了',
    hint: '👆 點大便鏟掉！剛拉的鏟得快分數更高！',
    resultTitle: '🧹 打掃時間結束！結算結果',
    sceneKey: 'SweepScene',
    durationSec: 30,
    coinDivisor: 4,
    happinessDelta: 6,
    hungerDelta: -3,
    hygieneDelta: 0
  },
  {
    id: 'bubble',
    location: 'home',
    emoji: '🫧',
    title: '泡泡戳戳樂',
    desc: `20 秒戳泡泡、把跳蚤拖走（每天 ${BUBBLE_DAILY_LIMIT} 次）`,
    hint: '🫧 點破泡泡！按住跳蚤用力甩出去！',
    resultTitle: '🫧 泡泡戳完了！結算結果',
    sceneKey: 'BubbleScene',
    durationSec: 20,
    coinDivisor: 3,
    happinessDelta: 5,
    hungerDelta: 0,
    hygieneDelta: 5
  },
  {
    id: 'english',
    location: 'home',
    emoji: '🗣️',
    title: '英文會話練習',
    desc: '10 題生活會話：聽對方說、選出最自然的回答，附發音與小技巧',
    hint: '🔊 點喇叭可以再聽一次，🐢 是慢速',
    resultTitle: '🗣️ 會話練習結束！結算結果',
    sceneKey: 'EnglishScene',
    durationSec: 0,
    coinDivisor: 3,
    happinessDelta: 6,
    hungerDelta: -2,
    hygieneDelta: 0
  },
  {
    id: 'frisbee',
    location: 'park',
    emoji: '🥏',
    title: '飛盤接力',
    desc: '往右上滑動丟飛盤，看風向瞄準目標圈，共 10 次',
    hint: '👉 往右上方滑動丟飛盤！拉越長飛越遠',
    resultTitle: '🥏 飛盤時間結束！結算結果',
    sceneKey: 'FrisbeeScene',
    durationSec: 0,
    coinDivisor: 5,
    happinessDelta: 12,
    hungerDelta: -6,
    hygieneDelta: -3
  },
  {
    id: 'fishing',
    location: 'park',
    emoji: '🎣',
    title: '池塘釣魚',
    desc: '45 秒，浮標往下沉的瞬間點擊！夜晚有稀有獵物',
    hint: '🎣 浮標往下沉時馬上點畫面！太早會嚇跑魚',
    resultTitle: '🎣 收竿！結算結果',
    sceneKey: 'FishingScene',
    durationSec: 45,
    coinDivisor: 3,
    happinessDelta: 8,
    hungerDelta: -3,
    hygieneDelta: 0
  },
  {
    id: 'agility',
    location: 'park',
    emoji: '🏆',
    title: '狗狗障礙賽',
    desc: '隧道、蹺蹺板、跳圈、跨欄、繞桿共 5 關，越快完成分數越高',
    hint: '⏱ 照著每關提示操作，越快通過越高分！',
    resultTitle: '🏆 抵達終點！結算結果',
    sceneKey: 'AgilityScene',
    durationSec: 0,
    coinDivisor: 5,
    happinessDelta: 12,
    hungerDelta: -8,
    hygieneDelta: -5
  }
];

export function getMiniGameConfig(id: MiniGameId): MiniGameConfig {
  return MINI_GAME_CONFIGS.find((g) => g.id === id) ?? MINI_GAME_CONFIGS[0];
}

export function isMiniGameId(value: unknown): value is MiniGameId {
  return typeof value === 'string' && MINI_GAME_CONFIGS.some((g) => g.id === value);
}

/** 結算視窗下方的數值變化文字，例如「心情 +10　・　飽食 -5」 */
export function formatMiniGameStatDeltas(config: MiniGameConfig): string {
  const fmt = (label: string, v: number): string => `${label} ${v >= 0 ? '+' : ''}${v}`;
  const parts = [fmt('心情', config.happinessDelta)];
  if (config.hygieneDelta !== 0) parts.push(fmt('清潔', config.hygieneDelta));
  if (config.hungerDelta !== 0) parts.push(fmt('飽食', config.hungerDelta));
  return parts.join('　・　');
}
