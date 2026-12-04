import type { RoomThemeId } from './rooms';
import { getWindowCenterX, ROOM_WINDOWS, type RoomPoint } from './roomWindows';

/** 窗外天氣種類（null = 晴天，窗外不加特效） */
export type WeatherKind = 'snow' | 'rain' | 'sakura';

export interface WeatherConfig {
  kind: WeatherKind;
  emoji: string;
  name: string;
  /** 不適合這種天氣的房間（熱帶海灘不下雪、不飄櫻花） */
  excludedRooms: ReadonlySet<RoomThemeId>;
  /** 每天第一次看到狗狗在窗邊看天氣時的訊息 */
  firstWatchMessage: (coins: number) => string;
}

export const WEATHERS: Record<WeatherKind, WeatherConfig> = {
  snow: {
    kind: 'snow',
    emoji: '❄️',
    name: '下雪',
    excludedRooms: new Set(['beach']),
    firstWatchMessage: (c) => `❄️ 下雪了！狗狗趴在窗邊看雪看得好入迷（今日首次 +${c} 🪙）`
  },
  rain: {
    kind: 'rain',
    emoji: '🌧️',
    name: '下雨',
    excludedRooms: new Set(),
    firstWatchMessage: (c) => `🌧️ 下雨了，狗狗在窗邊聽了一會兒雨聲，窩回小窩旁邊（今日首次 +${c} 🪙）`
  },
  sakura: {
    kind: 'sakura',
    emoji: '🌸',
    name: '櫻花',
    excludedRooms: new Set(['beach']),
    firstWatchMessage: (c) => `🌸 窗外飄著櫻花！狗狗看得尾巴搖不停（今日首次 +${c} 🪙）`
  }
};

/** 每天第一次看到狗狗在窗邊看天氣的獎勵 */
export const WEATHER_WATCH_REWARD = { coins: 5, happiness: 5 } as const;

/** 這間房間窗外會出現這種天氣的範圍（沒有窗戶或不適合時回傳空陣列） */
export function getWeatherWindows(kind: WeatherKind, room: RoomThemeId): readonly (readonly RoomPoint[])[] {
  if (WEATHERS[kind].excludedRooms.has(room)) return [];
  return ROOM_WINDOWS[room] ?? [];
}

/** 狗狗看天氣時面向的窗戶位置（這間房間看不到這種天氣時回傳 null） */
export function getWeatherWindowCenterX(kind: WeatherKind, room: RoomThemeId): number | null {
  return WEATHERS[kind].excludedRooms.has(room) ? null : getWindowCenterX(room);
}

/**
 * 各月份的天氣機率（%）：依序判斷，落在哪個區間就是哪種天氣，其餘是晴天。
 * 冬天下雪；3～4 月櫻花季（偶爾下雨）；5～6 月梅雨；夏天午後雷陣雨；秋天偶爾下雨。
 */
const MONTH_WEATHER: Record<number, ReadonlyArray<[WeatherKind, number]>> = {
  1: [['snow', 45]],
  2: [['snow', 45]],
  3: [['sakura', 40], ['rain', 15]],
  4: [['sakura', 40], ['rain', 15]],
  5: [['rain', 40]],
  6: [['rain', 40]],
  7: [['rain', 20]],
  8: [['rain', 20]],
  9: [['rain', 20]],
  10: [['rain', 15]],
  11: [['rain', 15]],
  12: [['snow', 45]]
};

type WeatherOverride = WeatherKind | 'none' | null;
let devOverride: WeatherOverride = null;

/** 開發測試用（?weather=snow|rain|sakura|none）：強制窗外天氣 */
export function setWeatherDevOverride(value: WeatherOverride): void {
  devOverride = value;
}

/** 今天的天氣（同一天所有裝置一致）；平安夜與聖誕節一定下雪 */
export function getTodayWeather(now = new Date()): WeatherKind | null {
  if (devOverride) return devOverride === 'none' ? null : devOverride;
  const month = now.getMonth() + 1;
  const day = now.getDate();
  if (month === 12 && (day === 24 || day === 25)) return 'snow';
  // 簡單的日期雜湊（不用 Math.random，重新整理不會一下下雨一下停）
  let h = now.getFullYear() * 372 + month * 31 + day;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h ^= h >>> 16;
  let roll = (h >>> 0) % 100;
  for (const [kind, chance] of MONTH_WEATHER[month] ?? []) {
    if (roll < chance) return kind;
    roll -= chance;
  }
  return null;
}
