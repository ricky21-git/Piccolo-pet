import type Phaser from 'phaser';
import {
  BED_PRICES,
  DAILY_ALL_BONUS,
  ROBOT_MAX_CHARGES,
  ROBOT_RECHARGE_COST,
  SHOP_PRICES,
  type PetManager
} from '../core/PetManager';
import type { SoundManager } from '../managers/SoundManager';
import type {
  BedType,
  ConsumableItemId,
  DailyTaskKey,
  MiniGameSummary,
  OutdoorSummary,
  PetActionType,
  RunResult,
  PetMoodState,
  PetState,
  ShopCategory,
  ShopItemId,
  SkillId
} from '../types/pet';
import { SKILL_IDS } from '../types/pet';
import { DiaryController } from './DiaryController';
import { EnglishQuizOverlay } from './EnglishQuizOverlay';
import type { OutdoorEventPayload } from '../scenes/OutdoorScene';
import type { RunHudPayload } from '../scenes/RunScene';
import {
  getRunBuddyCandidates,
  getRunBuddyConfig,
  getRunBuddyTrait,
  RUN_PERK_INFO
} from '../data/runBuddies';
import { getRoomThemeConfig, ROOM_THEMES, type RoomThemeId } from '../data/rooms';
import { HOLIDAYS } from '../data/holidays';
import {
  getOutfitAssetUrl,
  getOutfitConfig,
  isOutfitOnSale,
  OUTFIT_CATEGORY_LABELS,
  OUTFIT_CONFIGS,
  type OutfitConfig,
  type OutfitId
} from '../data/outfits';
import { OUTFIT_CHANGED_EVENT } from '../managers/OutfitManager';
import { OUTFIT_SHEET_LAYOUT } from '../data/outfitSheetLayout';
import { BADGE_CONFIGS, BADGE_GROUPS, getBadgeConfig } from '../data/badges';
import { DOG_GIFTS, getDogGiftAssetPath, type DogGiftRarity } from '../data/dogGifts';
import {
  formatMiniGameStatDeltas,
  getMiniGameConfig,
  isMiniGameId,
  MEMORY_UNLOCK_SEEN_COUNT,
  MINI_GAME_CONFIGS,
  type MiniGameId,
  type MiniGameLocation
} from '../data/miniGames';

/** 小遊戲按鈕列的一顆按鈕 */
export interface MiniGamePadButton {
  id: string;
  emoji: string;
  label: string;
  /** 按鈕底色（CSS 色碼） */
  color: string;
}

/** 小遊戲 HUD 更新內容（extra 用於顯示回合、配對數等附加資訊） */
export interface MiniGameHudPayload {
  timeLeft?: number;
  score: number;
  extra?: string;
}
import {
  ENCOUNTER_CONFIGS,
  getEncounterAssetUrl,
  type EncounterCategory
} from '../data/encounters';

const INSTALL_BANNER_DISMISSED_KEY = 'pixel_pet_install_banner_dismissed';

const CONSUMABLE_IDS: ConsumableItemId[] = [
  'dogBiscuit',
  'dentalBone',
  'puppuccino',
  'chickenJerky',
  'salmonSushi',
  'steak',
  'pumpkinSoup',
  'cake',
  'wagyuFeast',
  'bathBomb',
  'energyDrink',
  'groomingSpa',
  'trainingManual',
  'medicine',
  'luckyBox'
];

/**
 * 負責管理頂部狀態數值條、金幣、陪伴天數、靜音按鈕、
 * 底部互動按鈕（日常 5 鍵 + 賺金幣 + 商店）、三分類雜貨店彈窗、
 * 小遊戲高解析度 HUD / 結算視窗與 PWA 加入主畫面引導條
 */
export class UIController {
  private petManager: PetManager;
  private soundManager: SoundManager;
  private game: Phaser.Game;
  private toastTimerId: number | null = null;
  private lastActionTime = 0;

  // DOM 元素快取
  private valHunger = document.getElementById('val-hunger')!;
  private valHappiness = document.getElementById('val-happiness')!;
  private valHygiene = document.getElementById('val-hygiene')!;
  private valHealth = document.getElementById('val-health')!;

  private barHunger = document.getElementById('bar-hunger')!;
  private barHappiness = document.getElementById('bar-happiness')!;
  private barHygiene = document.getElementById('bar-hygiene')!;
  private barHealth = document.getElementById('bar-health')!;

  private companionDaysEl = document.getElementById('companion-days')!;
  private tasksBtn = document.getElementById('btn-tasks')!;
  private taskDotEl = document.getElementById('task-dot')!;
  private codexBtn = document.getElementById('btn-codex')!;
  private codexMiniCountEl = document.getElementById('codex-mini-count')!;
  private coinBadge = document.getElementById('coin-badge')!;
  private sunglassesBtn = document.getElementById('btn-sunglasses')!;
  private muteBtn = document.getElementById('btn-mute')!;
  private settingsBtn = document.getElementById('btn-settings')!;
  private floatingLayer = document.getElementById('floating-text-layer')!;

  // 今日任務、公園圖鑑與設定備份彈窗 DOM
  private tasksModal = document.getElementById('tasks-modal')!;
  private tasksBackdrop = document.getElementById('tasks-backdrop')!;
  private tasksCloseBtn = document.getElementById('btn-tasks-close')!;
  private codexModal = document.getElementById('codex-modal')!;
  private codexBackdrop = document.getElementById('codex-backdrop')!;
  private codexCloseBtn = document.getElementById('btn-codex-close')!;
  private codexProgressTextEl = document.getElementById('codex-progress-text')!;
  private codexProgressPctEl = document.getElementById('codex-progress-pct')!;
  private codexProgressFillEl = document.getElementById('codex-progress-fill')!;
  private codexListEl = document.getElementById('codex-list')!;
  private codexTab: 'park' | 'gifts' = 'park';
  private badgesBtn = document.getElementById('btn-badges')!;
  private badgesMiniCountEl = document.getElementById('badges-mini-count')!;
  private badgeDotEl = document.getElementById('badge-dot')!;
  private badgesModal = document.getElementById('badges-modal')!;
  private badgesBackdrop = document.getElementById('badges-backdrop')!;
  private badgesCloseBtn = document.getElementById('btn-badges-close')!;
  private badgesProgressTextEl = document.getElementById('badges-progress-text')!;
  private badgesProgressPctEl = document.getElementById('badges-progress-pct')!;
  private badgesProgressFillEl = document.getElementById('badges-progress-fill')!;
  private badgesListEl = document.getElementById('badges-list')!;
  /** 上次畫面更新時已達成的獎章（null = 尚未初始化，開遊戲時不跳通知） */
  private knownAchievedBadges: Set<string> | null = null;
  private badgesSignature = '';
  private diary!: DiaryController;
  private settingsModal = document.getElementById('settings-modal')!;
  private settingsBackdrop = document.getElementById('settings-backdrop')!;
  private settingsCloseBtn = document.getElementById('btn-settings-close')!;
  private saveCodeInput = document.getElementById('save-code-input') as HTMLTextAreaElement;
  private exportSaveBtn = document.getElementById('btn-export-save')!;
  private importSaveBtn = document.getElementById('btn-import-save')!;
  private moodBadge = document.getElementById('mood-badge')!;
  private poopBadge = document.getElementById('poop-badge')!;
  private toastBubble = document.getElementById('toast-bubble')!;
  private controlsDock = document.getElementById('controls-dock')!;
  private sleepBtn = document.getElementById('btn-sleep')!;
  private sleepIcon = document.getElementById('sleep-icon') as HTMLImageElement;
  private sleepLabel = document.getElementById('sleep-label')!;

  // 小遊戲、散步、訓練與四分類商店相關 DOM
  private miniGameBtn = document.getElementById('btn-minigame')!;
  private outdoorBtn = document.getElementById('btn-outdoor')!;
  private trainingBtn = document.getElementById('btn-training')!;
  private shopBtn = document.getElementById('btn-shop')!;
  private trainingModal = document.getElementById('training-modal')!;
  private trainingBackdrop = document.getElementById('training-backdrop')!;
  private trainingCloseBtn = document.getElementById('btn-training-close')!;
  private nightBadgeStatusEl = document.getElementById('night-badge-status')!;
  private enableShakeBtn = document.getElementById('btn-enable-shake')!;
  private comfortHudEl = document.getElementById('comfort-hud')!;
  private comfortHudLabelEl = document.getElementById('comfort-hud-label')!;
  private comfortHudFillEl = document.getElementById('comfort-hud-fill')!;
  private nightWhisperEl = document.getElementById('night-whisper')!;
  private shakeListenerBound = false;
  private lastShakeTriggerAt = 0;
  private shopModal = document.getElementById('shop-modal')!;
  private shopBackdrop = document.getElementById('shop-backdrop')!;
  private shopCloseBtn = document.getElementById('btn-shop-close')!;
  private shopCoinsEl = document.getElementById('shop-coins')!;
  private shopBuffStatusEl = document.getElementById('shop-buff-status')!;

  private goldenCardEl = document.getElementById('shop-card-goldenBall')!;
  private goldenIconEl = document.getElementById('icon-goldenBall')!;
  private goldenReqBox = document.getElementById('golden-req-box')!;
  private robotDescEl = document.getElementById('desc-robotVacuum')!;

  // 小遊戲高解析度 DOM HUD 與結算視窗
  private miniGameHud = document.getElementById('minigame-hud')!;
  private mgTimerEl = document.getElementById('mg-timer')!;
  private mgScoreEl = document.getElementById('mg-score')!;
  private mgHintEl = document.getElementById('mg-hint')!;
  private miniGameResult = document.getElementById('minigame-result')!;
  private mgFinalScoreEl = document.getElementById('mg-final-score')!;
  private mgFinalCoinsEl = document.getElementById('mg-final-coins')!;
  private mgExtraEl = document.getElementById('mg-extra')!;
  private mgResultTitleEl = document.getElementById('mg-result-title')!;
  private mgBestScoreEl = document.getElementById('mg-best-score')!;
  private mgNewRecordEl = document.getElementById('mg-new-record')!;
  private mgStatSubEl = document.getElementById('mg-stat-sub')!;
  private gameMenuModal = document.getElementById('game-menu-modal')!;
  private bathBonusEl = document.getElementById('bath-bonus')!;
  private stageWrapperEl = document.querySelector<HTMLElement>('.stage-wrapper')!;
  private mgQuoteEl = document.getElementById('mg-quote')!;
  private mgPadEl = document.getElementById('mg-pad')!;
  private mgQuoteNameEl = document.getElementById('mg-quote-name')!;
  private mgQuoteTextEl = document.getElementById('mg-quote-text')!;
  private mgQuoteTimerIds: number[] = [];
  private bathBonusLeftEl = document.getElementById('bath-bonus-left')!;
  private bathBonusTimerId: number | null = null;
  private giftReplyEl = document.getElementById('gift-reply')!;
  private giftReplyTextEl = document.getElementById('gift-reply-text')!;
  private giftReplyLeftEl = document.getElementById('gift-reply-left')!;
  private giftReplyTreatBtn = document.getElementById('btn-gift-reply-treat') as HTMLButtonElement;
  private giftReplyTimerId: number | null = null;
  private gameMenuBackdrop = document.getElementById('game-menu-backdrop')!;
  private gameMenuCloseBtn = document.getElementById('btn-game-menu-close')!;
  private gameMenuListEl = document.getElementById('game-menu-list')!;
  private outingGameListEl = document.getElementById('outing-game-list')!;
  private mgReplayBtn = document.getElementById('btn-mg-replay')!;
  private mgExitBtn = document.getElementById('btn-mg-exit')!;
  private mgHintTimerId: number | null = null;

  // 房間撒嬌氣泡與洗澡進度條（原生高解析度 DOM）
  private attentionBubbleEl = document.getElementById('attention-bubble')!;
  private bathHudEl = document.getElementById('bath-hud')!;
  private bathHudLabelEl = document.getElementById('bath-hud-label')!;
  private bathHudFillEl = document.getElementById('bath-hud-fill')!;

  // 戶外散步高解析度 HUD / 事件卡 / 遭遇氣泡 / 結算卡
  private outdoorHudEl = document.getElementById('outdoor-hud')!;
  private odTimerEl = document.getElementById('od-timer')!;
  private outdoorEventEl = document.getElementById('outdoor-event')!;
  private odEventTitleEl = document.getElementById('od-event-title')!;
  private odEventDescEl = document.getElementById('od-event-desc')!;
  private odActionBtn = document.getElementById('btn-od-action')!;
  private outdoorEncounterEl = document.getElementById('outdoor-encounter-bubble')!;
  private odEncCardEl = document.getElementById('od-enc-card')!;
  private odEncNameEl = document.getElementById('od-enc-name')!;
  private odEncHintEl = document.getElementById('od-enc-hint')!;
  private odEncTextEl = document.getElementById('od-enc-text')!;
  private odEncBadgesEl = document.getElementById('od-enc-badges')!;
  private odEncBarFillEl = document.getElementById('od-enc-bar-fill')!;
  private outdoorResultEl = document.getElementById('outdoor-result')!;
  private odResultStatsEl = document.getElementById('od-result-stats')!;
  private odHomeBtn = document.getElementById('btn-od-home')!;

  // 出門選單（散步／跑步）與跑步 HUD / 結算卡
  private outingModal = document.getElementById('outing-modal')!;
  private outingBackdrop = document.getElementById('outing-backdrop')!;
  private outingCloseBtn = document.getElementById('btn-outing-close')!;
  private outingWalkBtn = document.getElementById('btn-outing-walk')!;
  private outingRunCountEl = document.getElementById('outing-run-count')!;
  private outingBuddyGridEl = document.getElementById('outing-buddy-grid')!;
  private runHudEl = document.getElementById('run-hud')!;
  private runTimerEl = document.getElementById('run-timer')!;
  private runDistanceEl = document.getElementById('run-distance')!;
  private runBonesEl = document.getElementById('run-bones')!;
  private runHeartsEl = document.getElementById('run-hearts')!;
  private runHintEl = document.getElementById('run-hint')!;
  private runResultEl = document.getElementById('run-result')!;
  private runResultTitleEl = document.getElementById('run-result-title')!;
  private runResultStatsEl = document.getElementById('run-result-stats')!;
  private runReplayBtn = document.getElementById('btn-run-replay')!;
  private runExitBtn = document.getElementById('btn-run-exit')!;
  private runHintTimerId: number | null = null;

  // 衣櫃彈窗與商店服裝分頁
  private wardrobeBtn = document.getElementById('btn-wardrobe')!;
  private wardrobeMiniCountEl = document.getElementById('wardrobe-mini-count')!;
  private wardrobeModal = document.getElementById('wardrobe-modal')!;
  private wardrobeBackdrop = document.getElementById('wardrobe-backdrop')!;
  private wardrobeCloseBtn = document.getElementById('btn-wardrobe-close')!;
  private wardrobeCurrentNameEl = document.getElementById('wardrobe-current-name')!;
  private wardrobeUndressBtn = document.getElementById('btn-wardrobe-undress')!;
  private wardrobeGridEl = document.getElementById('wardrobe-grid')!;
  private wardrobeShopBtn = document.getElementById('btn-wardrobe-shop')!;
  private wardrobeShopDescEl = document.getElementById('wardrobe-shop-desc')!;
  private outfitShopPanelEl = document.getElementById('tab-panel-outfit')!;
  private roomShopPanelEl = document.getElementById('tab-panel-room')!;
  private roomSwitchBtn = document.getElementById('btn-room-switch')!;
  private isInSubScene = false;
  private roomPreviewBar?: HTMLDivElement;
  private previewRoomIndex = 0;
  private previewPeriod: 'day' | 'dusk' | 'night' = 'day';

  constructor(petManager: PetManager, soundManager: SoundManager, game: Phaser.Game) {
    this.petManager = petManager;
    this.soundManager = soundManager;
    this.game = game;

    this.bindActionButtons();
    this.bindMuteButton();
    this.bindMiniGameAndShop();
    this.bindMiniGameOverlay();
    this.bindRoomHudOverlays();
    this.bindOutdoorOverlay();
    this.bindOutingModal();
    this.bindRunOverlay();
    this.bindWardrobeAndOutfitShop();
    this.bindTrainingAndShake();
    this.bindDailyTasksAndSettings();
    this.bindCodexModal();
    this.bindBadgesModal();
    this.diary = new DiaryController(petManager, soundManager, game, (msg) => this.showToast(msg));
    new EnglishQuizOverlay(petManager, soundManager, game);
    this.setupInstallBanner();

    this.petManager.subscribe((state, mood) => {
      this.renderState(state, mood);
    });
  }

  /** 綁定戶外散步按鈕、事件互動卡與結算回家的原生 DOM 介面 */
  private bindOutdoorOverlay(): void {
    const startOutdoor = () => {
      const check = this.petManager.canGoOutdoor();
      if (!check.success) {
        this.soundManager.playAlert();
        this.showToast(check.message);
        return;
      }
      this.showToast(check.message);
      this.game.events.emit('start-outdoor');
    };

    // 底部「散步」按鈕改為開啟出門選單（散步 / 一起跑步）
    this.outdoorBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.openOutingModal();
    });

    this.outingWalkBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.closeOutingModal();
      startOutdoor();
    });

    // 點擊頭頂「想出門散步」情緒氣泡也可直接出發
    this.game.events.on('request-outdoor', startOutdoor);

    this.game.events.on('outdoor-state', (inOutdoor: boolean) => {
      this.isInSubScene = inOutdoor;
      this.updateRoomSwitchButton(this.petManager.getState());
      this.controlsDock.classList.toggle('hidden', inOutdoor);
      this.outdoorHudEl.classList.toggle('hidden', !inOutdoor);
      // 底部按鈕列顯示／隱藏會改變舞台大小，需通知 Phaser 重新計算畫布尺寸
      this.refreshGameScale();
      this.outdoorEventEl.classList.add('hidden');
      this.outdoorEncounterEl.classList.add('hidden');
      this.outdoorResultEl.classList.add('hidden');
      if (inOutdoor) {
        this.closeShop();
        this.trainingModal.classList.add('hidden');
        this.codexModal.classList.add('hidden');
        this.badgesModal.classList.add('hidden');
        this.wardrobeModal.classList.add('hidden');
        this.diary.close();
      }
    });

    this.game.events.on('outdoor-hud-update', ({ timeLeft }: { timeLeft: number }) => {
      this.odTimerEl.textContent = `⏱ ${timeLeft}s`;
    });

    this.game.events.on('outdoor-event-show', (payload: OutdoorEventPayload) => {
      this.odEventTitleEl.textContent = payload.title;
      this.odEventDescEl.textContent = payload.desc;
      this.odActionBtn.textContent = payload.actionLabel;
      this.outdoorEventEl.classList.remove('hidden');
    });

    this.game.events.on('outdoor-event-resolved', (toastMsg: string) => {
      this.outdoorEventEl.classList.add('hidden');
      this.showToast(toastMsg);
    });

    this.game.events.on('outdoor-event-cancel', () => {
      this.outdoorEventEl.classList.add('hidden');
      this.outdoorEncounterEl.classList.add('hidden');
    });

    // 高解析度特殊遭遇互動氣泡（支援點擊、杜賓犬長按安撫與結果徽章展示）
    this.outdoorEncounterEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.events.emit('outdoor-encounter-pointerdown');
    });
    const endEncounterHold = () => {
      this.game.events.emit('outdoor-encounter-pointerup');
    };
    this.outdoorEncounterEl.addEventListener('pointerup', endEncounterHold);
    this.outdoorEncounterEl.addEventListener('pointerleave', endEncounterHold);
    this.outdoorEncounterEl.addEventListener('pointercancel', endEncounterHold);

    this.game.events.on(
      'outdoor-encounter-show',
      (payload: {
        name: string;
        text: string;
        hint: string;
        theme: 'normal' | 'rare' | 'obstacle';
        isHold: boolean;
        initialPct: number;
      }) => {
        this.odEncCardEl.classList.remove('is-rare', 'is-obstacle', 'is-hold');
        if (payload.theme === 'rare') this.odEncCardEl.classList.add('is-rare');
        if (payload.theme === 'obstacle') this.odEncCardEl.classList.add('is-obstacle');
        if (payload.isHold) this.odEncCardEl.classList.add('is-hold');

        this.odEncNameEl.textContent = payload.name;
        this.odEncHintEl.textContent = payload.hint;
        this.odEncTextEl.textContent = payload.text;
        this.odEncBadgesEl.innerHTML = '';
        this.odEncBadgesEl.classList.add('hidden');
        this.odEncBarFillEl.style.width = `${Math.max(0, Math.min(100, payload.initialPct))}%`;
        this.outdoorEncounterEl.classList.remove('hidden');
      }
    );

    this.game.events.on('outdoor-encounter-progress', (pct: number) => {
      this.odEncBarFillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    });

    this.game.events.on(
      'outdoor-encounter-result',
      (payload: {
        text: string;
        hint: string;
        badges: Array<{ text: string; tone: 'good' | 'coin' | 'warn' }>;
        barPct: number;
      }) => {
        this.odEncTextEl.textContent = payload.text;
        this.odEncHintEl.textContent = payload.hint;
        this.odEncBarFillEl.style.width = `${Math.max(0, Math.min(100, payload.barPct))}%`;
        if (payload.badges.length > 0) {
          this.odEncBadgesEl.innerHTML = payload.badges
            .map((b) => `<span class="od-enc-badge tone-${b.tone}">${b.text}</span>`)
            .join('');
          this.odEncBadgesEl.classList.remove('hidden');
        } else {
          this.odEncBadgesEl.innerHTML = '';
          this.odEncBadgesEl.classList.add('hidden');
        }
      }
    );

    this.game.events.on('outdoor-encounter-hide', () => {
      this.outdoorEncounterEl.classList.add('hidden');
    });

    this.odActionBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.game.events.emit('outdoor-event-action');
    });

    this.game.events.on('outdoor-result', (summary: OutdoorSummary) => {
      this.outdoorEventEl.classList.add('hidden');
      const rows: string[] = [];
      rows.push(
        `<div class="mg-stat-row"><span>撿到金幣</span><strong class="mg-val-coin">+${summary.coins} 🪙</strong></div>`
      );
      if (summary.dentalBones > 0) {
        rows.push(
          `<div class="mg-stat-row"><span>額外戰利品</span><strong class="mg-val-score">🦴 潔牙骨 ×${summary.dentalBones}</strong></div>`
        );
      }
      const statParts = [
        `心情 ${summary.happinessDelta >= 0 ? '+' : ''}${summary.happinessDelta}`
      ];
      if (summary.healthDelta !== 0) statParts.push(`健康 ${summary.healthDelta > 0 ? '+' : ''}${summary.healthDelta}`);
      if (summary.hygieneDelta !== 0) statParts.push(`清潔 ${summary.hygieneDelta > 0 ? '+' : ''}${summary.hygieneDelta}`);
      const netHunger = (summary.hungerDelta ?? 0) - 5;
      statParts.push(`飽食 ${netHunger >= 0 ? '+' : ''}${netHunger}`);
      if (summary.skillDelta && summary.skillDelta > 0) {
        statParts.push(`才藝 +${summary.skillDelta}`);
      }
      rows.push(`<div class="mg-stat-sub">${statParts.join('　・　')}</div>`);

      this.odResultStatsEl.innerHTML = rows.join('');
      this.outdoorResultEl.classList.remove('hidden');
    });

    this.odHomeBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.outdoorResultEl.classList.add('hidden');
      this.game.events.emit('outdoor-return-home');
    });
  }

  /** 綁定出門選單的關閉與跑步夥伴選擇 */
  private bindOutingModal(): void {
    this.outingBackdrop.addEventListener('click', () => this.closeOutingModal());
    this.outingCloseBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.closeOutingModal();
    });

    this.outingBuddyGridEl.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-buddy-id]');
      if (!card) return;
      const buddyId = card.dataset.buddyId ?? '';
      const check = this.petManager.canGoRun(buddyId);
      if (!check.success) {
        this.soundManager.playAlert();
        this.showToast(check.message);
        return;
      }
      this.soundManager.playClick();
      this.closeOutingModal();
      this.showToast(check.message);
      this.game.events.emit('start-run', buddyId);
    });
  }

  /**
   * 小遊戲按鈕列：
   * - minigame-pad (buttons | null)：設定或收起按鈕
   * - minigame-pad-enabled (boolean)：切換可否按
   * - minigame-pad-flash (id)：讓按鈕亮一下
   * - 按下時送出 minigame-pad-press (id)
   */
  private bindMiniGamePad(): void {
    const hide = (): void => {
      this.mgPadEl.classList.add('hidden');
      this.mgPadEl.innerHTML = '';
    };

    this.game.events.on('minigame-pad', (buttons: MiniGamePadButton[] | null) => {
      if (!buttons || buttons.length === 0) {
        hide();
        return;
      }
      this.mgPadEl.innerHTML = buttons
        .map(
          (b) => `
            <button type="button" class="mg-pad-btn" data-pad-id="${b.id}" style="--pad-color: ${b.color}">
              <span class="mg-pad-emoji">${b.emoji}</span>
              <span class="mg-pad-label">${b.label}</span>
            </button>`
        )
        .join('');
      this.mgPadEl.classList.add('is-disabled');
      this.mgPadEl.classList.remove('hidden');
    });

    this.game.events.on('minigame-pad-enabled', (enabled: boolean) => {
      this.mgPadEl.classList.toggle('is-disabled', !enabled);
    });

    this.game.events.on('minigame-pad-flash', (id: string) => {
      const btn = this.mgPadEl.querySelector<HTMLElement>(`[data-pad-id="${id}"]`);
      if (!btn) return;
      btn.classList.remove('is-flash');
      void btn.offsetWidth;
      btn.classList.add('is-flash');
      window.setTimeout(() => btn.classList.remove('is-flash'), 380);
    });

    // 用 pointerdown 讓連按反應更即時（手機 click 會有延遲）
    this.mgPadEl.addEventListener('pointerdown', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-pad-id]');
      if (!btn || this.mgPadEl.classList.contains('is-disabled')) return;
      e.preventDefault();
      this.game.events.emit('minigame-pad-press', btn.dataset.padId);
    });

    this.game.events.on('minigame-state', hide);
    this.game.events.on('minigame-result', () => this.mgPadEl.classList.add('is-disabled'));
  }

  /** 小遊戲角色台詞泡泡：rx / ry 是錨點佔 canvas 寬高的比例 */
  private bindMiniGameQuote(): void {
    const clearTimers = (): void => {
      this.mgQuoteTimerIds.forEach((id) => window.clearTimeout(id));
      this.mgQuoteTimerIds = [];
    };
    const hide = (): void => {
      clearTimers();
      this.mgQuoteEl.classList.add('hidden');
    };

    this.game.events.on(
      'minigame-quote',
      ({ name, quote, rare, rx, ry }: { name: string; quote: string; rare: boolean; rx: number; ry: number }) => {
        clearTimers();
        const canvasRect = this.game.canvas.getBoundingClientRect();
        const stageRect = this.stageWrapperEl.getBoundingClientRect();
        this.mgQuoteEl.style.left = `${canvasRect.left - stageRect.left + rx * canvasRect.width}px`;
        const anchorTop = canvasRect.top - stageRect.top + ry * canvasRect.height;
        this.mgQuoteEl.style.bottom = `${stageRect.height - anchorTop}px`;
        this.mgQuoteNameEl.textContent = name;
        this.mgQuoteTextEl.textContent = quote;
        this.mgQuoteEl.classList.toggle('is-rare', rare);
        this.mgQuoteEl.classList.remove('is-fading', 'hidden');
        // 重新觸發彈出動畫
        this.mgQuoteEl.style.animation = 'none';
        void this.mgQuoteEl.offsetWidth;
        this.mgQuoteEl.style.animation = '';
        this.mgQuoteTimerIds.push(
          window.setTimeout(() => this.mgQuoteEl.classList.add('is-fading'), 1600),
          window.setTimeout(hide, 1900)
        );
      }
    );

    this.game.events.on('minigame-state', hide);
    this.game.events.on('minigame-result', hide);
  }

  /** 收下狗狗的小禮物後跳出回應卡（摸摸牠／回送餅乾），12 秒沒回應自動收起 */
  private bindGiftReply(): void {
    const hide = (): void => {
      this.giftReplyEl.classList.add('hidden');
      if (this.giftReplyTimerId !== null) {
        window.clearTimeout(this.giftReplyTimerId);
        this.giftReplyTimerId = null;
      }
    };

    this.game.events.on('gift-reply-prompt', (payload: { label: string; biscuits: number } | null) => {
      if (!payload) {
        hide();
        return;
      }
      this.giftReplyTextEl.textContent = `收到 ${payload.label}！要怎麼謝謝狗狗？`;
      this.giftReplyLeftEl.textContent = `背包裡的蜂蜜起司餅乾 ×${payload.biscuits}`;
      this.giftReplyTreatBtn.disabled = payload.biscuits <= 0;
      this.giftReplyEl.classList.remove('hidden');
      if (this.giftReplyTimerId !== null) window.clearTimeout(this.giftReplyTimerId);
      this.giftReplyTimerId = window.setTimeout(hide, 12000);
    });

    const reply = (choice: 'pet' | 'treat') => {
      this.soundManager.playClick();
      hide();
      this.game.events.emit('gift-reply', choice);
    };
    document.getElementById('btn-gift-reply-pet')!.addEventListener('click', () => reply('pet'));
    this.giftReplyTreatBtn.addEventListener('click', () => reply('treat'));

    // 開始任何小遊戲、散步或跑步時一併收起
    this.game.events.on('minigame-state', hide);
    this.game.events.on('start-outdoor', hide);
    this.game.events.on('start-run', hide);
  }

  /** 洗完澡後的泡泡戳戳樂邀請卡：8 秒沒回應自動收起 */
  private bindBathBonusOffer(): void {
    const hide = (): void => {
      this.bathBonusEl.classList.add('hidden');
      if (this.bathBonusTimerId !== null) {
        window.clearTimeout(this.bathBonusTimerId);
        this.bathBonusTimerId = null;
      }
    };

    this.game.events.on('bath-bonus-offer', (playsLeft: number) => {
      this.bathBonusLeftEl.textContent = `今天還能玩 ${playsLeft} 次`;
      this.bathBonusEl.classList.remove('hidden');
      if (this.bathBonusTimerId !== null) window.clearTimeout(this.bathBonusTimerId);
      this.bathBonusTimerId = window.setTimeout(hide, 8000);
    });

    document.getElementById('btn-bath-bonus-yes')!.addEventListener('click', () => {
      hide();
      const check = this.petManager.canPlayMiniGame('bubble');
      if (!check.success) {
        this.soundManager.playAlert();
        this.showToast(check.message);
        return;
      }
      this.soundManager.playClick();
      this.game.events.emit('start-minigame', 'bubble');
    });

    document.getElementById('btn-bath-bonus-no')!.addEventListener('click', () => {
      this.soundManager.playClick();
      hide();
    });

    // 開始任何小遊戲、散步或跑步時一併收起
    this.game.events.on('minigame-state', hide);
    this.game.events.on('start-outdoor', hide);
    this.game.events.on('start-run', hide);
  }

  private openGameMenu(): void {
    this.renderGameMenu();
    this.gameMenuModal.classList.remove('hidden');
  }

  private closeGameMenu(): void {
    this.gameMenuModal.classList.add('hidden');
  }

  /** 小遊戲清單（賺金幣選單、出門選單共用）的點擊處理 */
  private handleGameListClick(e: Event, close: () => void): void {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-game-id]');
    const gameId = btn?.dataset.gameId;
    if (!isMiniGameId(gameId)) return;
    const check = this.petManager.canPlayMiniGame(gameId);
    if (!check.success) {
      this.soundManager.playAlert();
      this.showToast(check.message);
      return;
    }
    this.soundManager.playClick();
    close();
    this.showToast(check.message);
    this.game.events.emit('start-minigame', gameId);
  }

  private renderGameMenu(): void {
    this.renderGameList(this.gameMenuListEl, 'home');
  }

  /** 依地點渲染小遊戲按鈕：最佳紀錄、泡泡剩餘次數與未解鎖提示 */
  private renderGameList(listEl: HTMLElement, location: MiniGameLocation): void {
    const state = this.petManager.getState();
    const seenCount = state.seenEncounters.length;
    listEl.innerHTML = MINI_GAME_CONFIGS.filter((game) => game.location === location).map((game) => {
      const meta: string[] = [];
      let locked = false;
      if (!game.sceneKey) {
        locked = true;
        meta.push('🚧 製作中');
      } else {
        const best = state.miniGameBest[game.id] ?? 0;
        meta.push(`🏆 最佳 ${best} 分`);
        if (game.id === 'memory' && seenCount < MEMORY_UNLOCK_SEEN_COUNT) {
          locked = true;
          meta.push(`🔒 圖鑑 ${seenCount} / ${MEMORY_UNLOCK_SEEN_COUNT}`);
        }
        if (game.id === 'bubble') {
          const left = this.petManager.getBubblePlaysLeft();
          locked = left <= 0;
          meta.push(`今天還能玩 ${left} 次`);
        }
      }
      return `
        <button type="button" class="outing-walk-btn game-menu-btn${locked ? ' is-locked' : ''}" data-game-id="${game.id}">
          <span class="outing-walk-title">${game.emoji} ${game.title}</span>
          <span class="outing-walk-desc">${game.desc}</span>
          <span class="game-menu-meta">${meta.map((m) => `<span>${m}</span>`).join('')}</span>
        </button>
      `;
    }).join('');
  }

  private openOutingModal(): void {
    this.renderGameList(this.outingGameListEl, 'park');
    this.renderOutingBuddies();
    this.outingModal.classList.remove('hidden');
  }

  private closeOutingModal(): void {
    this.outingModal.classList.add('hidden');
  }

  /** 渲染跑步夥伴清單：已遇見的狗狗可點選，未遇見顯示剪影 */
  private renderOutingBuddies(): void {
    const seenSet = new Set(this.petManager.getSeenEncounters());
    const state = this.petManager.getState();
    const dogs = getRunBuddyCandidates();
    const unlocked = dogs.filter((d) => seenSet.has(d.id));
    this.outingRunCountEl.textContent = `${unlocked.length} / ${dogs.length}`;

    // 已遇見的排前面，方便挑選
    const sorted = [...unlocked, ...dogs.filter((d) => !seenSet.has(d.id))];
    this.outingBuddyGridEl.innerHTML = sorted
      .map((dog) => {
        const isUnlocked = seenSet.has(dog.id);
        const perk = RUN_PERK_INFO[getRunBuddyTrait(dog.id).perk];
        const runCount = state.runBuddyCounts?.[dog.id] ?? 0;
        if (!isUnlocked) {
          return `
            <div class="codex-card is-locked outing-buddy-card">
              <div class="codex-thumb-wrap">
                <img class="codex-thumb" src="${getEncounterAssetUrl(dog.id)}" alt="尚未遇見" loading="lazy" />
              </div>
              <div class="codex-name">？？？</div>
              <div class="codex-quote">散步時遇見後解鎖</div>
            </div>
          `;
        }
        return `
          <button type="button" class="codex-card outing-buddy-card is-pickable" data-buddy-id="${dog.id}">
            <div class="codex-thumb-wrap">
              <img class="codex-thumb" src="${getEncounterAssetUrl(dog.id)}" alt="${dog.name}" loading="lazy" />
            </div>
            <div class="codex-name">${dog.name}</div>
            <div class="outing-perk">${perk.label}</div>
            <div class="codex-quote">${perk.desc}</div>
            <div class="outing-run-times">${runCount > 0 ? `🐾 一起跑過 ${runCount} 次` : '✨ 還沒一起跑過'}</div>
          </button>
        `;
      })
      .join('');
  }

  /** 遊戲中隱藏上方狀態列（飽食、心情等），讓遊戲區域撐滿整個螢幕 */
  private setGameFullscreen(on: boolean): void {
    document.getElementById('app')?.classList.toggle('is-game-full', on);
  }

  /** 綁定跑步模式的高解析度 HUD 與結算卡 */
  private bindRunOverlay(): void {
    this.game.events.on(
      'run-state',
      (inRun: boolean, info?: { buddyName: string; buddyId: string }) => {
        this.isInSubScene = inRun;
        this.updateRoomSwitchButton(this.petManager.getState());
        this.controlsDock.classList.toggle('hidden', inRun);
        this.runHudEl.classList.toggle('hidden', !inRun);
        this.setGameFullscreen(inRun);
        this.refreshGameScale();
        this.runResultEl.classList.add('hidden');
        if (!inRun) return;

        this.closeShop();
        this.closeOutingModal();
        this.trainingModal.classList.add('hidden');
        this.codexModal.classList.add('hidden');
        this.badgesModal.classList.add('hidden');
        this.wardrobeModal.classList.add('hidden');
        this.diary.close();

        const perk = info ? RUN_PERK_INFO[getRunBuddyTrait(info.buddyId).perk] : null;
        this.runHintEl.textContent =
          info && perk
            ? `👆 點擊畫面跳躍！${info.buddyName}：${perk.label}（${perk.desc}）`
            : '👆 點擊畫面跳躍，閃過障礙、吃骨頭！';
        this.runHintEl.classList.remove('is-faded');
        if (this.runHintTimerId !== null) window.clearTimeout(this.runHintTimerId);
        this.runHintTimerId = window.setTimeout(() => {
          this.runHintEl.classList.add('is-faded');
        }, 3200);
      }
    );

    this.game.events.on('run-hud-update', (hud: RunHudPayload) => {
      this.runTimerEl.textContent = `⏱ ${hud.timeLeft}s`;
      this.runTimerEl.classList.toggle('is-urgent', hud.timeLeft <= 5 && hud.timeLeft > 0);
      this.runDistanceEl.textContent = `📏 ${hud.distance}m`;
      this.runBonesEl.textContent = `🦴 ${hud.bones}`;
      this.runHeartsEl.textContent = hud.hearts > 0 ? '❤️'.repeat(hud.hearts) : '💔';
    });

    this.game.events.on('run-result', (r: RunResult) => {
      const buddyName = getRunBuddyConfig(r.buddyId)?.name ?? '好朋友';
      this.runResultTitleEl.textContent = r.completed
        ? `🏁 和${buddyName}跑完全程！`
        : '💦 跑累了，休息一下吧…';

      const rows: string[] = [
        `<div class="mg-stat-row"><span>跑步距離</span><strong class="mg-val-score">${r.distance} m</strong></div>`,
        `<div class="mg-stat-row"><span>吃到骨頭</span><strong class="mg-val-score">🦴 ×${r.bones}</strong></div>`,
        `<div class="mg-stat-row"><span>跳過障礙</span><strong class="mg-val-score">${r.clears} 次</strong></div>`,
        `<div class="mg-stat-row"><span>獲得金幣</span><strong class="mg-val-coin">+${r.coins} 🪙</strong></div>`,
        r.isNewRecord
          ? `<div class="run-record-tag">🏆 刷新最佳紀錄！</div>`
          : `<div class="run-best-line">最佳紀錄 ${r.bestDistance} m</div>`
      ];
      const fmt = (label: string, v: number) => `${label} ${v >= 0 ? '+' : ''}${v}`;
      const statParts = [
        fmt('心情', r.happinessDelta),
        fmt('健康', r.healthDelta),
        fmt('清潔', r.hygieneDelta),
        fmt('飽食', r.hungerDelta)
      ];
      rows.push(`<div class="mg-stat-sub">${statParts.join('　・　')}</div>`);
      rows.push(`<div class="run-friend-line">🐾 和${buddyName}一起跑了 ${r.buddyRunCount} 次</div>`);

      this.runResultStatsEl.innerHTML = rows.join('');
      this.runResultEl.classList.remove('hidden');
    });

    this.runReplayBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.runResultEl.classList.add('hidden');
      this.game.events.emit('run-replay');
    });

    this.runExitBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.runResultEl.classList.add('hidden');
      this.game.events.emit('run-exit');
    });
  }

  /** 綁定衣櫃彈窗與商店服裝分頁（購買 / 穿上 / 脫下） */
  private bindWardrobeAndOutfitShop(): void {
    this.wardrobeBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.renderWardrobe();
      this.wardrobeModal.classList.remove('hidden');
    });
    const closeWardrobe = () => this.wardrobeModal.classList.add('hidden');
    this.wardrobeBackdrop.addEventListener('click', closeWardrobe);
    this.wardrobeCloseBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      closeWardrobe();
    });

    this.wardrobeUndressBtn.addEventListener('click', () => this.wearOutfit('none'));

    this.wardrobeShopBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      closeWardrobe();
      this.openShop();
      this.switchShopTab('outfit');
    });

    this.wardrobeGridEl.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-wear]');
      if (!card) return;
      this.wearOutfit(card.dataset.wear as OutfitId);
    });

    // 商店服裝分頁：未擁有 → 購買；已擁有 → 一鍵穿上
    this.outfitShopPanelEl.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const buyBtn = target.closest<HTMLElement>('[data-outfit-buy]');
      if (buyBtn) {
        const id = buyBtn.dataset.outfitBuy as OutfitId;
        const res = this.petManager.buyOutfit(id);
        if (!res.success) {
          this.soundManager.playAlert();
          this.showToast(res.message);
          const card = buyBtn.closest<HTMLElement>('.shop-item');
          if (card) {
            card.classList.remove('is-shaking');
            void card.offsetWidth;
            card.classList.add('is-shaking');
          }
          return;
        }
        this.soundManager.playHappy();
        this.showToast(`${res.message}，點「立即穿上」馬上換裝！`);
        this.renderOutfitShop(id);
        return;
      }
      const wearBtn = target.closest<HTMLElement>('[data-outfit-wear]');
      if (wearBtn) {
        this.wearOutfit(wearBtn.dataset.outfitWear as OutfitId);
      }
    });
  }

  /** 穿上（或傳入 'none' 脫下）並廣播換裝事件，讓畫面上的狗狗立即換裝 */
  private wearOutfit(id: OutfitId): void {
    const res = this.petManager.equipOutfit(id);
    if (!res.success) {
      this.soundManager.playAlert();
      this.showToast(res.message);
      return;
    }
    this.game.events.emit(OUTFIT_CHANGED_EVENT, id);
    if (res.message) {
      this.soundManager.playClean();
      this.showToast(res.message);
    }
    if (!this.wardrobeModal.classList.contains('hidden')) this.renderWardrobe();
    if (!this.shopModal.classList.contains('hidden')) this.renderOutfitShop();
  }

  private outfitThumbHtml(outfit: OutfitConfig): string {
    if (outfit.id === 'none') {
      return `<div class="outfit-thumb outfit-thumb-emoji" aria-hidden="true">${outfit.icon}</div>`;
    }
    const url = getOutfitAssetUrl(outfit.id, 'main');
    // 縮圖比例跟著服裝圖格尺寸走（格子變高時才不會把腳切掉）
    const { frameWidth, frameHeight } = OUTFIT_SHEET_LAYOUT.main;
    return `<div class="outfit-thumb" style="background-image:url('${url}');aspect-ratio:${frameWidth} / ${frameHeight}" aria-hidden="true"></div>`;
  }

  /** 渲染衣櫃：只列出已解鎖服裝，點卡片即穿上 */
  private renderWardrobe(): void {
    const state = this.petManager.getState();
    const unlocked = new Set(state.unlockedOutfits);
    const current = getOutfitConfig(state.currentOutfit);
    this.wardrobeCurrentNameEl.textContent = current.name;
    this.wardrobeUndressBtn.classList.toggle('hidden', current.id === 'none');

    this.wardrobeGridEl.innerHTML = OUTFIT_CONFIGS.filter((o) => unlocked.has(o.id))
      .map((o) => {
        const wearing = o.id === current.id;
        const stateLabel = wearing ? '穿著中 ✓' : o.id === 'none' ? '👕 脫下' : '✨ 穿上';
        return `
          <button type="button" class="codex-card wardrobe-card ${wearing ? 'is-wearing' : ''}" data-wear="${o.id}">
            ${this.outfitThumbHtml(o)}
            <div class="codex-name">${o.icon} ${o.name}</div>
            <div class="codex-quote">${o.description}</div>
            <div class="wardrobe-card-state">${stateLabel}</div>
          </button>
        `;
      })
      .join('');

    const lockedCount = OUTFIT_CONFIGS.filter((o) => !unlocked.has(o.id)).length;
    this.wardrobeShopDescEl.textContent =
      lockedCount > 0 ? `還有 ${lockedCount} 套服裝等你收集` : '🎉 全部服裝都收集完成了！';
  }

  /** 渲染商店服裝分頁；justBought 會把該件的按鈕改成「立即穿上」 */
  private renderOutfitShop(justBought?: OutfitId): void {
    const state = this.petManager.getState();
    const unlocked = new Set(state.unlockedOutfits);
    // 期間限定服裝只在上架期間顯示；已經擁有的照樣顯示，方便穿上
    this.outfitShopPanelEl.innerHTML = OUTFIT_CONFIGS.filter(
      (o) => o.id !== 'none' && (isOutfitOnSale(o) || unlocked.has(o.id))
    )
      .map((o) => {
        const owned = unlocked.has(o.id);
        const wearing = state.currentOutfit === o.id;
        let button: string;
        if (wearing) {
          button = `<button class="shop-buy-btn is-owned" type="button" disabled>穿著中 ✓</button>`;
        } else if (owned) {
          const label = o.id === justBought ? '✨ 立即穿上' : '穿上';
          button = `<button class="shop-buy-btn is-equip" data-outfit-wear="${o.id}" type="button">${label}</button>`;
        } else {
          const afford = state.coins >= o.price;
          button = `<button class="shop-buy-btn ${afford ? '' : 'is-disabled'}" data-outfit-buy="${o.id}" type="button">${o.price} 🪙</button>`;
        }
        return `
          <div class="shop-item">
            <div class="shop-item-icon">${this.outfitThumbHtml(o)}</div>
            <div class="shop-item-info">
              <div class="shop-item-name">${o.icon} ${o.name}</div>
              <div class="shop-item-desc">${o.description}</div>
              <div class="outfit-price-tag">${OUTFIT_CATEGORY_LABELS[o.category]}${o.limited ? `・${o.limited.label}` : ''}${owned ? '・已擁有' : ''}</div>
            </div>
            ${button}
          </div>
        `;
      })
      .join('');
  }

  /** 綁定房間內高解析度 DOM 覆蓋層（撒嬌氣泡與搓泡泡洗澡進度條） */
  private bindRoomHudOverlays(): void {
    this.game.events.on('attention-bubble', (visible: boolean) => {
      this.attentionBubbleEl.classList.toggle('hidden', !visible);
    });

    this.game.events.on(
      'bath-hud',
      ({ active, progress }: { active: boolean; progress: number }) => {
        this.bathHudEl.classList.toggle('hidden', !active);
        const pct = Math.max(0, Math.min(100, Math.round(progress)));
        this.bathHudLabelEl.textContent = `🫧 左右滑動搓泡泡 ${pct}%`;
        this.bathHudFillEl.style.width = `${pct}%`;
      }
    );

    this.game.events.on(
      'comfort-hud',
      ({ active, progress }: { active: boolean; progress: number }) => {
        this.comfortHudEl.classList.toggle('hidden', !active);
        const pct = Math.max(0, Math.min(100, Math.round(progress)));
        this.comfortHudLabelEl.textContent = `💗 持續按住溫柔安撫 ${pct}%`;
        this.comfortHudFillEl.style.width = `${pct}%`;
      }
    );

    this.game.events.on('night-whisper', (visible: boolean) => {
      this.nightWhisperEl.classList.toggle('hidden', !visible);
    });
  }

  /** 綁定「🎓 訓練選單」與手機搖一搖（devicemotion）感測器 */
  private bindTrainingAndShake(): void {
    this.trainingBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.trainingModal.classList.remove('hidden');
    });

    const closeTraining = () => {
      this.soundManager.playClick();
      this.trainingModal.classList.add('hidden');
    };
    this.trainingCloseBtn.addEventListener('click', closeTraining);
    this.trainingBackdrop.addEventListener('click', closeTraining);

    // 才藝訓練按鈕（基礎 + 進階）
    const trainBtns = document.querySelectorAll<HTMLButtonElement>('[data-train]');
    trainBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const skillId = btn.dataset.train as SkillId;
        const result = this.petManager.trainSkill(skillId);
        this.showToast(result.message);
        if (result.success) {
          this.soundManager.playClean();
          this.trainingModal.classList.add('hidden');
          this.game.events.emit('train-skill', skillId);
        } else {
          this.soundManager.playAlert();
        }
      });
    });

    // 手機搖一搖權限按鈕（支援 iOS 13+ DeviceMotionEvent.requestPermission）
    this.enableShakeBtn.addEventListener('click', async () => {
      this.soundManager.playClick();
      const dmEvent = window.DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (dmEvent && typeof dmEvent.requestPermission === 'function') {
        try {
          const perm = await dmEvent.requestPermission();
          if (perm === 'granted') {
            this.attachDeviceMotionListener();
            this.showToast('📱 已啟用手機搖一搖！快搖晃手機幫狗狗甩毛吧');
          } else {
            this.showToast('未授權搖晃感測器，可改用「雙擊背景」觸發甩毛喔！');
          }
        } catch {
          this.showToast('此裝置不支援搖晃感測，可雙擊房間空白處甩毛！');
        }
      } else {
        this.attachDeviceMotionListener();
        this.showToast('📱 已啟用搖一搖偵測（電腦也可雙擊房間空白處）！');
      }
    });

    // Android 與免權限瀏覽器直接預設綁定 devicemotion
    const dmEvent = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (typeof window !== 'undefined' && 'DeviceMotionEvent' in window && !dmEvent?.requestPermission) {
      this.attachDeviceMotionListener();
    }
  }

  private attachDeviceMotionListener(): void {
    if (this.shakeListenerBound) return;
    this.shakeListenerBound = true;
    this.enableShakeBtn.textContent = '📱 搖一搖已啟用';

    window.addEventListener('devicemotion', (ev) => {
      const acc = ev.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      // 超過重力加速度明顯晃動門檻且間隔 > 1.8 秒才觸發
      if (magnitude > 23) {
        const now = Date.now();
        if (now - this.lastShakeTriggerAt > 1800) {
          this.lastShakeTriggerAt = now;
          this.game.events.emit('shake-pet');
        }
      }
    });
  }

  /**
   * 版面變動後（例如底部按鈕列切換），等瀏覽器排版完成再讓 Phaser 重新量測父容器。
   * Phaser 只監聽 window resize，DOM 內部尺寸改變它不會即時知道（iOS 尤其明顯）。
   */
  private refreshGameScale(): void {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => this.game.scale.refresh());
    });
  }

  /** 綁定小遊戲原生高解析度 HUD 與結算視窗事件 */
  private bindMiniGameOverlay(): void {
    this.bindBathBonusOffer();
    this.bindGiftReply();
    this.bindMiniGameQuote();
    this.bindMiniGamePad();

    this.game.events.on('minigame-state', (inMiniGame: boolean, gameId: MiniGameId = 'catch') => {
      this.isInSubScene = inMiniGame;
      this.updateRoomSwitchButton(this.petManager.getState());
      this.controlsDock.classList.toggle('hidden', inMiniGame);
      this.miniGameHud.classList.toggle('hidden', !inMiniGame);
      // 小遊戲全螢幕：隱藏上方狀態列，遊戲區域從螢幕頂端開始，畫面不會被擋到
      this.setGameFullscreen(inMiniGame);
      // 英文會話練習另外隱藏小遊戲分數列（題目卡有自己的分數列）
      document.getElementById('app')?.classList.toggle('is-english-full', inMiniGame && gameId === 'english');
      // 底部按鈕列顯示／隱藏會改變舞台大小，需通知 Phaser 重新計算畫布尺寸
      this.refreshGameScale();
      this.miniGameResult.classList.add('hidden');

      if (inMiniGame) {
        const config = getMiniGameConfig(gameId);
        this.mgHintEl.textContent = config.hint;
        this.mgTimerEl.classList.toggle('hidden', config.durationSec <= 0);
        this.mgTimerEl.textContent = `⏱ ${config.durationSec}s`;
        this.mgExtraEl.textContent = '';
        this.mgExtraEl.classList.add('hidden');
        this.closeShop();
        this.closeGameMenu();
        this.trainingModal.classList.add('hidden');
        this.mgHintEl.classList.remove('is-faded');
        if (this.mgHintTimerId !== null) window.clearTimeout(this.mgHintTimerId);
        this.mgHintTimerId = window.setTimeout(() => {
          this.mgHintEl.classList.add('is-faded');
        }, 2800);
      }
    });

    this.game.events.on('minigame-hud-update', ({ timeLeft, score, extra }: MiniGameHudPayload) => {
      if (typeof timeLeft === 'number') {
        this.mgTimerEl.textContent = `⏱ ${timeLeft}s`;
        this.mgTimerEl.classList.toggle('is-urgent', timeLeft <= 5 && timeLeft > 0);
      }
      this.mgScoreEl.textContent = `⭐ ${score}`;
      if (extra !== undefined) {
        this.mgExtraEl.textContent = extra;
        this.mgExtraEl.classList.toggle('hidden', extra.length === 0);
      }
    });

    this.game.events.on('minigame-result', (summary: MiniGameSummary) => {
      const config = getMiniGameConfig(summary.gameId);
      this.mgResultTitleEl.textContent = config.resultTitle;
      this.mgFinalScoreEl.textContent = `${summary.score} 分`;
      this.mgFinalCoinsEl.textContent = `+${summary.earnedCoins} 🪙`;
      this.mgBestScoreEl.textContent = `${summary.bestScore} 分`;
      this.mgNewRecordEl.classList.toggle('hidden', !summary.isNewRecord);
      this.mgStatSubEl.textContent = formatMiniGameStatDeltas(config);
      // 泡泡每日次數用完時，不顯示「再玩一次」
      const canReplay = summary.gameId !== 'bubble' || this.petManager.getBubblePlaysLeft() > 0;
      this.mgReplayBtn.classList.toggle('hidden', !canReplay);
      this.miniGameResult.classList.remove('hidden');
    });

    this.mgReplayBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.miniGameResult.classList.add('hidden');
      this.game.events.emit('minigame-replay');
    });

    this.mgExitBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.miniGameResult.classList.add('hidden');
      this.game.events.emit('minigame-exit');
    });
  }

  /** 綁定右上角靜音與酷炫墨鏡切換按鈕 */
  private bindMuteButton(): void {
    this.muteBtn.addEventListener('click', () => {
      const muted = this.petManager.toggleMute();
      this.soundManager.setMuted(muted);
      if (!muted) {
        this.soundManager.playClick();
      }
      this.showToast(muted ? '🔇 音效已靜音' : '🔊 8-bit 音效已開啟');
    });

    this.sunglassesBtn.addEventListener('click', () => {
      const res = this.petManager.toggleSunglasses();
      this.showToast(res.message);
      if (res.success) {
        this.soundManager.playClean();
      } else {
        this.soundManager.playAlert();
      }
    });
  }

  /** 綁定下方 5 顆日常照護像素按鈕 */
  private bindActionButtons(): void {
    const buttons = document.querySelectorAll<HTMLButtonElement>('.pixel-btn[data-action]');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action as PetActionType;
        this.handleAction(action);
      });
    });
  }

  /** 綁定「🎮 賺金幣」、「🛒 商店」、3 分頁切換與購買/使用事件 */
  private bindMiniGameAndShop(): void {
    this.miniGameBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.openGameMenu();
    });

    this.gameMenuBackdrop.addEventListener('click', () => this.closeGameMenu());
    this.gameMenuCloseBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.closeGameMenu();
    });

    this.gameMenuListEl.addEventListener('click', (e) => this.handleGameListClick(e, () => this.closeGameMenu()));
    this.outingGameListEl.addEventListener('click', (e) => this.handleGameListClick(e, () => this.closeOutingModal()));

    this.shopBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.openShop();
    });

    this.shopCloseBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.closeShop();
    });

    this.shopBackdrop.addEventListener('click', () => {
      this.soundManager.playClick();
      this.closeShop();
    });

    // 3 分頁標籤切換
    const tabBtns = document.querySelectorAll<HTMLButtonElement>('.shop-tab[data-tab]');
    tabBtns.forEach((tab) => {
      tab.addEventListener('click', () => {
        this.soundManager.playClick();
        const target = tab.dataset.tab as ShopCategory;
        this.switchShopTab(target);
      });
    });

    // 購買商品按鈕
    const buyButtons = document.querySelectorAll<HTMLButtonElement>('.shop-buy-btn[data-buy]');
    buyButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const itemId = btn.dataset.buy as ShopItemId;
        const result = this.petManager.buyShopItem(itemId);
        this.showToast(result.message);

        if (result.success) {
          this.soundManager.playClean();
          if (result.triggerRoomAction) {
            this.closeShop();
            this.game.events.emit('pet-action', result.triggerRoomAction);
          }
        } else {
          this.soundManager.playAlert();
          if (result.lockedShake) {
            this.triggerCardShake(itemId);
          }
        }
      });
    });

    // 使用背包消耗品按鈕
    const useButtons = document.querySelectorAll<HTMLButtonElement>('.shop-use-btn[data-use]');
    useButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const itemId = btn.dataset.use as ConsumableItemId;
        const result = this.petManager.useInventoryItem(itemId);
        this.showToast(result.message);

        if (result.success) {
          this.soundManager.playClean();
          if (result.triggerRoomAction) {
            this.closeShop();
            this.game.events.emit('pet-action', result.triggerRoomAction);
          }
        } else {
          this.soundManager.playAlert();
        }
      });
    });

    // 小窩升級：購買或免費切換款式按鈕
    const bedButtons = document.querySelectorAll<HTMLButtonElement>('.shop-buy-btn[data-bed]');
    bedButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const bedType = btn.dataset.bed as BedType;
        const result = this.petManager.buyOrEquipBed(bedType);
        this.showToast(result.message);

        if (result.success) {
          if (result.isNewPurchase) {
            this.soundManager.playClean();
            this.closeShop();
            this.game.events.emit('bed-upgraded');
          } else {
            this.soundManager.playClick();
          }
        } else {
          this.soundManager.playAlert();
        }
      });
    });

    // 房間分頁：事件委派處理預覽、購買與切換
    this.roomShopPanelEl.addEventListener('click', (e) => {
      const previewBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-room-preview]');
      if (previewBtn) {
        this.soundManager.playClick();
        const targetId = previewBtn.dataset.roomPreview as RoomThemeId;
        const idx = ROOM_THEMES.findIndex((r) => r.id === targetId);
        this.closeShop();
        this.openRoomPreview(idx >= 0 ? idx : 0);
        return;
      }

      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-room-select]');
      if (!btn) return;
      const roomId = btn.dataset.roomSelect as RoomThemeId;
      const result = this.petManager.buyOrEquipRoom(roomId);
      this.showToast(result.message);
      if (result.success) {
        this.closeRoomPreview(false);
        if (result.isNewPurchase) {
          this.soundManager.playClean();
          this.soundManager.playHappyBark();
          this.closeShop();
        } else {
          this.soundManager.playClick();
          this.closeShop();
        }
      } else {
        this.soundManager.playAlert();
      }
    });

    // 主畫面右上角快捷換房間按鈕
    this.roomSwitchBtn.addEventListener('click', () => {
      const result = this.petManager.cycleNextRoom();
      if (result.success) {
        this.soundManager.playClick();
        this.showToast(result.message);
      } else {
        this.soundManager.playAlert();
        this.showToast(result.message);
      }
    });
  }

  private switchShopTab(category: ShopCategory): void {
    document.querySelectorAll<HTMLButtonElement>('.shop-tab[data-tab]').forEach((t) => {
      t.classList.toggle('is-active', t.dataset.tab === category);
    });
    document.querySelectorAll<HTMLElement>('.shop-list[data-panel]').forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.panel !== category);
    });
  }

  /** 觸發未解鎖傳奇玩具卡片的輕微震動提示 */
  private triggerCardShake(itemId: ShopItemId): void {
    const card = document.getElementById(`shop-card-${itemId}`);
    if (!card) return;
    card.classList.remove('is-shaking');
    // 強制 reflow 讓重複點擊都能再次播放震動
    void card.offsetWidth;
    card.classList.add('is-shaking');
  }

  private openShop(): void {
    this.renderOutfitShop();
    this.renderRoomShop();
    this.shopModal.classList.remove('hidden');
  }

  private renderRoomShop(): void {
    const state = this.petManager.getState();
    const unlocked = new Set(state.unlockedRooms);
    const previewBanner = `
      <button class="room-preview-all-btn" data-room-preview="${state.currentRoom}" type="button">
        👁️ 免費試看全部 ${ROOM_THEMES.length} 間房間（含白天／黃昏／夜晚切換）
      </button>
    `;
    const cards = ROOM_THEMES.map((r) => {
      const owned = unlocked.has(r.id);
      const active = state.currentRoom === r.id;
      let button: string;
      if (active) {
        button = `<button class="shop-buy-btn is-owned" type="button" disabled>使用中 ✓</button>`;
      } else if (owned) {
        button = `<button class="shop-buy-btn is-equip" data-room-select="${r.id}" type="button">切換</button>`;
      } else {
        const afford = state.coins >= r.price;
        button = `<button class="shop-buy-btn ${afford ? '' : 'is-disabled'}" data-room-select="${r.id}" type="button">🪙 ${r.price}</button>`;
      }
      const thumb = r.assetPath
        ? `<img class="room-thumb" src="${r.assetPath}" alt="${r.name}" />`
        : r.emoji;
      return `
        <div class="shop-item">
          <div class="shop-item-icon" aria-hidden="true">${thumb}</div>
          <div class="shop-item-info">
            <div class="shop-item-name">${r.emoji} ${r.name}</div>
            <div class="shop-item-desc">${r.desc}</div>
            <div class="outfit-price-tag">✨ ${r.bonusText}${owned && !active ? '・已擁有' : ''}</div>
          </div>
          <div class="room-card-actions">
            ${button}
            <button class="room-mini-preview-btn" data-room-preview="${r.id}" type="button">👁️ 預覽</button>
          </div>
        </div>
      `;
    }).join('');
    this.roomShopPanelEl.innerHTML = previewBanner + cards;
  }

  private openRoomPreview(startIndex: number): void {
    this.closeRoomPreview(false);
    const host = document.getElementById('game-container')?.parentElement;
    if (!host) return;

    this.previewRoomIndex = ((startIndex % ROOM_THEMES.length) + ROOM_THEMES.length) % ROOM_THEMES.length;
    this.previewPeriod = 'day';

    const bar = document.createElement('div');
    bar.className = 'room-preview-bar';
    bar.innerHTML = `
      <div class="room-preview-row">
        <button class="rp-nav-btn" data-rp="prev" type="button">◀</button>
        <div class="rp-title"></div>
        <button class="rp-nav-btn" data-rp="next" type="button">▶</button>
      </div>
      <div class="room-preview-row">
        <button class="rp-period-btn is-active" data-rp-period="day" type="button">☀️ 白天</button>
        <button class="rp-period-btn" data-rp-period="dusk" type="button">🌅 黃昏</button>
        <button class="rp-period-btn" data-rp-period="night" type="button">🌙 夜晚</button>
        <button class="rp-exit-btn" data-rp="exit" type="button">✕ 結束</button>
      </div>
    `;

    bar.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!target) return;
      this.soundManager.playClick();
      const action = target.dataset.rp;
      const period = target.dataset.rpPeriod as 'day' | 'dusk' | 'night' | undefined;
      if (action === 'prev') {
        this.previewRoomIndex = (this.previewRoomIndex - 1 + ROOM_THEMES.length) % ROOM_THEMES.length;
        this.applyRoomPreview();
      } else if (action === 'next') {
        this.previewRoomIndex = (this.previewRoomIndex + 1) % ROOM_THEMES.length;
        this.applyRoomPreview();
      } else if (action === 'exit') {
        this.closeRoomPreview(true);
      } else if (period) {
        this.previewPeriod = period;
        this.applyRoomPreview();
      }
    });

    host.appendChild(bar);
    this.roomPreviewBar = bar;
    this.applyRoomPreview();
  }

  private applyRoomPreview(): void {
    const room = ROOM_THEMES[this.previewRoomIndex];
    const titleEl = this.roomPreviewBar?.querySelector('.rp-title');
    if (titleEl) {
      titleEl.textContent = `${room.emoji} ${room.name} (${this.previewRoomIndex + 1}/${ROOM_THEMES.length})`;
    }
    this.roomPreviewBar?.querySelectorAll<HTMLButtonElement>('.rp-period-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.rpPeriod === this.previewPeriod);
    });
    this.game.events.emit('room-preview', { themeId: room.id, period: this.previewPeriod });
  }

  private closeRoomPreview(restoreRoom: boolean): void {
    this.roomPreviewBar?.remove();
    this.roomPreviewBar = undefined;
    if (restoreRoom) {
      this.game.events.emit('room-preview', { themeId: null, period: null });
    }
  }

  private updateRoomSwitchButton(state: PetState): void {
    const show = !this.isInSubScene && state.unlockedRooms.length > 1;
    this.roomSwitchBtn.classList.toggle('hidden', !show);
    if (show) {
      const cfg = getRoomThemeConfig(state.currentRoom);
      this.roomSwitchBtn.textContent = `🚪 ${cfg.emoji} ${cfg.name}`;
    }
  }

  private closeShop(): void {
    this.shopModal.classList.add('hidden');
  }

  private handleAction(action: PetActionType): void {
    const now = Date.now();
    if (action !== 'sleep' && now - this.lastActionTime < 600) {
      return;
    }
    this.lastActionTime = now;

    this.soundManager.playClick();

    let result;
    switch (action) {
      case 'feed':
        result = this.petManager.feed();
        break;
      case 'clean':
        result = this.petManager.canStartBath();
        break;
      case 'play':
        result = this.petManager.play();
        break;
      case 'heal':
        result = this.petManager.heal();
        break;
      case 'sleep':
        result = this.petManager.toggleSleep();
        break;
      default:
        return;
    }

    this.showToast(result.message);

    if (result.success) {
      this.game.events.emit('pet-action', action);
      // 觸發即時向上飄字回饋
      if (result.floatingTexts && result.floatingTexts.length > 0) {
        result.floatingTexts.forEach((ft, i) => {
          window.setTimeout(() => this.spawnFloatingText(ft.text, ft.tone, 0.5, 0.56 - i * 0.06), i * 130);
        });
      } else if (action === 'play') {
        this.spawnFloatingText(this.petManager.hasGoldenBall() ? '心情 MAX!' : '+24 心情', 'good', 0.5, 0.54);
      } else if (action === 'heal') {
        this.spawnFloatingText('+45 健康', 'good', 0.5, 0.54);
      }
    } else if (
      this.petManager.getMoodState() === 'sick' ||
      this.petManager.getMoodState() === 'sad'
    ) {
      this.soundManager.playAlert();
    }
  }

  /** 更新頂部狀態條、金幣、陪伴天數、靜音、大便徽章、開關燈與三分類商店狀態 */
  private renderState(state: PetState, mood: PetMoodState): void {
    this.updateBar(this.valHunger, this.barHunger, state.hunger);
    this.updateBar(this.valHappiness, this.barHappiness, state.happiness);
    this.updateBar(this.valHygiene, this.barHygiene, state.hygiene);
    this.updateBar(this.valHealth, this.barHealth, state.health);

    const days = this.petManager.getCompanionDays();
    this.companionDaysEl.textContent = `陪伴第 ${days} 天`;
    this.coinBadge.textContent = `🪙 ${state.coins}`;
    this.shopCoinsEl.textContent = `🪙 ${state.coins}`;

    const seenSet = new Set(state.seenEncounters ?? []);
    const foundCodex = ENCOUNTER_CONFIGS.filter((item) => seenSet.has(item.id)).length;
    this.codexMiniCountEl.textContent = `${foundCodex}/${ENCOUNTER_CONFIGS.length}`;
    this.wardrobeMiniCountEl.textContent = `${(state.unlockedOutfits ?? ['none']).length}/${OUTFIT_CONFIGS.length}`;

    this.muteBtn.textContent = state.isMuted ? '🔇' : '🔊';
    this.muteBtn.classList.toggle('is-muted', state.isMuted);
    this.soundManager.setMuted(state.isMuted);

    // 酷炫墨鏡切換按鈕（解鎖任一傳奇玩具或陪伴滿 3 天顯示）
    const shadesUnlocked = this.petManager.isSunglassesUnlocked();
    this.sunglassesBtn.classList.toggle('hidden', !shadesUnlocked);
    this.sunglassesBtn.classList.toggle('is-active', state.sunglassesMode);

    this.moodBadge.className = `mood-badge mood-${mood}`;
    const moodTextMap: Record<PetMoodState, string> = {
      normal: '活力滿滿',
      sleeping: '熟睡中 Zzz',
      sad: '肚子餓 / 髒髒',
      sick: '生病了！'
    };
    this.moodBadge.textContent = moodTextMap[mood];

    if (state.poopCount > 0) {
      this.poopBadge.textContent = String(state.poopCount);
      this.poopBadge.classList.remove('hidden');
    } else {
      this.poopBadge.classList.add('hidden');
    }

    if (state.isSleeping) {
      this.sleepIcon.src = './icons/btn_moon.png';
      this.sleepIcon.alt = '開燈';
      this.sleepLabel.textContent = '開燈';
      this.sleepBtn.classList.add('is-active');
    } else {
      this.sleepIcon.src = './icons/btn_light.png';
      this.sleepIcon.alt = '關燈';
      this.sleepLabel.textContent = '關燈';
      this.sleepBtn.classList.remove('is-active');
    }

    this.updateShopUI(state);
    this.updateRoomSwitchButton(state);
    this.updateTrainingUI(state);
    this.updateDailyTasksUI(state);
    this.updateBadgesUI();
  }

  /** 獎章按鈕計數、紅點，以及新達成獎章的提示 */
  private updateBadgesUI(): void {
    const statuses = this.petManager.getBadgeStatuses();
    const achieved = statuses.filter((b) => b.achieved);
    const claimable = achieved.filter((b) => !b.claimed).length;
    this.badgesMiniCountEl.textContent = `${achieved.length}/${statuses.length}`;
    this.badgeDotEl.classList.toggle('hidden', claimable === 0);

    const achievedIds = new Set(achieved.map((b) => b.id));
    if (this.knownAchievedBadges) {
      const fresh = achieved.filter((b) => !b.claimed && !this.knownAchievedBadges!.has(b.id));
      if (fresh.length > 0) {
        const first = getBadgeConfig(fresh[0].id);
        if (first) {
          const more = fresh.length > 1 ? ` 等 ${fresh.length} 個` : '';
          // 延後一點，避免蓋掉觸發這次達成的動作訊息
          window.setTimeout(() => {
            this.showToast(`🏅 達成獎章「${first.icon} ${first.name}」${more}！到獎章牆領取獎勵吧`);
            this.soundManager.playHappy();
          }, 1400);
        }
      }
    }
    this.knownAchievedBadges = achievedIds;
    // 只有內容真的變了才重繪，避免按下按鈕到放開之間元素被換掉而點不到
    const signature = statuses.map((b) => `${b.progress}${b.claimed ? 'c' : ''}`).join(',');
    if (signature !== this.badgesSignature) {
      this.badgesSignature = signature;
      if (!this.badgesModal.classList.contains('hidden')) this.renderBadges();
    }
  }

  /** 綁定頂部「🏅 獎章」按鈕與獎章牆彈窗 */
  private bindBadgesModal(): void {
    const close = () => this.badgesModal.classList.add('hidden');
    this.badgesBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.renderBadges();
      this.badgesModal.classList.remove('hidden');
    });
    this.badgesBackdrop.addEventListener('click', close);
    this.badgesCloseBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      close();
    });
    this.badgesListEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-claim-badge]');
      if (!btn) return;
      const res = this.petManager.claimBadge(btn.dataset.claimBadge ?? '');
      this.showToast(res.message);
      if (res.success) {
        this.soundManager.playHappy();
        (res.floatingTexts ?? []).forEach((ft, i) =>
          window.setTimeout(() => this.spawnFloatingText(ft.text, ft.tone, 0.5, 0.5 - i * 0.06), i * 130)
        );
      } else {
        this.soundManager.playAlert();
      }
      this.renderBadges();
    });
  }

  /** 渲染獎章牆：依分類分區，已達成可領取的排在最醒目的樣式 */
  private renderBadges(): void {
    const statuses = new Map(this.petManager.getBadgeStatuses().map((b) => [b.id, b]));
    const total = BADGE_CONFIGS.length;
    const achieved = [...statuses.values()].filter((b) => b.achieved).length;
    const claimable = [...statuses.values()].filter((b) => b.achieved && !b.claimed).length;
    const pct = total > 0 ? Math.round((achieved / total) * 100) : 0;
    this.badgesProgressTextEl.textContent =
      `已達成 ${achieved} / ${total} 個獎章` + (claimable > 0 ? `（${claimable} 個可領取）` : '');
    this.badgesProgressPctEl.textContent = `${pct}%`;
    this.badgesProgressFillEl.style.width = `${pct}%`;

    this.badgesListEl.innerHTML = BADGE_GROUPS.map((group) => {
      const items = BADGE_CONFIGS.filter((b) => b.group === group.key);
      const groupDone = items.filter((b) => statuses.get(b.id)?.achieved).length;
      const cards = items
        .map((b) => {
          const st = statuses.get(b.id)!;
          const state = st.claimed ? 'is-claimed' : st.achieved ? 'is-claimable' : 'is-locked';
          const fill = Math.round((st.progress / st.target) * 100);
          const footer = st.claimed
            ? `<div class="badge-reward">✓ 已領取 ${b.reward} 🪙</div>`
            : st.achieved
              ? `<button type="button" class="shop-buy-btn badge-claim-btn" data-claim-badge="${b.id}">領取 +${b.reward} 🪙</button>`
              : `<div class="badge-reward">獎勵 ${b.reward} 🪙</div>`;
          return `
            <div class="codex-card badge-card ${state}">
              <div class="badge-icon" aria-hidden="true">${b.icon}</div>
              <div class="codex-name">${b.name}</div>
              <div class="codex-quote">${b.description}</div>
              <div class="badge-progress"><div class="badge-progress-fill" style="width:${fill}%"></div></div>
              <div class="badge-progress-text">${st.progress} / ${st.target}</div>
              ${footer}
            </div>
          `;
        })
        .join('');
      return `
        <section class="codex-section">
          <div class="codex-section-title">
            <span>${group.title}</span>
            <span>${groupDone} / ${items.length}</span>
          </div>
          <div class="codex-grid">${cards}</div>
        </section>
      `;
    }).join('');
  }

  /** 綁定「📜 今日任務」與「⚙️ 設定與存檔備份」彈窗 */
  private bindDailyTasksAndSettings(): void {
    this.tasksBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.tasksModal.classList.remove('hidden');
    });
    const closeTasks = () => {
      this.soundManager.playClick();
      this.tasksModal.classList.add('hidden');
    };
    this.tasksCloseBtn.addEventListener('click', closeTasks);
    this.tasksBackdrop.addEventListener('click', closeTasks);

    document.querySelectorAll<HTMLButtonElement>('[data-claim-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.claimTask as DailyTaskKey;
        const res = this.petManager.claimDailyTask(key);
        this.showToast(res.message);
        if (res.success) {
          this.soundManager.playClean();
          this.soundManager.playHappyBark();
          res.floatingTexts?.forEach((ft) => this.spawnFloatingText(ft.text, ft.tone, 0.5, 0.45));
        } else {
          this.soundManager.playAlert();
        }
      });
    });

    this.settingsBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.saveCodeInput.value = '';
      this.settingsModal.classList.remove('hidden');
    });
    const closeSettings = () => {
      this.soundManager.playClick();
      this.settingsModal.classList.add('hidden');
    };
    this.settingsCloseBtn.addEventListener('click', closeSettings);
    this.settingsBackdrop.addEventListener('click', closeSettings);

    // 📤 匯出 Base64 存檔碼並自動複製到剪貼簿
    this.exportSaveBtn.addEventListener('click', async () => {
      this.soundManager.playClick();
      const code = this.petManager.exportSaveCode();
      this.saveCodeInput.value = code;
      this.saveCodeInput.select();
      try {
        await navigator.clipboard.writeText(code);
        this.soundManager.playClean();
        this.showToast('📤 存檔碼已產生並自動複製到剪貼簿！');
      } catch {
        this.showToast('📤 存檔碼已產生！請長按文字框手動複製');
      }
    });

    // 📥 驗證並匯入 Base64 存檔碼，成功後重新整理頁面
    this.importSaveBtn.addEventListener('click', async () => {
      this.soundManager.playClick();
      const res = await this.petManager.importSaveCode(this.saveCodeInput.value);
      this.showToast(res.message);
      if (res.success) {
        this.soundManager.playClean();
        window.setTimeout(() => window.location.reload(), 700);
      } else {
        this.soundManager.playAlert();
      }
    });
  }

  private updateDailyTasksUI(state: PetState): void {
    const t = state.dailyTasks;
    const claimable = this.petManager.getClaimableDailyTaskCount();
    this.taskDotEl.classList.toggle('hidden', claimable === 0);

    const setRow = (
      progId: string,
      btnId: string,
      current: number,
      target: number,
      claimed: boolean,
      rewardText: string
    ) => {
      const progEl = document.getElementById(progId);
      const btn = document.getElementById(btnId);
      if (progEl) progEl.textContent = `進度：${Math.min(current, target)} / ${target}`;
      if (!btn) return;
      btn.classList.remove('is-owned', 'is-disabled');
      if (claimed) {
        btn.textContent = '已領取 ✓';
        btn.classList.add('is-owned');
      } else if (current >= target) {
        btn.textContent = rewardText;
      } else {
        btn.textContent = rewardText;
        btn.classList.add('is-disabled');
      }
    };

    setRow('task-prog-feed', 'btn-claim-feed', t.feedCount, 1, t.claimedFeed, '領 15 🪙');
    setRow('task-prog-pet', 'btn-claim-pet', t.petCount, 3, t.claimedPet, '領 15 🪙');
    setRow('task-prog-walk', 'btn-claim-walk', t.walkCount, 1, t.claimedWalk, '領 15 🪙');
    setRow('task-prog-english', 'btn-claim-english', t.englishCount, 1, t.claimedEnglish, '領 15 🪙');

    const allDone = t.feedCount >= 1 && t.petCount >= 3 && t.walkCount >= 1 && t.englishCount >= 1;
    const allBtn = document.getElementById('btn-claim-all');
    if (allBtn) {
      allBtn.classList.remove('is-owned', 'is-disabled');
      if (t.claimedAllBonus) {
        allBtn.textContent = '已領取 ✓';
        allBtn.classList.add('is-owned');
      } else if (allDone) {
        allBtn.textContent = `領 ${DAILY_ALL_BONUS} 🪙`;
      } else {
        allBtn.textContent = `全勤 ${DAILY_ALL_BONUS} 🪙`;
        allBtn.classList.add('is-disabled');
      }
    }
  }

  /** 在寵物或互動位置上方產生向上的動態飄字（1 秒後淡出消失） */
  spawnFloatingText(
    text: string,
    tone: 'good' | 'coin' | 'warn' = 'good',
    rx = 0.5,
    ry = 0.55
  ): void {
    const el = document.createElement('div');
    el.className = `floating-text tone-${tone}`;
    el.textContent = text;
    el.style.left = `${Math.max(15, Math.min(85, rx * 100))}%`;
    el.style.top = `${Math.max(18, Math.min(82, ry * 100))}%`;
    this.floatingLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1050);
  }

  private updateTrainingUI(state: PetState): void {
    for (const id of SKILL_IDS) {
      const pct = state.skills[id];
      const pctEl = document.getElementById(`skill-pct-${id}`);
      const barEl = document.getElementById(`skill-bar-${id}`);
      if (pctEl) {
        pctEl.textContent = pct >= 100 ? '★ 100% 已精通' : `${pct}%`;
      }
      if (barEl) {
        barEl.style.width = `${pct}%`;
      }
    }

    this.nightBadgeStatusEl.textContent = state.hasNightBadge
      ? '🏅 熬夜陪伴獎章：已獲得 ✨'
      : '🌙 熬夜獎章：00:30~05:00 撫摸獲得';
  }

  private updateShopUI(state: PetState): void {
    // 1. 底部香氛防護剩餘時間提示
    const buffLeftMin = Math.ceil((state.cleanBuffUntil - Date.now()) / 60000);
    if (buffLeftMin > 0) {
      this.shopBuffStatusEl.textContent = `🫧 香氛防護中（剩 ${buffLeftMin} 分）`;
    } else {
      this.shopBuffStatusEl.textContent = '小遊戲可賺取更多金幣';
    }

    // 2. 6 項消耗品按鈕與背包快速使用按鈕
    for (const id of CONSUMABLE_IDS) {
      const buyBtn = document.getElementById(`btn-buy-${id}`);
      if (buyBtn) {
        buyBtn.classList.toggle('is-disabled', state.coins < SHOP_PRICES[id]);
      }

      const useBtn = document.getElementById(`btn-use-${id}`);
      const count = state.inventory[id];
      if (useBtn) {
        if (count > 0) {
          useBtn.textContent = `使用背包 (×${count})`;
          useBtn.classList.remove('hidden');
        } else {
          useBtn.classList.add('hidden');
        }
      }
    }

    // 3. 傳奇玩具：永久解鎖類（啾啾骨頭玩具 / 智慧定時餵食器 / 招財幸運鈴鐺）
    const simpleLegendary: Array<'squeakyToy' | 'autoFeeder' | 'luckyCollar'> = [
      'squeakyToy',
      'autoFeeder',
      'luckyCollar'
    ];
    for (const lid of simpleLegendary) {
      const btn = document.getElementById(`btn-buy-${lid}`);
      if (!btn) continue;
      if (state.unlockedItems[lid]) {
        btn.textContent = '✓ 已擁有';
        btn.classList.add('is-owned');
        btn.classList.remove('is-disabled');
      } else {
        btn.textContent = `🪙 ${SHOP_PRICES[lid]}`;
        btn.classList.remove('is-owned');
        btn.classList.toggle('is-disabled', state.coins < SHOP_PRICES[lid]);
      }
    }

    // 4. 傳奇玩具：自動掃地機器人（解鎖後可顯示電量與 10 金幣充電）
    const robotBtn = document.getElementById('btn-buy-robotVacuum');
    if (robotBtn) {
      if (state.unlockedItems.robotVacuum) {
        this.robotDescEl.textContent = `已上工！剩餘自動清理電量：${state.robotCharges}/${ROBOT_MAX_CHARGES} 次`;
        if (state.robotCharges < ROBOT_MAX_CHARGES) {
          robotBtn.textContent = `⚡ ${ROBOT_RECHARGE_COST}🪙`;
          robotBtn.classList.remove('is-owned');
          robotBtn.classList.toggle('is-disabled', state.coins < ROBOT_RECHARGE_COST);
        } else {
          robotBtn.textContent = '✓ 滿電中';
          robotBtn.classList.add('is-owned');
          robotBtn.classList.remove('is-disabled');
        }
      } else {
        this.robotDescEl.textContent = '大便超 10 分鐘自動清理（每 3 次需 10🪙 充電）';
        robotBtn.textContent = `🪙 ${SHOP_PRICES.robotVacuum}`;
        robotBtn.classList.remove('is-owned');
        robotBtn.classList.toggle('is-disabled', state.coins < SHOP_PRICES.robotVacuum);
      }
    }

    // 5. 傳奇玩具：傳說彈力黃金球（3 項條件門檻進度條）
    const goldenBtn = document.getElementById('btn-buy-goldenBall');
    const gStatus = this.petManager.getGoldenBallStatus();
    if (goldenBtn) {
      if (gStatus.unlocked) {
        this.goldenCardEl.classList.remove('is-locked');
        this.goldenIconEl.textContent = '🎾';
        this.goldenReqBox.innerHTML = '<span class="req-ok">✨ 已解鎖傳說級黃金球效果！</span>';
        goldenBtn.textContent = '✓ 已擁有';
        goldenBtn.classList.add('is-owned');
        goldenBtn.classList.remove('is-disabled');
      } else {
        this.goldenCardEl.classList.toggle('is-locked', !gStatus.canBuy);
        this.goldenIconEl.textContent = gStatus.canBuy ? '🎾' : '🔒';
        goldenBtn.textContent = gStatus.canBuy
          ? `🪙 ${gStatus.requiredCoins}`
          : `🔒 ${gStatus.requiredCoins}`;
        goldenBtn.classList.remove('is-owned');
        goldenBtn.classList.toggle('is-disabled', !gStatus.canBuy);

        const c1 = `<span class="${gStatus.hasCoins ? 'req-ok' : 'req-miss'}">${gStatus.hasCoins ? '✅' : '❌'} 需 ${gStatus.requiredCoins} 金幣 (目前 ${gStatus.coins})</span>`;
        const c2 = `<span class="${gStatus.hasDays ? 'req-ok' : 'req-miss'}">${gStatus.hasDays ? '✅' : '❌'} 陪伴達 ${gStatus.requiredDays} 天 (目前第 ${gStatus.days} 天)</span>`;
        const c3 = `<span class="${gStatus.hasMoodHealth ? 'req-ok' : 'req-miss'}">${gStatus.hasMoodHealth ? '✅' : '❌'} 心情與健康 ≥ ${gStatus.requiredStat} (${gStatus.happiness}/${gStatus.health})</span>`;
        this.goldenReqBox.innerHTML = c1 + c2 + c3;
      }
    }

    // 6. 小窩升級分頁：動態顯示「使用中 ✓」、「換上此款式」或「價格 🪙」
    const beds: BedType[] = ['cardboard', 'cushion', 'woodhouse', 'castle'];
    for (const bedType of beds) {
      const btn = document.getElementById(`btn-bed-${bedType}`);
      if (!btn) continue;

      const isCurrent = state.currentBed === bedType;
      const isUnlocked = state.unlockedBeds.includes(bedType);
      const price = BED_PRICES[bedType];

      btn.classList.remove('is-owned', 'is-equip', 'is-disabled');
      if (isCurrent) {
        btn.textContent = '使用中 ✓';
        btn.classList.add('is-owned');
      } else if (isUnlocked) {
        btn.textContent = '換上此款式';
        btn.classList.add('is-equip');
      } else {
        btn.textContent = `${price} 🪙 購買`;
        if (state.coins < price) {
          btn.classList.add('is-disabled');
        }
      }
    }
  }

  /** 綁定頂部「📖 圖鑑」按鈕與公園遭遇圖鑑彈窗 */
  private bindCodexModal(): void {
    const closeCodex = () => {
      this.codexModal.classList.add('hidden');
    };

    this.codexBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      this.renderCodex();
      this.codexModal.classList.remove('hidden');
    });

    document.querySelectorAll<HTMLButtonElement>('[data-codex-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.codexTab === 'gifts' ? 'gifts' : 'park';
        if (tab === this.codexTab) return;
        this.soundManager.playClick();
        this.codexTab = tab;
        this.renderCodex();
        this.codexListEl.scrollTop = 0;
      });
    });

    this.codexBackdrop.addEventListener('click', closeCodex);
    this.codexCloseBtn.addEventListener('click', () => {
      this.soundManager.playClick();
      closeCodex();
    });
  }

  /** 依目前分頁渲染圖鑑 */
  private renderCodex(): void {
    document.querySelectorAll<HTMLButtonElement>('[data-codex-tab]').forEach((btn) => {
      const active = btn.dataset.codexTab === this.codexTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (this.codexTab === 'gifts') {
      this.renderDogGiftCodex();
    } else {
      this.renderParkCodex();
    }
  }

  /** 狗狗小禮物收藏冊：收過的顯示圖片、稀有度與收到次數，沒收過的顯示剪影 */
  private renderDogGiftCodex(): void {
    const state = this.petManager.getState();
    const foundSet = new Set(state.foundDogGifts);
    const total = DOG_GIFTS.length;
    const found = DOG_GIFTS.filter((g) => foundSet.has(g.id)).length;
    const pct = total > 0 ? Math.round((found / total) * 100) : 0;
    this.codexProgressTextEl.textContent = `已收集 ${found} / ${total} 種小禮物（共收下 ${state.stats.giftsReceived} 次）`;
    this.codexProgressPctEl.textContent = `${pct}%`;
    this.codexProgressFillEl.style.width = `${pct}%`;

    const rarityOrder: DogGiftRarity[] = ['common', 'uncommon', 'rare'];
    const describeReward = (r: (typeof DOG_GIFTS)[number]['reward']): string =>
      [
        r.coins ? `+${r.coins} 🪙` : '',
        r.luckyBox ? `+${r.luckyBox} 幸運禮盒` : '',
        r.happiness ? `+${r.happiness} 心情` : ''
      ]
        .filter(Boolean)
        .join('、');

    const renderCard = (g: (typeof DOG_GIFTS)[number]): string => {
      const unlocked = foundSet.has(g.id);
      const count = state.dogGiftCounts[g.id] ?? 0;
      const classes = ['codex-card', unlocked ? '' : 'is-locked', g.rarity === 'rare' ? 'is-rare' : '']
        .filter(Boolean)
        .join(' ');
      return `
        <div class="${classes}">
          <div class="codex-thumb-wrap">
            <img class="codex-thumb" src="${import.meta.env.BASE_URL}${getDogGiftAssetPath(g.id)}" alt="${unlocked ? g.name : '尚未收到'}" loading="lazy" />
          </div>
          <div class="codex-name">${unlocked ? `${g.icon} ${g.name}` : '？？？'}</div>
          <div class="codex-quote">${unlocked ? describeReward(g.reward) : '狗狗心情好時會叼來喔'}</div>
          ${unlocked ? `<div class="codex-count-tag">收到 ${count} 次</div>` : ''}
        </div>
      `;
    };

    const rarityTitles: Record<DogGiftRarity, string> = {
      common: '🌿 常見',
      uncommon: '🌼 少見',
      rare: '✨ 稀有'
    };
    this.codexListEl.innerHTML = rarityOrder
      .map((rarity) => {
        const items = DOG_GIFTS.filter((g) => g.rarity === rarity);
        const secFound = items.filter((g) => foundSet.has(g.id)).length;
        return `
          <section class="codex-section">
            <div class="codex-section-title">
              <span>${rarityTitles[rarity]}</span>
              <span>${secFound} / ${items.length}</span>
            </div>
            <div class="codex-grid">${items.map(renderCard).join('')}</div>
          </section>
        `;
      })
      .join('');
  }

  /** 渲染公園遭遇圖鑑（已遇過顯示原圖與互動台詞，未遇過顯示剪影與出現時段提示） */
  private renderParkCodex(): void {
    const seenSet = new Set(this.petManager.getSeenEncounters());
    const total = ENCOUNTER_CONFIGS.length;
    const found = ENCOUNTER_CONFIGS.filter((item) => seenSet.has(item.id)).length;
    const pct = total > 0 ? Math.round((found / total) * 100) : 0;

    this.codexProgressTextEl.textContent = `已收集 ${found} / ${total} 種公園夥伴`;
    this.codexProgressPctEl.textContent = `${pct}%`;
    this.codexProgressFillEl.style.width = `${pct}%`;
    this.codexMiniCountEl.textContent = `${found}/${total}`;

    const sections: Array<{ key: EncounterCategory; title: string }> = [
      { key: 'dog', title: '🐕 公園狗狗' },
      { key: 'critter', title: '🐿️ 公園小生物' },
      { key: 'rare', title: '✨ 時段限定彩蛋' },
      { key: 'obstacle', title: '⚠️ 公園干擾物' }
    ];

    const periodLabels: Record<'day' | 'dusk' | 'night', string> = {
      day: '☀️白天',
      dusk: '🌇黃昏',
      night: '🌙夜晚'
    };

    const htmlParts: string[] = [];

    for (const sec of sections) {
      const items = ENCOUNTER_CONFIGS.filter((c) => c.category === sec.key);
      const secFound = items.filter((c) => seenSet.has(c.id)).length;
      const cards = items
        .map((item) => {
          const unlocked = seenSet.has(item.id);
          // 節日限定角色改顯示活動期間（例如「🎄 12 月限定」）
          const timeTags = item.holiday
            ? `<span class="codex-time-tag">${HOLIDAYS[item.holiday].emoji} ${HOLIDAYS[item.holiday].periodText}</span>`
            : item.timeOfDay
                .map((t) => `<span class="codex-time-tag">${periodLabels[t]}</span>`)
                .join('');
          const cardClasses = [
            'codex-card',
            unlocked ? '' : 'is-locked',
            item.category === 'rare' ? 'is-rare' : ''
          ]
            .filter(Boolean)
            .join(' ');
          return `
            <div class="${cardClasses}">
              <div class="codex-thumb-wrap">
                <img class="codex-thumb" src="${getEncounterAssetUrl(item.id)}" alt="${unlocked ? item.name : '尚未遇見'}" loading="lazy" />
              </div>
              <div class="codex-name">${unlocked ? item.name : '？？？'}</div>
              <div class="codex-times">${timeTags}</div>
              <div class="codex-quote">${unlocked ? item.successBubble : '散步時找找看吧！'}</div>
            </div>
          `;
        })
        .join('');

      htmlParts.push(`
        <section class="codex-section">
          <div class="codex-section-title">
            <span>${sec.title}</span>
            <span>${secFound} / ${items.length}</span>
          </div>
          <div class="codex-grid">${cards}</div>
        </section>
      `);
    }

    this.codexListEl.innerHTML = htmlParts.join('');
  }

  private updateBar(valEl: HTMLElement, barEl: HTMLElement, value: number): void {
    const safeVal = Math.max(0, Math.min(100, Math.round(value)));
    valEl.textContent = String(safeVal);
    barEl.style.width = `${safeVal}%`;
    barEl.classList.toggle('bar-low', safeVal < 30);
  }

  /** 顯示浮動像素訊息氣泡 */
  showToast(message: string): void {
    this.toastBubble.textContent = message;
    this.toastBubble.classList.remove('hidden');

    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
    }
    this.toastTimerId = window.setTimeout(() => {
      this.toastBubble.classList.add('hidden');
      this.toastTimerId = null;
    }, 2600);
  }

  private setupInstallBanner(): void {
    const banner = document.getElementById('install-banner');
    const bannerText = document.getElementById('install-banner-text');
    const closeBtn = document.getElementById('install-banner-close');
    if (!banner || !bannerText || !closeBtn) return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    const alreadyDismissed = sessionStorage.getItem(INSTALL_BANNER_DISMISSED_KEY) === '1';

    if (!isStandalone && !alreadyDismissed) {
      const ua = window.navigator.userAgent;
      const isIOS = /iPad|iPhone|iPod/i.test(ua);
      bannerText.textContent = isIOS
        ? '📲 點擊下方「分享 → 加入主畫面」，享全螢幕電子雞體驗！'
        : '📲 點擊瀏覽器選單「加入主畫面 / 安裝應用程式」，可全螢幕離線遊玩！';
      banner.classList.remove('hidden');
    }

    closeBtn.addEventListener('click', () => {
      banner.classList.add('hidden');
      sessionStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, '1');
    });
  }
}
