/** 狗狗主動叼來的小禮物（圖片由 scripts/process_toys.py 從 raw_toys/gifts 產生） */

export type DogGiftRarity = 'common' | 'uncommon' | 'rare';

export interface DogGiftConfig {
  id: string;
  name: string;
  /** 訊息裡使用的小圖示 */
  icon: string;
  rarity: DogGiftRarity;
  /** 抽中權重（越大越常見） */
  weight: number;
  reward: { coins?: number; happiness?: number; luckyBox?: number };
}

const COMMON = { rarity: 'common', weight: 10, reward: { coins: 3, happiness: 4 } } as const;
const UNCOMMON = { rarity: 'uncommon', weight: 7, reward: { coins: 6, happiness: 8 } } as const;
const RARE = { rarity: 'rare', weight: 3 } as const;

export const DOG_GIFTS: readonly DogGiftConfig[] = [
  // 常見：院子和家裡隨手撿到的小東西
  { id: 'twig', name: '小樹枝', icon: '🌿', ...COMMON },
  { id: 'feather', name: '藍羽毛', icon: '🪶', ...COMMON },
  { id: 'sock', name: '舊襪子', icon: '🧦', ...COMMON },
  { id: 'leaf', name: '楓葉', icon: '🍁', ...COMMON },
  { id: 'pinecone', name: '松果', icon: '🌲', ...COMMON },
  { id: 'acorn', name: '橡實', icon: '🌰', ...COMMON },
  { id: 'pebble', name: '圓石頭', icon: '🪨', ...COMMON },
  { id: 'rubber_duck', name: '小黃鴨', icon: '🦆', ...COMMON },
  { id: 'bottle_cap', name: '紅瓶蓋', icon: '🔴', ...COMMON },
  { id: 'seashell', name: '貝殼', icon: '🐚', ...COMMON },
  { id: 'mitten', name: '毛線手套', icon: '🧤', ...COMMON },
  { id: 'yarn', name: '毛線球', icon: '🧶', ...COMMON },
  // 少見
  { id: 'flower', name: '小黃花', icon: '🌼', ...UNCOMMON },
  { id: 'dandelion', name: '蒲公英', icon: '🌬️', ...UNCOMMON },
  { id: 'mushroom', name: '小蘑菇', icon: '🍄', ...UNCOMMON },
  { id: 'biscuit', name: '骨頭餅乾', icon: '🦴', ...UNCOMMON },
  { id: 'ribbon', name: '蝴蝶結', icon: '🎀', ...UNCOMMON },
  { id: 'old_key', name: '舊鑰匙', icon: '🗝️', ...UNCOMMON },
  // 稀有：獎勵各有特色
  { id: 'clover', name: '四葉草', icon: '🍀', ...RARE, reward: { luckyBox: 1, happiness: 10 } },
  { id: 'gold_coin', name: '閃亮金幣', icon: '🪙', ...RARE, reward: { coins: 25, happiness: 6 } },
  { id: 'marble', name: '彈珠', icon: '🔵', ...RARE, reward: { coins: 15, happiness: 8 } },
  { id: 'heart_stone', name: '愛心石', icon: '💗', ...RARE, reward: { coins: 10, happiness: 15 } },
  { id: 'star_shard', name: '星星碎片', icon: '⭐', ...RARE, reward: { luckyBox: 1, happiness: 10 } },
  { id: 'gem', name: '藍寶石', icon: '💎', ...RARE, reward: { coins: 30, happiness: 6 } },
  { id: 'love_letter', name: '小情書', icon: '💌', ...RARE, reward: { coins: 12, happiness: 20 } }
];

/** 還沒收過的種類抽中權重加倍，收集比較不會卡在最後幾種 */
export const DOG_GIFT_UNFOUND_WEIGHT_MULTIPLIER = 2;

/** 收下禮物後「摸摸牠」的心情回饋 */
export const GIFT_REPLY_PET_HAPPINESS = 5;
/** 收下禮物後「回送餅乾」在餅乾效果之外額外的感謝心情 */
export const GIFT_REPLY_TREAT_BONUS = 5;

/** 每天最多叼來幾次 */
export const DOG_GIFT_DAILY_LIMIT = 3;
/** 兩次之間至少間隔 */
export const DOG_GIFT_COOLDOWN_MS = 20 * 60 * 1000;
/** 心情至少多少才會想送禮物 */
export const DOG_GIFT_MIN_HAPPINESS = 70;

export function getDogGift(id: string): DogGiftConfig | undefined {
  return DOG_GIFTS.find((g) => g.id === id);
}

export function getDogGiftTextureKey(id: string): string {
  return `dog_gift_${id}`;
}

export function getDogGiftAssetPath(id: string): string {
  return `assets/gifts/${id}.png`;
}

let devForce = false;

/** 開發測試用（?dogGift）：忽略冷卻、次數與機率，狗狗有空就叼禮物來 */
export function setDogGiftDevForce(on: boolean): void {
  devForce = on;
}

export function isDogGiftDevForce(): boolean {
  return devForce;
}
