/**
 * 跨年活動（和聖誕節的 12 月裝飾並存）：
 * - 12/31 18:00 ～ 1/1 02:00：窗外放煙火，狗狗會跑去窗邊看
 * - 1/1 ～ 1/3：狗狗叼來新年紅包（每年一次）
 */

/** 新年紅包內容 */
export const RED_ENVELOPE_REWARD = { coins: 88, happiness: 10 } as const;
/** 當年第一次陪狗狗看跨年煙火 */
export const FIREWORKS_WATCH_REWARD = { coins: 10, happiness: 10 } as const;

type NewYearOverride = 'eve' | 'day' | null;
let devOverride: NewYearOverride = null;
let devMidnight = false;

/**
 * 開發測試用（?newyear=eve|day|midnight）：eve 強制放煙火，day 強制是紅包日，
 * midnight 放煙火並在進房間 5 秒後模擬跨過午夜
 */
export function setNewYearDevOverride(value: 'eve' | 'day' | 'midnight' | null): void {
  devMidnight = value === 'midnight';
  devOverride = value === 'midnight' ? 'eve' : value;
}

export function isNewYearMidnightDev(): boolean {
  return devMidnight;
}

/** 現在窗外有沒有跨年煙火 */
export function isFireworksTime(now = new Date()): boolean {
  if (devOverride) return devOverride === 'eve';
  const month = now.getMonth() + 1;
  const date = now.getDate();
  const hour = now.getHours();
  return (month === 12 && date === 31 && hour >= 18) || (month === 1 && date === 1 && hour < 2);
}

/** 今天能不能收新年紅包（1/1～1/3） */
export function isRedEnvelopeDay(now = new Date()): boolean {
  if (devOverride) return devOverride === 'day';
  return now.getMonth() === 0 && now.getDate() <= 3;
}

/** 派對帽服裝上架期間（12/26～1/7） */
export function isPartyHatSeason(now = new Date()): boolean {
  if (devOverride) return true;
  const month = now.getMonth() + 1;
  const date = now.getDate();
  return (month === 12 && date >= 26) || (month === 1 && date <= 7);
}

/**
 * 這次跨年對應的新年年份（12 月算下一年），用來記錄每年只領一次。
 * 例如 2026/12/31 跨年夜與 2027/1/1 都是 2027。
 */
export function getNewYearKey(now = new Date()): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}
