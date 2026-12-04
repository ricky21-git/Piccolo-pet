import { getActiveHoliday } from './holidays';
import { isPartyHatSeason } from './newYear';
import { OUTFIT_MISSING_FRAMES } from './outfitSheetLayout';

/** 服裝 ID（'none' = 脫掉、原本造型） */
export type OutfitId =
  | 'none'
  | 'bandana'
  | 'harness'
  | 'raincoat'
  | 'sailor'
  | 'sporty'
  | 'bee'
  | 'dino'
  | 'tartan'
  | 'space'
  | 'royal'
  | 'santa'
  | 'partyhat';

/** 服裝分類（商店 / 衣櫃標籤用） */
export type OutfitCategory = 'basic' | 'daily' | 'sport' | 'cosplay' | 'luxury';

/** 對應寵物材質的圖集群組：pet = main（8 格）、pet_extra = extra（4 格） */
export type OutfitSheetGroup = 'main' | 'extra';

export interface OutfitConfig {
  id: OutfitId;
  name: string;
  description: string;
  /** 商店價格（金幣），'none' 為 0 */
  price: number;
  category: OutfitCategory;
  /** 衣櫃 / 商店卡片上的小圖示 */
  icon: string;
  /** Phaser 材質 key（'none' 為 null） */
  textureKey: { main: string; extra: string } | null;
  /** 期間限定：只在 isOnSale() 為 true 時上架（買了之後一直留在衣櫃） */
  limited?: OutfitLimitedSale;
  /** 帽子等頭頂配件高出狗狗頭頂的距離（世界座標），頭上的想法泡泡會往上讓開 */
  headroom?: number;
}

export interface OutfitLimitedSale {
  /** 商店標籤，例如「🎄 12 月限定」 */
  label: string;
  isOnSale: () => boolean;
}

export const OUTFIT_CATEGORY_LABELS: Record<OutfitCategory, string> = {
  basic: '基本',
  daily: '日常',
  sport: '運動',
  cosplay: '變裝',
  luxury: '尊爵'
};

function textureKeys(id: OutfitId): { main: string; extra: string } {
  return { main: `outfit_${id}_main`, extra: `outfit_${id}_extra` };
}

/** 13 筆服裝選項（含 'none' 原本造型、12 月限定聖誕帽與跨年限定派對帽），價格對齊現有金幣經濟（小遊戲一局約 50~150 🪙） */
export const OUTFIT_CONFIGS: readonly OutfitConfig[] = [
  {
    id: 'none',
    name: '原本造型',
    description: '什麼都不穿，最自然的 Piccolo',
    price: 0,
    category: 'basic',
    icon: '🐕',
    textureKey: null
  },
  {
    id: 'bandana',
    name: '紅色小領巾',
    description: '經典紅領巾配上小鈴鐺，散步時叮叮噹噹',
    price: 50,
    category: 'daily',
    icon: '🧣',
    textureKey: textureKeys('bandana')
  },
  {
    id: 'harness',
    name: '騎士胸背帶',
    description: '帥氣皮革胸背帶，走路抬頭挺胸',
    price: 80,
    category: 'daily',
    icon: '🦺',
    textureKey: textureKeys('harness')
  },
  {
    id: 'raincoat',
    name: '黃色小雨衣',
    description: '下雨天也不怕，連帽亮黃小雨衣',
    price: 120,
    category: 'daily',
    icon: '🧥',
    textureKey: textureKeys('raincoat')
  },
  {
    id: 'sailor',
    name: '海軍水手服',
    description: '藍白條紋配紅領結，可愛小水手',
    price: 150,
    category: 'cosplay',
    icon: '⚓',
    textureKey: textureKeys('sailor')
  },
  {
    id: 'sporty',
    name: '運動背心頭帶',
    description: '吸汗頭帶加運動背心，跑步特別有勁',
    price: 180,
    category: 'sport',
    icon: '🏃',
    textureKey: textureKeys('sporty')
  },
  {
    id: 'bee',
    name: '小蜜蜂毛衣',
    description: '黃黑條紋毛衣，嗡嗡嗡～',
    price: 220,
    category: 'cosplay',
    icon: '🐝',
    textureKey: textureKeys('bee')
  },
  {
    id: 'dino',
    name: '恐龍刺背心',
    description: '背上一排小尖刺，變身小恐龍',
    price: 260,
    category: 'cosplay',
    icon: '🦖',
    textureKey: textureKeys('dino')
  },
  {
    id: 'tartan',
    name: '蘇格蘭格紋披風',
    description: '紅綠格紋披風，英倫紳士風',
    price: 300,
    category: 'luxury',
    icon: '🏴',
    textureKey: textureKeys('tartan')
  },
  {
    id: 'space',
    name: '太空戰甲背心',
    description: '銀色戰甲閃著藍光，準備發射！',
    price: 400,
    category: 'cosplay',
    icon: '🚀',
    textureKey: textureKeys('space')
  },
  {
    id: 'royal',
    name: '皇家絲絨披肩',
    description: '金邊酒紅絲絨披肩，Piccolo 陛下駕到',
    price: 500,
    category: 'luxury',
    icon: '👑',
    textureKey: textureKeys('royal')
  },
  {
    id: 'santa',
    name: '聖誕帽小紅領',
    description: '毛球聖誕帽配白毛邊小紅領，叮叮噹聖誕限定',
    price: 120,
    category: 'cosplay',
    icon: '🎅',
    textureKey: textureKeys('santa'),
    limited: { label: '🎄 12 月限定', isOnSale: () => getActiveHoliday() === 'christmas' },
    headroom: 18
  },
  {
    id: 'partyhat',
    name: '派對帽小領結',
    description: '點點派對尖帽配金色小領結，一起熱熱鬧鬧跨年',
    price: 120,
    category: 'cosplay',
    icon: '🎉',
    textureKey: textureKeys('partyhat'),
    limited: { label: '🎉 12/26～1/7 限定', isOnSale: () => isPartyHatSeason() },
    headroom: 26
  }
];

/** 服裝現在有沒有上架（一般服裝永遠上架，期間限定的看日期） */
export function isOutfitOnSale(outfit: OutfitConfig): boolean {
  return !outfit.limited || outfit.limited.isOnSale();
}

const OUTFIT_IDS = new Set<string>(OUTFIT_CONFIGS.map((o) => o.id));

export function isOutfitId(id: unknown): id is OutfitId {
  return typeof id === 'string' && OUTFIT_IDS.has(id);
}

export function getOutfitConfig(id: string): OutfitConfig {
  return OUTFIT_CONFIGS.find((o) => o.id === id) ?? OUTFIT_CONFIGS[0];
}

/** 取得服裝圖集的公開路徑（支援子路徑部署與 PWA precache） */
export function getOutfitAssetUrl(id: OutfitId, group: OutfitSheetGroup): string {
  return `${import.meta.env.BASE_URL}assets/outfits/outfit_${id}_${group}.png`;
}

/** 該服裝是否有畫這個姿勢（缺少的姿勢會改顯示原本狗狗） */
export function outfitHasFrame(id: OutfitId, group: OutfitSheetGroup, frame: number): boolean {
  const missing = OUTFIT_MISSING_FRAMES[id]?.[group];
  return !missing || !missing.includes(frame);
}
