import type { RoomThemeId } from './rooms';
import { getWindowCenterX, ROOM_WINDOWS, type RoomPoint } from './roomWindows';

/** 熱帶海灘不下雪 */
const SNOW_FREE_ROOMS: ReadonlySet<RoomThemeId> = new Set(['beach']);

/** 會下雪的窗戶範圍（沒有窗戶或不下雪的房間回傳空陣列） */
export function getSnowWindows(room: RoomThemeId): readonly (readonly RoomPoint[])[] {
  if (SNOW_FREE_ROOMS.has(room)) return [];
  return ROOM_WINDOWS[room] ?? [];
}

/** 狗狗看雪時面向的窗戶位置 */
export function getSnowWindowCenterX(room: RoomThemeId): number | null {
  return SNOW_FREE_ROOMS.has(room) ? null : getWindowCenterX(room);
}

/** 下雪的月份（12、1、2 月） */
const SNOW_MONTHS = new Set([12, 1, 2]);
/** 冬天裡每天有多少機率下雪（%）；用日期當種子，同一天所有裝置結果一致 */
const SNOW_DAY_CHANCE = 45;

type WeatherOverride = 'snow' | 'none' | null;
let devOverride: WeatherOverride = null;

/** 開發測試用（?weather=snow|none）：強制下雪或不下雪 */
export function setWeatherDevOverride(value: WeatherOverride): void {
  devOverride = value;
}

/** 今天是不是下雪天：冬天依日期決定，平安夜與聖誕節一定下雪 */
export function isSnowDay(now = new Date()): boolean {
  if (devOverride) return devOverride === 'snow';
  const month = now.getMonth() + 1;
  if (!SNOW_MONTHS.has(month)) return false;
  const day = now.getDate();
  if (month === 12 && (day === 24 || day === 25)) return true;
  // 簡單的日期雜湊（不用 Math.random，重新整理不會一下雪一下停）
  let h = now.getFullYear() * 372 + month * 31 + day;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h ^= h >>> 16;
  return (h >>> 0) % 100 < SNOW_DAY_CHANCE;
}

/** 下雪天第一次看到狗狗在窗邊看雪的獎勵 */
export const SNOW_WATCH_REWARD = { coins: 5, happiness: 5 } as const;
