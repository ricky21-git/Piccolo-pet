import type {
  ActionResult,
  BedType,
  ConsumableItemId,
  DailyTaskKey,
  DailyTasksState,
  GoldenBallRequirementStatus,
  MiniGameSummary,
  OfflineSummary,
  OutdoorSummary,
  PetInventory,
  PetMoodState,
  PetSkills,
  PetState,
  PoopPosition,
  RunResult,
  RunSummary,
  ShopItemId,
  SkillId,
  ThoughtType,
  UnlockedItems,
  FetchToyId,
  LifetimeStats,
  BadgeStatus
} from '../types/pet';
import { SKILL_IDS, SKILL_NAMES } from '../types/pet';
import type { DiaryEntry } from '../types/pet';
import { ENCOUNTER_CONFIGS } from '../data/encounters';
import { ENGLISH_PHRASES, getEnglishPhrase, type EnglishPhrase } from '../data/englishPhrases';
import { BADGE_CONFIGS, getBadgeConfig } from '../data/badges';
import {
  DOG_GIFTS,
  DOG_GIFT_COOLDOWN_MS,
  DOG_GIFT_DAILY_LIMIT,
  DOG_GIFT_MIN_HAPPINESS,
  DOG_GIFT_UNFOUND_WEIGHT_MULTIPLIER,
  GIFT_REPLY_PET_HAPPINESS,
  GIFT_REPLY_TREAT_BONUS,
  getDogGift,
  isDogGiftDevForce,
  type DogGiftConfig
} from '../data/dogGifts';
import { WEATHER_WATCH_REWARD, WEATHERS, type WeatherKind } from '../data/weather';
import {
  FIREWORKS_WATCH_REWARD,
  getNewYearKey,
  isFireworksTime,
  isRedEnvelopeDay,
  RED_ENVELOPE_REWARD
} from '../data/newYear';
import { StorageService } from './StorageService';
import { getRoomHotspot } from '../data/roomHotspots';
import { isChristmasGiftDay } from '../data/holidays';
import { getOutfitConfig, isOutfitId, isOutfitOnSale, OUTFIT_CONFIGS, type OutfitId } from '../data/outfits';
import {
  getRoomThemeConfig,
  isRoomThemeId,
  type RoomThemeConfig,
  type RoomThemeId
} from '../data/rooms';
import {
  BUBBLE_DAILY_LIMIT,
  getMiniGameConfig,
  isMiniGameId,
  MEMORY_UNLOCK_SEEN_COUNT,
  type MiniGameId
} from '../data/miniGames';

/** 每 10 分鐘結算一次數值變化 */
const DECAY_INTERVAL_MS = 10 * 60 * 1000;
/** 每 4 小時生成 1 坨大便（降低頻率避免頻繁清理） */
const POOP_INTERVAL_MS = 4 * 60 * 60 * 1000;
/** 畫面上最多同時存在 3 坨大便 */
const MAX_POOP_COUNT = 3;
/** 自動掃地機器人延遲清理門檻（大便出現超過 10 分鐘即清理） */
const ROBOT_CLEAN_DELAY_MS = 10 * 60 * 1000;
/** 自動掃地機器人每次充電費用與可用次數 */
export const ROBOT_RECHARGE_COST = 10;
export const ROBOT_MAX_CHARGES = 3;

/** 🎁 聖誕禮物內容 */
const CHRISTMAS_GIFT_COINS = 50;
/** 丟玩具追逐：每天前幾次叼回有金幣，之後只加心情 */
const FETCH_DAILY_COIN_LIMIT = 5;
/** 各玩具叼回一次的心情與金幣（金幣只在每日前 FETCH_DAILY_COIN_LIMIT 次發放） */
const FETCH_REWARDS: Record<FetchToyId, { happiness: number; coins: number }> = {
  tennis: { happiness: 5, coins: 2 },
  squeaky: { happiness: 7, coins: 3 },
  golden: { happiness: 10, coins: 5 }
};
const CHRISTMAS_GIFT_HAPPINESS = 15;

/** 📔 日記最多保留幾則（超過時丟掉最舊的） */
export const DIARY_MAX_ENTRIES = 300;
/** 陪伴天數里程碑：當天（或錯過後 3 天內）打開遊戲會寫進日記 */
const COMPANION_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365, 500, 730, 1000];
/** 打開今日英文小卡的獎勵 */
export const DAILY_PHRASE_REWARD = { coins: 5, happiness: 3 };
/** 間隔複習：答錯後第 0 階 1 天後複習，之後每次到期答對依序隔 3、7、14 天，最後一階答對就畢業 */
export const ENGLISH_SRS_INTERVALS = [1, 3, 7, 14] as const;
/** 錯題本最多保留幾題 */
const ENGLISH_REVIEW_MAX = 60;
/** 今日 4 項任務全完成的全勤獎勵 */
export const DAILY_ALL_BONUS = 40;

/** 全部才藝熟練度歸零（新存檔 / 舊存檔補齊新才藝欄位用） */
function createEmptySkills(): PetSkills {
  return Object.fromEntries(SKILL_IDS.map((id) => [id, 0])) as PetSkills;
}

/** 商店商品價格表 */
export const SHOP_PRICES: Record<ShopItemId, number> = {
  dogBiscuit: 10,
  dentalBone: 15,
  puppuccino: 22,
  chickenJerky: 28,
  salmonSushi: 38,
  steak: 45,
  pumpkinSoup: 55,
  cake: 80,
  wagyuFeast: 120,
  bathBomb: 25,
  energyDrink: 35,
  groomingSpa: 50,
  trainingManual: 45,
  medicine: 60,
  luckyBox: 30,
  squeakyToy: 100,
  autoFeeder: 180,
  robotVacuum: 250,
  luckyCollar: 320,
  goldenBall: 500
};

/** 小窩款式價格表 */
export const BED_PRICES: Record<BedType, number> = {
  cardboard: 0,
  cushion: 120,
  woodhouse: 280,
  castle: 600
};

const VALID_BEDS: BedType[] = ['cardboard', 'cushion', 'woodhouse', 'castle'];

type StateListener = (state: PetState, mood: PetMoodState) => void;

/**
 * 寵物核心數值、離線時間演算法、經濟與三分類商店管理器
 */
export class PetManager {
  private state: PetState;
  private storage: StorageService;
  private listeners: Set<StateListener> = new Set();
  private tickTimerId: number | null = null;

  constructor(storage = new StorageService()) {
    this.storage = storage;
    this.state = this.createDefaultState();
  }

  /** 取得今日日期字串 (YYYY-MM-DD) */
  private getTodayKey(now = new Date()): string {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  /** 建立今日小目標初始狀態 */
  private createDefaultDailyTasks(dateKey = this.getTodayKey()): DailyTasksState {
    return {
      date: dateKey,
      feedCount: 0,
      petCount: 0,
      walkCount: 0,
      englishCount: 0,
      claimedFeed: false,
      claimedPet: false,
      claimedWalk: false,
      claimedEnglish: false,
      claimedAllBonus: false
    };
  }

  private createDefaultStats(): LifetimeStats {
    return {
      feeds: 0,
      pets: 0,
      baths: 0,
      poopsScooped: 0,
      fetches: 0,
      walks: 0,
      miniGamesPlayed: 0,
      giftsReceived: 0,
      englishCorrect: 0,
      giftReplies: 0,
      hotspotsFound: [],
      maxCoins: 0,
      loginStreak: 0,
      bestLoginStreak: 0,
      lastLoginDate: ''
    };
  }

  /** 舊存檔沒有累計統計時補上預設值，並過濾不合法的欄位 */
  private sanitizeStats(raw: unknown): LifetimeStats {
    const base = this.createDefaultStats();
    if (!raw || typeof raw !== 'object') return base;
    const r = raw as Partial<Record<keyof LifetimeStats, unknown>>;
    const num = (v: unknown): number => (typeof v === 'number' && v > 0 ? Math.floor(v) : 0);
    return {
      feeds: num(r.feeds),
      pets: num(r.pets),
      baths: num(r.baths),
      poopsScooped: num(r.poopsScooped),
      fetches: num(r.fetches),
      walks: num(r.walks),
      miniGamesPlayed: num(r.miniGamesPlayed),
      giftsReceived: num(r.giftsReceived),
      englishCorrect: num(r.englishCorrect),
      giftReplies: num(r.giftReplies),
      hotspotsFound: Array.isArray(r.hotspotsFound)
        ? r.hotspotsFound.filter((id): id is string => typeof id === 'string')
        : [],
      maxCoins: num(r.maxCoins),
      loginStreak: num(r.loginStreak),
      bestLoginStreak: num(r.bestLoginStreak),
      lastLoginDate: typeof r.lastLoginDate === 'string' ? r.lastLoginDate : ''
    };
  }

  /** 每天第一次打開（或跨日後第一次互動）時更新連續天數 */
  private touchLoginStreak(): void {
    const stats = this.state.stats;
    const today = this.getTodayKey();
    if (stats.lastLoginDate === today) return;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    stats.loginStreak = stats.lastLoginDate === this.getTodayKey(yesterday) ? stats.loginStreak + 1 : 1;
    stats.bestLoginStreak = Math.max(stats.bestLoginStreak, stats.loginStreak);
    stats.lastLoginDate = today;

    const days = this.getCompanionDays();
    const milestone = [...COMPANION_MILESTONES].reverse().find((m) => m <= days);
    if (milestone && days - milestone <= 3) {
      this.addDiary('🎂', `我們已經一起度過 ${milestone} 天了！`, `companion-${milestone}`);
    }
    if ([7, 30, 100].includes(stats.loginStreak)) {
      this.addDiary('🔥', `連續 ${stats.loginStreak} 天都有來看狗狗！`, `streak-${stats.loginStreak}-${today}`);
    }
  }

  // ==================== 📔 狗狗日記 ====================

  /** 寫一則日記；帶 key 的事件只會記一次。呼叫端自己負責 save()/notify() */
  private addDiary(icon: string, text: string, key?: string): void {
    if (!Array.isArray(this.state.diary)) this.state.diary = [];
    if (key && this.state.diary.some((e) => e.key === key)) return;
    const entry: DiaryEntry = { at: Date.now(), date: this.getTodayKey(), icon, text };
    if (key) entry.key = key;
    this.state.diary.push(entry);
    if (this.state.diary.length > DIARY_MAX_ENTRIES) {
      this.state.diary.splice(0, this.state.diary.length - DIARY_MAX_ENTRIES);
    }
  }

  private sanitizeDiary(raw: unknown): DiaryEntry[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (e): e is DiaryEntry =>
          !!e &&
          typeof e === 'object' &&
          typeof (e as DiaryEntry).at === 'number' &&
          typeof (e as DiaryEntry).date === 'string' &&
          typeof (e as DiaryEntry).icon === 'string' &&
          typeof (e as DiaryEntry).text === 'string'
      )
      .map((e) => ({ at: e.at, date: e.date, icon: e.icon, text: e.text, ...(typeof e.key === 'string' ? { key: e.key } : {}) }))
      .slice(-DIARY_MAX_ENTRIES);
  }

  /** 日記內容（舊 → 新） */
  getDiary(): DiaryEntry[] {
    return (this.state.diary ?? []).map((e) => ({ ...e }));
  }

  // ==================== 🗣️ 英文會話練習 ====================

  /** 錯題本（舊 → 新） */
  getEnglishReview(): string[] {
    return [...(this.state.englishReview ?? [])];
  }

  /** 今天到期、該複習的錯題（間隔複習） */
  getEnglishDueReview(): string[] {
    const today = this.getTodayKey();
    const srs = this.state.englishSrs ?? {};
    return (this.state.englishReview ?? []).filter((id) => (srs[id]?.due ?? today) <= today);
  }

  /** N 天後的日期字串 (YYYY-MM-DD) */
  private dateKeyAfter(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return this.getTodayKey(d);
  }

  /**
   * 記錄單題作答（間隔複習）：
   * - 答錯：放進錯題本（最多 60 題），明天再複習，重新從第 0 階開始
   * - 到期的錯題答對：往下一階（1 → 3 → 7 → 14 天），最後一階也答對就畢業、移出錯題本
   * - 還沒到期就答對：維持原排程（避免一天內刷題就畢業）
   */
  recordEnglishAnswer(phraseId: string, correct: boolean): void {
    if (!Array.isArray(this.state.englishReview)) this.state.englishReview = [];
    if (!this.state.englishSrs) this.state.englishSrs = {};
    const phrase = getEnglishPhrase(phraseId);
    if (phrase) {
      if (!this.state.englishProgress) this.state.englishProgress = {};
      const prog = this.state.englishProgress[phrase.cat] ?? { answered: 0, correct: 0 };
      prog.answered += 1;
      if (correct) prog.correct += 1;
      this.state.englishProgress[phrase.cat] = prog;
    }
    this.touchEnglishDay();
    const srs = this.state.englishSrs;
    let list = this.state.englishReview;
    const today = this.getTodayKey();
    if (correct) {
      this.state.stats.englishCorrect += 1;
      const entry = list.includes(phraseId) ? (srs[phraseId] ?? { stage: 0, due: today }) : null;
      if (entry && entry.due <= today) {
        const stage = entry.stage + 1;
        if (stage >= ENGLISH_SRS_INTERVALS.length) {
          list = list.filter((id) => id !== phraseId);
          delete srs[phraseId];
        } else {
          srs[phraseId] = { stage, due: this.dateKeyAfter(ENGLISH_SRS_INTERVALS[stage]) };
        }
      }
    } else {
      list = [...list.filter((id) => id !== phraseId), phraseId];
      srs[phraseId] = { stage: 0, due: this.dateKeyAfter(ENGLISH_SRS_INTERVALS[0]) };
      if (list.length > ENGLISH_REVIEW_MAX) {
        list.splice(0, list.length - ENGLISH_REVIEW_MAX).forEach((id) => delete srs[id]);
      }
    }
    this.state.englishReview = list;
    void this.save();
    this.notify();
  }

  /** 記錄不在題庫裡的練習（連續對話）：只算學習天數、答對數與「連續對話」統計 */
  recordEnglishPractice(progressKey: string, correct: boolean): void {
    if (!this.state.englishProgress) this.state.englishProgress = {};
    const prog = this.state.englishProgress[progressKey] ?? { answered: 0, correct: 0 };
    prog.answered += 1;
    if (correct) prog.correct += 1;
    this.state.englishProgress[progressKey] = prog;
    this.touchEnglishDay();
    if (correct) this.state.stats.englishCorrect += 1;
    void this.save();
    this.notify();
  }

  /** 今天有學英文：累計今日任務並更新連續學習天數 */
  private touchEnglishDay(): void {
    this.ensureDailyTasksCurrent();
    this.state.dailyTasks.englishCount += 1;
    const today = this.getTodayKey();
    const streak = this.state.englishStreak ?? { count: 0, best: 0, lastDate: '' };
    if (streak.lastDate !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      streak.count = streak.lastDate === this.getTodayKey(yesterday) ? streak.count + 1 : 1;
      streak.best = Math.max(streak.best, streak.count);
      streak.lastDate = today;
      if ([7, 30, 100, 365].includes(streak.count)) {
        this.addDiary('🔥', `連續學英文 ${streak.count} 天了！`, `english-streak-${streak.count}-${today}`);
      }
    }
    this.state.englishStreak = streak;
  }

  /** 連續學英文天數（昨天之前就斷掉的話顯示 0） */
  getEnglishStreak(): { count: number; best: number; studiedToday: boolean } {
    const s = this.state.englishStreak ?? { count: 0, best: 0, lastDate: '' };
    const today = this.getTodayKey();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const alive = s.lastDate === today || s.lastDate === this.getTodayKey(yesterday);
    return { count: alive ? s.count : 0, best: s.best, studiedToday: s.lastDate === today };
  }

  /** 各主題作答統計 */
  getEnglishProgress(): Record<string, { answered: number; correct: number }> {
    return Object.fromEntries(Object.entries(this.state.englishProgress ?? {}).map(([k, v]) => [k, { ...v }]));
  }

  /** 間隔複習排程：只保留合法的題目 ID 與日期格式 */
  private sanitizeEnglishSrs(raw: unknown): Record<string, { stage: number; due: string }> {
    if (!raw || typeof raw !== 'object') return {};
    const out: Record<string, { stage: number; due: string }> = {};
    for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
      if (!getEnglishPhrase(id) || !v || typeof v !== 'object') continue;
      const due = (v as { due?: unknown }).due;
      if (typeof due !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(due)) continue;
      const stage = Math.max(0, Math.min(ENGLISH_SRS_INTERVALS.length - 1, Math.floor(Number((v as { stage?: unknown }).stage) || 0)));
      out[id] = { stage, due };
    }
    return out;
  }

  private sanitizeEnglishProgress(raw: unknown): Record<string, { answered: number; correct: number }> {
    if (!raw || typeof raw !== 'object') return {};
    const out: Record<string, { answered: number; correct: number }> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const answered = Math.max(0, Math.floor(Number((v as { answered?: unknown }).answered) || 0));
      const correct = Math.min(answered, Math.max(0, Math.floor(Number((v as { correct?: unknown }).correct) || 0)));
      out[k] = { answered, correct };
    }
    return out;
  }

  // ==================== 📜 今日英文小卡 ====================

  /** 今天的句子：跨日時從還沒收藏的句子裡抽一句（都收藏過就全部重抽），同一天固定不變 */
  getTodayPhrase(): EnglishPhrase {
    const today = this.getTodayKey();
    const current = this.state.dailyPhrase;
    const existing = current?.date === today ? getEnglishPhrase(current.id) : undefined;
    if (existing) return existing;
    const book = new Set(this.state.phraseBook ?? []);
    const unseen = ENGLISH_PHRASES.filter((p) => !book.has(p.id));
    const pool = unseen.length > 0 ? unseen : ENGLISH_PHRASES;
    const phrase = pool[Math.floor(Math.random() * pool.length)];
    this.state.dailyPhrase = { date: today, id: phrase.id, claimed: false };
    void this.save();
    return phrase;
  }

  /** 今天的小卡還沒打開 */
  canClaimDailyPhrase(): boolean {
    this.getTodayPhrase();
    return !this.state.dailyPhrase.claimed;
  }

  /** 打開今日英文小卡：收進片語收藏本、領小獎勵、寫日記 */
  claimDailyPhrase(): ActionResult & { phrase?: EnglishPhrase } {
    const phrase = this.getTodayPhrase();
    if (this.state.dailyPhrase.claimed) return { success: false, message: '', phrase };
    this.state.dailyPhrase.claimed = true;
    this.touchEnglishDay();
    if (!Array.isArray(this.state.phraseBook)) this.state.phraseBook = [];
    const isNew = !this.state.phraseBook.includes(phrase.id);
    if (isNew) this.state.phraseBook.push(phrase.id);
    const { coins, happiness } = DAILY_PHRASE_REWARD;
    this.state.coins += coins;
    this.state.happiness = this.clamp(this.state.happiness + happiness);
    this.addDiary('📜', `今日英文：「${phrase.en}」（${phrase.zh}）`, `daily-phrase-${this.getTodayKey()}`);
    void this.save();
    this.notify();
    return {
      success: true,
      phrase,
      floatingTexts: [
        { text: `+${coins} 🪙`, tone: 'coin' },
        { text: `+${happiness} 心情`, tone: 'good' }
      ],
      message: `📜 今日英文已收進片語收藏本（${this.state.phraseBook.length} / ${ENGLISH_PHRASES.length}）`
    };
  }

  /** 片語收藏本（依收集順序） */
  getPhraseBook(): string[] {
    return [...(this.state.phraseBook ?? [])];
  }

  /** 一局結束後寫進日記（同一天只記第一局，避免洗版） */
  recordEnglishSession(topic: string, correct: number, total: number): void {
    this.addDiary('🗣️', `和狗狗一起練英文會話（${topic}），答對 ${correct} / ${total} 題`, `english-${this.getTodayKey()}`);
    void this.save();
  }

  /** 📸 拍照後在日記記一筆（每天只記第一張，避免連拍洗版） */
  recordPhotoTaken(caption: string): void {
    this.addDiary('📸', `幫狗狗拍了一張照片（${caption}）`, `photo-${this.getTodayKey()}`);
    void this.save();
    this.notify();
  }

  /** 確保今日任務若已跨日則自動重置 */
  private ensureDailyTasksCurrent(): void {
    this.touchLoginStreak();
    const today = this.getTodayKey();
    if (!this.state.dailyTasks || this.state.dailyTasks.date !== today) {
      this.state.dailyTasks = this.createDefaultDailyTasks(today);
    }
  }

  /** 建立初始健康寵物狀態 */
  private createDefaultState(): PetState {
    const now = Date.now();
    return {
      hunger: 85,
      happiness: 85,
      hygiene: 90,
      health: 100,
      isSleeping: false,
      poopCount: 0,
      poops: [],
      createdAt: now,
      lastSaved: now,
      isMuted: false,
      coins: 50,
      inventory: {
        dogBiscuit: 0,
        dentalBone: 0,
        puppuccino: 0,
        chickenJerky: 0,
        salmonSushi: 0,
        steak: 0,
        pumpkinSoup: 0,
        cake: 0,
        wagyuFeast: 0,
        bathBomb: 0,
        energyDrink: 0,
        groomingSpa: 0,
        trainingManual: 0,
        medicine: 0,
        luckyBox: 0
      },
      unlockedItems: {
        squeakyToy: false,
        autoFeeder: false,
        robotVacuum: false,
        luckyCollar: false,
        goldenBall: false
      },
      cleanBuffUntil: 0,
      robotCharges: 0,
      lastWalkAt: 0,
      wokeUpAt: 0,
      currentBed: 'cardboard',
      unlockedBeds: ['cardboard'],
      currentRoom: 'living',
      unlockedRooms: ['living'],
      skills: createEmptySkills(),
      isLonely: false,
      hasNightBadge: false,
      shakeRewardDate: '',
      shakeRewardCount: 0,
      sunglassesMode: false,
      dailyTasks: this.createDefaultDailyTasks(),
      decayRemainderMs: 0,
      poopRemainderMs: 0,
      seenEncounters: [],
      runBuddyCounts: {},
      bestRunDistance: 0,
      currentOutfit: 'none',
      unlockedOutfits: ['none'],
      miniGameBest: {},
      bubblePlaysDate: '',
      bubblePlaysToday: 0,
      hotspotRewardDate: '',
      hotspotClaimed: [],
      christmasGiftDates: [],
      fetchDate: '',
      fetchCountToday: 0,
      stats: this.createDefaultStats(),
      claimedBadges: [],
      dogGiftDate: '',
      dogGiftCountToday: 0,
      lastDogGiftAt: 0,
      foundDogGifts: [],
      dogGiftCounts: {},
      weatherWatchDate: '',
      redEnvelopeYear: 0,
      fireworksWatchYear: 0,
      englishReview: [],
      englishSrs: {},
      englishProgress: {},
      englishStreak: { count: 0, best: 0, lastDate: '' },
      dailyPhrase: { date: '', id: '', claimed: false },
      phraseBook: [],
      diary: []
    };
  }

  /** 數值夾在 0 ~ 100 之間 */
  private clamp(val: number): number {
    return Math.max(0, Math.min(100, Math.round(val)));
  }

  /** 離線／自然衰減專用保底（不死掉設計：最低只會降到 15，不會歸零死亡） */
  private clampWithFloor(val: number, floor = 15): number {
    return Math.max(floor, Math.min(100, Math.round(val)));
  }

  /** 隨機產生一個地板大便座標：避開左側小窩（約 0～0.5）與正中央寵物站立點 */
  private createRandomPoop(createdAt = Date.now()): PoopPosition {
    const rx = 0.6 + Math.random() * 0.26;
    const ry = 0.76 + Math.random() * 0.13;

    return {
      id: `poop_${createdAt}_${Math.random().toString(36).slice(2, 6)}`,
      rx,
      ry,
      createdAt
    };
  }

  /** 初始化：從 IndexedDB 載入存檔（含舊版自動遷移）並執行離線時間結算 */
  async init(): Promise<OfflineSummary | null> {
    const saved = await this.storage.load();
    if (saved) {
      const now = Date.now();
      const raw = saved as Partial<PetState> & {
        inventory?: Partial<PetInventory> & { goldenBall?: number };
      };
      const fallbackCreatedAt =
        typeof raw.createdAt === 'number' && raw.createdAt > 0
          ? raw.createdAt
          : raw.lastSaved || now;

      const rawInv = raw.inventory;
      const safeCount = (v: unknown): number => (typeof v === 'number' ? Math.max(0, v) : 0);
      const safeInventory: PetInventory = {
        dogBiscuit: safeCount(rawInv?.dogBiscuit),
        dentalBone: safeCount(rawInv?.dentalBone),
        puppuccino: safeCount(rawInv?.puppuccino),
        chickenJerky: safeCount(rawInv?.chickenJerky),
        salmonSushi: safeCount(rawInv?.salmonSushi),
        steak: safeCount(rawInv?.steak),
        pumpkinSoup: safeCount(rawInv?.pumpkinSoup),
        cake: safeCount(rawInv?.cake),
        wagyuFeast: safeCount(rawInv?.wagyuFeast),
        bathBomb: safeCount(rawInv?.bathBomb),
        energyDrink: safeCount(rawInv?.energyDrink),
        groomingSpa: safeCount(rawInv?.groomingSpa),
        trainingManual: safeCount(rawInv?.trainingManual),
        medicine: safeCount(rawInv?.medicine),
        luckyBox: safeCount(rawInv?.luckyBox)
      };

      const rawUnlocked = raw.unlockedItems;
      const migratedGolden =
        Boolean(rawUnlocked?.goldenBall) ||
        (typeof rawInv?.goldenBall === 'number' && rawInv.goldenBall > 0);
      const safeUnlocked: UnlockedItems = {
        squeakyToy: Boolean(rawUnlocked?.squeakyToy),
        autoFeeder: Boolean(rawUnlocked?.autoFeeder),
        robotVacuum: Boolean(rawUnlocked?.robotVacuum),
        luckyCollar: Boolean(rawUnlocked?.luckyCollar),
        goldenBall: migratedGolden
      };

      const safeCoins =
        typeof raw.coins === 'number' ? Math.max(0, Math.floor(raw.coins)) : 50;

      const safePoops: PoopPosition[] = Array.isArray(raw.poops)
        ? raw.poops.slice(0, MAX_POOP_COUNT).map((p) => ({
            ...p,
            createdAt: typeof p.createdAt === 'number' ? p.createdAt : raw.lastSaved || now
          }))
        : [];

      const rawUnlockedBeds = Array.isArray(raw.unlockedBeds)
        ? raw.unlockedBeds.filter((b): b is BedType => VALID_BEDS.includes(b as BedType))
        : [];
      if (!rawUnlockedBeds.includes('cardboard')) {
        rawUnlockedBeds.unshift('cardboard');
      }
      const safeCurrentBed: BedType =
        typeof raw.currentBed === 'string' &&
        rawUnlockedBeds.includes(raw.currentBed as BedType)
          ? (raw.currentBed as BedType)
          : 'cardboard';

      const rawSkills = raw.skills as Partial<PetSkills> | undefined;
      const safeSkills = createEmptySkills();
      for (const id of SKILL_IDS) {
        const v = rawSkills?.[id];
        if (typeof v === 'number' && Number.isFinite(v)) safeSkills[id] = Math.max(0, Math.min(100, v));
      }

      const rawRooms = Array.isArray(raw.unlockedRooms)
        ? raw.unlockedRooms.filter((r): r is RoomThemeId => isRoomThemeId(r))
        : [];
      const safeUnlockedRooms: RoomThemeId[] = Array.from(new Set<RoomThemeId>(['living', ...rawRooms]));
      const safeCurrentRoom: RoomThemeId =
        isRoomThemeId(raw.currentRoom) && safeUnlockedRooms.includes(raw.currentRoom)
          ? raw.currentRoom
          : 'living';

      this.state = {
        ...this.createDefaultState(),
        ...saved,
        createdAt: fallbackCreatedAt,
        isMuted: Boolean(raw.isMuted),
        coins: safeCoins,
        inventory: safeInventory,
        unlockedItems: safeUnlocked,
        cleanBuffUntil: typeof raw.cleanBuffUntil === 'number' ? raw.cleanBuffUntil : 0,
        robotCharges:
          typeof raw.robotCharges === 'number'
            ? Math.max(0, Math.min(ROBOT_MAX_CHARGES, raw.robotCharges))
            : safeUnlocked.robotVacuum
              ? ROBOT_MAX_CHARGES
              : 0,
        lastWalkAt: typeof raw.lastWalkAt === 'number' ? raw.lastWalkAt : 0,
        wokeUpAt: typeof raw.wokeUpAt === 'number' ? raw.wokeUpAt : 0,
        currentBed: safeCurrentBed,
        unlockedBeds: rawUnlockedBeds,
        currentRoom: safeCurrentRoom,
        unlockedRooms: safeUnlockedRooms,
        skills: safeSkills,
        isLonely: Boolean(raw.isLonely),
        hasNightBadge: Boolean(raw.hasNightBadge),
        shakeRewardDate: typeof raw.shakeRewardDate === 'string' ? raw.shakeRewardDate : '',
        shakeRewardCount:
          typeof raw.shakeRewardCount === 'number' ? Math.max(0, raw.shakeRewardCount) : 0,
        sunglassesMode: Boolean(raw.sunglassesMode),
        dailyTasks:
          raw.dailyTasks && typeof raw.dailyTasks.date === 'string'
            ? { ...this.createDefaultDailyTasks(raw.dailyTasks.date), ...raw.dailyTasks }
            : this.createDefaultDailyTasks(),
        poops: safePoops,
        seenEncounters: Array.isArray(raw.seenEncounters)
          ? Array.from(
              new Set(
                raw.seenEncounters.filter((id): id is string => typeof id === 'string' && id.length > 0)
              )
            )
          : [],
        runBuddyCounts: this.sanitizeRunBuddyCounts(raw.runBuddyCounts),
        bestRunDistance:
          typeof raw.bestRunDistance === 'number' && raw.bestRunDistance > 0
            ? Math.floor(raw.bestRunDistance)
            : 0,
        ...this.sanitizeOutfits(raw.currentOutfit, raw.unlockedOutfits),
        miniGameBest: this.sanitizeMiniGameBest(raw.miniGameBest),
        bubblePlaysDate: typeof raw.bubblePlaysDate === 'string' ? raw.bubblePlaysDate : '',
        bubblePlaysToday:
          typeof raw.bubblePlaysToday === 'number' ? Math.max(0, Math.floor(raw.bubblePlaysToday)) : 0,
        hotspotRewardDate: typeof raw.hotspotRewardDate === 'string' ? raw.hotspotRewardDate : '',
        hotspotClaimed: Array.isArray(raw.hotspotClaimed)
          ? raw.hotspotClaimed.filter((id): id is string => typeof id === 'string')
          : [],
        christmasGiftDates: Array.isArray(raw.christmasGiftDates)
          ? raw.christmasGiftDates.filter((d): d is string => typeof d === 'string')
          : [],
        fetchDate: typeof raw.fetchDate === 'string' ? raw.fetchDate : '',
        fetchCountToday:
          typeof raw.fetchCountToday === 'number' ? Math.max(0, Math.floor(raw.fetchCountToday)) : 0,
        stats: this.sanitizeStats(raw.stats),
        claimedBadges: Array.isArray(raw.claimedBadges)
          ? raw.claimedBadges.filter((id): id is string => typeof id === 'string')
          : [],
        dogGiftDate: typeof raw.dogGiftDate === 'string' ? raw.dogGiftDate : '',
        dogGiftCountToday:
          typeof raw.dogGiftCountToday === 'number' ? Math.max(0, Math.floor(raw.dogGiftCountToday)) : 0,
        lastDogGiftAt: typeof raw.lastDogGiftAt === 'number' ? raw.lastDogGiftAt : 0,
        foundDogGifts: Array.isArray(raw.foundDogGifts)
          ? raw.foundDogGifts.filter((id): id is string => typeof id === 'string')
          : [],
        dogGiftCounts: this.sanitizeDogGiftCounts(raw.dogGiftCounts, raw.foundDogGifts),
        // 舊版欄位名稱為 snowWatchDate
        weatherWatchDate:
          typeof raw.weatherWatchDate === 'string'
            ? raw.weatherWatchDate
            : typeof (raw as { snowWatchDate?: unknown }).snowWatchDate === 'string'
              ? String((raw as { snowWatchDate?: unknown }).snowWatchDate)
              : '',
        redEnvelopeYear: typeof raw.redEnvelopeYear === 'number' ? raw.redEnvelopeYear : 0,
        fireworksWatchYear: typeof raw.fireworksWatchYear === 'number' ? raw.fireworksWatchYear : 0,
        dailyPhrase:
          raw.dailyPhrase &&
          typeof raw.dailyPhrase.date === 'string' &&
          typeof raw.dailyPhrase.id === 'string' &&
          getEnglishPhrase(raw.dailyPhrase.id)
            ? { date: raw.dailyPhrase.date, id: raw.dailyPhrase.id, claimed: Boolean(raw.dailyPhrase.claimed) }
            : { date: '', id: '', claimed: false },
        phraseBook: Array.isArray(raw.phraseBook)
          ? Array.from(new Set(raw.phraseBook.filter((id): id is string => typeof id === 'string' && !!getEnglishPhrase(id))))
          : [],
        englishProgress: this.sanitizeEnglishProgress(raw.englishProgress),
        englishStreak:
          raw.englishStreak && typeof raw.englishStreak.lastDate === 'string'
            ? {
                count: Math.max(0, Math.floor(Number(raw.englishStreak.count) || 0)),
                best: Math.max(0, Math.floor(Number(raw.englishStreak.best) || 0)),
                lastDate: raw.englishStreak.lastDate
              }
            : { count: 0, best: 0, lastDate: '' },
        englishReview: Array.isArray(raw.englishReview)
          ? raw.englishReview.filter((id): id is string => typeof id === 'string' && !!getEnglishPhrase(id))
          : [],
        englishSrs: this.sanitizeEnglishSrs(raw.englishSrs),
        diary: this.sanitizeDiary(raw.diary)
      };
      if (this.state.diary.length === 0) {
        this.addDiary('📔', `開始寫狗狗日記囉！今天是我們陪伴的第 ${this.getCompanionDays()} 天`);
      }

      this.ensureDailyTasksCurrent();

      while (this.state.poops.length < Math.min(this.state.poopCount, MAX_POOP_COUNT)) {
        this.state.poops.push(this.createRandomPoop(this.state.lastSaved));
      }
      this.state.poopCount = this.state.poops.length;
    } else {
      this.state = this.createDefaultState();
      this.addDiary('🐾', '今天是我們第一天見面！請多多指教', 'first-meet');
      this.touchLoginStreak();
    }

    const summary = this.applyElapsedTime(Date.now());
    await this.save();
    this.notify();
    this.startRealtimeLoop();

    return summary;
  }

  /**
   * 離線與即時經過時間演算法：
   * - 每 2 小時生成 1 坨大便（上限 3 坨）
   * - 若已解鎖自動掃地機器人且有電量，大便出現超過 10 分鐘會自動清理
   * - 每 10 分鐘結算數值變化（香氛泡泡浴球 BUFF 期間清潔度下降減半）
   */
  applyElapsedTime(now: number): OfflineSummary | null {
    const elapsedMs = Math.max(0, now - this.state.lastSaved);
    if (elapsedMs < 1000) {
      this.state.lastSaved = now;
      return null;
    }

    // 離線超過 6 小時（且非睡眠狀態）會觸發孤單焦慮狀態
    if (!this.state.isSleeping && elapsedMs >= 6 * 60 * 60 * 1000) {
      this.state.isLonely = true;
    }

    // 1. 計算大便生成（每 2 小時 +1，最多 3 坨）
    const totalPoopMs = this.state.poopRemainderMs + elapsedMs;
    const newPoopTicks = Math.floor(totalPoopMs / POOP_INTERVAL_MS);
    this.state.poopRemainderMs = totalPoopMs % POOP_INTERVAL_MS;

    let actualNewPoops = 0;
    for (let i = 0; i < newPoopTicks; i++) {
      if (this.state.poops.length < MAX_POOP_COUNT) {
        // 推算該坨大便產生的近似時間點
        const poopTime = now - (newPoopTicks - 1 - i) * POOP_INTERVAL_MS - this.state.poopRemainderMs;
        this.state.poops.push(this.createRandomPoop(Math.max(this.state.createdAt, poopTime)));
        actualNewPoops++;
      }
    }
    this.state.poopCount = this.state.poops.length;

    // 2. 自動掃地機器人檢查：清理存在超過 10 分鐘的大便
    const robotCleaned = this.runRobotVacuumCheck(now);

    // 3. 計算每 10 分鐘的數值衰減與睡眠恢復
    const totalDecayMs = this.state.decayRemainderMs + elapsedMs;
    const decayTicks = Math.floor(totalDecayMs / DECAY_INTERVAL_MS);
    this.state.decayRemainderMs = totalDecayMs % DECAY_INTERVAL_MS;

    if (decayTicks > 0) {
      const cappedTicks = Math.min(decayTicks, 432);
      for (let t = 0; t < cappedTicks; t++) {
        const tickTime = this.state.lastSaved + (t + 1) * DECAY_INTERVAL_MS;
        this.applySingleDecayTick(tickTime);
      }
    }

    this.state.lastSaved = now;

    const elapsedMinutes = Math.floor(elapsedMs / 60000);
    if (elapsedMinutes >= 10 || actualNewPoops > 0 || robotCleaned > 0) {
      return {
        elapsedMinutes,
        newPoops: actualNewPoops,
        robotCleaned
      };
    }
    return null;
  }

  /** 自動掃地機器人清理超過 10 分鐘的大便 */
  private runRobotVacuumCheck(now: number): number {
    if (!this.state.unlockedItems.robotVacuum || this.state.robotCharges <= 0) {
      return 0;
    }

    let cleaned = 0;
    const remaining: PoopPosition[] = [];
    for (const poop of this.state.poops) {
      const ageMs = now - poop.createdAt;
      if (ageMs >= ROBOT_CLEAN_DELAY_MS && this.state.robotCharges > 0) {
        this.state.robotCharges -= 1;
        cleaned += 1;
      } else {
        remaining.push(poop);
      }
    }

    if (cleaned > 0) {
      this.state.poops = remaining;
      this.state.poopCount = remaining.length;
    }
    return cleaned;
  }

  /** 單次 10 分鐘的狀態數值結算（離線防死設計：所有數值自然衰減最低保底 15） */
  private applySingleDecayTick(atTime: number): void {
    const poops = this.state.poopCount;
    const bed = this.state.currentBed;

    const hungerScale =
      (this.state.unlockedItems.autoFeeder ? 0.5 : 1) *
      (this.state.currentRoom === 'bakery' ? 0.8 : 1);
    if (this.state.isSleeping) {
      this.state.hunger = this.clampWithFloor(this.state.hunger - 1.5 * hungerScale, 15);
      // 依小窩款式決定睡眠恢復倍率（1x / 1.25x / 1.5x / 2x）
      if (bed === 'castle') {
        this.state.health = this.clamp(this.state.health + 6);
        this.state.happiness = this.clamp(this.state.happiness + 5);
      } else if (bed === 'woodhouse') {
        this.state.health = this.clamp(this.state.health + 4.5);
        this.state.happiness = this.clamp(this.state.happiness + 2);
      } else if (bed === 'cushion') {
        this.state.health = this.clamp(this.state.health + 3.75);
        this.state.happiness = this.clamp(this.state.happiness + 2.5);
      } else {
        this.state.health = this.clamp(this.state.health + 3);
        this.state.happiness = this.clampWithFloor(this.state.happiness - 0.5, 15);
      }
    } else {
      this.state.hunger = this.clampWithFloor(this.state.hunger - 3 * hungerScale, 15);
      let happyDrop = bed === 'woodhouse' || bed === 'castle' ? 1.5 : 2.5;
      if (this.state.currentRoom === 'tatami') {
        happyDrop *= 0.8;
      }
      this.state.happiness = this.clampWithFloor(this.state.happiness - happyDrop, 15);
    }

    // 基礎清潔度下降 + 大便加速扣分（香氛泡泡浴球減半、海景度假房減緩 20%，保底 15）
    let hygieneDrop = 1 + poops * 3.5;
    if (atTime <= this.state.cleanBuffUntil) {
      hygieneDrop *= 0.5;
    }
    if (this.state.currentRoom === 'beach') {
      hygieneDrop *= 0.8;
    }
    this.state.hygiene = this.clampWithFloor(this.state.hygiene - hygieneDrop, 15);

    let healthDrop = 0;
    if (poops > 0) healthDrop += poops * 2;
    if (this.state.hunger < 20) healthDrop += 2;
    if (this.state.hygiene < 25) healthDrop += 2;
    if (healthDrop > 0) {
      this.state.health = this.clampWithFloor(this.state.health - healthDrop, 15);
    }
  }

  /** 啟動遊戲內即時監控迴圈（每 15 秒檢查一次並自動存檔） */
  private startRealtimeLoop(): void {
    if (this.tickTimerId !== null) {
      window.clearInterval(this.tickTimerId);
    }
    this.tickTimerId = window.setInterval(() => {
      const before = JSON.stringify(this.state);
      this.applyElapsedTime(Date.now());
      if (this.state.isSleeping && this.state.health < 100) {
        this.state.health = this.clamp(this.state.health + 1);
      }
      const after = JSON.stringify(this.state);
      if (before !== after) {
        void this.save();
        this.notify();
      }
    }, 15000);
  }

  /** 頁面從背景切回前台時呼叫，立即補算離線時間 */
  async syncFromBackground(): Promise<OfflineSummary | null> {
    const summary = this.applyElapsedTime(Date.now());
    await this.save();
    this.notify();
    return summary;
  }

  /** 取得目前寵物狀態機分類 */
  getMoodState(): PetMoodState {
    if (this.state.isSleeping) return 'sleeping';
    if (this.state.health < 30) return 'sick';
    if (this.state.isLonely || this.state.hunger < 30 || this.state.hygiene < 30) return 'sad';
    return 'normal';
  }

  /**
   * 計算目前頭頂動態情緒氣泡（依優先級由高到低）：
   * 1. 生病求救 (health < 30)
   * 2. 孤單焦慮 (isLonely)
   * 3. 環境太髒 / 想上廁所 (hygiene < 30 || poopCount >= 2)
   * 4. 肚子餓 (hunger < 40)
   * 5. 想睡覺 (健康偏低 < 35，或深夜 22:00 後且距上次睡醒超過 2 小時)
   * 6. 無聊想出門散步 (happiness < 50 且距上次外出超過 30 分鐘)
   * 7. 心情極佳 (所有數值 > 80)
   */
  getThoughtType(now = Date.now()): ThoughtType {
    if (this.state.isSleeping) return 'none';
    if (this.state.health < 30) return 'sick';
    if (this.state.isLonely) return 'lonely';
    if (this.state.hygiene < 30 || this.state.poopCount >= 2) return 'dirty';
    if (this.state.hunger < 40) return 'hungry';

    const hour = new Date(now).getHours();
    const awakeLongEnough = now - this.state.wokeUpAt > 2 * 60 * 60 * 1000;
    // 只有健康偏低(<35)，或深夜(22:00~04:59)且距離上次睡醒已超過 2 小時，才溫柔提醒想睡覺
    if (this.state.health < 35 || ((hour >= 22 || hour < 5) && awakeLongEnough)) {
      return 'sleepy';
    }

    const thirtyMinMs = 30 * 60 * 1000;
    if (this.state.happiness < 50 && now - this.state.lastWalkAt > thirtyMinMs) {
      return 'walk';
    }

    if (
      this.state.hunger > 80 &&
      this.state.happiness > 80 &&
      this.state.hygiene > 80 &&
      this.state.health > 80
    ) {
      return 'happy';
    }

    return 'none';
  }

  /** 檢查是否可外出散步 */
  canGoOutdoor(): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: '狗狗正在小窩熟睡中，先開燈叫醒牠再出門吧！' };
    }
    if (this.state.isLonely) {
      return { success: false, message: '狗狗覺得好孤單不想出門…請先按住牠安撫 3 秒吧 😢' };
    }
    if (this.state.health < 30) {
      return { success: false, message: '狗狗生病不舒服，先在家治療休息吧！' };
    }
    if (this.state.hunger < 20) {
      return { success: false, message: '肚子太餓沒力氣散步，先餵牠吃點東西吧！' };
    }
    return { success: true, message: '🌳 繫好牽繩，出發去公園散步囉！' };
  }

  /** 記錄已成功互動的戶外遭遇角色 ID（寫入 IndexedDB 圖鑑） */
  recordSeenEncounter(encounterId: string): boolean {
    if (!encounterId) return false;
    if (!Array.isArray(this.state.seenEncounters)) {
      this.state.seenEncounters = [];
    }
    if (this.state.seenEncounters.includes(encounterId)) {
      return false;
    }
    this.state.seenEncounters.push(encounterId);
    const enc = ENCOUNTER_CONFIGS.find((e) => e.id === encounterId);
    if (enc) this.addDiary('🌳', `散步時第一次遇見了「${enc.name}」`, `encounter-${encounterId}`);
    void this.save();
    this.notify();
    return true;
  }

  /** 取得已遇過的遭遇角色 ID 清單 */
  getSeenEncounters(): string[] {
    return Array.isArray(this.state.seenEncounters) ? [...this.state.seenEncounters] : [];
  }

  /** 套用戶外散步戰利品與數值變化並寫入 IndexedDB */
  applyOutdoorResult(summary: OutdoorSummary): void {
    this.ensureDailyTasksCurrent();
    this.state.dailyTasks.walkCount += 1;
    this.state.stats.walks += 1;
    const coinBonusMult =
      (this.state.unlockedItems.luckyCollar ? 1.2 : 1) *
      (this.state.currentRoom === 'camp' ? 1.15 : 1);
    const outdoorCoins = Math.round(summary.coins * coinBonusMult);
    this.state.coins = Math.max(0, this.state.coins + outdoorCoins);
    if (summary.dentalBones > 0) {
      this.state.inventory.dentalBone += summary.dentalBones;
    }
    this.state.happiness = this.clamp(this.state.happiness + summary.happinessDelta);
    this.state.health = this.clamp(this.state.health + summary.healthDelta);
    this.state.hygiene = this.clamp(this.state.hygiene + summary.hygieneDelta);
    // 散步基礎消耗 5 點飽食度，並合併互動獲得的點心飽食加成
    const netHunger = (summary.hungerDelta ?? 0) - 5;
    this.state.hunger = this.clamp(this.state.hunger + netHunger);
    // 若遇見優雅貴賓犬等角色，小幅提升轉圈才藝熟練度
    if (summary.skillDelta && summary.skillDelta > 0) {
      this.state.skills.spin = this.clamp(this.state.skills.spin + summary.skillDelta);
    }
    this.state.lastWalkAt = Date.now();
    void this.save();
    this.notify();
  }

  /** 檢查是否可以和指定狗狗一起跑步 */
  canGoRun(buddyId: string): ActionResult {
    const base = this.canGoOutdoor();
    if (!base.success) return base;
    if (this.state.hunger < 30) {
      return { success: false, message: '跑步很耗體力，肚子要飽一點（飽食 30 以上）再出發！' };
    }
    if (!(this.state.seenEncounters ?? []).includes(buddyId)) {
      return { success: false, message: '還沒在公園遇見這隻狗狗，先去散步認識牠吧！' };
    }
    return { success: true, message: '🏃 熱身完畢，和好朋友一起衝刺吧！' };
  }

  /** 取得與指定狗狗一起跑步的次數 */
  getRunBuddyCount(buddyId: string): number {
    return this.state.runBuddyCounts?.[buddyId] ?? 0;
  }

  /** 套用跑步結算（算入今日外出任務）並寫入 IndexedDB */
  applyRunResult(summary: RunSummary): RunResult {
    this.ensureDailyTasksCurrent();
    this.state.dailyTasks.walkCount += 1;
    const coinBonusMult =
      (this.state.unlockedItems.luckyCollar ? 1.2 : 1) *
      (this.state.currentRoom === 'camp' ? 1.15 : 1);
    const outdoorCoins = Math.round(summary.coins * coinBonusMult);
    this.state.coins = Math.max(0, this.state.coins + outdoorCoins);
    this.state.happiness = this.clamp(this.state.happiness + summary.happinessDelta);
    this.state.health = this.clamp(this.state.health + summary.healthDelta);
    this.state.hygiene = this.clamp(this.state.hygiene + summary.hygieneDelta);
    this.state.hunger = this.clamp(this.state.hunger + summary.hungerDelta);

    if (!this.state.runBuddyCounts) this.state.runBuddyCounts = {};
    const buddyRunCount = (this.state.runBuddyCounts[summary.buddyId] ?? 0) + 1;
    this.state.runBuddyCounts[summary.buddyId] = buddyRunCount;

    const isNewRecord = summary.distance > (this.state.bestRunDistance ?? 0);
    if (isNewRecord) {
      this.state.bestRunDistance = summary.distance;
      if (summary.distance >= 100) this.addDiary('🏃', `一起跑步跑出新紀錄 ${summary.distance} 公尺！`);
    }

    this.state.lastWalkAt = Date.now();
    void this.save();
    this.notify();

    return {
      ...summary,
      isNewRecord,
      bestDistance: this.state.bestRunDistance,
      buddyRunCount
    };
  }

  /** 舊存檔無服裝欄位或含未知 ID 時，自動補回預設值 */
  private sanitizeOutfits(
    rawCurrent: unknown,
    rawUnlocked: unknown
  ): { currentOutfit: OutfitId; unlockedOutfits: OutfitId[] } {
    const unlocked = new Set<OutfitId>(['none']);
    if (Array.isArray(rawUnlocked)) {
      for (const id of rawUnlocked) {
        if (isOutfitId(id)) unlocked.add(id);
      }
    }
    const current: OutfitId = isOutfitId(rawCurrent) && unlocked.has(rawCurrent) ? rawCurrent : 'none';
    return { currentOutfit: current, unlockedOutfits: Array.from(unlocked) };
  }

  // ==================== 服裝衣櫃 ====================

  getCurrentOutfit(): OutfitId {
    return this.state.currentOutfit ?? 'none';
  }

  isOutfitUnlocked(id: OutfitId): boolean {
    return id === 'none' || (this.state.unlockedOutfits ?? []).includes(id);
  }

  /** 購買服裝並放入衣櫃（不自動穿上，由 UI 提供一鍵穿上） */
  buyOutfit(id: OutfitId): ActionResult {
    if (!isOutfitId(id) || id === 'none') {
      return { success: false, message: '找不到這件服裝！' };
    }
    const outfit = getOutfitConfig(id);
    if (this.isOutfitUnlocked(id)) {
      return { success: false, message: `「${outfit.name}」已經在衣櫃裡囉！` };
    }
    if (!isOutfitOnSale(outfit)) {
      return { success: false, message: `「${outfit.name}」是期間限定服裝，活動期間才買得到喔！` };
    }
    if (this.state.coins < outfit.price) {
      return {
        success: false,
        message: `金幣不足！「${outfit.name}」需要 ${outfit.price} 🪙，還差 ${outfit.price - this.state.coins} 🪙`
      };
    }
    this.state.coins -= outfit.price;
    if (!Array.isArray(this.state.unlockedOutfits)) this.state.unlockedOutfits = ['none'];
    this.state.unlockedOutfits.push(id);
    this.addDiary('👔', `買了新衣服「${outfit.name}」，穿起來好好看`, `outfit-${id}`);
    void this.save();
    this.notify();
    return { success: true, message: `🛍️ 買到「${outfit.name}」！已放進衣櫃` };
  }

  /** 開發測試用：直接解鎖全部服裝（只在 main.ts 的 import.meta.env.DEV 區塊呼叫） */
  unlockAllOutfitsForDev(): void {
    this.state.unlockedOutfits = OUTFIT_CONFIGS.map((o) => o.id);
    void this.save();
    this.notify();
  }

  /** 穿上已解鎖的服裝；傳入 'none' 即脫下 */
  equipOutfit(id: OutfitId): ActionResult {
    if (!isOutfitId(id)) {
      return { success: false, message: '找不到這件服裝！' };
    }
    if (!this.isOutfitUnlocked(id)) {
      return { success: false, message: '還沒買這件服裝，先去商店看看吧！' };
    }
    if (this.state.currentOutfit === id) {
      return { success: true, message: '' };
    }
    this.state.currentOutfit = id;
    void this.save();
    this.notify();
    const outfit = getOutfitConfig(id);
    return {
      success: true,
      message: id === 'none' ? '👕 脫下衣服，恢復原本的樣子～' : `✨ 換上「${outfit.name}」！`
    };
  }

  private sanitizeRunBuddyCounts(raw: unknown): Record<string, number> {
    const result: Record<string, number> = {};
    if (!raw || typeof raw !== 'object') return result;
    for (const [id, count] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof count === 'number' && count > 0) result[id] = Math.floor(count);
    }
    return result;
  }

  private sanitizeMiniGameBest(raw: unknown): Partial<Record<MiniGameId, number>> {
    const result: Partial<Record<MiniGameId, number>> = {};
    if (!raw || typeof raw !== 'object') return result;
    for (const [id, score] of Object.entries(raw as Record<string, unknown>)) {
      if (isMiniGameId(id) && typeof score === 'number' && score > 0) result[id] = Math.floor(score);
    }
    return result;
  }

  /** 取得目前狀態唯讀副本 */
  getState(): PetState {
    this.ensureDailyTasksCurrent();
    return {
      ...this.state,
      inventory: { ...this.state.inventory },
      unlockedItems: { ...this.state.unlockedItems },
      unlockedBeds: [...this.state.unlockedBeds],
      unlockedRooms: [...this.state.unlockedRooms],
      skills: { ...this.state.skills },
      dailyTasks: { ...this.state.dailyTasks },
      poops: this.state.poops.map((p) => ({ ...p })),
      seenEncounters: [...(this.state.seenEncounters ?? [])],
      runBuddyCounts: { ...(this.state.runBuddyCounts ?? {}) },
      unlockedOutfits: [...(this.state.unlockedOutfits ?? ['none'])],
      miniGameBest: { ...(this.state.miniGameBest ?? {}) },
      stats: { ...this.state.stats, hotspotsFound: [...this.state.stats.hotspotsFound] },
      claimedBadges: [...this.state.claimedBadges],
      foundDogGifts: [...this.state.foundDogGifts],
      dogGiftCounts: { ...this.state.dogGiftCounts },
      englishReview: [...(this.state.englishReview ?? [])],
      englishSrs: Object.fromEntries(Object.entries(this.state.englishSrs ?? {}).map(([k, v]) => [k, { ...v }])),
      dailyPhrase: { ...this.state.dailyPhrase },
      englishProgress: Object.fromEntries(
        Object.entries(this.state.englishProgress ?? {}).map(([k, v]) => [k, { ...v }])
      ),
      englishStreak: { ...this.state.englishStreak },
      phraseBook: [...(this.state.phraseBook ?? [])],
      diary: this.getDiary()
    };
  }

  /** 計算目前有幾項今日任務獎勵可領取（供紅點徽章顯示） */
  getClaimableDailyTaskCount(): number {
    this.ensureDailyTasksCurrent();
    const t = this.state.dailyTasks;
    let count = 0;
    if (t.feedCount >= 1 && !t.claimedFeed) count++;
    if (t.petCount >= 3 && !t.claimedPet) count++;
    if (t.walkCount >= 1 && !t.claimedWalk) count++;
    if (t.englishCount >= 1 && !t.claimedEnglish) count++;
    if (this.isAllDailyTasksDone() && !t.claimedAllBonus) count++;
    return count;
  }

  /** 今日 4 項小目標是否都完成了（不論是否領獎） */
  isAllDailyTasksDone(): boolean {
    const t = this.state.dailyTasks;
    return t.feedCount >= 1 && t.petCount >= 3 && t.walkCount >= 1 && t.englishCount >= 1;
  }

  /** 📜 領取今日小目標獎勵（單項 +15 金幣，全部完成額外 +DAILY_ALL_BONUS 金幣） */
  claimDailyTask(key: DailyTaskKey): ActionResult {
    this.ensureDailyTasksCurrent();
    const t = this.state.dailyTasks;

    if (key === 'feed') {
      if (t.claimedFeed) return { success: false, message: '這項任務獎勵已經領過囉！' };
      if (t.feedCount < 1) return { success: false, message: '還沒完成「餵食 1 次」喔！' };
      t.claimedFeed = true;
      this.state.coins += 15;
    } else if (key === 'pet') {
      if (t.claimedPet) return { success: false, message: '這項任務獎勵已經領過囉！' };
      if (t.petCount < 3) return { success: false, message: `再摸頭 ${3 - t.petCount} 次就能領獎囉！` };
      t.claimedPet = true;
      this.state.coins += 15;
    } else if (key === 'walk') {
      if (t.claimedWalk) return { success: false, message: '這項任務獎勵已經領過囉！' };
      if (t.walkCount < 1) return { success: false, message: '還沒帶狗狗「外出散步 1 次」喔！' };
      t.claimedWalk = true;
      this.state.coins += 15;
    } else if (key === 'english') {
      if (t.claimedEnglish) return { success: false, message: '這項任務獎勵已經領過囉！' };
      if (t.englishCount < 1) {
        return { success: false, message: '還沒「學英文 1 次」喔！打開今日英文小卡或玩一局英文會話都可以' };
      }
      t.claimedEnglish = true;
      this.state.coins += 15;
    } else {
      if (t.claimedAllBonus) return { success: false, message: '今日全勤大獎已經領過囉！' };
      if (!this.isAllDailyTasksDone()) {
        return { success: false, message: '請先完成全部 4 項今日任務！' };
      }
      t.claimedAllBonus = true;
      this.state.coins += DAILY_ALL_BONUS;
      void this.save();
      this.notify();
      return {
        success: true,
        bonusCoins: DAILY_ALL_BONUS,
        floatingTexts: [{ text: `+${DAILY_ALL_BONUS} 🪙`, tone: 'coin' }],
        message: `🎉 今日任務全達成！領取全勤額外獎勵 +${DAILY_ALL_BONUS} 🪙！`
      };
    }

    void this.save();
    this.notify();
    return {
      success: true,
      bonusCoins: 15,
      floatingTexts: [{ text: '+15 🪙', tone: 'coin' }],
      message: '📜 任務獎勵領取成功！獲得 +15 🪙'
    };
  }

  /** 📤 匯出存檔為 UTF-8 安全 Base64 字串 */
  exportSaveCode(): string {
    const json = JSON.stringify(this.getState());
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /** 📥 驗證並匯入 Base64 存檔碼至 IndexedDB */
  async importSaveCode(rawCode: string): Promise<ActionResult> {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      return { success: false, message: '請先貼上存檔碼再按匯入！' };
    }
    try {
      const binary = atob(trimmed);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const jsonStr = new TextDecoder().decode(bytes);
      const parsed = JSON.parse(jsonStr) as Partial<PetState>;

      // 嚴格驗證必要欄位避免損毀存檔
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.hunger !== 'number' ||
        typeof parsed.happiness !== 'number' ||
        typeof parsed.hygiene !== 'number' ||
        typeof parsed.health !== 'number' ||
        typeof parsed.lastSaved !== 'number'
      ) {
        return { success: false, message: '存檔碼格式不正確，請確認是否完整複製！' };
      }

      await this.storage.save({
        ...this.createDefaultState(),
        ...parsed,
        lastSaved: Date.now()
      });

      return { success: true, message: '✅ 存檔匯入成功！正在重新載入進度...' };
    } catch {
      return { success: false, message: '無法解析存檔碼，請檢查字串是否完整！' };
    }
  }

  /** 判斷是否處於用餐共鳴時段（11:30~13:30 或 17:30~20:00） */
  isMealSyncTime(now = new Date()): boolean {
    const mins = now.getHours() * 60 + now.getMinutes();
    return (mins >= 690 && mins <= 810) || (mins >= 1050 && mins <= 1200);
  }

  /** 判斷是否處於深夜暖心彩蛋時段（00:30 ~ 05:00） */
  isLateNightTime(now = new Date()): boolean {
    const mins = now.getHours() * 60 + now.getMinutes();
    return mins >= 30 && mins < 300;
  }

  /** 取得所有已精通（熟練度 100%）的才藝清單 */
  getMasteredSkills(): SkillId[] {
    return SKILL_IDS.filter((id) => this.state.skills[id] >= 100);
  }

  /** 是否已解鎖酷炫墨鏡造型（解鎖任一傳奇玩具或累積陪伴達第 3 天） */
  isSunglassesUnlocked(): boolean {
    return (
      this.state.unlockedItems.squeakyToy ||
      this.state.unlockedItems.robotVacuum ||
      this.state.unlockedItems.goldenBall ||
      this.getCompanionDays() >= 3
    );
  }

  /** 🕶️ 切換酷炫墨鏡造型 */
  toggleSunglasses(): ActionResult {
    if (!this.isSunglassesUnlocked()) {
      return {
        success: false,
        message: '需解鎖任一傳奇玩具或陪伴滿 3 天才可配戴墨鏡喔！'
      };
    }
    this.state.sunglassesMode = !this.state.sunglassesMode;
    void this.save();
    this.notify();
    return {
      success: true,
      message: this.state.sunglassesMode
        ? '🕶️ 戴上酷炫像素墨鏡！散步撿金幣機率 +10%！'
        : '已摘下墨鏡，回歸可愛本色！'
    };
  }

  /** 🎓 進行才藝訓練（消耗 5 飽食、+15% 熟練度、+5 心情） */
  trainSkill(skillId: SkillId): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: '狗狗正在睡覺，醒來再練習才藝吧！' };
    }
    if (this.state.isLonely) {
      return { success: false, message: '狗狗現在好孤單沒心情練習…請先按住安撫牠 3 秒 😢' };
    }
    if (this.state.health < 30) {
      return { success: false, message: '狗狗生病了，先治療恢復健康再訓練吧！' };
    }
    if (this.state.hunger < 10) {
      return { success: false, message: '肚子太餓沒力氣訓練，先餵牠吃點東西吧！' };
    }

    const before = this.state.skills[skillId];
    const skillGain = this.state.currentRoom === 'loft' ? 17 : 15;
    this.state.hunger = this.clamp(this.state.hunger - 5);
    this.state.happiness = this.clamp(this.state.happiness + 5);
    this.state.skills[skillId] = Math.min(100, before + skillGain);
    if (before < 100 && this.state.skills[skillId] >= 100) {
      this.addDiary('🎓', `學會了新才藝「${SKILL_NAMES[skillId]}」！`, `skill-${skillId}`);
    }
    void this.save();
    this.notify();

    const nameMap = SKILL_NAMES;
    const after = this.state.skills[skillId];
    if (before < 100 && after >= 100) {
      return {
        success: true,
        message: `🎓 恭喜精通「${nameMap[skillId]}」！以後會自主表演賺打賞金幣！`
      };
    }
    return {
      success: true,
      message: `🎓 練習「${nameMap[skillId]}」成功！熟練度 ${after}%（心情 +5）`
    };
  }

  /** ⭐ 點擊自主表演精通才藝的狗狗，獲得 +10 金幣表演打賞 */
  claimTrickTip(skillId: SkillId): ActionResult {
    this.state.coins += 10;
    this.state.happiness = this.clamp(this.state.happiness + 4);
    void this.save();
    this.notify();
    const nameMap = SKILL_NAMES;
    return {
      success: true,
      bonusCoins: 10,
      message: `🌟 精彩「${nameMap[skillId]}」表演！打賞 +10 🪙、心情 +4`
    };
  }

  /** 💗 持續按住撫摸 3 秒完成安撫，解除孤單焦慮狀態 */
  finishComfort(): ActionResult {
    this.state.isLonely = false;
    this.state.happiness = this.clamp(this.state.happiness + 25);
    this.state.health = this.clamp(this.state.health + 5);
    void this.save();
    this.notify();
    return {
      success: true,
      message: '💗 安撫成功！狗狗不再孤單，開心跳起來了（心情 +25）！'
    };
  }

  /** 🌙 深夜暖心彩蛋：撫摸回應獲得「熬夜陪伴獎章」與微量心情加成 */
  claimNightCompanionReward(): ActionResult {
    const firstTime = !this.state.hasNightBadge;
    this.state.hasNightBadge = true;
    this.state.happiness = this.clamp(this.state.happiness + 6);
    if (firstTime) this.addDiary('🌙', '深夜裡陪你一起熬夜，拿到了熬夜陪伴獎章', 'night-badge');
    void this.save();
    this.notify();
    return {
      success: true,
      message: firstTime
        ? '🏅 獲得「熬夜陪伴獎章」！這麼晚辛苦了，早點休息喔 🌙'
        : '🌙 狗狗輕輕蹭了蹭你，陪你度過深夜（心情 +6）'
    };
  }

  /** 📱 手機搖一搖甩毛彩蛋（每日最多 3 次甩出 3~8 金幣） */
  triggerShakeFuzz(): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: '狗狗正在睡覺，輕一點別搖醒牠囉！' };
    }

    const d = new Date();
    const todayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (this.state.shakeRewardDate !== todayKey) {
      this.state.shakeRewardDate = todayKey;
      this.state.shakeRewardCount = 0;
    }

    let bonusCoins = 0;
    if (this.state.shakeRewardCount < 3 && Math.random() < 0.85) {
      bonusCoins = 3 + Math.floor(Math.random() * 6); // 3 ~ 8 金幣
      this.state.coins += bonusCoins;
      this.state.shakeRewardCount += 1;
    }

    void this.save();
    this.notify();

    if (bonusCoins > 0) {
      return {
        success: true,
        bonusCoins,
        message: `✨ 抖抖毛～從毛髮裡甩出 +${bonusCoins} 🪙！（今日 ${this.state.shakeRewardCount}/3）`
      };
    }
    return {
      success: true,
      bonusCoins: 0,
      message: '🐾 狗狗開心地甩了甩毛～蓬鬆又可愛！'
    };
  }

  /** 🎁 今天是否還有聖誕禮物可以打開（12/24、12/25 各一份） */
  canClaimChristmasGift(): boolean {
    return isChristmasGiftDay() && !this.state.christmasGiftDates.includes(this.getTodayKey());
  }

  /** 🎁 打開狗狗叼來的聖誕禮物：金幣 + 幸運扭蛋禮盒 + 心情 */
  claimChristmasGift(): ActionResult {
    if (!this.canClaimChristmasGift()) {
      return { success: false, message: '' };
    }
    this.state.christmasGiftDates.push(this.getTodayKey());
    this.state.coins += CHRISTMAS_GIFT_COINS;
    this.state.inventory.luckyBox += 1;
    this.state.happiness = this.clamp(this.state.happiness + CHRISTMAS_GIFT_HAPPINESS);
    this.addDiary('🎁', new Date().getDate() === 24 ? '平安夜一起拆了聖誕禮物' : '聖誕節快樂！一起拆了聖誕禮物');
    void this.save();
    this.notify();
    const isEve = new Date().getDate() === 24;
    return {
      success: true,
      floatingTexts: [
        { text: `+${CHRISTMAS_GIFT_COINS} 🪙`, tone: 'coin' },
        { text: `+${CHRISTMAS_GIFT_HAPPINESS} 心情`, tone: 'good' }
      ],
      message: `🎁 ${isEve ? '平安夜' : '聖誕快樂'}！禮物裡有 ${CHRISTMAS_GIFT_COINS} 🪙 和 1 個幸運扭蛋禮盒（已放進背包）`
    };
  }

  /** 🎾 丟玩具追逐使用的玩具：有黃金球用黃金球，其次啾啾骨頭，否則一般網球 */
  getFetchToy(): FetchToyId {
    if (this.state.unlockedItems.goldenBall) return 'golden';
    if (this.state.unlockedItems.squeakyToy) return 'squeaky';
    return 'tennis';
  }

  /** 🎾 狗狗現在願不願意追玩具；不行時回傳原因（與「玩耍」按鈕相同的限制） */
  getFetchRefusal(): string | null {
    if (this.state.isSleeping) return '噓～狗狗正在睡覺，等牠醒來再玩吧 💤';
    if (this.state.isLonely) return '狗狗覺得好孤單不想追玩具…先按住牠安撫 3 秒吧 😢';
    if (this.state.health < 30) return '狗狗生病沒力氣追玩具，先幫牠治療吧！';
    if (this.state.hunger < 15) return '肚子太餓跑不動了，先餵牠吃飯吧！';
    return null;
  }

  /** 🎾 狗狗把丟出去的玩具叼回來：加心情、小耗飽食，每天前幾次有金幣 */
  claimFetch(): ActionResult {
    const refusal = this.getFetchRefusal();
    if (refusal) {
      return { success: false, message: refusal };
    }
    const today = this.getTodayKey();
    if (this.state.fetchDate !== today) {
      this.state.fetchDate = today;
      this.state.fetchCountToday = 0;
    }
    this.state.fetchCountToday += 1;
    this.state.stats.fetches += 1;

    const toy = this.getFetchToy();
    const reward = FETCH_REWARDS[toy];
    const floatingTexts: NonNullable<ActionResult['floatingTexts']> = [];
    this.state.happiness = this.clamp(this.state.happiness + reward.happiness);
    this.state.hunger = this.clamp(this.state.hunger - 1);
    floatingTexts.push({ text: `+${reward.happiness} 心情`, tone: 'good' });
    const coinRound = this.state.fetchCountToday <= FETCH_DAILY_COIN_LIMIT;
    if (coinRound) {
      this.state.coins += reward.coins;
      floatingTexts.push({ text: `+${reward.coins} 🪙`, tone: 'coin' });
    }
    void this.save();
    this.notify();

    const left = FETCH_DAILY_COIN_LIMIT - this.state.fetchCountToday;
    let message = '';
    if (coinRound && left === 0) {
      message = '今天的追玩具金幣已經領完囉，繼續玩還是會加心情 🎾';
    } else if (this.state.fetchCountToday === 1) {
      message = `叼回來了！今天前 ${FETCH_DAILY_COIN_LIMIT} 次叼回有金幣獎勵 🪙`;
    }
    return { success: true, floatingTexts, message };
  }

  // ==================== 🎁 狗狗主動叼來小禮物 ====================

  /** 狗狗現在會不會想叼禮物來（醒著、心情好、今天還沒送完、距上次夠久） */
  canPresentDogGift(now = Date.now()): boolean {
    const s = this.state;
    if (s.isSleeping || s.isLonely || s.health < 30 || s.happiness < DOG_GIFT_MIN_HAPPINESS) return false;
    if (isDogGiftDevForce()) return true;
    const todayCount = s.dogGiftDate === this.getTodayKey() ? s.dogGiftCountToday : 0;
    return todayCount < DOG_GIFT_DAILY_LIMIT && now - s.lastDogGiftAt >= DOG_GIFT_COOLDOWN_MS;
  }

  /** 依權重抽一個禮物，並記下今天送了一次（放下前就計數，重開也不會一直送） */
  takeDogGift(): DogGiftConfig {
    const found = new Set(this.state.foundDogGifts);
    const weightOf = (g: DogGiftConfig) =>
      g.weight * (found.has(g.id) ? 1 : DOG_GIFT_UNFOUND_WEIGHT_MULTIPLIER);
    const total = DOG_GIFTS.reduce((sum, g) => sum + weightOf(g), 0);
    let roll = Math.random() * total;
    let pick = DOG_GIFTS[0];
    for (const g of DOG_GIFTS) {
      roll -= weightOf(g);
      if (roll < 0) {
        pick = g;
        break;
      }
    }
    const today = this.getTodayKey();
    if (this.state.dogGiftDate !== today) {
      this.state.dogGiftDate = today;
      this.state.dogGiftCountToday = 0;
    }
    this.state.dogGiftCountToday += 1;
    this.state.lastDogGiftAt = Date.now();
    void this.save();
    return pick;
  }

  /** 讀檔時整理每種禮物的次數；舊存檔沒有次數時，收過的種類至少算 1 次 */
  private sanitizeDogGiftCounts(raw: unknown, found: unknown): Record<string, number> {
    const counts: Record<string, number> = {};
    if (raw && typeof raw === 'object') {
      for (const [id, n] of Object.entries(raw as Record<string, unknown>)) {
        if (typeof n === 'number' && Number.isFinite(n) && n > 0) counts[id] = Math.floor(n);
      }
    }
    if (Array.isArray(found)) {
      for (const id of found) {
        if (typeof id === 'string' && !counts[id]) counts[id] = 1;
      }
    }
    return counts;
  }

  /** 收下狗狗叼來的禮物 */
  claimDogGift(giftId: string): ActionResult {
    const gift = getDogGift(giftId);
    if (!gift) return { success: false, message: '' };
    const isNew = !this.state.foundDogGifts.includes(gift.id);
    if (isNew) this.state.foundDogGifts.push(gift.id);
    this.state.dogGiftCounts[gift.id] = (this.state.dogGiftCounts[gift.id] ?? 0) + 1;
    this.state.stats.giftsReceived += 1;
    if (isNew) this.addDiary(gift.icon, `狗狗第一次送我「${gift.name}」`, `gift-${gift.id}`);

    const floatingTexts: NonNullable<ActionResult['floatingTexts']> = [];
    const { coins, happiness, luckyBox } = gift.reward;
    if (coins) {
      this.state.coins += coins;
      floatingTexts.push({ text: `+${coins} 🪙`, tone: 'coin' });
    }
    if (happiness) {
      this.state.happiness = this.clamp(this.state.happiness + happiness);
      floatingTexts.push({ text: `+${happiness} 心情`, tone: 'good' });
    }
    if (luckyBox) {
      this.state.inventory.luckyBox += luckyBox;
      floatingTexts.push({ text: `+${luckyBox} 🎁`, tone: 'good' });
    }
    void this.save();
    this.notify();

    const extra = luckyBox ? `（${luckyBox} 個幸運扭蛋禮盒已放進背包）` : '';
    const found = `（已收集 ${this.state.foundDogGifts.filter((id) => getDogGift(id)).length} / ${DOG_GIFTS.length} 種）`;
    return {
      success: true,
      floatingTexts,
      message: `${isNew ? '✨ 新發現！' : ''}收下狗狗送的 ${gift.icon} ${gift.name}${extra}${found}`
    };
  }

  /**
   * 收下禮物後回應狗狗：摸摸牠（心情 +5）或回送一塊蜂蜜起司餅乾（吃餅乾效果 + 感謝心情 +5）。
   * 回送成功時 triggerRoomAction = 'feed'，房間會播放吃東西動畫。
   */
  replyDogGift(choice: 'pet' | 'treat'): ActionResult {
    if (choice === 'treat') {
      if (this.state.inventory.dogBiscuit <= 0) {
        return { success: false, message: '🍪 背包裡沒有蜂蜜起司餅乾了，可以到商店買喔！' };
      }
      const res = this.useInventoryItem('dogBiscuit');
      if (!res.success) return res;
      this.state.happiness = this.clamp(this.state.happiness + GIFT_REPLY_TREAT_BONUS);
      this.state.stats.giftReplies += 1;
      void this.save();
      this.notify();
      return {
        ...res,
        floatingTexts: [{ text: `+${GIFT_REPLY_TREAT_BONUS} 心情`, tone: 'good' }],
        message: `🍪 回送一塊蜂蜜起司餅乾當謝禮！狗狗咔滋咔滋吃得好開心（感謝加成：心情再 +${GIFT_REPLY_TREAT_BONUS}）`
      };
    }
    this.state.happiness = this.clamp(this.state.happiness + GIFT_REPLY_PET_HAPPINESS);
    this.state.stats.giftReplies += 1;
    void this.save();
    this.notify();
    return {
      success: true,
      floatingTexts: [{ text: `+${GIFT_REPLY_PET_HAPPINESS} 心情`, tone: 'good' }],
      message: `🤚 摸摸狗狗說謝謝！牠開心得吐舌頭搖尾巴（心情 +${GIFT_REPLY_PET_HAPPINESS}）`
    };
  }

  // ==================== 🌦️ 窗外天氣 ====================

  /** 今天還沒領過看天氣獎勵 */
  isWeatherWatchRewardAvailable(): boolean {
    return this.state.weatherWatchDate !== this.getTodayKey();
  }

  /** 下雪、下雨或櫻花天狗狗第一次跑到窗邊看：每天一次小獎勵 */
  claimWeatherWatch(kind: WeatherKind): ActionResult {
    if (!this.isWeatherWatchRewardAvailable()) {
      return { success: false, message: '' };
    }
    this.state.weatherWatchDate = this.getTodayKey();
    const weather = WEATHERS[kind];
    const firstKey = `weather-first-${kind}`;
    if (this.state.diary.some((e) => e.key === firstKey)) {
      this.addDiary(weather.emoji, `今天窗外${weather.name === '櫻花' ? '飄著櫻花' : weather.name}，一起趴在窗邊看`);
    } else {
      this.addDiary(weather.emoji, `第一次一起看到窗外${weather.name === '櫻花' ? '飄櫻花' : weather.name}！`, firstKey);
    }
    const { coins, happiness } = WEATHER_WATCH_REWARD;
    this.state.coins += coins;
    this.state.happiness = this.clamp(this.state.happiness + happiness);
    void this.save();
    this.notify();
    return {
      success: true,
      floatingTexts: [
        { text: `+${coins} 🪙`, tone: 'coin' },
        { text: `+${happiness} 心情`, tone: 'good' }
      ],
      message: WEATHERS[kind].firstWatchMessage(coins)
    };
  }

  // ==================== 🎆 跨年活動 ====================

  /** 新年紅包日（1/1～1/3）而且今年還沒領 */
  canClaimRedEnvelope(): boolean {
    return isRedEnvelopeDay() && this.state.redEnvelopeYear !== getNewYearKey();
  }

  /** 🧧 打開狗狗叼來的新年紅包 */
  claimRedEnvelope(): ActionResult {
    if (!this.canClaimRedEnvelope()) return { success: false, message: '' };
    this.state.redEnvelopeYear = getNewYearKey();
    this.addDiary('🧧', '新年快樂！狗狗叼來了新年紅包');
    const { coins, happiness } = RED_ENVELOPE_REWARD;
    this.state.coins += coins;
    this.state.happiness = this.clamp(this.state.happiness + happiness);
    void this.save();
    this.notify();
    return {
      success: true,
      floatingTexts: [
        { text: `+${coins} 🪙`, tone: 'coin' },
        { text: `+${happiness} 心情`, tone: 'good' }
      ],
      message: `🧧 新年快樂！狗狗給你的紅包裡有 ${coins} 🪙，祝你發發發～`
    };
  }

  /** 跨年夜還沒陪狗狗看過煙火（今年的獎勵還沒領） */
  isFireworksWatchRewardAvailable(): boolean {
    return isFireworksTime() && this.state.fireworksWatchYear !== getNewYearKey();
  }

  /** 🎆 跨年夜第一次和狗狗一起看煙火 */
  claimFireworksWatch(): ActionResult {
    if (!this.isFireworksWatchRewardAvailable()) {
      return { success: false, message: '' };
    }
    this.state.fireworksWatchYear = getNewYearKey();
    this.addDiary('🎆', '跨年夜一起看了煙火');
    const { coins, happiness } = FIREWORKS_WATCH_REWARD;
    this.state.coins += coins;
    this.state.happiness = this.clamp(this.state.happiness + happiness);
    void this.save();
    this.notify();
    return {
      success: true,
      floatingTexts: [
        { text: `+${coins} 🪙`, tone: 'coin' },
        { text: `+${happiness} 心情`, tone: 'good' }
      ],
      message: `🎆 狗狗和你一起看跨年煙火！尾巴搖個不停（+${coins} 🪙）`
    };
  }

  // ==================== 🏅 獎章牆 ====================

  /** 所有獎章的進度與領取狀態 */
  getBadgeStatuses(): BadgeStatus[] {
    this.ensureDailyTasksCurrent();
    const ctx = {
      state: this.state,
      companionDays: this.getCompanionDays(),
      masteredSkillCount: this.getMasteredSkills().length
    };
    const claimed = new Set(this.state.claimedBadges);
    return BADGE_CONFIGS.map((b) => {
      const progress = Math.min(b.target, Math.max(0, Math.floor(b.progress(ctx))));
      return {
        id: b.id,
        progress,
        target: b.target,
        achieved: progress >= b.target,
        claimed: claimed.has(b.id)
      };
    });
  }

  /** 已達成但還沒領獎的獎章數（紅點用） */
  getClaimableBadgeCount(): number {
    return this.getBadgeStatuses().filter((b) => b.achieved && !b.claimed).length;
  }

  /** 🏅 領取獎章獎勵 */
  claimBadge(badgeId: string): ActionResult {
    const config = getBadgeConfig(badgeId);
    const status = this.getBadgeStatuses().find((b) => b.id === badgeId);
    if (!config || !status) {
      return { success: false, message: '找不到這個獎章' };
    }
    if (status.claimed) {
      return { success: false, message: '這個獎章的獎勵已經領過囉！' };
    }
    if (!status.achieved) {
      return { success: false, message: `還差一點！${config.description}（${status.progress} / ${status.target}）` };
    }
    this.state.claimedBadges.push(badgeId);
    this.addDiary('🏅', `獲得獎章「${config.icon} ${config.name}」`);
    this.state.coins += config.reward;
    void this.save();
    this.notify();
    return {
      success: true,
      floatingTexts: [{ text: `+${config.reward} 🪙`, tone: 'coin' }],
      message: `🏅 獲得獎章「${config.icon} ${config.name}」！獎勵 +${config.reward} 🪙`
    };
  }

  /** 🏠 房間互動熱點今日是否還能領獎 */
  isHotspotRewardAvailable(hotspotId: string): boolean {
    if (this.state.hotspotRewardDate !== this.getTodayKey()) return true;
    return !this.state.hotspotClaimed.includes(hotspotId);
  }

  /** 🏠 點擊房間互動熱點：每個熱點每天第一次點擊領取小獎勵 */
  claimRoomHotspot(hotspotId: string): ActionResult {
    const hotspot = getRoomHotspot(hotspotId, this.state.currentRoom);
    if (!hotspot || hotspot.room !== this.state.currentRoom) {
      return { success: false, message: '' };
    }
    if (this.state.isSleeping) {
      return { success: false, message: '噓～狗狗正在睡覺，別吵醒牠囉 💤' };
    }

    // 獎章「房間探險家」：記錄曾經點過的熱點（不分日期）
    if (!this.state.stats.hotspotsFound.includes(hotspotId)) {
      this.state.stats.hotspotsFound.push(hotspotId);
    }

    const today = this.getTodayKey();
    if (this.state.hotspotRewardDate !== today) {
      this.state.hotspotRewardDate = today;
      this.state.hotspotClaimed = [];
    }
    if (this.state.hotspotClaimed.includes(hotspotId)) {
      return { success: true, floatingTexts: [], message: '' };
    }
    this.state.hotspotClaimed.push(hotspotId);

    const floatingTexts: NonNullable<ActionResult['floatingTexts']> = [];
    const { reward } = hotspot;
    if (reward.coins) {
      this.state.coins += reward.coins;
      floatingTexts.push({ text: `+${reward.coins} 🪙`, tone: 'coin' });
    }
    if (reward.happiness) {
      this.state.happiness = this.clamp(this.state.happiness + reward.happiness);
      floatingTexts.push({ text: `+${reward.happiness} 心情`, tone: 'good' });
    }
    if (reward.hunger) {
      this.state.hunger = this.clamp(this.state.hunger + reward.hunger);
      floatingTexts.push({ text: `+${reward.hunger} 飽食`, tone: 'good' });
    }
    if (reward.health) {
      this.state.health = this.clamp(this.state.health + reward.health);
      floatingTexts.push({ text: `+${reward.health} 健康`, tone: 'good' });
    }
    if (reward.skill) {
      const learning = SKILL_IDS.filter((k) => this.state.skills[k] < 100);
      if (learning.length > 0) {
        const pick = learning[Math.floor(Math.random() * learning.length)];
        this.state.skills[pick] = Math.min(100, this.state.skills[pick] + reward.skill);
        floatingTexts.push({ text: `+${reward.skill}% ${SKILL_NAMES[pick]}`, tone: 'good' });
      } else {
        this.state.coins += reward.skill;
        floatingTexts.push({ text: `+${reward.skill} 🪙`, tone: 'coin' });
      }
    }

    void this.save();
    this.notify();
    return { success: true, floatingTexts, message: '' };
  }

  /** 開發用：一次解鎖全部房間主題（僅 npm run dev 透過 ?unlockRooms 呼叫） */
  /** 開發測試用：解鎖丟玩具追逐用的啾啾骨頭或傳說黃金球 */
  unlockFetchToyForDev(toy: FetchToyId): void {
    if (toy === 'squeaky') this.state.unlockedItems.squeakyToy = true;
    if (toy === 'golden') this.state.unlockedItems.goldenBall = true;
    void this.save();
    this.notify();
  }

  unlockAllRoomsForDev(): void {
    const allIds: RoomThemeId[] = [
      'living',
      'tatami',
      'cafe',
      'sunroom',
      'camp',
      'beach',
      'bakery',
      'loft',
      'space'
    ];
    this.state.unlockedRooms = allIds;
    void this.save();
    this.notify();
  }

  /** 購買新房間或免費切換已解鎖房間 */
  buyOrEquipRoom(roomId: RoomThemeId): ActionResult & { isNewPurchase?: boolean; room?: RoomThemeConfig } {
    const room = getRoomThemeConfig(roomId);
    if (this.state.unlockedRooms.includes(roomId)) {
      if (this.state.currentRoom === roomId) {
        return { success: false, message: `目前已經在「${room.name}」裡囉！` };
      }
      this.state.currentRoom = roomId;
      void this.save();
      this.notify();
      return {
        success: true,
        isNewPurchase: false,
        room,
        message: `${room.emoji} 已切換至「${room.name}」（${room.bonusText}）`
      };
    }

    if (this.state.coins < room.price) {
      return {
        success: false,
        lockedShake: true,
        message: `金幣不足！解鎖「${room.name}」需要 ${room.price} 🪙`
      };
    }

    this.state.coins -= room.price;
    this.state.unlockedRooms = [...this.state.unlockedRooms, roomId];
    this.addDiary(room.emoji, `搬進了新房間「${room.name}」`, `room-${roomId}`);
    this.state.currentRoom = roomId;
    void this.save();
    this.notify();
    return {
      success: true,
      isNewPurchase: true,
      room,
      message: `🎉 成功入住「${room.emoji} ${room.name}」！${room.bonusText}`
    };
  }

  /** 依序切換到下一間已解鎖房間（供主畫面快捷按鈕使用） */
  cycleNextRoom(): ActionResult & { room?: RoomThemeConfig } {
    if (this.state.unlockedRooms.length <= 1) {
      return { success: false, message: '先到商店解鎖其他房間吧！' };
    }
    const idx = this.state.unlockedRooms.indexOf(this.state.currentRoom);
    const nextId = this.state.unlockedRooms[(idx + 1) % this.state.unlockedRooms.length];
    return this.buyOrEquipRoom(nextId);
  }

  /** 購買或切換小窩款式 */
  buyOrEquipBed(bedType: BedType): ActionResult & { isNewPurchase?: boolean } {
    if (this.state.unlockedBeds.includes(bedType)) {
      if (this.state.currentBed === bedType) {
        return { success: false, message: '目前已經在使用這個小窩款式囉！' };
      }
      this.state.currentBed = bedType;
      void this.save();
      this.notify();
      return {
        success: true,
        isNewPurchase: false,
        message: '🏠 已換上新的小窩款式！'
      };
    }

    const price = BED_PRICES[bedType];
    if (this.state.coins < price) {
      return {
        success: false,
        message: '金幣不足，快去玩小遊戲賺錢吧！'
      };
    }

    this.state.coins -= price;
    this.state.unlockedBeds.push(bedType);
    this.state.currentBed = bedType;
    const nameMap: Record<BedType, string> = {
      cardboard: '瓦楞紙箱小窩',
      cushion: '加厚絨毛骨頭軟墊',
      woodhouse: '經典紅頂木頭狗屋',
      castle: '皇家黃金狗城堡'
    };
    this.addDiary('🏠', `換上了新的小窩「${nameMap[bedType]}」`, `bed-${bedType}`);
    void this.save();
    this.notify();

    return {
      success: true,
      isNewPurchase: true,
      message: `🎉 恭喜升級「${nameMap[bedType]}」！睡眠品質大幅提升！`
    };
  }

  /** 是否已解鎖傳說彈力黃金球 */
  hasGoldenBall(): boolean {
    return this.state.unlockedItems.goldenBall;
  }

  /** 是否已解鎖啾啾骨頭玩具 */
  hasSqueakyToy(): boolean {
    return this.state.unlockedItems.squeakyToy;
  }

  /** 是否已解鎖自動掃地機器人 */
  hasRobotVacuum(): boolean {
    return this.state.unlockedItems.robotVacuum;
  }

  /** 檢核「傳說彈力黃金球」3 項解鎖門檻進度 */
  getGoldenBallStatus(): GoldenBallRequirementStatus {
    const requiredCoins = SHOP_PRICES.goldenBall;
    const requiredDays = 3;
    const requiredStat = 90;
    const days = this.getCompanionDays();
    const hasCoins = this.state.coins >= requiredCoins;
    const hasDays = days >= requiredDays;
    const hasMoodHealth = this.state.happiness >= requiredStat && this.state.health >= requiredStat;
    const unlocked = this.state.unlockedItems.goldenBall;

    return {
      unlocked,
      canBuy: !unlocked && hasCoins && hasDays && hasMoodHealth,
      coins: this.state.coins,
      requiredCoins,
      hasCoins,
      days,
      requiredDays,
      hasDays,
      happiness: this.state.happiness,
      health: this.state.health,
      requiredStat,
      hasMoodHealth
    };
  }

  /** 計算陪伴天數（第一天為第 1 天） */
  getCompanionDays(now = Date.now()): number {
    const elapsedMs = Math.max(0, now - this.state.createdAt);
    return Math.floor(elapsedMs / (24 * 60 * 60 * 1000)) + 1;
  }

  /** 切換靜音狀態並存入 IndexedDB */
  toggleMute(): boolean {
    this.state.isMuted = !this.state.isMuted;
    void this.save();
    this.notify();
    return this.state.isMuted;
  }

  /** 訂閱狀態變更 */
  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState(), this.getMoodState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snapshot = this.getState();
    const mood = this.getMoodState();
    this.listeners.forEach((fn) => fn(snapshot, mood));
  }

  async save(): Promise<void> {
    this.state.lastSaved = Date.now();
    this.state.stats.maxCoins = Math.max(this.state.stats.maxCoins, this.state.coins);
    await this.storage.save(this.state);
  }

  // ==================== 玩家基礎互動行為 ====================

  /** 🍖 餵食（11:30~13:30 或 17:30~20:00 觸發用餐時間共鳴：效果額外 +20%！） */
  feed(): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: '狗狗正在睡覺，先開燈叫醒牠吧！' };
    }
    if (this.state.hunger >= 98) {
      return { success: false, message: '已經吃得飽嘟嘟囉！' };
    }
    const mealSync = this.isMealSyncTime();
    const mult = (mealSync ? 1.2 : 1) * (this.state.currentRoom === 'cafe' ? 1.15 : 1);
    const hungerGain = Math.round(28 * mult);
    const happyGain = Math.round(6 * mult);

    this.ensureDailyTasksCurrent();
    this.state.dailyTasks.feedCount += 1;
    this.state.stats.feeds += 1;
    this.state.hunger = this.clamp(this.state.hunger + hungerGain);
    this.state.happiness = this.clamp(this.state.happiness + happyGain);
    void this.save();
    this.notify();
    return {
      success: true,
      mealSync,
      floatingTexts: [
        { text: `+${hungerGain} 飽食`, tone: 'good' },
        { text: `+${happyGain} 心情`, tone: 'good' }
      ],
      message: mealSync
        ? `🍽️ 和主人一起吃飯！飽食 +${hungerGain}、心情 +${happyGain} (+20% 共鳴)`
        : `大口吃飼料中！飽食度 +${hungerGain}`
    };
  }

  /** 🧼 檢查是否可進入「滑動擦拭洗澡」模式 */
  canStartBath(): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: '狗狗睡著了，別在睡夢中幫牠洗澡啦！' };
    }
    return {
      success: true,
      message: '🫧 用手指在狗狗身上左右滑動搓泡泡吧！'
    };
  }

  /** 🧼 搓泡泡刷滿 100% 完成洗澡（同步清理地板大便並大幅恢復清潔度） */
  finishScrubBath(): ActionResult {
    const clearedPoops = this.state.poops.length;
    this.state.stats.baths += 1;
    this.state.stats.poopsScooped += clearedPoops;
    this.state.poops = [];
    this.state.poopCount = 0;
    this.state.hygiene = this.clamp(this.state.hygiene + 45);
    this.state.happiness = this.clamp(this.state.happiness + 8);
    void this.save();
    this.notify();

    if (clearedPoops > 0) {
      return {
        success: true,
        clearedPoops,
        message: `✨ 洗得亮晶晶！清掉 ${clearedPoops} 坨大便，清潔度大幅提升！`
      };
    }
    return {
      success: true,
      clearedPoops: 0,
      message: '✨ 泡泡澡洗完囉！香噴噴超舒服！'
    };
  }

  /** 💩 直接在指定地板比例座標生成 1 坨大便並寫入 IndexedDB */
  spawnPoopAt(rx: number, ry: number): PoopPosition | null {
    if (this.state.poops.length >= MAX_POOP_COUNT) {
      return null;
    }
    const clampedRx = Math.max(0.12, Math.min(0.88, rx));
    const clampedRy = Math.max(0.72, Math.min(0.92, ry));
    const poop: PoopPosition = {
      id: `poop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      rx: clampedRx,
      ry: clampedRy,
      createdAt: Date.now()
    };
    this.state.poops.push(poop);
    this.state.poopCount = this.state.poops.length;
    void this.save();
    this.notify();
    return poop;
  }

  /** 🧹 直接點擊地板上的單坨大便鏟除（有機率獲得 +2~5 金幣勤勞獎勵） */
  cleanSinglePoop(poopId: string): ActionResult & { bonusCoins?: number } {
    const idx = this.state.poops.findIndex((p) => p.id === poopId);
    if (idx === -1) {
      return { success: false, message: '這坨大便已經清掉囉！' };
    }
    this.state.poops.splice(idx, 1);
    this.state.poopCount = this.state.poops.length;
    this.state.stats.poopsScooped += 1;
    this.state.hygiene = this.clamp(this.state.hygiene + 12);

    // 60% 機率獲得勤勞鏟屎獎勵 +2 ~ 5 金幣
    let bonusCoins = 0;
    if (Math.random() < 0.6) {
      bonusCoins = 2 + Math.floor(Math.random() * 4);
      this.state.coins += bonusCoins;
    }

    void this.save();
    this.notify();
    return {
      success: true,
      clearedPoops: 1,
      bonusCoins,
      message:
        bonusCoins > 0
          ? `🧹 鏟屎成功！清潔 +12，勤勞獎勵 +${bonusCoins} 🪙！`
          : '🧹 鏟屎成功！地板變乾淨了（清潔 +12）'
    };
  }

  /** 🧼 保留既有立即清理 API（供相容使用） */
  clean(): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: '狗狗睡著了，別在睡夢中幫牠洗澡啦！' };
    }
    return this.finishScrubBath();
  }

  /** 🎾 玩耍（若處於孤單狀態會拒絕；解鎖傳說彈力黃金球心情補滿 + 機率撿金幣！） */
  play(): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: '狗狗還在睡覺呢，先開燈吧！' };
    }
    if (this.state.isLonely) {
      return { success: false, message: '狗狗覺得好孤單不想玩球…請先按住牠安撫 3 秒吧 😢' };
    }
    if (this.state.health < 30) {
      return { success: false, message: '狗狗生病沒力氣，先幫牠治療吧！' };
    }
    if (this.state.hunger < 15) {
      return { success: false, message: '肚子太餓跑不動了，先餵牠吃飯吧！' };
    }

    const hasGolden = this.hasGoldenBall();
    this.state.hunger = this.clamp(this.state.hunger - 6);
    this.state.hygiene = this.clamp(this.state.hygiene - 4);

    if (hasGolden) {
      this.state.happiness = 100;
      // 50% 機率在玩耍後額外撿到 5 ~ 15 金幣
      let bonusCoins = 0;
      if (Math.random() < 0.5) {
        bonusCoins = 5 + Math.floor(Math.random() * 11);
        this.state.coins += bonusCoins;
      }
      void this.save();
      this.notify();
      return {
        success: true,
        message:
          bonusCoins > 0
            ? `✨ 傳說黃金球！心情補滿 100，還撿到 +${bonusCoins} 🪙！`
            : '✨ 傳說黃金球閃耀出擊！心情直接補滿 100！'
      };
    }

    const playGain = this.state.currentRoom === 'sunroom' ? 28 : 24;
    this.state.happiness = this.clamp(this.state.happiness + playGain);
    void this.save();
    this.notify();
    return {
      success: true,
      floatingTexts: [{ text: `+${playGain} 心情`, tone: 'good' }],
      message: `接網球超開心！心情值 +${playGain}`
    };
  }

  /** 💉 治療 */
  heal(): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: '先開燈叫醒狗狗再打針吧！' };
    }
    if (this.state.health >= 95) {
      return { success: false, message: '狗狗現在頭好壯壯，不需要打針喔！' };
    }
    this.state.health = this.clamp(this.state.health + 45);
    this.state.happiness = this.clamp(this.state.happiness - 3);
    void this.save();
    this.notify();
    return { success: true, message: '勇敢打完針，健康值大幅恢復！' };
  }

  /** 💡 關燈睡覺 / 開燈起床（皇家黃金狗城堡睡醒可額外獲得 +5~10 好夢零用錢！） */
  toggleSleep(): ActionResult {
    const wasSleeping = this.state.isSleeping;
    this.state.isSleeping = !wasSleeping;

    let bonusCoins = 0;
    if (wasSleeping) {
      // 記錄醒來時間：接下來 2 小時精神飽滿，深夜也不會一直掛著想睡氣泡
      this.state.wokeUpAt = Date.now();
      if (this.state.currentBed === 'castle') {
        bonusCoins = 5 + Math.floor(Math.random() * 6);
        this.state.coins += bonusCoins;
      }
    }

    void this.save();
    this.notify();

    if (this.state.isSleeping) {
      return { success: true, message: '晚安囉～狗狗走回小窩進入睡眠恢復模式' };
    }
    if (bonusCoins > 0) {
      return {
        success: true,
        message: `👑 早安！在黃金城堡做了好夢，獲得 +${bonusCoins} 🪙 好夢零用錢！`
      };
    }
    return { success: true, message: '早安！伸個懶腰精神滿滿～' };
  }

  /** 🐾 直接點擊寵物摸摸（解鎖啾啾骨頭玩具額外 +2；主動撒嬌時雙倍加成！） */
  petTouch(isSeekingAttention = false): ActionResult {
    if (this.state.isSleeping) {
      return { success: true, message: 'Zzz... 睡夢中微微搖了搖尾巴' };
    }
    this.ensureDailyTasksCurrent();
    this.state.dailyTasks.petCount += 1;
    this.state.stats.pets += 1;
    const baseGain = 5 + (this.hasSqueakyToy() ? 2 : 0);
    const sunroomMult = this.state.currentRoom === 'sunroom' ? 1.15 : 1;
    const gain = Math.round((isSeekingAttention ? baseGain * 2 : baseGain) * sunroomMult);
    this.state.happiness = this.clamp(this.state.happiness + gain);
    void this.save();
    this.notify();
    if (isSeekingAttention) {
      return {
        success: true,
        floatingTexts: [{ text: `+${gain} 心情`, tone: 'good' }],
        message: `💖 回應撒嬌雙倍開心！心情 +${gain}`
      };
    }
    return {
      success: true,
      floatingTexts: [{ text: `+${gain} 心情`, tone: 'good' }],
      message: this.hasSqueakyToy()
        ? `🧸 啾啾！摸摸頭超開心！心情 +${gain}`
        : `摸摸頭好開心！心情 +${gain}`
    };
  }

  /** 🖐️ 按住撫摸持續每 1 秒增加心情值（翻肚肚撒嬌狀態額外提升心情！） */
  petHoldTick(isBellyRub = false): ActionResult {
    if (this.state.isSleeping) {
      return { success: false, message: 'Zzz... 熟睡中' };
    }
    this.ensureDailyTasksCurrent();
    this.state.dailyTasks.petCount += 1;
    const base = isBellyRub ? 7 : 4;
    const gain = base + (this.hasSqueakyToy() ? 2 : 0);
    this.state.happiness = this.clamp(this.state.happiness + gain);
    void this.save();
    this.notify();
    return {
      success: true,
      floatingTexts: [{ text: `+${gain} 心情`, tone: 'good' }],
      message: isBellyRub
        ? `🥰 翻肚肚撒嬌超享受！心情大幅 +${gain}`
        : `🖐️ 舒服地享受撫摸中～ 心情 +${gain}`
    };
  }

  // ==================== 小遊戲與多分類寵物雜貨店 ====================

  /** 檢查目前是否可以進入指定的小遊戲 */
  canPlayMiniGame(gameId: MiniGameId = 'catch'): ActionResult {
    const config = getMiniGameConfig(gameId);
    if (config.location === 'park') {
      // 公園小遊戲和散步一樣的出門條件
      const outdoor = this.canGoOutdoor();
      if (!outdoor.success) return outdoor;
      if (!config.sceneKey) {
        return { success: false, message: `${config.emoji} ${config.title}還在製作中，敬請期待！` };
      }
      return { success: true, message: `🌳 出發去公園玩${config.title}！` };
    }
    if (this.state.isLonely) {
      return { success: false, message: '狗狗覺得好孤單…請先按住牠安撫 3 秒吧 😢' };
    }
    if (this.state.isSleeping || this.state.health < 30) {
      return { success: false, message: '寵物現在無法玩遊戲（請先喚醒或治療）' };
    }
    if (!config.sceneKey) {
      return { success: false, message: `${config.emoji} ${config.title}還在製作中，敬請期待！` };
    }
    if (gameId === 'memory' && this.getSeenEncounters().length < MEMORY_UNLOCK_SEEN_COUNT) {
      return {
        success: false,
        message: `🧩 先去公園散步，認識 ${MEMORY_UNLOCK_SEEN_COUNT} 位新朋友才能玩翻牌喔！`
      };
    }
    if (gameId === 'bubble' && this.getBubblePlaysLeft() <= 0) {
      return { success: false, message: '🫧 今天的泡泡已經戳完了，明天再來玩吧！' };
    }
    return { success: true, message: `準備開始${config.title}！` };
  }

  /** 泡泡戳戳樂今日剩餘次數 */
  getBubblePlaysLeft(): number {
    const playedToday = this.state.bubblePlaysDate === this.getTodayKey() ? this.state.bubblePlaysToday : 0;
    return Math.max(0, BUBBLE_DAILY_LIMIT - playedToday);
  }

  /** 小遊戲結算：依各遊戲設定換算金幣與數值，並更新最佳紀錄 */
  applyMiniGameReward(gameId: MiniGameId, score: number): MiniGameSummary {
    const config = getMiniGameConfig(gameId);
    const safeScore = Math.max(0, Math.floor(score));
    const baseCoins = Math.floor(safeScore / config.coinDivisor);
    const coinMult =
      (this.state.unlockedItems.luckyCollar ? 1.2 : 1) *
      (this.state.currentRoom === 'space' ? 1.15 : 1);
    const earnedCoins = Math.round(baseCoins * coinMult);
    this.state.stats.miniGamesPlayed += 1;

    this.state.coins = Math.max(0, this.state.coins + earnedCoins);
    this.state.happiness = this.clamp(this.state.happiness + config.happinessDelta);
    this.state.hunger = this.clamp(this.state.hunger + config.hungerDelta);
    this.state.hygiene = this.clamp(this.state.hygiene + config.hygieneDelta);

    // 公園小遊戲也算完成今日「外出散步」
    if (config.location === 'park') {
      this.ensureDailyTasksCurrent();
      this.state.dailyTasks.walkCount += 1;
      this.state.lastWalkAt = Date.now();
    }

    if (gameId === 'bubble') {
      const today = this.getTodayKey();
      if (this.state.bubblePlaysDate !== today) {
        this.state.bubblePlaysDate = today;
        this.state.bubblePlaysToday = 0;
      }
      this.state.bubblePlaysToday += 1;
    }

    if (!this.state.miniGameBest) this.state.miniGameBest = {};
    const prevBest = this.state.miniGameBest[gameId] ?? 0;
    const isNewRecord = safeScore > prevBest;
    if (isNewRecord) {
      this.state.miniGameBest[gameId] = safeScore;
      if (prevBest > 0) this.addDiary('🎮', `「${config.title}」刷新紀錄 ${safeScore} 分！`);
    }

    void this.save();
    this.notify();

    return {
      gameId,
      score: safeScore,
      earnedCoins,
      totalCoins: this.state.coins,
      bestScore: Math.max(prevBest, safeScore),
      isNewRecord
    };
  }

  /** 為自動掃地機器人充電（花費 10 金幣補回 3 次清理額度） */
  rechargeRobot(): ActionResult {
    if (!this.state.unlockedItems.robotVacuum) {
      return { success: false, message: '尚未購買自動掃地機器人喔！' };
    }
    if (this.state.robotCharges >= ROBOT_MAX_CHARGES) {
      return { success: false, message: '掃地機器人電力滿格中（3/3）！' };
    }
    if (this.state.coins < ROBOT_RECHARGE_COST) {
      return { success: false, message: '金幣不足 10 枚，無法幫掃地機器人充電！' };
    }
    this.state.coins -= ROBOT_RECHARGE_COST;
    this.state.robotCharges = ROBOT_MAX_CHARGES;
    this.runRobotVacuumCheck(Date.now());
    void this.save();
    this.notify();
    return {
      success: true,
      message: '🧹 掃地機器人充電完成！恢復 3 次自動清理'
    };
  }

  /** 購買商店商品（支援美食點心、日常護理、傳奇玩具三大類） */
  buyShopItem(itemId: ShopItemId): ActionResult {
    // 1. 傳奇玩具：傳說彈力黃金球需同時通過 3 項門檻
    if (itemId === 'goldenBall') {
      const status = this.getGoldenBallStatus();
      if (status.unlocked) {
        return { success: false, message: '已經解鎖傳說彈力黃金球囉！' };
      }
      if (!status.canBuy) {
        const missing: string[] = [];
        if (!status.hasCoins) missing.push(`需 ${status.requiredCoins} 金幣`);
        if (!status.hasDays) missing.push(`陪伴達 ${status.requiredDays} 天 (目前第 ${status.days} 天)`);
        if (!status.hasMoodHealth) missing.push('心情與健康需 ≥ 90');
        return {
          success: false,
          lockedShake: true,
          message: `🔒 尚未達成解鎖條件：${missing.join(' / ')}`
        };
      }
      this.state.coins -= SHOP_PRICES.goldenBall;
      this.state.unlockedItems.goldenBall = true;
      void this.save();
      this.notify();
      return {
        success: true,
        message: '🏆 傳說彈力黃金球解鎖！玩耍將變金球並補滿心情！'
      };
    }

    // 2. 其他永久傳奇玩具
    if (itemId === 'squeakyToy') {
      if (this.state.unlockedItems.squeakyToy) {
        return { success: false, message: '已經擁有啾啾骨頭玩具囉！' };
      }
      if (this.state.coins < SHOP_PRICES.squeakyToy) {
        return { success: false, lockedShake: true, message: '金幣不足，快去玩小遊戲賺錢吧！' };
      }
      this.state.coins -= SHOP_PRICES.squeakyToy;
      this.state.unlockedItems.squeakyToy = true;
      void this.save();
      this.notify();
      return {
        success: true,
        message: '🧸 解鎖啾啾骨頭玩具！摸頭額外 +2 心情並發出啾啾聲！'
      };
    }

    if (itemId === 'autoFeeder') {
      if (this.state.unlockedItems.autoFeeder) {
        return { success: false, message: '已經擁有智慧定時餵食器囉！' };
      }
      if (this.state.coins < SHOP_PRICES.autoFeeder) {
        return { success: false, lockedShake: true, message: '金幣不足，快去玩小遊戲賺錢吧！' };
      }
      this.state.coins -= SHOP_PRICES.autoFeeder;
      this.state.unlockedItems.autoFeeder = true;
      void this.save();
      this.notify();
      return {
        success: true,
        message: '🥣 解鎖智慧定時餵食器！日常飽食度下降速度減半！'
      };
    }

    if (itemId === 'luckyCollar') {
      if (this.state.unlockedItems.luckyCollar) {
        return { success: false, message: '已經擁有招財幸運鈴鐺囉！' };
      }
      if (this.state.coins < SHOP_PRICES.luckyCollar) {
        return { success: false, lockedShake: true, message: '金幣不足，快去玩小遊戲賺錢吧！' };
      }
      this.state.coins -= SHOP_PRICES.luckyCollar;
      this.state.unlockedItems.luckyCollar = true;
      void this.save();
      this.notify();
      return {
        success: true,
        message: '🔔 解鎖招財幸運鈴鐺！小遊戲與散步金幣額外 +20%！'
      };
    }

    if (itemId === 'robotVacuum') {
      if (this.state.unlockedItems.robotVacuum) {
        return this.rechargeRobot();
      }
      if (this.state.coins < SHOP_PRICES.robotVacuum) {
        return { success: false, lockedShake: true, message: '金幣不足，快去玩小遊戲賺錢吧！' };
      }
      this.state.coins -= SHOP_PRICES.robotVacuum;
      this.state.unlockedItems.robotVacuum = true;
      this.state.robotCharges = ROBOT_MAX_CHARGES;
      this.runRobotVacuumCheck(Date.now());
      void this.save();
      this.notify();
      return {
        success: true,
        message: '🧹 自動掃地機器人上工！大便超過 10 分鐘會自動清理！'
      };
    }

    // 3. 消耗品檢查金幣
    const price = SHOP_PRICES[itemId];
    if (this.state.coins < price) {
      return { success: false, message: '金幣不足，快去玩小遊戲賺錢吧！' };
    }
    this.state.coins -= price;

    // 活力能量飲與幸運扭蛋禮盒：即使正在睡覺也能直接開啟使用
    if (itemId === 'energyDrink' || itemId === 'luckyBox') {
      return this.applyConsumableEffect(itemId, false);
    }

    // 其他消耗品：若正在睡覺則貼心存入背包，清醒時直接享用
    if (this.state.isSleeping) {
      this.state.inventory[itemId] += 1;
      void this.save();
      this.notify();
      return {
        success: true,
        message: `狗狗正在睡覺，道具已存入背包（目前 ×${this.state.inventory[itemId]}）`
      };
    }

    return this.applyConsumableEffect(itemId, false);
  }

  /** 使用背包內存放的消耗品 */
  useInventoryItem(itemId: ConsumableItemId): ActionResult {
    if (this.state.inventory[itemId] <= 0) {
      return { success: false, message: '背包裡沒有這個道具囉！' };
    }
    if (itemId !== 'energyDrink' && itemId !== 'luckyBox' && this.state.isSleeping) {
      return { success: false, message: '狗狗還在睡覺，先開燈再使用吧！' };
    }
    return this.applyConsumableEffect(itemId, true);
  }

  /** 套用各消耗品的實際數值與房間特效 */
  private applyConsumableEffect(itemId: ConsumableItemId, fromBag: boolean): ActionResult {
    if (fromBag) {
      this.state.inventory[itemId] = Math.max(0, this.state.inventory[itemId] - 1);
    }

    let res: ActionResult;
    const mealSync = this.isMealSyncTime();
    const foodMult = (mealSync ? 1.2 : 1) * (this.state.currentRoom === 'cafe' ? 1.15 : 1);

    switch (itemId) {
      case 'dogBiscuit': {
        const h = Math.round(12 * foodMult);
        const m = Math.round(10 * foodMult);
        this.state.hunger = this.clamp(this.state.hunger + h);
        this.state.happiness = this.clamp(this.state.happiness + m);
        res = {
          success: true,
          mealSync,
          message: mealSync
            ? `🍽️ 和主人一起吃蜂蜜起司餅乾！飽食 +${h}、心情 +${m} (+20%)`
            : '🍪 咔滋咔滋！蜂蜜起司餅乾：飽食 +12、心情 +10',
          triggerRoomAction: 'feed'
        };
        break;
      }
      case 'dentalBone': {
        const h = Math.round(15 * foodMult);
        this.state.hunger = this.clamp(this.state.hunger + h);
        this.state.hygiene = this.clamp(this.state.hygiene + 10);
        res = {
          success: true,
          mealSync,
          message: mealSync
            ? `🍽️ 和主人一起吃潔牙骨！飽食 +${h}、清潔 +10 (+20%)`
            : '🦴 啃潔牙骨！飽食 +15、清潔 +10',
          triggerRoomAction: 'feed'
        };
        break;
      }
      case 'puppuccino': {
        const h = Math.round(10 * foodMult);
        const m = Math.round(28 * foodMult);
        this.state.hunger = this.clamp(this.state.hunger + h);
        this.state.happiness = this.clamp(this.state.happiness + m);
        res = {
          success: true,
          mealSync,
          message: mealSync
            ? `🍽️ 下午茶奶泡杯！飽食 +${h}、心情 +${m} (+20%)`
            : '🍦 舔光狗狗奶泡杯！飽食 +10、心情 +28',
          triggerRoomAction: 'feed'
        };
        break;
      }
      case 'chickenJerky': {
        const h = Math.round(30 * foodMult);
        const m = Math.round(12 * foodMult);
        this.state.hunger = this.clamp(this.state.hunger + h);
        this.state.happiness = this.clamp(this.state.happiness + m);
        this.state.health = this.clamp(this.state.health + 8);
        res = {
          success: true,
          mealSync,
          message: mealSync
            ? `🍽️ 香噴噴炭烤雞肉乾！飽食 +${h}、心情 +${m}、健康 +8 (+20%)`
            : '🍗 炭烤雞肉乾！飽食 +30、心情 +12、健康 +8',
          triggerRoomAction: 'feed'
        };
        break;
      }
      case 'salmonSushi': {
        const h = Math.round(35 * foodMult);
        this.state.hunger = this.clamp(this.state.hunger + h);
        this.state.health = this.clamp(this.state.health + 22);
        this.state.hygiene = this.clamp(this.state.hygiene + 10);
        res = {
          success: true,
          mealSync,
          message: mealSync
            ? `🍽️ 鮮美鮭魚壽司！飽食 +${h}、健康 +22、清潔 +10 (+20%)`
            : '🍣 鮭魚鮮食壽司！毛色亮晶晶：飽食 +35、健康 +22、清潔 +10',
          triggerRoomAction: 'feed'
        };
        break;
      }
      case 'steak': {
        const h = Math.round(60 * foodMult);
        const m = Math.round(25 * foodMult);
        this.state.hunger = this.clamp(this.state.hunger + h);
        this.state.happiness = this.clamp(this.state.happiness + m);
        res = {
          success: true,
          mealSync,
          message: mealSync
            ? `🍽️ 和主人一起吃戰斧牛排！飽食 +${h}、心情 +${m} (+20%)`
            : '🥩 享用頂級戰斧牛排！飽食 +60、心情 +25',
          triggerRoomAction: 'feed'
        };
        break;
      }
      case 'pumpkinSoup': {
        const h = Math.round(50 * foodMult);
        const m = Math.round(15 * foodMult);
        this.state.hunger = this.clamp(this.state.hunger + h);
        this.state.health = this.clamp(this.state.health + 30);
        this.state.happiness = this.clamp(this.state.happiness + m);
        res = {
          success: true,
          mealSync,
          message: mealSync
            ? `🍽️ 暖心南瓜嫩雞燉湯！飽食 +${h}、健康 +30、心情 +${m} (+20%)`
            : '🍲 南瓜嫩雞燉湯！飽食 +50、健康 +30、心情 +15',
          triggerRoomAction: 'feed'
        };
        break;
      }
      case 'cake': {
        const h = Math.round(40 * foodMult);
        const m = Math.round(40 * foodMult);
        this.state.hunger = this.clamp(this.state.hunger + h);
        this.state.happiness = this.clamp(this.state.happiness + m);
        this.state.health = this.clamp(this.state.health + 40);
        res = {
          success: true,
          mealSync,
          message: mealSync
            ? `🍽️ 和主人共享豪華蛋糕！飽食 +${h}、心情 +${m}、健康 +40！`
            : '🎂 豪華寵物蛋糕！飽食／心情／健康全部 +40！',
          triggerRoomAction: 'cake'
        };
        break;
      }
      case 'wagyuFeast': {
        this.state.hunger = 100;
        this.state.happiness = 100;
        this.state.health = 100;
        res = {
          success: true,
          mealSync,
          message: '🍱 皇家和牛御膳！飽食／心情／健康全部補滿 100！',
          triggerRoomAction: 'cake'
        };
        break;
      }
      case 'bathBomb':
        this.state.hygiene = 100;
        this.state.cleanBuffUntil = Date.now() + 2 * 60 * 60 * 1000;
        res = {
          success: true,
          message: '🫧 香氛泡泡浴！清潔補滿 100，2 小時內減緩變髒！',
          triggerRoomAction: 'clean'
        };
        break;
      case 'groomingSpa':
        this.state.hygiene = 100;
        this.state.happiness = this.clamp(this.state.happiness + 35);
        this.state.cleanBuffUntil = Date.now() + 4 * 60 * 60 * 1000;
        res = {
          success: true,
          message: '🧖 頂級美容 SPA！清潔滿百、心情 +35，4 小時內減緩變髒！',
          triggerRoomAction: 'clean'
        };
        break;
      case 'trainingManual': {
        const skillNames = SKILL_NAMES;
        const unfinished = SKILL_IDS.filter((id) => this.state.skills[id] < 100);
        if (unfinished.length > 0) {
          const picked = unfinished[Math.floor(Math.random() * unfinished.length)];
          this.state.skills[picked] = this.clamp(this.state.skills[picked] + 20);
          res = {
            success: true,
            message: `📘 才藝特訓完成！「${skillNames[picked]}」熟練度 +20%（目前 ${this.state.skills[picked]}%）`,
            triggerRoomAction: 'play'
          };
        } else {
          this.state.happiness = this.clamp(this.state.happiness + 30);
          res = {
            success: true,
            message: '📘 全部才藝已滿級！複習特訓心情 +30！',
            triggerRoomAction: 'play'
          };
        }
        break;
      }
      case 'energyDrink':
        this.state.isSleeping = false;
        this.state.wokeUpAt = Date.now();
        this.state.health = this.clamp(this.state.health + 30);
        this.state.happiness = this.clamp(this.state.happiness + 12);
        res = {
          success: true,
          message: '⚡ 活力能量飲！精神飽滿醒來，健康 +30！',
          triggerRoomAction: 'heal'
        };
        break;
      case 'luckyBox': {
        const roll = Math.random();
        if (roll < 0.25) {
          const bonus = 40 + Math.floor(Math.random() * 46); // 40 ~ 85 金幣
          this.state.coins += bonus;
          res = {
            success: true,
            bonusCoins: bonus,
            message: `🎁 幸運扭蛋開出金幣大紅包！獲得 +${bonus} 🪙！`
          };
        } else if (roll < 0.4) {
          const grandPool: Array<{ id: ConsumableItemId; name: string }> = [
            { id: 'wagyuFeast', name: '🍱 皇家和牛御膳' },
            { id: 'cake', name: '🎂 豪華寵物蛋糕' }
          ];
          const pick = grandPool[Math.floor(Math.random() * grandPool.length)];
          this.state.inventory[pick.id] += 1;
          res = {
            success: true,
            message: `🎁 超級大獎！開出 ${pick.name} ×1（已存入背包）`
          };
        } else {
          const normalPool: Array<{ id: ConsumableItemId; name: string }> = [
            { id: 'puppuccino', name: '🍦 狗狗奶泡杯' },
            { id: 'chickenJerky', name: '🍗 炭烤雞肉乾' },
            { id: 'salmonSushi', name: '🍣 鮭魚鮮食壽司' },
            { id: 'steak', name: '🥩 頂級戰斧牛排' },
            { id: 'pumpkinSoup', name: '🍲 南瓜嫩雞燉湯' },
            { id: 'groomingSpa', name: '🧖 頂級美容 SPA 券' },
            { id: 'trainingManual', name: '📘 才藝特訓手冊' }
          ];
          const pick = normalPool[Math.floor(Math.random() * normalPool.length)];
          this.state.inventory[pick.id] += 1;
          res = {
            success: true,
            message: `🎁 扭蛋驚喜！獲得 ${pick.name} ×1（已存入背包）`
          };
        }
        break;
      }
      case 'medicine':
      default:
        this.state.health = 100;
        res = {
          success: true,
          message: '💊 特效營養劑！健康補滿 100 並解除生病！',
          triggerRoomAction: 'heal'
        };
        break;
    }

    void this.save();
    this.notify();
    return res;
  }

  destroy(): void {
    if (this.tickTimerId !== null) {
      window.clearInterval(this.tickTimerId);
      this.tickTimerId = null;
    }
  }
}
