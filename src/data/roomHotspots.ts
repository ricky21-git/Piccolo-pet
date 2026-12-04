import { getActiveHoliday } from './holidays';
import { getRoomThemeConfig, type RoomThemeId } from './rooms';

/** 熱點特效用的小像素圖示（由 RoomHotspotSystem 以 textures.generate 產生） */
export type HotspotPixelId =
  | 'leaf'
  | 'petal'
  | 'drop'
  | 'star'
  | 'sparkle'
  | 'bird'
  | 'seagull'
  | 'butterfly'
  | 'shootingStar'
  | 'book'
  | 'coconut'
  | 'fish'
  | 'confetti'
  | 'steam'
  | 'gift';

/** 熱點特效（座標皆相對於熱點範圍） */
export type HotspotEffect =
  /** 從熱點飄落 / 上升 / 向外爆開的粒子 */
  | { type: 'particles'; pixel: HotspotPixelId; count: number; motion: 'fall' | 'rise' | 'burst' }
  /** 小動物或流星橫越熱點範圍 */
  | { type: 'flyby'; pixel: HotspotPixelId }
  /** 物品從熱點掉到地板上彈一下（狗狗會走過去聞） */
  | { type: 'drop'; pixel: HotspotPixelId }
  /** 從熱點底部躍出再落回（例如湖面跳魚） */
  | { type: 'jump'; pixel: HotspotPixelId }
  /** 開關燈：切換熱點上的柔光（換房間後重置） */
  | { type: 'glow'; color: number; radius: number };

/** 每日第一次點擊的小獎勵 */
export interface HotspotReward {
  coins?: number;
  happiness?: number;
  hunger?: number;
  health?: number;
  /** 隨機一項未精通才藝的熟練度 */
  skill?: number;
}

export type HotspotPeriod = 'day' | 'dusk' | 'night';

export interface RoomHotspotConfig {
  id: string;
  room: RoomThemeId;
  name: string;
  /** 熱點中心與範圍（房間背景圖邏輯座標 360×440） */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 預設特效 */
  effects: HotspotEffect[];
  /** 依現實時段覆寫的特效 */
  periodEffects?: Partial<Record<HotspotPeriod, HotspotEffect[]>>;
  /** 狗狗反應：look 走過去抬頭看、excited 走過去後興奮跳躍汪汪 */
  reaction: 'look' | 'excited';
  /** 隨機台詞 */
  lines: string[];
  /** 依現實時段覆寫的台詞 */
  periodLines?: Partial<Record<HotspotPeriod, string[]>>;
  reward: HotspotReward;
}

const WINDOW_BIRD: Pick<RoomHotspotConfig, 'effects' | 'periodEffects' | 'periodLines'> = {
  effects: [{ type: 'flyby', pixel: 'bird' }],
  periodEffects: {
    night: [
      { type: 'flyby', pixel: 'shootingStar' },
      { type: 'particles', pixel: 'star', count: 4, motion: 'burst' }
    ]
  },
  periodLines: {
    night: ['✨ 窗外劃過一顆流星！快許願！', '🌙 狗狗趴在窗邊看星星，尾巴輕輕搖'],
    dusk: ['🌇 夕陽好漂亮，小鳥要回家囉～']
  }
};

export const ROOM_HOTSPOTS: readonly RoomHotspotConfig[] = [
  // ==================== 🏡 溫馨北歐客廳 ====================
  {
    id: 'living_window',
    room: 'living',
    name: '大窗戶',
    x: 95,
    y: 175,
    w: 130,
    h: 180,
    ...WINDOW_BIRD,
    reaction: 'look',
    lines: ['🐦 窗外有小鳥飛過去！狗狗看得目不轉睛', '☀️ 打開窗簾，陽光灑進來暖洋洋的'],
    reward: { happiness: 4 }
  },
  {
    id: 'living_books',
    room: 'living',
    name: '書架',
    x: 322,
    y: 150,
    w: 76,
    h: 110,
    effects: [{ type: 'drop', pixel: 'book' }],
    reaction: 'excited',
    lines: ['📕 啪！一本書掉下來，狗狗好奇地跑去聞聞', '📚 書架上掉下一本繪本，裡面畫滿了骨頭！'],
    reward: { coins: 4 }
  },
  {
    id: 'living_frames',
    room: 'living',
    name: '花草標本畫',
    x: 242,
    y: 160,
    w: 52,
    h: 130,
    effects: [{ type: 'particles', pixel: 'petal', count: 6, motion: 'fall' }],
    reaction: 'look',
    lines: ['🌸 畫裡的小花好像飄出香味了～', '🖼️ 狗狗歪著頭盯著畫，好像在研究什麼'],
    reward: { happiness: 3 }
  },

  // ==================== 🍵 日系和室 ====================
  {
    id: 'tatami_bamboo',
    room: 'tatami',
    name: '竹影窗',
    x: 140,
    y: 170,
    w: 170,
    h: 175,
    effects: [{ type: 'particles', pixel: 'leaf', count: 7, motion: 'fall' }],
    reaction: 'look',
    lines: ['🎋 微風吹過，竹葉沙沙飄落', '🍃 狗狗想抓飄進來的竹葉'],
    reward: { happiness: 4 }
  },
  {
    id: 'tatami_scroll',
    room: 'tatami',
    name: '山水掛軸',
    x: 282,
    y: 160,
    w: 46,
    h: 95,
    effects: [{ type: 'particles', pixel: 'sparkle', count: 5, motion: 'rise' }],
    reaction: 'look',
    lines: ['🧘 看著掛軸，心情都平靜下來了', '🗻 狗狗靜靜坐好，像在冥想'],
    reward: { health: 3 }
  },
  {
    id: 'tatami_bonsai',
    room: 'tatami',
    name: '小松盆栽',
    x: 285,
    y: 240,
    w: 58,
    h: 42,
    effects: [
      { type: 'particles', pixel: 'leaf', count: 4, motion: 'burst' },
      { type: 'drop', pixel: 'leaf' }
    ],
    reaction: 'excited',
    lines: ['✂️ 喀嚓！幫盆栽修剪了一下，造型更漂亮了', '🌲 狗狗湊過去聞了聞松樹的清香'],
    reward: { coins: 3 }
  },

  // ==================== ☕ 復古咖啡館 ====================
  {
    id: 'cafe_bulbs',
    room: 'cafe',
    name: '愛迪生吊燈',
    x: 250,
    y: 68,
    w: 120,
    h: 80,
    effects: [
      { type: 'glow', color: 0xffc56b, radius: 70 },
      { type: 'particles', pixel: 'sparkle', count: 4, motion: 'burst' }
    ],
    reaction: 'look',
    lines: ['💡 啪嗒！吊燈亮度切換了', '💡 暖暖的燈光讓咖啡館更有氣氛'],
    reward: { happiness: 3 }
  },
  {
    id: 'cafe_board',
    room: 'cafe',
    name: '黑板菜單',
    x: 300,
    y: 170,
    w: 150,
    h: 110,
    effects: [{ type: 'particles', pixel: 'steam', count: 4, motion: 'rise' }],
    reaction: 'excited',
    lines: [
      '📋 今日特餐：鮭魚肉泥拿鐵 🐟',
      '📋 今日特餐：南瓜雞肉鬆餅 🎃',
      '📋 今日特餐：起司骨頭卡布奇諾 🦴',
      '📋 今日特餐：藍莓優格狗狗冰 🫐'
    ],
    reward: { hunger: 4 }
  },
  {
    id: 'cafe_window',
    room: 'cafe',
    name: '遮陽棚拱窗',
    x: 95,
    y: 200,
    w: 175,
    h: 170,
    ...WINDOW_BIRD,
    reaction: 'look',
    lines: ['🐦 一隻麻雀停在遮陽棚上又飛走了', '☕ 窗外的人們手拿咖啡走過'],
    reward: { coins: 3 }
  },

  // ==================== 🌿 陽光植物房 ====================
  {
    id: 'sun_monstera',
    room: 'sunroom',
    name: '龜背芋',
    x: 50,
    y: 215,
    w: 90,
    h: 110,
    effects: [
      { type: 'particles', pixel: 'drop', count: 7, motion: 'fall' },
      { type: 'particles', pixel: 'sparkle', count: 3, motion: 'burst' }
    ],
    reaction: 'look',
    lines: ['💧 幫龜背芋澆水，葉子看起來更有精神了', '🌱 新葉子悄悄冒出來了！'],
    reward: { happiness: 4 }
  },
  {
    id: 'sun_flowers',
    room: 'sunroom',
    name: '窗台天竺葵',
    x: 205,
    y: 212,
    w: 62,
    h: 42,
    effects: [{ type: 'flyby', pixel: 'butterfly' }],
    periodEffects: { night: [{ type: 'particles', pixel: 'sparkle', count: 6, motion: 'rise' }] },
    reaction: 'excited',
    lines: ['🦋 一隻蝴蝶從花叢飛出來！狗狗想追', '🌺 花開得好漂亮，狗狗湊過去聞聞'],
    periodLines: { night: ['✨ 夜裡的花朵靜靜發著微光'] },
    reward: { happiness: 3 }
  },
  {
    id: 'sun_hanging',
    room: 'sunroom',
    name: '垂吊盆栽',
    x: 70,
    y: 52,
    w: 90,
    h: 75,
    effects: [{ type: 'particles', pixel: 'leaf', count: 5, motion: 'fall' }],
    reaction: 'look',
    lines: ['🍃 盆栽輕輕搖晃，掉下幾片葉子', '🪴 狗狗抬頭看著晃來晃去的吊盆'],
    reward: { coins: 3 }
  },

  // ==================== ⛺ 森林露營帳篷 ====================
  {
    id: 'camp_lantern',
    room: 'camp',
    name: '露營燈',
    x: 325,
    y: 345,
    w: 46,
    h: 78,
    effects: [{ type: 'glow', color: 0xffb54d, radius: 62 }],
    periodEffects: {
      night: [
        { type: 'glow', color: 0xffb54d, radius: 62 },
        { type: 'particles', pixel: 'sparkle', count: 6, motion: 'rise' }
      ]
    },
    reaction: 'look',
    lines: ['🏮 轉動旋鈕，露營燈的光變了', '🏮 暖暖的燈光照亮帳篷'],
    periodLines: { night: ['✨ 燈光引來了一群螢火蟲！'] },
    reward: { happiness: 3 }
  },
  {
    id: 'camp_lake',
    room: 'camp',
    name: '湖面',
    x: 180,
    y: 255,
    w: 200,
    h: 40,
    effects: [{ type: 'jump', pixel: 'fish' }],
    reaction: 'excited',
    lines: ['🐟 噗通！湖裡有魚跳出水面！', '🌊 狗狗盯著湖面，等下一條魚跳起來'],
    reward: { coins: 4 }
  },
  {
    id: 'camp_flags',
    room: 'camp',
    name: '三角旗',
    x: 180,
    y: 55,
    w: 340,
    h: 60,
    effects: [{ type: 'particles', pixel: 'confetti', count: 8, motion: 'fall' }],
    reaction: 'look',
    lines: ['🎏 一陣風吹過，三角旗啪啦啪啦飄', '🎉 帳篷裡好熱鬧！'],
    reward: { happiness: 3 }
  },

  // ==================== 🌊 海景度假房 ====================
  {
    id: 'beach_window',
    room: 'beach',
    name: '海景窗',
    x: 180,
    y: 170,
    w: 140,
    h: 190,
    effects: [{ type: 'flyby', pixel: 'seagull' }],
    periodEffects: WINDOW_BIRD.periodEffects,
    reaction: 'look',
    lines: ['🕊️ 海鷗從窗外飛過去了！', '⛵ 遠方的小帆船慢慢漂過'],
    periodLines: WINDOW_BIRD.periodLines,
    reward: { happiness: 4 }
  },
  {
    id: 'beach_surf',
    room: 'beach',
    name: '衝浪板',
    x: 311,
    y: 132,
    w: 34,
    h: 92,
    effects: [{ type: 'particles', pixel: 'drop', count: 6, motion: 'burst' }],
    reaction: 'excited',
    lines: ['🏄 狗狗盯著衝浪板，好像很想去衝浪！', '🌊 衝浪板上還沾著海水的味道'],
    reward: { health: 3 }
  },
  {
    id: 'beach_palm',
    room: 'beach',
    name: '椰子樹盆栽',
    x: 325,
    y: 225,
    w: 70,
    h: 95,
    effects: [{ type: 'drop', pixel: 'coconut' }],
    reaction: 'excited',
    lines: ['🥥 咚！一顆小椰子掉下來了', '🌴 搖一搖椰子樹，掉下一顆椰子'],
    reward: { coins: 4 }
  },

  // ==================== 🥐 法式烘焙坊 ====================
  {
    id: 'bakery_shelf',
    room: 'bakery',
    name: '麵包架',
    x: 282,
    y: 205,
    w: 170,
    h: 180,
    effects: [{ type: 'particles', pixel: 'steam', count: 5, motion: 'rise' }],
    reaction: 'excited',
    lines: ['🥐 剛出爐的可頌好香！狗狗口水都流下來了', '🧁 狗狗盯著杯子蛋糕，尾巴搖不停'],
    reward: { hunger: 5 }
  },
  {
    id: 'bakery_flowers',
    room: 'bakery',
    name: '窗台花箱',
    x: 78,
    y: 262,
    w: 140,
    h: 42,
    effects: [{ type: 'particles', pixel: 'petal', count: 7, motion: 'burst' }],
    reaction: 'look',
    lines: ['🌸 花箱裡的小粉花隨風搖曳', '🌼 狗狗聞了聞花，打了個小噴嚏'],
    reward: { happiness: 3 }
  },
  {
    id: 'bakery_window',
    room: 'bakery',
    name: '法式花窗',
    x: 78,
    y: 170,
    w: 130,
    h: 140,
    ...WINDOW_BIRD,
    reaction: 'look',
    lines: ['🐦 小鳥在窗外的樹枝上唱歌', '🚲 窗外有人騎腳踏車經過'],
    reward: { coins: 3 }
  },

  // ==================== 🌌 星空閣樓書房 ====================
  {
    id: 'loft_books',
    room: 'loft',
    name: '大書櫃',
    x: 175,
    y: 210,
    w: 270,
    h: 200,
    effects: [{ type: 'drop', pixel: 'book' }],
    reaction: 'excited',
    lines: ['📖 掉下一本《好狗狗才藝大全》，一起翻翻看！', '📚 狗狗叼起一本書，好像想學新把戲'],
    reward: { skill: 3 }
  },
  {
    id: 'loft_skylight',
    room: 'loft',
    name: '斜屋頂天窗',
    x: 55,
    y: 110,
    w: 90,
    h: 130,
    ...WINDOW_BIRD,
    reaction: 'look',
    lines: ['☁️ 天窗外的白雲慢慢飄過', '🐦 一隻小鳥停在天窗上往裡看'],
    reward: { coins: 4 }
  },
  {
    id: 'loft_lamp',
    room: 'loft',
    name: '立燈',
    x: 345,
    y: 180,
    w: 40,
    h: 60,
    effects: [{ type: 'glow', color: 0xffe08a, radius: 66 }],
    reaction: 'look',
    lines: ['💡 開關立燈，書房的氣氛變了', '💡 在暖黃燈光下最適合看書了'],
    reward: { happiness: 3 }
  },

  // ==================== 🚀 宇宙觀星艙 ====================
  {
    id: 'space_saturn',
    room: 'space',
    name: '土星',
    x: 128,
    y: 172,
    w: 104,
    h: 72,
    effects: [
      { type: 'flyby', pixel: 'shootingStar' },
      { type: 'particles', pixel: 'star', count: 5, motion: 'burst' }
    ],
    reaction: 'look',
    lines: ['🪐 一顆流星劃過土星環！快許願！', '🪐 土星環閃閃發亮，好壯觀'],
    reward: { coins: 4 }
  },
  {
    id: 'space_moon',
    room: 'space',
    name: '月亮',
    x: 236,
    y: 218,
    w: 52,
    h: 52,
    effects: [{ type: 'particles', pixel: 'sparkle', count: 6, motion: 'burst' }],
    reaction: 'excited',
    lines: ['🌕 狗狗對著月亮嗷嗚～', '🌕 月亮上好像有隻兔子在看我們'],
    reward: { happiness: 3 }
  },
  {
    id: 'space_console',
    room: 'space',
    name: '控制台',
    x: 346,
    y: 265,
    w: 30,
    h: 62,
    effects: [
      { type: 'glow', color: 0x46e6ff, radius: 46 },
      { type: 'particles', pixel: 'sparkle', count: 3, motion: 'rise' }
    ],
    reaction: 'look',
    lines: ['🖲️ 嗶嗶！控制台顯示：狗狗健康狀態良好', '🖲️ 按下按鈕，艙內燈光切換了'],
    reward: { health: 3 }
  }
];

/** 聖誕樹熱點 ID（所有房間共用，每天只能領一次獎勵） */
export const XMAS_TREE_HOTSPOT_ID = 'xmas_tree';
/** 聖誕樹在背景圖邏輯座標中的寬高（隨背景縮放） */
export const XMAS_TREE_SIZE = { w: 84, h: 118 };

/** 節日活動期間額外出現的熱點（聖誕節：每間房間的聖誕樹） */
export function getHolidayHotspot(room: RoomThemeId): RoomHotspotConfig | null {
  if (getActiveHoliday() !== 'christmas') return null;
  const cfg = getRoomThemeConfig(room);
  return {
    id: XMAS_TREE_HOTSPOT_ID,
    room,
    name: '聖誕樹',
    x: cfg.xmasTreeX,
    y: cfg.floorLineY - XMAS_TREE_SIZE.h / 2,
    w: XMAS_TREE_SIZE.w,
    h: XMAS_TREE_SIZE.h,
    effects: [
      { type: 'drop', pixel: 'gift' },
      { type: 'particles', pixel: 'star', count: 5, motion: 'burst' }
    ],
    reaction: 'excited',
    lines: [
      '🎄 搖一搖聖誕樹，掉下一個小禮物！',
      '🎁 樹下藏著一份小驚喜，狗狗興奮地跑過去！',
      '✨ 聖誕樹的燈泡閃閃發亮，叮叮噹～'
    ],
    reward: { coins: 10, happiness: 5 }
  };
}

export function getRoomHotspots(room: RoomThemeId): RoomHotspotConfig[] {
  const base = ROOM_HOTSPOTS.filter((h) => h.room === room);
  const holiday = getHolidayHotspot(room);
  return holiday ? [...base, holiday] : base;
}

/** 依 ID 取得熱點設定（節日熱點依房間動態產生，需傳入目前房間） */
export function getRoomHotspot(id: string, room: RoomThemeId): RoomHotspotConfig | undefined {
  return getRoomHotspots(room).find((h) => h.id === id);
}
