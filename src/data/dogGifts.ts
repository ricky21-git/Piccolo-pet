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

export const DOG_GIFT_RARITY_LABELS: Record<DogGiftRarity, string> = {
  common: '常見',
  uncommon: '少見',
  rare: '稀有'
};

export const DOG_GIFTS: readonly DogGiftConfig[] = [
  { id: 'twig', name: '小樹枝', icon: '🌿', rarity: 'common', weight: 30, reward: { coins: 3, happiness: 4 } },
  { id: 'feather', name: '藍羽毛', icon: '🪶', rarity: 'common', weight: 30, reward: { coins: 3, happiness: 4 } },
  { id: 'flower', name: '小黃花', icon: '🌼', rarity: 'uncommon', weight: 18, reward: { coins: 6, happiness: 8 } },
  { id: 'clover', name: '四葉草', icon: '🍀', rarity: 'rare', weight: 7, reward: { luckyBox: 1, happiness: 10 } },
  { id: 'gold_coin', name: '閃亮金幣', icon: '🪙', rarity: 'rare', weight: 7, reward: { coins: 25, happiness: 6 } }
];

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
