import type { MiniGameId } from '../data/miniGames';
import type { OutfitId } from '../data/outfits';
import type { RoomThemeId } from '../data/rooms';

/** 寵物地板上的大便座標資訊（以房間地板比例 0~1 記錄，方便跨解析度還原） */
export interface PoopPosition {
  id: string;
  /** 水平比例 (0.15 ~ 0.85) */
  rx: number;
  /** 垂直比例 (0.72 ~ 0.90) */
  ry: number;
  /** 大便生成時間戳記 (ms)，供掃地機器人判斷是否超過 10 分鐘 */
  createdAt: number;
}

/** 玩家購買的消耗品背包 */
export interface PetInventory {
  /** 🍪 蜂蜜起司餅乾 */
  dogBiscuit: number;
  /** 🦴 潔牙骨 */
  dentalBone: number;
  /** 🍦 狗狗奶泡杯 */
  puppuccino: number;
  /** 🍗 炭烤雞肉乾 */
  chickenJerky: number;
  /** 🍣 鮭魚鮮食壽司 */
  salmonSushi: number;
  /** 🥩 頂級戰斧牛排 */
  steak: number;
  /** 🍲 南瓜嫩雞燉湯 */
  pumpkinSoup: number;
  /** 🎂 豪華寵物蛋糕 */
  cake: number;
  /** 🍱 皇家和牛御膳 */
  wagyuFeast: number;
  /** 🫧 香氛泡泡浴球 */
  bathBomb: number;
  /** ⚡ 活力能量飲 */
  energyDrink: number;
  /** 🧖 頂級美容 SPA 券 */
  groomingSpa: number;
  /** 📘 才藝特訓手冊 */
  trainingManual: number;
  /** 💊 特效營養劑 */
  medicine: number;
  /** 🎁 幸運扭蛋禮盒 */
  luckyBox: number;
}

/** 永久解鎖的傳奇玩具狀態 */
export interface UnlockedItems {
  /** 🧸 啾啾骨頭玩具（摸頭額外 +2 心情 + 啾啾聲） */
  squeakyToy: boolean;
  /** 🥣 智慧定時餵食器（飽食度下降速度減半） */
  autoFeeder: boolean;
  /** 🧹 自動掃地機器人（大便超過 10 分鐘自動清理，每 3 次需充電） */
  robotVacuum: boolean;
  /** 🔔 招財幸運鈴鐺（小遊戲與散步金幣額外 +20%） */
  luckyCollar: boolean;
  /** 🎾 傳說彈力黃金球（金色網球尾跡 + 心情補滿 + 機率撿金幣） */
  goldenBall: boolean;
}

/** 小窩款式類型 */
export type BedType = 'cardboard' | 'cushion' | 'woodhouse' | 'castle';

/** 才藝項目 ID */
export type SkillId =
  | 'sit'
  | 'spin'
  | 'playDead'
  | 'shake'
  | 'rollOver'
  | 'beg'
  | 'bow'
  | 'backflip';

/** 所有才藝 ID（訓練場顯示順序：基礎 4 項在前、進階 4 項在後） */
export const SKILL_IDS: readonly SkillId[] = [
  'shake',
  'sit',
  'spin',
  'playDead',
  'rollOver',
  'beg',
  'bow',
  'backflip'
];

/** 才藝名稱（飄字與訊息用） */
export const SKILL_NAMES: Record<SkillId, string> = {
  sit: '坐下',
  spin: '轉圈圈',
  playDead: '裝死',
  shake: '握手',
  rollOver: '翻滾',
  beg: '拜拜',
  bow: '鞠躬',
  backflip: '後空翻'
};

/** 各項才藝熟練度 (0 ~ 100) */
export type PetSkills = Record<SkillId, number>;

/** 今日小目標進度與領獎狀態（每日依 YYYY-MM-DD 重置） */
export interface DailyTasksState {
  date: string;
  /** 餵食次數（目標 1 次） */
  feedCount: number;
  /** 摸頭次數（目標 3 次） */
  petCount: number;
  /** 外出散步次數（目標 1 次） */
  walkCount: number;
  /** 學英文次數（打開今日英文小卡或回答英文會話題目，目標 1 次） */
  englishCount: number;
  claimedFeed: boolean;
  claimedPet: boolean;
  claimedWalk: boolean;
  claimedEnglish: boolean;
  /** 四項全完成額外領取全勤獎勵 */
  claimedAllBonus: boolean;
}

export type DailyTaskKey = 'feed' | 'pet' | 'walk' | 'english' | 'all';

/** 商店分類頁籤 */
export type ShopCategory = 'food' | 'care' | 'legendary' | 'bed' | 'room' | 'outfit';

/** 全部商店商品 ID */
export type ShopItemId =
  | 'dogBiscuit'
  | 'dentalBone'
  | 'puppuccino'
  | 'chickenJerky'
  | 'salmonSushi'
  | 'steak'
  | 'pumpkinSoup'
  | 'cake'
  | 'wagyuFeast'
  | 'bathBomb'
  | 'energyDrink'
  | 'groomingSpa'
  | 'trainingManual'
  | 'medicine'
  | 'luckyBox'
  | 'squeakyToy'
  | 'autoFeeder'
  | 'robotVacuum'
  | 'luckyCollar'
  | 'goldenBall';

/** 消耗品 ID（可存入背包使用） */
export type ConsumableItemId =
  | 'dogBiscuit'
  | 'dentalBone'
  | 'puppuccino'
  | 'chickenJerky'
  | 'salmonSushi'
  | 'steak'
  | 'pumpkinSoup'
  | 'cake'
  | 'wagyuFeast'
  | 'bathBomb'
  | 'energyDrink'
  | 'groomingSpa'
  | 'trainingManual'
  | 'medicine'
  | 'luckyBox';

/** 傳說彈力黃金球解鎖條件檢核狀態 */
export interface GoldenBallRequirementStatus {
  unlocked: boolean;
  canBuy: boolean;
  coins: number;
  requiredCoins: number;
  hasCoins: boolean;
  days: number;
  requiredDays: number;
  hasDays: boolean;
  happiness: number;
  health: number;
  requiredStat: number;
  hasMoodHealth: boolean;
}

/** 寵物核心數值與存檔結構 */
export interface PetState {
  /** 飽食度 (0 ~ 100) */
  hunger: number;
  /** 心情值 (0 ~ 100) */
  happiness: number;
  /** 清潔度 (0 ~ 100) */
  hygiene: number;
  /** 健康值 (0 ~ 100) */
  health: number;
  /** 是否正在睡覺 */
  isSleeping: boolean;
  /** 畫面上的大便數量 (0 ~ 3) */
  poopCount: number;
  /** 大便的地板位置清單 */
  poops: PoopPosition[];
  /** 寵物首次建立時間戳記 (ms)，用於計算陪伴天數 */
  createdAt: number;
  /** 最後存檔時間戳記 (ms) */
  lastSaved: number;
  /** 音效是否靜音（同步存入 IndexedDB） */
  isMuted: boolean;
  /** 持有金幣數量（預設 50） */
  coins: number;
  /** 消耗品背包 */
  inventory: PetInventory;
  /** 永久解鎖傳奇玩具 */
  unlockedItems: UnlockedItems;
  /** 香氛泡泡浴球生效到期時間戳記 (ms)：期間清潔度下降減半 */
  cleanBuffUntil: number;
  /** 自動掃地機器人剩餘可清理次數 (0 ~ 3) */
  robotCharges: number;
  /** 上次外出散步時間戳記 (ms) */
  lastWalkAt: number;
  /** 上次睡醒或喝能量飲的時間戳記 (ms)，避免深夜剛醒又一直顯示想睡 */
  wokeUpAt: number;
  /** 目前裝備的小窩款式 */
  currentBed: BedType;
  /** 已購買解鎖的小窩款式清單 */
  unlockedBeds: BedType[];
  /** 目前所在的房間主題 */
  currentRoom: RoomThemeId;
  /** 已解鎖的房間主題清單（必含 'living'） */
  unlockedRooms: RoomThemeId[];
  /** 各項才藝熟練度 (0 ~ 100) */
  skills: PetSkills;
  /** 是否因離線超過 6 小時進入孤單焦慮狀態 */
  isLonely: boolean;
  /** 是否已獲得深夜「熬夜陪伴獎章」 */
  hasNightBadge: boolean;
  /** 今日搖晃甩金幣的日期字串 (YYYY-MM-DD) */
  shakeRewardDate: string;
  /** 今日已透過搖晃獲得金幣的次數 (每日最多 3 次) */
  shakeRewardCount: number;
  /** 是否啟用酷炫墨鏡造型（解鎖任一傳奇玩具或陪伴滿 3 天開放） */
  sunglassesMode: boolean;
  /** 今日小目標進度（每日自動重置） */
  dailyTasks: DailyTasksState;
  /** 累積未滿 10 分鐘的衰減餘數 (ms) */
  decayRemainderMs: number;
  /** 累積未滿 2 小時的大便生成餘數 (ms) */
  poopRemainderMs: number;
  /** 戶外散步已遇過並互動成功的遭遇角色 ID 圖鑑 */
  seenEncounters: string[];
  /** 與各隻狗狗一起跑步的次數（好友度） */
  runBuddyCounts: Record<string, number>;
  /** 跑步最佳距離紀錄（公尺） */
  bestRunDistance: number;
  /** 目前穿著的服裝（'none' = 原本造型） */
  currentOutfit: OutfitId;
  /** 已解鎖的服裝（必含 'none'） */
  unlockedOutfits: OutfitId[];
  /** 各小遊戲最佳分數 */
  miniGameBest: Partial<Record<MiniGameId, number>>;
  /** 泡泡戳戳樂遊玩次數所屬日期 (YYYY-MM-DD) */
  bubblePlaysDate: string;
  /** 今日已玩泡泡戳戳樂次數 */
  bubblePlaysToday: number;
  /** 房間互動熱點領獎所屬日期 (YYYY-MM-DD) */
  hotspotRewardDate: string;
  /** 今日已領過獎勵的房間熱點 ID */
  hotspotClaimed: string[];
  /** 已打開聖誕禮物的日期 (YYYY-MM-DD)，平安夜與聖誕節各一份 */
  christmasGiftDates: string[];
  /** 丟玩具追逐計數所屬日期 (YYYY-MM-DD) */
  fetchDate: string;
  /** 今日狗狗已叼回玩具的次數（前幾次有金幣獎勵） */
  fetchCountToday: number;
  /** 終身累計統計（獎章牆進度） */
  stats: LifetimeStats;
  /** 已領取獎勵的獎章 ID */
  claimedBadges: string[];
  /** 狗狗叼禮物計數所屬日期 (YYYY-MM-DD) */
  dogGiftDate: string;
  /** 今日狗狗已叼來禮物的次數 */
  dogGiftCountToday: number;
  /** 上次狗狗叼來禮物的時間戳記 (ms) */
  lastDogGiftAt: number;
  /** 收過的狗狗小禮物種類 ID */
  foundDogGifts: string[];
  /** 每種狗狗小禮物收過的次數 */
  dogGiftCounts: Record<string, number>;
  /** 看窗外天氣（雪、雨、櫻花）每日獎勵領取日期 (YYYY-MM-DD) */
  weatherWatchDate: string;
  /** 已領新年紅包的年份（0 = 還沒領過） */
  redEnvelopeYear: number;
  /** 已領跨年煙火獎勵的年份（0 = 還沒領過） */
  fireworksWatchYear: number;
  /** 📜 今日英文小卡：當天抽到的句子與是否已打開 */
  dailyPhrase: DailyPhraseState;
  /** 📒 片語收藏本：打開過的每日一句題目 ID（依收集順序） */
  phraseBook: string[];
  /** 🗣️ 英文會話各主題作答統計（key = 題庫分類 ID） */
  englishProgress: Record<string, EnglishTopicProgress>;
  /** 🔥 連續學英文天數 */
  englishStreak: EnglishStreak;
  /** 🗣️ 英文會話錯題本：答錯的題目 ID（間隔複習畢業後移除），出題時優先複習 */
  englishReview: string[];
  /** 📅 間隔複習排程（key = 題目 ID）：答錯後 1、3、7、14 天再出現，全部答對才畢業 */
  englishSrs: Record<string, EnglishSrsEntry>;
  /** 📔 狗狗日記：自動記錄的回憶（舊 → 新，最多保留 DIARY_MAX_ENTRIES 則） */
  diary: DiaryEntry[];
}

/** 英文會話單一主題的作答統計 */
export interface EnglishTopicProgress {
  answered: number;
  correct: number;
}

/** 間隔複習：目前在第幾階段、下次該複習的日期 */
export interface EnglishSrsEntry {
  /** 0 = 剛答錯；每次到期答對 +1，超過最後一階就畢業 */
  stage: number;
  /** 下次複習日期 (YYYY-MM-DD) */
  due: string;
}

/** 連續學英文天數（打開今日英文或玩英文會話都算） */
export interface EnglishStreak {
  count: number;
  best: number;
  /** 最後學習日期 (YYYY-MM-DD) */
  lastDate: string;
}

/** 今日英文小卡狀態（跨日自動重抽） */
export interface DailyPhraseState {
  /** 抽籤日期 (YYYY-MM-DD) */
  date: string;
  /** 抽到的題目 ID */
  id: string;
  /** 今天是否已經打開（領過獎勵） */
  claimed: boolean;
}

/** 狗狗日記的一則回憶 */
export interface DiaryEntry {
  /** 發生時間戳記 (ms) */
  at: number;
  /** 日期 (YYYY-MM-DD)，日記依日期分組 */
  date: string;
  icon: string;
  text: string;
  /** 只該記一次的事件（例如「第一次看到雪」）用來避免重複記錄 */
  key?: string;
}

/** 📸 相簿裡的一張照片（另存在獨立的 IndexedDB 儲存區，不放進存檔碼） */
export interface AlbumPhoto {
  id: string;
  at: number;
  /** 縮小後的 JPEG data URL */
  dataUrl: string;
  /** 拍照當下狗狗的狀態描述，例如「客廳・櫻花」 */
  caption: string;
}

/** 終身累計統計：獎章牆用，只增不減 */
export interface LifetimeStats {
  feeds: number;
  pets: number;
  baths: number;
  poopsScooped: number;
  fetches: number;
  walks: number;
  miniGamesPlayed: number;
  /** 收下狗狗叼來的小禮物次數 */
  giftsReceived: number;
  /** 回應狗狗禮物（摸摸牠／回送餅乾）的次數 */
  giftReplies: number;
  /** 英文會話練習累計答對題數 */
  englishCorrect: number;
  /** 曾經發現過的房間熱點 ID（不分日期） */
  hotspotsFound: string[];
  /** 曾經同時持有的最多金幣 */
  maxCoins: number;
  /** 目前連續打開遊戲的天數 */
  loginStreak: number;
  /** 最長連續打開遊戲天數 */
  bestLoginStreak: number;
  /** 最後一次打開遊戲的日期 (YYYY-MM-DD) */
  lastLoginDate: string;
}

/** 獎章牆單一獎章的狀態 */
export interface BadgeStatus {
  id: string;
  progress: number;
  target: number;
  achieved: boolean;
  claimed: boolean;
}

/** 房間丟玩具追逐使用的玩具：一般網球 / 啾啾骨頭 / 傳說彈力黃金球 */
export type FetchToyId = 'tennis' | 'squeaky' | 'golden';

/** 別名：方便與 PetData 命名對齊 */
export type PetData = PetState;

/** 寵物狀態機分類 */
export type PetMoodState = 'sleeping' | 'sick' | 'sad' | 'normal';

/** 頭頂動態情緒氣泡類型（依優先級排列） */
export type ThoughtType = 'sick' | 'lonely' | 'dirty' | 'hungry' | 'sleepy' | 'walk' | 'happy' | 'none';

/** 戶外散步戰利品與數值結算 */
export interface OutdoorSummary {
  coins: number;
  dentalBones: number;
  happinessDelta: number;
  healthDelta: number;
  hygieneDelta: number;
  /** 散步事件額外飽食度增減（結算時會與基礎散步消耗 -5 合併） */
  hungerDelta?: number;
  /** 散步事件獲得的才藝熟練度加分（如優雅轉圈圈） */
  skillDelta?: number;
  eventsCount: number;
}

/** 玩家互動指令類型（含豪華蛋糕滿屏愛心特效） */
export type PetActionType = 'feed' | 'clean' | 'play' | 'heal' | 'sleep' | 'pet' | 'cake';

/** 離線結算摘要（用於歡迎回來提示） */
export interface OfflineSummary {
  elapsedMinutes: number;
  newPoops: number;
  robotCleaned?: number;
}

/** 跑步單局結算 */
export interface RunSummary {
  buddyId: string;
  /** 跑出的距離（公尺） */
  distance: number;
  bones: number;
  /** 成功跳過的障礙數 */
  clears: number;
  heartsLeft: number;
  /** 是否跑滿全程（愛心未用完） */
  completed: boolean;
  coins: number;
  happinessDelta: number;
  healthDelta: number;
  hygieneDelta: number;
  hungerDelta: number;
}

/** 跑步結算寫入存檔後的附加資訊 */
export interface RunResult extends RunSummary {
  isNewRecord: boolean;
  bestDistance: number;
  /** 寫入後與該夥伴一起跑步的累計次數 */
  buddyRunCount: number;
}

/** 小遊戲結算結果 */
export interface MiniGameSummary {
  gameId: MiniGameId;
  score: number;
  earnedCoins: number;
  totalCoins: number;
  bestScore: number;
  isNewRecord: boolean;
}

/** 動作執行結果 */
export interface ActionResult {
  success: boolean;
  message: string;
  clearedPoops?: number;
  /** 若購買道具立即觸發房間特效，標記對應動作 */
  triggerRoomAction?: PetActionType;
  /** 若因未達傳奇道具解鎖條件失敗，標記震動提示 */
  lockedShake?: boolean;
  /** 是否觸發「和主人一起吃飯」用餐共鳴 (+20%) */
  mealSync?: boolean;
  /** 額外獲得的金幣數量 */
  bonusCoins?: number;
  /** 供畫面飄字回饋顯示的精簡短標籤（例如 '+28 飽食'） */
  floatingTexts?: Array<{ text: string; tone: 'good' | 'coin' | 'warn' }>;
}
