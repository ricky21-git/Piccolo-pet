/** 「賺金幣」選單中的小遊戲 ID */
export type MiniGameId = 'catch' | 'shell' | 'memory' | 'trick' | 'sweep' | 'bubble';

export interface MiniGameConfig {
  id: MiniGameId;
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
    emoji: '🧩',
    title: '圖鑑翻牌',
    desc: '60 秒翻牌配對，牌面是你在公園遇過的夥伴',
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
