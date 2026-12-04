/** 寵物房間主題 ID（共 9 種，全部使用 Gemini 16-bit 像素背景） */
export type RoomThemeId =
  | 'living'
  | 'tatami'
  | 'cafe'
  | 'sunroom'
  | 'camp'
  | 'beach'
  | 'bakery'
  | 'loft'
  | 'space';

export interface RoomThemeConfig {
  id: RoomThemeId;
  emoji: string;
  name: string;
  price: number;
  desc: string;
  /** 簡短空間加成說明 */
  bonusText: string;
  /** 房間背景圖路徑（相對於 public/） */
  assetPath?: string;
  /** Phaser 貼圖 key */
  textureKey?: string;
  /** 超寬／超高螢幕延伸牆面底色（避免出現黑邊） */
  edgeWallColor: number;
  /** 超寬／超高螢幕延伸地板底色 */
  edgeFloorColor: number;
  /** 夜晚室內點綴暖光點位置（邏輯座標 360×440） */
  nightWarmGlow?: { x: number; y: number; r: number };
  /** 背景圖上牆面（含踢腳板）與地板交界的高度（邏輯座標 360×440），狗狗只會在這條線以下走動 */
  floorLineY: number;
  /** 聖誕節活動期間聖誕樹擺放的水平位置（背景圖邏輯座標，樹底貼齊 floorLineY） */
  xmasTreeX: number;
}

export const ROOM_THEMES: readonly RoomThemeConfig[] = [
  {
    id: 'living',
    emoji: '🏡',
    name: '溫馨北歐客廳',
    price: 0,
    desc: '木樑天花、半腰護牆板、窗簾日光與編織地毯',
    bonusText: '基礎平衡空間',
    assetPath: 'assets/rooms/room_living.png',
    textureKey: 'room_living',
    edgeWallColor: 0xf4e8cf,
    edgeFloorColor: 0xb97c46,
    nightWarmGlow: { x: 258, y: 156, r: 95 },
    floorLineY: 346,
    xmasTreeX: 322
  },
  {
    id: 'tatami',
    emoji: '🍵',
    name: '日系和室',
    price: 180,
    desc: '障子拉門竹影、溫潤木格柵與清香榻榻米',
    bonusText: '日常心情下降減緩 20%',
    assetPath: 'assets/rooms/room_tatami.png',
    textureKey: 'room_tatami',
    edgeWallColor: 0xefe3c8,
    edgeFloorColor: 0xb9c28b,
    nightWarmGlow: { x: 268, y: 170, r: 90 },
    floorLineY: 282,
    xmasTreeX: 42
  },
  {
    id: 'cafe',
    emoji: '☕',
    name: '復古咖啡館',
    price: 240,
    desc: '暖紅磚牆、黑板菜單、條紋遮陽棚與愛迪生吊燈',
    bonusText: '餵食與美食飽食度額外 +15%',
    assetPath: 'assets/rooms/room_cafe.png',
    textureKey: 'room_cafe',
    edgeWallColor: 0x8f4c38,
    edgeFloorColor: 0x7c5b43,
    nightWarmGlow: { x: 248, y: 88, r: 105 },
    floorLineY: 352,
    xmasTreeX: 322
  },
  {
    id: 'sunroom',
    emoji: '🌿',
    name: '陽光植物房',
    price: 280,
    desc: '大面拱形格子窗、滿室綠意植栽與復古花磚',
    bonusText: '摸頭與玩耍心情額外 +15%',
    assetPath: 'assets/rooms/room_sunroom.png',
    textureKey: 'room_sunroom',
    edgeWallColor: 0xf4ebd6,
    edgeFloorColor: 0xd18a62,
    nightWarmGlow: { x: 180, y: 120, r: 105 },
    floorLineY: 292,
    xmasTreeX: 140
  },
  {
    id: 'camp',
    emoji: '⛺',
    name: '森林露營帳篷',
    price: 350,
    desc: '三角帆布帳篷、松林湖景、三角旗與暖光露營燈',
    bonusText: '散步與跑步金幣額外 +15%',
    assetPath: 'assets/rooms/room_camp.png',
    textureKey: 'room_camp',
    edgeWallColor: 0xeadbc0,
    edgeFloorColor: 0x99673c,
    nightWarmGlow: { x: 318, y: 318, r: 85 },
    floorLineY: 324,
    xmasTreeX: 40
  },
  {
    id: 'beach',
    emoji: '🌊',
    name: '海景度假房',
    price: 420,
    desc: '拱形海景窗遠眺帆船、漂流木地板與藍白地毯',
    bonusText: '日常清潔度下降減緩 20%',
    assetPath: 'assets/rooms/room_beach.png',
    textureKey: 'room_beach',
    edgeWallColor: 0xeef3f7,
    edgeFloorColor: 0xd7c4a5,
    nightWarmGlow: { x: 145, y: 135, r: 105 },
    floorLineY: 302,
    xmasTreeX: 50
  },
  {
    id: 'bakery',
    emoji: '🥐',
    name: '法式烘焙坊',
    price: 480,
    desc: '奶油薄荷磚牆、法式花窗、可頌麵包架與拼花木地板',
    bonusText: '日常飽食度下降減緩 20%',
    assetPath: 'assets/rooms/room_bakery.png',
    textureKey: 'room_bakery',
    edgeWallColor: 0xf8eed2,
    edgeFloorColor: 0xd1945c,
    nightWarmGlow: { x: 266, y: 180, r: 95 },
    floorLineY: 337,
    xmasTreeX: 322
  },
  {
    id: 'loft',
    emoji: '🌌',
    name: '星空閣樓書房',
    price: 600,
    desc: '斜屋頂天窗、整面像素書櫃與暖光小燈串',
    bonusText: '才藝訓練熟練度額外 +15%',
    assetPath: 'assets/rooms/room_loft.png',
    textureKey: 'room_loft',
    edgeWallColor: 0x7a5036,
    edgeFloorColor: 0x6b4128,
    nightWarmGlow: { x: 332, y: 185, r: 105 },
    floorLineY: 330,
    xmasTreeX: 330
  },
  {
    id: 'space',
    emoji: '🚀',
    name: '宇宙觀星艙',
    price: 750,
    desc: '圓形全景舷窗俯瞰土星與星海、科技儀表與星環地板',
    bonusText: '所有小遊戲金幣額外 +15%',
    assetPath: 'assets/rooms/room_space.png',
    textureKey: 'room_space',
    edgeWallColor: 0x222c44,
    edgeFloorColor: 0x26314a,
    nightWarmGlow: { x: 180, y: 215, r: 110 },
    floorLineY: 330,
    xmasTreeX: 40
  }
];

export function getRoomThemeConfig(id: RoomThemeId): RoomThemeConfig {
  return ROOM_THEMES.find((r) => r.id === id) ?? ROOM_THEMES[0];
}

export function isRoomThemeId(value: unknown): value is RoomThemeId {
  return typeof value === 'string' && ROOM_THEMES.some((r) => r.id === value);
}
