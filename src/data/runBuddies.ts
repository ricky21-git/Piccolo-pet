import { ENCOUNTER_CONFIGS, type EncounterConfig } from './encounters';

/** 跑步單局時間（秒） */
export const RUN_DURATION_SEC = 25;

/** 跑步夥伴特長類型 */
export type RunPerk = 'heart' | 'magnet' | 'sniffer' | 'speedy' | 'cheer' | 'steady';

/** 單一跑步夥伴的特性設定 */
export interface RunBuddyTrait {
  /** 跑速倍率（影響捲動速度與跑出的距離） */
  pace: number;
  perk: RunPerk;
}

/** 特長的顯示名稱與說明 */
export const RUN_PERK_INFO: Record<RunPerk, { label: string; desc: string }> = {
  heart: { label: '🛡️ 護衛', desc: '起跑多 1 顆愛心' },
  magnet: { label: '🧲 聰明', desc: '幫忙把骨頭趕過來' },
  sniffer: { label: '👃 好鼻子', desc: '路上骨頭變更多' },
  speedy: { label: '⚡ 飛毛腿', desc: '跑更快、距離更長' },
  cheer: { label: '📣 啦啦隊', desc: '跑完心情額外 +10' },
  steady: { label: '🐢 慢慢跑', desc: '速度放慢、障礙較少' }
};

/** 24 隻公園狗狗的跑步特性 */
const RUN_BUDDY_TRAITS: Record<string, RunBuddyTrait> = {
  dog_golden_retriever: { pace: 1.0, perk: 'cheer' },
  dog_poodle_black: { pace: 1.0, perk: 'magnet' },
  dog_shiba_inu: { pace: 1.0, perk: 'sniffer' },
  dog_jack_russell: { pace: 1.15, perk: 'speedy' },
  dog_samoyed: { pace: 0.95, perk: 'heart' },
  dog_doberman: { pace: 1.05, perk: 'heart' },
  dog_beagle: { pace: 0.95, perk: 'sniffer' },
  dog_greyhound: { pace: 1.25, perk: 'speedy' },
  dog_border_collie: { pace: 1.1, perk: 'magnet' },
  dog_cavalier: { pace: 0.92, perk: 'cheer' },
  dog_german_shepherd: { pace: 1.05, perk: 'heart' },
  dog_chihuahua: { pace: 0.85, perk: 'steady' },
  dog_pomeranian: { pace: 0.9, perk: 'cheer' },
  dog_corgi: { pace: 0.88, perk: 'steady' },
  dog_husky: { pace: 1.15, perk: 'speedy' },
  dog_french_bulldog: { pace: 0.88, perk: 'steady' },
  dog_dachshund: { pace: 0.92, perk: 'sniffer' },
  dog_pug: { pace: 0.86, perk: 'cheer' },
  dog_dalmatian: { pace: 1.18, perk: 'speedy' },
  dog_bichon: { pace: 0.92, perk: 'cheer' },
  dog_akita: { pace: 1.02, perk: 'heart' },
  dog_schnauzer: { pace: 1.0, perk: 'magnet' },
  dog_bernese: { pace: 0.96, perk: 'heart' },
  dog_maltese: { pace: 0.86, perk: 'steady' }
};

const DEFAULT_TRAIT: RunBuddyTrait = { pace: 1.0, perk: 'cheer' };

/** 跑步途中夥伴隨機喊出的加油台詞 */
export const RUN_CHEER_LINES = ['衝呀！', '汪！跟上～', '好快好快！', '再一下下！', '一起加油！'];

export function getRunBuddyTrait(id: string): RunBuddyTrait {
  return RUN_BUDDY_TRAITS[id] ?? DEFAULT_TRAIT;
}

/** 所有可以當跑步夥伴的狗狗（圖鑑中的狗狗類別） */
export function getRunBuddyCandidates(): EncounterConfig[] {
  return ENCOUNTER_CONFIGS.filter((c) => c.category === 'dog');
}

/** 依 ID 取得跑步夥伴設定（僅限狗狗） */
export function getRunBuddyConfig(id: string): EncounterConfig | undefined {
  return ENCOUNTER_CONFIGS.find((c) => c.id === id && c.category === 'dog');
}
