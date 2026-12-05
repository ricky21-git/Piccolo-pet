import type { PetState } from '../types/pet';
import { ENCOUNTER_CONFIGS } from './encounters';
import { MINI_GAME_CONFIGS } from './miniGames';
import { OUTFIT_CONFIGS } from './outfits';
import { ROOM_HOTSPOTS } from './roomHotspots';
import { ROOM_THEMES } from './rooms';
import { getRunBuddyCandidates } from './runBuddies';
import { DOG_GIFTS } from './dogGifts';

/** 獎章分類（獎章牆的分區） */
export type BadgeGroup = 'companion' | 'care' | 'play' | 'explore' | 'collect';

export const BADGE_GROUPS: ReadonlyArray<{ key: BadgeGroup; title: string }> = [
  { key: 'companion', title: '💞 陪伴' },
  { key: 'care', title: '🧸 照顧' },
  { key: 'play', title: '🎾 玩耍' },
  { key: 'explore', title: '🌳 探索' },
  { key: 'collect', title: '🎁 收藏' }
];

/** 計算獎章進度需要的資料（由 PetManager 組好傳入） */
export interface BadgeContext {
  state: PetState;
  companionDays: number;
  masteredSkillCount: number;
}

export interface BadgeConfig {
  id: string;
  group: BadgeGroup;
  icon: string;
  name: string;
  /** 達成條件說明 */
  description: string;
  /** 進度目標值 */
  target: number;
  /** 領取獎勵金幣 */
  reward: number;
  /** 目前進度（會被截到 target） */
  progress: (ctx: BadgeContext) => number;
}

const TOTAL_ENCOUNTERS = ENCOUNTER_CONFIGS.length;
const TOTAL_OUTFITS = OUTFIT_CONFIGS.filter((o) => o.id !== 'none').length;
const TOTAL_ROOMS = ROOM_THEMES.length;
const TOTAL_HOTSPOTS = ROOM_HOTSPOTS.length;
const TOTAL_MINI_GAMES = MINI_GAME_CONFIGS.length;
const TOTAL_RUN_BUDDIES = getRunBuddyCandidates().length;
const HOTSPOT_IDS = new Set(ROOM_HOTSPOTS.map((h) => h.id));
const MINI_GAME_IDS = new Set<string>(MINI_GAME_CONFIGS.map((g) => g.id));
const DOG_GIFT_IDS = new Set(DOG_GIFTS.map((g) => g.id));

export const BADGE_CONFIGS: readonly BadgeConfig[] = [
  // ==================== 💞 陪伴 ====================
  {
    id: 'days_3',
    group: 'companion',
    icon: '🐾',
    name: '初次見面',
    description: '陪伴狗狗滿 3 天',
    target: 3,
    reward: 20,
    progress: (c) => c.companionDays
  },
  {
    id: 'days_14',
    group: 'companion',
    icon: '🏡',
    name: '好朋友',
    description: '陪伴狗狗滿 14 天',
    target: 14,
    reward: 60,
    progress: (c) => c.companionDays
  },
  {
    id: 'days_60',
    group: 'companion',
    icon: '💞',
    name: '一家人',
    description: '陪伴狗狗滿 60 天',
    target: 60,
    reward: 200,
    progress: (c) => c.companionDays
  },
  {
    id: 'streak_3',
    group: 'companion',
    icon: '📅',
    name: '天天見',
    description: '連續 3 天打開遊戲看狗狗',
    target: 3,
    reward: 20,
    progress: (c) => c.state.stats.bestLoginStreak
  },
  {
    id: 'streak_7',
    group: 'companion',
    icon: '🗓️',
    name: '一週不缺席',
    description: '連續 7 天打開遊戲看狗狗',
    target: 7,
    reward: 60,
    progress: (c) => c.state.stats.bestLoginStreak
  },
  {
    id: 'streak_30',
    group: 'companion',
    icon: '🏆',
    name: '全勤狗主人',
    description: '連續 30 天打開遊戲看狗狗',
    target: 30,
    reward: 300,
    progress: (c) => c.state.stats.bestLoginStreak
  },
  {
    id: 'night_owl',
    group: 'companion',
    icon: '🌙',
    name: '熬夜陪伴',
    description: '深夜狗狗撒嬌時摸摸牠',
    target: 1,
    reward: 30,
    progress: (c) => (c.state.hasNightBadge ? 1 : 0)
  },

  // ==================== 🧸 照顧 ====================
  {
    id: 'feed_30',
    group: 'care',
    icon: '🍖',
    name: '小廚師',
    description: '餵狗狗吃飯 30 次',
    target: 30,
    reward: 30,
    progress: (c) => c.state.stats.feeds
  },
  {
    id: 'feed_200',
    group: 'care',
    icon: '🍳',
    name: '狗狗大廚',
    description: '餵狗狗吃飯 200 次',
    target: 200,
    reward: 150,
    progress: (c) => c.state.stats.feeds
  },
  {
    id: 'pet_100',
    group: 'care',
    icon: '🤚',
    name: '摸摸專家',
    description: '摸狗狗的頭 100 次',
    target: 100,
    reward: 30,
    progress: (c) => c.state.stats.pets
  },
  {
    id: 'pet_1000',
    group: 'care',
    icon: '💖',
    name: '摸摸大師',
    description: '摸狗狗的頭 1000 次',
    target: 1000,
    reward: 200,
    progress: (c) => c.state.stats.pets
  },
  {
    id: 'bath_10',
    group: 'care',
    icon: '🛁',
    name: '香香狗',
    description: '完成泡泡浴 10 次',
    target: 10,
    reward: 40,
    progress: (c) => c.state.stats.baths
  },
  {
    id: 'poop_50',
    group: 'care',
    icon: '🧹',
    name: '鏟屎官',
    description: '鏟掉 50 坨大便',
    target: 50,
    reward: 50,
    progress: (c) => c.state.stats.poopsScooped
  },
  {
    id: 'skill_1',
    group: 'care',
    icon: '🎓',
    name: '小天才',
    description: '精通任 1 項才藝',
    target: 1,
    reward: 40,
    progress: (c) => c.masteredSkillCount
  },
  {
    id: 'skill_all',
    group: 'care',
    icon: '🎖️',
    name: '才藝全能',
    description: '精通任 4 項才藝',
    target: 4,
    reward: 200,
    progress: (c) => c.masteredSkillCount
  },
  {
    id: 'skill_master',
    group: 'care',
    icon: '🏆',
    name: '才藝大師',
    description: '精通全部 8 項才藝（含進階才藝）',
    target: 8,
    reward: 300,
    progress: (c) => c.masteredSkillCount
  },

  {
    id: 'english_50',
    group: 'care',
    icon: '🗣️',
    name: '會話新手',
    description: '英文會話練習累計答對 50 題',
    target: 50,
    reward: 60,
    progress: (c) => c.state.stats.englishCorrect
  },
  {
    id: 'english_300',
    group: 'care',
    icon: '🌍',
    name: '會話達人',
    description: '英文會話練習累計答對 300 題',
    target: 300,
    reward: 200,
    progress: (c) => c.state.stats.englishCorrect
  },

  // ==================== 🎾 玩耍 ====================
  {
    id: 'fetch_30',
    group: 'play',
    icon: '🎾',
    name: '接球好手',
    description: '丟玩具讓狗狗叼回 30 次',
    target: 30,
    reward: 30,
    progress: (c) => c.state.stats.fetches
  },
  {
    id: 'fetch_200',
    group: 'play',
    icon: '🥎',
    name: '追球狂熱',
    description: '丟玩具讓狗狗叼回 200 次',
    target: 200,
    reward: 150,
    progress: (c) => c.state.stats.fetches
  },
  {
    id: 'minigame_50',
    group: 'play',
    icon: '🕹️',
    name: '小遊戲常客',
    description: '玩小遊戲 50 次',
    target: 50,
    reward: 60,
    progress: (c) => c.state.stats.miniGamesPlayed
  },
  {
    id: 'minigame_all',
    group: 'play',
    icon: '🎮',
    name: '遊戲通',
    description: `${TOTAL_MINI_GAMES} 款小遊戲每款都玩過`,
    target: TOTAL_MINI_GAMES,
    reward: 100,
    progress: (c) => Object.keys(c.state.miniGameBest ?? {}).filter((id) => MINI_GAME_IDS.has(id)).length
  },
  {
    id: 'run_500',
    group: 'play',
    icon: '🏃',
    name: '長跑健將',
    description: '單次跑步跑滿 500 公尺',
    target: 500,
    reward: 60,
    progress: (c) => c.state.bestRunDistance ?? 0
  },
  {
    id: 'buddies_all',
    group: 'play',
    icon: '🐕',
    name: '跑步好夥伴',
    description: `和全部 ${TOTAL_RUN_BUDDIES} 隻狗狗都跑過步`,
    target: TOTAL_RUN_BUDDIES,
    reward: 150,
    progress: (c) => Object.values(c.state.runBuddyCounts ?? {}).filter((n) => n > 0).length
  },

  // ==================== 🌳 探索 ====================
  {
    id: 'walk_20',
    group: 'explore',
    icon: '🌳',
    name: '散步達人',
    description: '帶狗狗出門散步 20 次',
    target: 20,
    reward: 40,
    progress: (c) => c.state.stats.walks
  },
  {
    id: 'codex_15',
    group: 'explore',
    icon: '📖',
    name: '公園新朋友',
    description: '公園圖鑑收集 15 種',
    target: 15,
    reward: 40,
    progress: (c) => c.state.seenEncounters.length
  },
  {
    id: 'codex_all',
    group: 'explore',
    icon: '📚',
    name: '公園百科',
    description: `公園圖鑑全部 ${TOTAL_ENCOUNTERS} 種收集完成`,
    target: TOTAL_ENCOUNTERS,
    reward: 300,
    progress: (c) => c.state.seenEncounters.length
  },
  {
    id: 'hotspot_all',
    group: 'explore',
    icon: '🔍',
    name: '房間探險家',
    description: `找到全部 ${TOTAL_HOTSPOTS} 個房間互動熱點`,
    target: TOTAL_HOTSPOTS,
    reward: 120,
    progress: (c) => c.state.stats.hotspotsFound.filter((id) => HOTSPOT_IDS.has(id)).length
  },

  // ==================== 🎁 收藏 ====================
  {
    id: 'outfit_5',
    group: 'collect',
    icon: '👔',
    name: '小小時尚家',
    description: '擁有 5 套服裝',
    target: 5,
    reward: 50,
    progress: (c) => c.state.unlockedOutfits.filter((id) => id !== 'none').length
  },
  {
    id: 'outfit_all',
    group: 'collect',
    icon: '👑',
    name: '衣櫃滿滿',
    description: `收集全部 ${TOTAL_OUTFITS} 套服裝`,
    target: TOTAL_OUTFITS,
    reward: 200,
    progress: (c) => c.state.unlockedOutfits.filter((id) => id !== 'none').length
  },
  {
    id: 'room_all',
    group: 'collect',
    icon: '🏠',
    name: '房產大亨',
    description: `解鎖全部 ${TOTAL_ROOMS} 間房間`,
    target: TOTAL_ROOMS,
    reward: 200,
    progress: (c) => c.state.unlockedRooms.length
  },
  {
    id: 'castle',
    group: 'collect',
    icon: '🏰',
    name: '城堡主人',
    description: '擁有皇家黃金狗城堡小窩',
    target: 1,
    reward: 100,
    progress: (c) => (c.state.unlockedBeds.includes('castle') ? 1 : 0)
  },
  {
    id: 'legend_all',
    group: 'collect',
    icon: '🌟',
    name: '傳奇收藏家',
    description: '收集全部 5 種傳奇道具',
    target: 5,
    reward: 200,
    progress: (c) => Object.values(c.state.unlockedItems).filter(Boolean).length
  },
  {
    id: 'gift_10',
    group: 'collect',
    icon: '🎀',
    name: '狗狗的心意',
    description: '收下狗狗叼來的小禮物 10 次',
    target: 10,
    reward: 40,
    progress: (c) => c.state.stats.giftsReceived
  },
  {
    id: 'gift_all',
    group: 'collect',
    icon: '💎',
    name: '小寶藏收藏家',
    description: `收集全部 ${DOG_GIFTS.length} 種狗狗小禮物`,
    target: DOG_GIFTS.length,
    reward: 200,
    progress: (c) => c.state.foundDogGifts.filter((id) => DOG_GIFT_IDS.has(id)).length
  },
  {
    id: 'coins_1000',
    group: 'collect',
    icon: '💰',
    name: '小富翁',
    description: '同時持有 1000 金幣',
    target: 1000,
    reward: 50,
    progress: (c) => c.state.stats.maxCoins
  }
];

export function getBadgeConfig(id: string): BadgeConfig | undefined {
  return BADGE_CONFIGS.find((b) => b.id === id);
}
