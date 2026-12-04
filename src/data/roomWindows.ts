import type { RoomThemeId } from './rooms';

/** 背景圖邏輯座標（360×440）上的點 */
export type RoomPoint = readonly [number, number];

/**
 * 各房間窗戶「看得到戶外」的範圍（背景圖邏輯座標的多邊形），窗外天氣與煙火只畫在這些範圍裡。
 * 已避開窗簾、窗前大盆栽與遮陽棚；太空站的舷窗看出去是外太空，所以不列。
 */
export const ROOM_WINDOWS: Partial<Record<RoomThemeId, readonly (readonly RoomPoint[])[]>> = {
  living: [
    [[50, 97], [137, 97], [140, 120], [150, 147], [160, 177], [166, 210], [163, 243], [162, 258], [27, 258], [25, 210], [32, 187], [40, 153], [47, 127]]
  ],
  tatami: [[[100, 109], [178, 109], [178, 235], [100, 235]]],
  cafe: [[[6, 183], [182, 183], [182, 286], [6, 286]]],
  sunroom: [
    archWindow(51, 28, 145),
    archWindow(136, 26, 180),
    archWindow(225, 28, 170),
    archWindow(310, 28, 178)
  ],
  camp: [
    [[150, 60], [180, 110], [207, 147], [233, 173], [267, 197], [293, 230], [302, 318], [5, 318], [10, 230], [50, 193], [83, 167], [110, 140], [130, 107]]
  ],
  bakery: [[[22, 238], [22, 105], [30, 85], [45, 72], [77, 62], [110, 72], [125, 85], [133, 105], [133, 238]]],
  loft: [[[49, 28], [100, 55], [12, 172], [0, 165], [0, 80]]],
  beach: [[[112, 243], [112, 112], [120, 90], [140, 70], [180, 58], [220, 70], [240, 90], [248, 112], [248, 243]]]
};

/** 日光室的拱形窗：中心 x、半寬、下緣 y（拱頂固定在 y=52，直邊從 y=90 開始） */
function archWindow(cx: number, hw: number, bottom: number): RoomPoint[] {
  const apex = 52;
  const ys = 90;
  return [
    [cx - hw, bottom],
    [cx - hw, ys],
    [cx - hw * 0.8, ys - 16],
    [cx - hw * 0.45, apex + 5],
    [cx, apex],
    [cx + hw * 0.45, apex + 5],
    [cx + hw * 0.8, ys - 16],
    [cx + hw, ys],
    [cx + hw, bottom]
  ];
}

/** 房間窗戶的水平中心（狗狗跑去看窗外時面向的位置），沒有窗戶時回傳 null */
export function getWindowCenterX(room: RoomThemeId): number | null {
  const polys = ROOM_WINDOWS[room];
  if (!polys?.length) return null;
  // 多扇窗時選最靠房間中央的那扇
  let best: number | null = null;
  for (const poly of polys) {
    const xs = poly.map((p) => p[0]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    if (best === null || Math.abs(cx - 180) < Math.abs(best - 180)) best = cx;
  }
  return best;
}
