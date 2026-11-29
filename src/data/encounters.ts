import type { TimePeriod } from '../game/systems/DayNightSystem';

/** 遭遇角色分類：狗狗 / 公園小生物 / 時段限定彩蛋 / 公園干擾物 */
export type EncounterCategory = 'dog' | 'critter' | 'rare' | 'obstacle';

/** 遭遇角色在公園場景中的出現位置類型 */
export type EncounterPlacement = 'ground' | 'air' | 'hanging';

/** 互動類型：單鍵點擊 / 按住 1 秒或連點安撫（杜賓犬專屬） */
export type EncounterInteractionType = 'tap' | 'hold';

/** 對應 SoundManager 的音效方法鍵值 */
export type EncounterSoundKey =
  | 'bark'
  | 'happyBark'
  | 'whine'
  | 'growl'
  | 'chew'
  | 'click'
  | 'clean'
  | 'alert';

/** 互動獎勵數值 */
export interface EncounterRewards {
  happiness?: number;
  coins?: number;
  hunger?: number;
  health?: number;
  hygiene?: number;
  /** 小幅增加轉圈才藝熟練度（例如黑色貴賓犬） */
  skill?: number;
}

/** 干擾物未及時化解時的扣分懲罰 */
export interface EncounterPenalty {
  happiness?: number;
  hygiene?: number;
}

/** 單一遭遇角色完整設定 */
export interface EncounterConfig {
  /** 唯一 ID，對應 public/encounters/{id}.png */
  id: string;
  /** 角色中文名稱 */
  name: string;
  /** 類別：dog / critter / rare / obstacle */
  category: EncounterCategory;
  /** Phaser 預載材質 key */
  spriteKey: string;
  /** 允許出現的現實時段（day / dusk / night） */
  timeOfDay: TimePeriod[];
  /** 同類別內的抽籤權重 */
  weight: number;
  /** 在 360x440 舞台上的目標顯示高度（px） */
  displayHeight: number;
  /** 擺放位置：草地 / 空中飄浮 / 上方倒掛或棲枝 */
  placement: EncounterPlacement;
  /** 進場時顯示的 16-bit 互動氣泡文案 */
  introBubble: string;
  /** 互動成功／化解時的氣泡文案 */
  successBubble: string;
  /** 逾時未點擊或未化解時的氣泡文案 */
  failBubble: string;
  /** 登場音效 */
  introSound: EncounterSoundKey;
  /** 互動成功音效 */
  successSound: EncounterSoundKey;
  /** 互動成功／化解獎勵（納入散步結算） */
  rewards: EncounterRewards;
  /** 未及時處理時的扣分（主要供干擾物使用） */
  penalty?: EncounterPenalty;
  /** 互動方式：tap（點擊）或 hold（按住 1s 或連點 3 下安撫） */
  interactionType: EncounterInteractionType;
}

/** 未遇過角色的圖鑑優先權重倍率 */
export const UNSEEN_ENCOUNTER_WEIGHT_MULTIPLIER = 2.4;

/** 取得遭遇角色圖片的公開路徑（支援子路徑部署與 PWA precache） */
export function getEncounterAssetUrl(id: string): string {
  return `${import.meta.env.BASE_URL}encounters/${id}.png`;
}

/** 取得 Phaser 材質鍵名 */
export function getEncounterTextureKey(id: string): string {
  return `enc_${id}`;
}

/**
 * 判斷目前戶外散步時段：
 * - 支援網址參數 `?period=day|dusk|night` 或 `localStorage.setItem('piccolo_debug_period', 'night')` 方便本機快速測試三時段
 * - 預設依手機／電腦現實時間：白天 06:00–16:59、黃昏 17:00–18:59、夜晚 19:00–05:59
 */
export function resolveOutdoorTimePeriod(): TimePeriod {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('period');
    if (param === 'day' || param === 'dusk' || param === 'night') {
      return param;
    }
    try {
      const stored = window.localStorage.getItem('piccolo_debug_period');
      if (stored === 'day' || stored === 'dusk' || stored === 'night') {
        return stored;
      }
    } catch {
      // 忽略無痕模式或受限環境
    }
  }

  const hour = new Date().getHours();
  if (hour >= 6 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19) return 'dusk';
  return 'night';
}

/**
 * 完整 28 種公園散步隨機遭遇角色設定表
 * - A. 14 種狗狗（dog）
 * - B. 6 種公園小生物（critter）
 * - C. 4 種時段限定彩蛋（rare）
 * - D. 4 種公園干擾物（obstacle）
 */
export const ENCOUNTER_CONFIGS: readonly EncounterConfig[] = [
  // ==================== A. 14 種狗狗（category: 'dog'） ====================
  {
    id: 'dog_golden_retriever',
    name: '黃金獵犬',
    category: 'dog',
    spriteKey: 'enc_dog_golden_retriever',
    timeOfDay: ['day', 'dusk'],
    weight: 10,
    displayHeight: 112,
    placement: 'ground',
    introBubble: '「汪！一起玩嗎？」',
    successBubble: '「好朋友握手！💖」',
    failBubble: '「下次再一起玩喔～」',
    introSound: 'happyBark',
    successSound: 'happyBark',
    rewards: { happiness: 12, coins: 8 },
    interactionType: 'tap'
  },
  {
    id: 'dog_poodle_black',
    name: '黑色貴賓犬',
    category: 'dog',
    spriteKey: 'enc_dog_poodle_black',
    timeOfDay: ['day'],
    weight: 9,
    displayHeight: 116,
    placement: 'ground',
    introBubble: '「好氣派的羅威拿呀～」',
    successBubble: '「優雅轉圈圈！✨」',
    failBubble: '「優雅地走過去了…」',
    introSound: 'bark',
    successSound: 'bark',
    rewards: { happiness: 10, coins: 6, skill: 5 },
    interactionType: 'tap'
  },
  {
    id: 'dog_shiba_inu',
    name: '秋田犬',
    category: 'dog',
    spriteKey: 'enc_dog_shiba_inu',
    timeOfDay: ['day', 'dusk'],
    weight: 10,
    displayHeight: 96,
    placement: 'ground',
    introBubble: '「（點頭致意…）」',
    successBubble: '「男子漢的默契！🔥」',
    failBubble: '「帥氣地轉身離開了…」',
    introSound: 'bark',
    successSound: 'bark',
    rewards: { happiness: 10, coins: 10 },
    interactionType: 'tap'
  },
  {
    id: 'dog_jack_russell',
    name: '傑克羅素㹴',
    category: 'dog',
    spriteKey: 'enc_dog_jack_russell',
    timeOfDay: ['day'],
    weight: 9,
    displayHeight: 68,
    placement: 'ground',
    introBubble: '「汪汪！比誰跑得快？」',
    successBubble: '「追不上我吧！💨」',
    failBubble: '「一溜煙跑不見了！」',
    introSound: 'growl',
    successSound: 'happyBark',
    rewards: { happiness: 8, coins: 7 },
    interactionType: 'tap'
  },
  {
    id: 'dog_samoyed',
    name: '薩摩耶',
    category: 'dog',
    spriteKey: 'enc_dog_samoyed',
    timeOfDay: ['day', 'night'],
    weight: 10,
    displayHeight: 122,
    placement: 'ground',
    introBubble: '「（害羞探頭…）」',
    successBubble: '「微笑天使貼貼！☁️」',
    failBubble: '「害羞地躲回草叢了…」',
    introSound: 'whine',
    successSound: 'happyBark',
    rewards: { happiness: 14, coins: 8 },
    interactionType: 'tap'
  },
  {
    id: 'dog_doberman',
    name: '杜賓犬',
    category: 'dog',
    spriteKey: 'enc_dog_doberman',
    timeOfDay: ['dusk', 'night'],
    weight: 9,
    displayHeight: 128,
    placement: 'ground',
    introBubble: '「（銳利眼神盯著…）」',
    successBubble: '「酷哥認可你了！🕶️」',
    failBubble: '「冷冷瞥了一眼就走了…」',
    introSound: 'growl',
    successSound: 'bark',
    rewards: { happiness: 12, coins: 12 },
    interactionType: 'hold'
  },
  {
    id: 'dog_beagle',
    name: '米格魯',
    category: 'dog',
    spriteKey: 'enc_dog_beagle',
    timeOfDay: ['day'],
    weight: 9,
    displayHeight: 74,
    placement: 'ground',
    introBubble: '「嗅嗅…這裡有香味！」',
    successBubble: '「分你一塊小零食！🦴」',
    failBubble: '「一路聞著味道走遠了…」',
    introSound: 'bark',
    successSound: 'chew',
    rewards: { happiness: 8, hunger: 8, coins: 5 },
    interactionType: 'tap'
  },
  {
    id: 'dog_greyhound',
    name: '靈緹',
    category: 'dog',
    spriteKey: 'enc_dog_greyhound',
    timeOfDay: ['day', 'dusk'],
    weight: 8,
    displayHeight: 112,
    placement: 'ground',
    introBubble: '「（安靜吹風發呆…）」',
    successBubble: '「一起放空好療癒🍃」',
    failBubble: '「隨風悄悄散步走了…」',
    introSound: 'whine',
    successSound: 'whine',
    rewards: { happiness: 11, coins: 6 },
    interactionType: 'tap'
  },
  {
    id: 'dog_border_collie',
    name: '邊境牧羊犬',
    category: 'dog',
    spriteKey: 'enc_dog_border_collie',
    timeOfDay: ['day'],
    weight: 9,
    displayHeight: 108,
    placement: 'ground',
    introBubble: '「發現目標！保持隊形！」',
    successBubble: '「完美巡邏任務！🏅」',
    failBubble: '「迅速奔向下一區巡邏！」',
    introSound: 'happyBark',
    successSound: 'happyBark',
    rewards: { happiness: 10, coins: 10 },
    interactionType: 'tap'
  },
  {
    id: 'dog_cavalier',
    name: '查理王小獵犬',
    category: 'dog',
    spriteKey: 'enc_dog_cavalier',
    timeOfDay: ['day'],
    weight: 9,
    displayHeight: 70,
    placement: 'ground',
    introBubble: '「長耳朵甩呀甩～🎀」',
    successBubble: '「最喜歡交朋友了！💕」',
    failBubble: '「蹦蹦跳跳地跑開了～」',
    introSound: 'happyBark',
    successSound: 'happyBark',
    rewards: { happiness: 13, coins: 7 },
    interactionType: 'tap'
  },
  {
    id: 'dog_german_shepherd',
    name: '德國狼犬',
    category: 'dog',
    spriteKey: 'enc_dog_german_shepherd',
    timeOfDay: ['dusk', 'night'],
    weight: 10,
    displayHeight: 124,
    placement: 'ground',
    introBubble: '「公園治安交給我！」',
    successBubble: '「雙巨犬聯手巡邏！🛡️」',
    failBubble: '「繼續去巡視草地了！」',
    introSound: 'bark',
    successSound: 'bark',
    rewards: { happiness: 12, coins: 12 },
    interactionType: 'tap'
  },
  {
    id: 'dog_chihuahua',
    name: '吉娃娃',
    category: 'dog',
    spriteKey: 'enc_dog_chihuahua',
    timeOfDay: ['day'],
    weight: 4, // 低權重稀有
    displayHeight: 56,
    placement: 'ground',
    introBubble: '「汪汪汪！（全身發抖）」',
    successBubble: '「大哥哥原諒我啦…💦」',
    failBubble: '「邊發抖邊逃跑了！」',
    introSound: 'growl',
    successSound: 'whine',
    rewards: { happiness: 9, coins: 9 },
    interactionType: 'tap'
  },
  {
    id: 'dog_pomeranian',
    name: '橘色博美',
    category: 'dog',
    spriteKey: 'enc_dog_pomeranian',
    timeOfDay: ['day', 'dusk'],
    weight: 9,
    displayHeight: 66,
    placement: 'ground',
    introBubble: '「蓬鬆毛球滾過來！🧡」',
    successBubble: '「汪！你好大隻喔！✨」',
    failBubble: '「圓滾滾地滾遠了～」',
    introSound: 'happyBark',
    successSound: 'happyBark',
    rewards: { happiness: 11, coins: 7 },
    interactionType: 'tap'
  },
  {
    id: 'dog_corgi',
    name: '三色柯基',
    category: 'dog',
    spriteKey: 'enc_dog_corgi',
    timeOfDay: ['day', 'dusk'],
    weight: 15, // 高權重
    displayHeight: 70,
    placement: 'ground',
    introBubble: '「短腿衝刺搖屁股！🍑」',
    successBubble: '「一起散步超開心！💖」',
    failBubble: '「扭著小屁股跑走囉！」',
    introSound: 'happyBark',
    successSound: 'happyBark',
    rewards: { happiness: 12, coins: 8 },
    interactionType: 'tap'
  },

  // ==================== B. 6 種公園小生物（category: 'critter'） ====================
  {
    id: 'critter_squirrel',
    name: '抱橡果松鼠',
    category: 'critter',
    spriteKey: 'enc_critter_squirrel',
    timeOfDay: ['day'],
    weight: 10,
    displayHeight: 66,
    placement: 'ground',
    introBubble: '「抱緊橡果盯著看…🌰」',
    successBubble: '「掉了一顆小點心！✨」',
    failBubble: '「咻一下爬上樹梢了！」',
    introSound: 'bark',
    successSound: 'bark',
    rewards: { happiness: 8, hunger: 6, coins: 6 },
    interactionType: 'tap'
  },
  {
    id: 'critter_snail',
    name: '慢吞吞蝸牛',
    category: 'critter',
    spriteKey: 'enc_critter_snail',
    timeOfDay: ['day'],
    weight: 9,
    displayHeight: 48,
    placement: 'ground',
    introBubble: '「（慢慢爬過步道…）」',
    successBubble: '「好奇盯著看半天👀」',
    failBubble: '「縮進殼裡休息了～」',
    introSound: 'whine',
    successSound: 'whine',
    rewards: { happiness: 7, coins: 5 },
    interactionType: 'tap'
  },
  {
    id: 'critter_sparrow',
    name: '聒噪小麻雀',
    category: 'critter',
    spriteKey: 'enc_critter_sparrow',
    timeOfDay: ['day'],
    weight: 10,
    displayHeight: 54,
    placement: 'ground',
    introBubble: '「啾啾！發現大狗狗！」',
    successBubble: '「撲通飛上樹梢啦！🐦」',
    failBubble: '「啾啾叫著飛走了！」',
    introSound: 'bark',
    successSound: 'bark',
    rewards: { happiness: 8, coins: 5 },
    interactionType: 'tap'
  },
  {
    id: 'critter_turtle',
    name: '悠閒綠烏龜',
    category: 'critter',
    spriteKey: 'enc_critter_turtle',
    timeOfDay: ['day', 'dusk'],
    weight: 9,
    displayHeight: 50,
    placement: 'ground',
    introBubble: '「（伸長脖子曬太陽…）」',
    successBubble: '「長壽好運氣分給你！🐢」',
    failBubble: '「悠哉地慢慢爬走了…」',
    introSound: 'bark',
    successSound: 'bark',
    rewards: { happiness: 9, coins: 8 },
    interactionType: 'tap'
  },
  {
    id: 'critter_hedgehog',
    name: '夜晚小刺蝟',
    category: 'critter',
    spriteKey: 'enc_critter_hedgehog',
    timeOfDay: ['night'],
    weight: 10,
    displayHeight: 52,
    placement: 'ground',
    introBubble: '「（捲成一顆小刺球…）」',
    successBubble: '「探出粉紅小鼻子！🦔」',
    failBubble: '「鑽回夜色草叢裡了…」',
    introSound: 'whine',
    successSound: 'whine',
    rewards: { happiness: 12, coins: 10 },
    interactionType: 'tap'
  },
  {
    id: 'critter_bat',
    name: '倒掛小蝙蝠',
    category: 'critter',
    spriteKey: 'enc_critter_bat',
    timeOfDay: ['night'],
    weight: 10,
    displayHeight: 72,
    placement: 'hanging',
    introBubble: '「（倒掛在樹枝眨眼…）」',
    successBubble: '「夜行夥伴打招呼！🦇」',
    failBubble: '「拍拍翅膀飛進夜空！」',
    introSound: 'bark',
    successSound: 'bark',
    rewards: { happiness: 10, coins: 10 },
    interactionType: 'tap'
  },

  // ==================== C. 4 種時段限定彩蛋（category: 'rare'） ====================
  {
    id: 'special_fireflies',
    name: '發光螢火蟲群',
    category: 'rare',
    spriteKey: 'enc_special_fireflies',
    timeOfDay: ['night'],
    weight: 6,
    displayHeight: 82,
    placement: 'air',
    introBubble: '「夜空飄來閃閃光點✨」',
    successBubble: '「捕獲滿滿夏夜星光！💫」',
    failBubble: '「點點微光隨風飄散了…」',
    introSound: 'happyBark',
    successSound: 'happyBark',
    rewards: { happiness: 16, coins: 18 },
    interactionType: 'tap'
  },
  {
    id: 'special_owl',
    name: '神秘貓頭鷹',
    category: 'rare',
    spriteKey: 'enc_special_owl',
    timeOfDay: ['night'],
    weight: 5,
    displayHeight: 88,
    placement: 'hanging',
    introBubble: '「（咕咕…居高臨下注視）」',
    successBubble: '「獲得智慧貓頭鷹祝福🦉」',
    failBubble: '「無聲地展翅掠過樹梢…」',
    introSound: 'growl',
    successSound: 'bark',
    rewards: { happiness: 14, coins: 15 },
    interactionType: 'tap'
  },
  {
    id: 'special_maple_spirit',
    name: '飄落楓葉精靈',
    category: 'rare',
    spriteKey: 'enc_special_maple_spirit',
    timeOfDay: ['dusk'],
    weight: 6,
    displayHeight: 80,
    placement: 'ground',
    introBubble: '「沙沙～秋風精靈現身🍂」',
    successBubble: '「轉圈灑落金色落葉！✨」',
    failBubble: '「化作楓葉隨晚風飄遠…」',
    introSound: 'happyBark',
    successSound: 'happyBark',
    rewards: { happiness: 18, coins: 15 },
    interactionType: 'tap'
  },
  {
    id: 'special_sakura_fairy',
    name: '櫻花小妖精',
    category: 'rare',
    spriteKey: 'enc_special_sakura_fairy',
    timeOfDay: ['day'],
    weight: 5,
    displayHeight: 88,
    placement: 'air',
    introBubble: '「花瓣雨中出現小精靈🌸」',
    successBubble: '「獲得春日幸運祝福！💖」',
    failBubble: '「乘著櫻花瓣飛走了～」',
    introSound: 'happyBark',
    successSound: 'happyBark',
    rewards: { happiness: 18, coins: 16 },
    interactionType: 'tap'
  },

  // ==================== D. 4 種公園干擾物（category: 'obstacle'） ====================
  {
    id: 'hazard_grumpy_cat',
    name: '炸毛野貓',
    category: 'obstacle',
    spriteKey: 'enc_hazard_grumpy_cat',
    timeOfDay: ['dusk', 'night'],
    weight: 10,
    displayHeight: 72,
    placement: 'ground',
    introBubble: '「哈氣！！別靠近地盤！😾」',
    successBubble: '「冷靜繞道好乖巧！👏」',
    failBubble: '「被嚇了一跳有點委屈…」',
    introSound: 'growl',
    successSound: 'bark',
    rewards: { happiness: 6, coins: 6 },
    penalty: { happiness: -6 },
    interactionType: 'tap'
  },
  {
    id: 'hazard_trash_can',
    name: '翻倒垃圾桶',
    category: 'obstacle',
    spriteKey: 'enc_hazard_trash_can',
    timeOfDay: ['day', 'dusk'],
    weight: 10,
    displayHeight: 68,
    placement: 'ground',
    introBubble: '「（散發可疑香蕉皮氣味…）」',
    successBubble: '「忍住誘惑沒去翻！✨」',
    failBubble: '「忍不住偷聞沾髒了！💦」',
    introSound: 'growl',
    successSound: 'happyBark',
    rewards: { happiness: 5, coins: 5 },
    penalty: { hygiene: -10 },
    interactionType: 'tap'
  },
  {
    id: 'hazard_sidewalk_gum',
    name: '黏糊口香糖',
    category: 'obstacle',
    spriteKey: 'enc_hazard_sidewalk_gum',
    timeOfDay: ['day'],
    weight: 9,
    displayHeight: 56,
    placement: 'ground',
    introBubble: '「哎呀！差點踩到口香糖！」',
    successBubble: '「成功閃開黏糊糊！👟」',
    failBubble: '「腳掌黏到了好討厭！💦」',
    introSound: 'whine',
    successSound: 'happyBark',
    rewards: { coins: 5 },
    penalty: { happiness: -5, hygiene: -5 },
    interactionType: 'tap'
  },
  {
    id: 'hazard_sprinkler',
    name: '暴走噴水裝置',
    category: 'obstacle',
    spriteKey: 'enc_hazard_sprinkler',
    timeOfDay: ['day'],
    weight: 9,
    displayHeight: 76,
    placement: 'ground',
    introBubble: '「滋滋滋——突然噴水啦！💦」',
    successBubble: '「及時閃避沒淋濕！⚡」',
    failBubble: '「被噴得一身濕答答…💦」',
    introSound: 'bark',
    successSound: 'happyBark',
    rewards: { happiness: 8, coins: 6 },
    penalty: { hygiene: -8 },
    interactionType: 'tap'
  }
];

/** 依單一權重清單做加權隨機抽取 */
function weightedPick<T>(items: T[], getWeight: (item: T) => number): T | null {
  if (items.length === 0) return null;
  const total = items.reduce((sum, item) => sum + Math.max(0.01, getWeight(item)), 0);
  let roll = Math.random() * total;
  for (const item of items) {
    roll -= Math.max(0.01, getWeight(item));
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

/**
 * 依現實時段套用類別權重 + 未遇過優先圖鑑加權抽出 1 個遭遇角色：
 * - 白天（06:00–16:59）：狗狗 45% / 小生物 35% / 干擾物 15% / 彩蛋 5%
 * - 黃昏（17:00–18:59）：狗狗 40% / 小生物 25% / 彩蛋 20% / 干擾物 15%
 * - 夜晚（19:00–05:59）：小生物與彩蛋 45% / 狗狗 35% / 干擾物 20%
 * - 尚未記錄於 `seenEncounters` 的角色權重額外乘以 2.4 倍
 */
export function pickRandomEncounter(
  period: TimePeriod,
  seenEncounters: ReadonlySet<string>
): EncounterConfig | null {
  const periodPool = ENCOUNTER_CONFIGS.filter((item) => item.timeOfDay.includes(period));
  if (periodPool.length === 0) return null;

  // 定義各時段的分組權重
  type Bucket = { categories: EncounterCategory[]; ratio: number };
  const buckets: Bucket[] =
    period === 'day'
      ? [
          { categories: ['dog'], ratio: 45 },
          { categories: ['critter'], ratio: 35 },
          { categories: ['obstacle'], ratio: 15 },
          { categories: ['rare'], ratio: 5 }
        ]
      : period === 'dusk'
        ? [
            { categories: ['dog'], ratio: 40 },
            { categories: ['critter'], ratio: 25 },
            { categories: ['rare'], ratio: 20 },
            { categories: ['obstacle'], ratio: 15 }
          ]
        : [
            { categories: ['critter', 'rare'], ratio: 45 },
            { categories: ['dog'], ratio: 35 },
            { categories: ['obstacle'], ratio: 20 }
          ];

  // 只保留在該時段有可用角色的分組
  const availableBuckets = buckets
    .map((bucket) => ({
      ...bucket,
      candidates: periodPool.filter((item) => bucket.categories.includes(item.category))
    }))
    .filter((b) => b.candidates.length > 0);

  if (availableBuckets.length === 0) return null;

  // 若分組內仍有尚未遇過的角色，稍微提升該分組被抽中的機會，讓圖鑑推進更有感
  const chosenBucket = weightedPick(availableBuckets, (bucket) => {
    const hasUnseen = bucket.candidates.some((c) => !seenEncounters.has(c.id));
    return hasUnseen ? bucket.ratio * 1.15 : bucket.ratio;
  });

  if (!chosenBucket) return null;

  return weightedPick(chosenBucket.candidates, (item) => {
    const unseenBoost = seenEncounters.has(item.id) ? 1 : UNSEEN_ENCOUNTER_WEIGHT_MULTIPLIER;
    return item.weight * unseenBoost;
  });
}
