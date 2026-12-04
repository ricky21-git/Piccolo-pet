/** 節日活動 ID（之後的農曆新年、萬聖節等沿用同一套） */
export type HolidayId = 'christmas';

export interface HolidayConfig {
  id: HolidayId;
  emoji: string;
  name: string;
  /** 活動期間說明（圖鑑提示用） */
  periodText: string;
}

export const HOLIDAYS: Record<HolidayId, HolidayConfig> = {
  christmas: {
    id: 'christmas',
    emoji: '🎄',
    name: '聖誕節',
    periodText: '12 月限定'
  }
};

/** 開發用覆寫（僅 npm run dev 透過網址參數設定） */
let holidayOverride: HolidayId | 'none' | null = null;
let giftDayOverride = false;

/** 開發用：?holiday=christmas|none 強制開啟／關閉節日活動，?giftday 強制當天可以收聖誕禮物 */
export function setHolidayDevOverride(holiday: HolidayId | 'none' | null, giftDay: boolean): void {
  holidayOverride = holiday;
  giftDayOverride = giftDay;
}

/** 目前進行中的節日活動（聖誕節：12/1～12/31） */
export function getActiveHoliday(now = new Date()): HolidayId | null {
  if (holidayOverride === 'none') return null;
  if (holidayOverride) return holidayOverride;
  if (now.getMonth() === 11) return 'christmas';
  return null;
}

/** 今天是否為聖誕禮物日（12/24 平安夜、12/25 聖誕節各送一份） */
export function isChristmasGiftDay(now = new Date()): boolean {
  if (getActiveHoliday(now) !== 'christmas') return false;
  if (giftDayOverride) return true;
  return now.getMonth() === 11 && (now.getDate() === 24 || now.getDate() === 25);
}
