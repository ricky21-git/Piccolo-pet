import Phaser from 'phaser';
import { attachOutfitLayer } from '../../managers/OutfitManager';
import type { PetManager } from '../../core/PetManager';
import type { SoundManager } from '../../managers/SoundManager';
import type {
  BedType,
  PetActionType,
  PetMoodState,
  PetState,
  SkillId,
  ThoughtType
} from '../../types/pet';
import { bindResponsiveCamera, GAME_HEIGHT, GAME_WIDTH, isPointerOnCanvas, showSceneFloatingText } from '../config';
import { DayNightSystem, type TimePeriod } from '../systems/DayNightSystem';
import { RoomHotspotSystem, type HotspotBounds } from '../systems/RoomHotspotSystem';
import { HolidayDecorSystem } from '../systems/HolidayDecorSystem';
import { WeatherSystem } from '../systems/WeatherSystem';
import { getWeatherWindowCenterX } from '../../data/weather';
import { getWindowCenterX } from '../../data/roomWindows';
import { FireworksSystem } from '../systems/FireworksSystem';
import { getNewYearKey, isNewYearMidnightDev } from '../../data/newYear';
import type { ActionResult } from '../../types/pet';
import { FetchToy } from '../systems/FetchToySystem';
import { getDogGift, getDogGiftTextureKey, isDogGiftDevForce } from '../../data/dogGifts';
import type { RoomHotspotConfig } from '../../data/roomHotspots';
import { getRoomThemeConfig, type RoomThemeId } from '../../data/rooms';
import { getMiniGameConfig, isMiniGameId, type MiniGameId } from '../../data/miniGames';
import { getOutfitConfig } from '../../data/outfits';

/** 小窩半寬（世界座標，最寬款式約 174）與遮擋判定用的狗狗身體半寬比例 */
const BED_HALF_WIDTH = 82;
const PET_BODY_HALF_RATIO = 0.36;
/** 小窩深度：平常在狗狗（20～29）後面；狗狗站在小窩後方時改畫在前面 */
const BED_BACK_DEPTH = 8;
const BED_FRONT_DEPTH = 29.5;
/** 起床後先走到這個 X 以右，確定離開小窩 */
const WAKE_UP_CLEAR_X = 222;
/** 想法泡泡在狗狗腳底上方的距離 */
const THOUGHT_BUBBLE_OFFSET_Y = 134;
/** 閒逛時狗狗中心與左側小窩中心至少保持的水平距離，避免站進小窩裡 */
const BED_CLEARANCE_X = 92;
/** 狗狗叼禮物：每 4 秒檢查一次，符合條件時的觸發機率（平均約 2 分多鐘） */
const DOG_GIFT_CHECK_CHANCE = 0.03;
/** 狗狗叼來的節日禮物種類 */
type HolidayGiftKind = 'christmas' | 'redEnvelope' | 'dailyPhrase';
/** 進房間後至少過多久，狗狗才會叼今日英文小卡過來（避免一進門就跳出來） */
const DAILY_PHRASE_DELAY_MS = 12000;
/** 窗外有天氣時，當天第一次（有獎勵）每 4 秒跑去看的機率，與之後偶爾再去看的機率、間隔、停留時間 */
const SNOW_WATCH_FIRST_CHANCE = 0.35;
const SNOW_WATCH_CHANCE = 0.04;
const SNOW_WATCH_COOLDOWN_MS = 3 * 60 * 1000;
const SNOW_WATCH_DURATION_MS = 3200;
/** 下雨天窩在小窩旁邊趴著的時間 */
const RAIN_CURL_DURATION_MS = 7000;
/** 禮物在畫面上的寬度（世界座標） */
const DOG_GIFT_DISPLAY_WIDTH = 26;
/** 丟玩具：滑動距離至少幾像素、多久內放開才算丟出 */
const FETCH_MIN_SWIPE = 40;
const FETCH_MAX_SWIPE_MS = 700;
/** 從沒玩過丟玩具時，進房間多久後提示玩法 */
const FETCH_HINT_DELAY_MS = 15000;
/** 狗狗嘴巴相對腳底中心的位置（佔顯示寬 / 高的比例） */
const FETCH_MOUTH_X = 0.16;
const FETCH_MOUTH_Y = 0.66;
/** 狗狗腳底與牆地交界線至少保持的距離（背景圖邏輯座標），避免看起來站在牆上 */
const FLOOR_FEET_MARGIN = 12;
/** 狗狗可走範圍下緣與畫面底部保留的距離 */
const WALK_VIEW_MARGIN = 12;
/** 原本基準畫面的待機與前方位置 */
const PET_DEFAULT_Y = 368;
const PET_FRONT_Y = 392;

/** 小窩底部在房間背景圖上的高度（邏輯座標 360×440，9 間房間這個高度都在地板上） */
const BED_ROOM_Y = 410;
/** 小窩底部最高位置（基準 360×440 畫面時的原始位置） */
const BED_MIN_Y = 406;
/** 小窩底部與畫面下緣保留的距離 */
const BED_VIEW_MARGIN = 12;

/**
 * 寵物房間主場景：
 * - 整合 DayNightSystem 同步現實時間（白天 / 黃昏 / 夜晚）與關燈遮罩
 * - 整合 SoundManager 播放 8-bit Web Audio 復古音效
 * - 狗狗室內自主走動 AI（閒晃 / 停下張望 / 主動撒嬌討摸 / 避開大便）
 * - 擬真在線大便預告（發抖臉紅 1.5 秒 -> 身後生成大便 -> 主動走開 + 臭氣粒子）
 * - 三大直接觸控互動：點擊大便鏟屎賺金幣、滑動擦拭搓泡泡洗澡、按住撫摸持續加心情
 */
export class RoomScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;
  private dayNightSystem!: DayNightSystem;
  private hotspotSystem!: RoomHotspotSystem;
  private holidayDecor!: HolidayDecorSystem;
  private weatherSystem!: WeatherSystem;
  private fireworksSystem!: FireworksSystem;
  /** 上次自己跑去窗邊看雪／看煙火的時間（scene time） */
  private lastWindowWatchAt = -Infinity;
  /** 用來偵測遊戲開著時跨過午夜進入新年 */
  private lastSeenYear = new Date().getFullYear();
  /** 地上那份節日禮物是聖誕禮物還是新年紅包 */
  private holidayGiftKind: HolidayGiftKind = 'christmas';
  private unsubscribe?: () => void;

  private petSprite!: Phaser.GameObjects.Sprite;
  private petShadow!: Phaser.GameObjects.Ellipse;
  private breatheTween?: Phaser.Tweens.Tween;
  private walkTween?: Phaser.Tweens.Tween;
  private walkHopTween?: Phaser.Tweens.Tween;

  // 地板大便精靈清單
  private poopSprites: Map<string, Phaser.GameObjects.Sprite> = new Map();

  // 角落自動掃地機器人（解鎖後出現）與左側溫馨寵物小窩
  private robotContainer?: Phaser.GameObjects.Container;
  private robotLed?: Phaser.GameObjects.Rectangle;
  private robotPatrolTween?: Phaser.Tweens.Tween;
  private petBedContainer?: Phaser.GameObjects.Container;
  private renderedBedType: BedType | null = null;
  private castleSparkleTimer?: Phaser.Time.TimerEvent;
  private readonly bedX = 98;
  /** 小窩底部 Y：跟著房間背景地板縮放（見 computeBedY），預設為基準畫面的位置 */
  private bedY = BED_MIN_Y;

  // 頭頂動態情緒氣泡（Thought Bubble）
  private thoughtContainer?: Phaser.GameObjects.Container;
  private thoughtType: ThoughtType = 'none';
  private thoughtBlinkTween?: Phaser.Tweens.Tween;
  private thoughtHappyTimer?: Phaser.Time.TimerEvent;
  private thoughtHappyCooldownUntil = 0;
  private thoughtBobPhase = 0;
  private isWalkingToBed = false;
  /** 剛起床、還在走出小窩的途中（這段期間狗狗維持畫在小窩上面） */
  private isLeavingBed = false;

  // 寵物基準位置、縮放比例與室內可行走邊界（origin 設在腳底 0.5, 1）
  private readonly basePetX = GAME_WIDTH / 2;
  /** 狗狗待機基準腳底高度（依房間地板線動態調整，見 syncFloorBounds） */
  private basePetY = PET_DEFAULT_Y;
  /** 狗狗走到前方撒嬌／孤單等待的腳底高度 */
  private frontPetY = PET_FRONT_Y;
  private readonly basePetScale = 0.43;
  /** pet_extra_sheet (1408x768, 2x2) 對應縮放，確保與主精靈體型比例一致 */
  private readonly extraPetScale = 0.33;
  private activePetScale = 0.43;
  private readonly walkMinX = Math.round(GAME_WIDTH * 0.16);
  private readonly walkMaxX = Math.round(GAME_WIDTH * 0.84);
  private walkMinY = 326;
  private walkMaxY = 406;
  /** 目前套用地板範圍的房間與背景縮放（變動時重新計算） */
  private floorBoundsKey = '';

  // 狀態鎖定與 AI 計時器
  private isPlayingAction = false;
  private isPoopSequence = false;
  private currentMood: PetMoodState = 'normal';
  private previousMood: PetMoodState | null = null;

  // 自主走動 AI 與撒嬌氣泡
  private wanderTimer?: Phaser.Time.TimerEvent;
  private isSeekingAttention = false;
  private attentionExpireTimer?: Phaser.Time.TimerEvent;

  // 在線大便計時器與臭氣粒子計時器
  private onlinePoopTimer?: Phaser.Time.TimerEvent;
  private postFeedPoopTimer?: Phaser.Time.TimerEvent;
  private stinkTimer?: Phaser.Time.TimerEvent;
  private lastOnlinePoopAt = 0;

  // 滑動擦拭洗澡（搓泡泡）模式
  private isBathingMode = false;
  private bathProgress = 0;
  private bathSponge?: Phaser.GameObjects.Sprite;
  private lastScrubX = 0;
  private lastScrubY = 0;
  private bathBubbleCooldown = 0;

  // 按住撫摸（Petting）與孤單 3 秒安撫狀態
  private isPointerOnPet = false;
  private isHoldPetting = false;
  private isBellyRubbing = false;
  private holdStartTimer?: Phaser.Time.TimerEvent;
  private bellyRubTimer?: Phaser.Time.TimerEvent;
  private holdTickTimer?: Phaser.Time.TimerEvent;
  private holdRockTween?: Phaser.Tweens.Tween;
  private comfortTimer?: Phaser.Time.TimerEvent;
  private comfortElapsedMs = 0;

  // 才藝自主表演打賞與深夜彩蛋狀態
  private activeTrickTip: SkillId | null = null;
  /** 進階才藝（翻滾 / 後空翻…）的位移旋轉補間；被打斷時 onStop 會把狗狗放回原位 */
  private skillMoveTween?: Phaser.Tweens.Tween;
  private trickTipExpireTimer?: Phaser.Time.TimerEvent;
  private isNightWhisperActive = false;
  private nightWhisperShownThisSession = false;
  private nightWhisperTimer?: Phaser.Time.TimerEvent;
  private lastBgTapTime = 0;

  // 房間互動熱點：狗狗走過去看看家具的反應
  private isHotspotReacting = false;
  private hotspotReactTimer?: Phaser.Time.TimerEvent;

  // 🎾 丟玩具追逐：在房間空白處滑動丟出玩具，狗狗跑去叼回來
  private isFetching = false;
  private fetchToy?: FetchToy;
  private fetchSwipe?: { x: number; y: number; time: number };
  private fetchSafetyTimer?: Phaser.Time.TimerEvent;
  private fetchRefusalToastAt = 0;

  // 🎁 狗狗主動叼來的小禮物（叼著走 → 放在主人面前等點收）
  private isPresentingGift = false;
  private dogGiftItem?: FetchToy;
  private dogGiftId?: string;
  private dogGiftSafetyTimer?: Phaser.Time.TimerEvent;

  // 🎁 聖誕禮物（12/24、12/25 狗狗叼來一份禮物）
  private christmasGift?: Phaser.GameObjects.Image;
  private christmasGiftTimer?: Phaser.Time.TimerEvent;

  // 回呼：讓外部 UI 可以顯示訊息氣泡與高解析度即時飄字
  private onToast?: (msg: string) => void;
  /** 進入房間場景的時間（scene clock），用來延後今日英文小卡 */
  private roomEnteredAt = 0;
  private onFloatingText?: (
    text: string,
    tone?: 'good' | 'coin' | 'warn',
    rx?: number,
    ry?: number
  ) => void;

  constructor() {
    super({ key: 'RoomScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;
    this.onToast = this.registry.get('onToast') as ((msg: string) => void) | undefined;
    this.roomEnteredAt = this.time.now;
    this.onFloatingText = this.registry.get('onFloatingText') as
      | ((text: string, tone?: 'good' | 'coin' | 'warn', rx?: number, ry?: number) => void)
      | undefined;

    this.resetTransientStates();

    // 1. 初始化同步現實時間的多房間日夜光影系統（白天 / 黃昏 / 夜晚 + 關燈遮罩）
    const initRoom = this.petManager ? this.petManager.getState().currentRoom : 'living';
    this.dayNightSystem = new DayNightSystem(this, initRoom);
    // 節日房間裝飾（聖誕樹、燈串），依日期自動開關
    this.holidayDecor = new HolidayDecorSystem(this, this.dayNightSystem);
    // 窗外天氣（冬天下雪），只畫在窗戶玻璃範圍內
    this.weatherSystem = new WeatherSystem(this, this.dayNightSystem);
    // 跨年夜窗外煙火
    this.fireworksSystem = new FireworksSystem(this, this.dayNightSystem);
    this.lastSeenYear = new Date().getFullYear();
    if (isNewYearMidnightDev()) {
      this.time.delayedCall(5000, () => this.celebrateNewYear());
    }

    // 1.5 繪製左側地板角落溫馨寵物小窩（依目前存檔款式繪製，高度貼齊背景地板）
    this.bedY = this.computeBedY();
    this.syncFloorBounds();
    const initBed = this.petManager ? this.petManager.getState().currentBed : 'cardboard';
    this.drawPetBed(initBed);

    // 2. 寵物腳底陰影（緊貼地毯表面）
    this.petShadow = this.add
      .ellipse(this.basePetX, this.basePetY - 6, 114, 20, 0x000000, 0.26)
      .setDepth(10);

    // 3. 建立寵物本體精靈（底部對齊原點，確保站立與趴睡都不漂浮）
    this.petSprite = this.add
      .sprite(this.basePetX, this.basePetY, 'pet', 0)
      .setOrigin(0.5, 1)
      .setScale(this.basePetScale)
      .setDepth(20)
      .setInteractive({ useHandCursor: true });
    // 換裝圖層：自動同步狗狗所有姿勢、翻轉與縮放
    attachOutfitLayer(this, this.petSprite);

    // 4. 綁定寵物觸控互動（短按摸頭 / 長按撫摸 / 搓泡泡洗澡）
    this.setupPetAndSceneInput();

    // 4.5 房間互動熱點（點家具播放小特效、狗狗走過去看，每天第一次點有小獎勵）
    this.hotspotSystem = new RoomHotspotSystem(this, this.dayNightSystem, {
      getCurrentRoom: () => (this.petManager ? this.petManager.getState().currentRoom : 'living'),
      isRewardAvailable: (id) => (this.petManager ? this.petManager.isHotspotRewardAvailable(id) : false),
      getFloorRange: () => ({ minY: this.walkMinY, maxY: this.walkMaxY }),
      onTap: (hotspot, bounds) => this.handleHotspotTap(hotspot, bounds)
    });

    // 4.6 聖誕禮物日：狗狗醒著、有空時把禮物叼到主人面前
    this.christmasGiftTimer = this.time.addEvent({
      delay: 4000,
      loop: true,
      callback: () => {
        this.maybePresentChristmasGift();
        this.maybePresentDogGift();
        this.checkNewYearMidnight();
        this.maybeWatchFireworks();
        this.maybeWatchWeather();
      }
    });

    // 5. 訂閱 PetManager 狀態變化
    if (this.petManager) {
      this.unsubscribe = this.petManager.subscribe((state, mood) => {
        this.syncSceneWithState(state, mood);
      });
    }

    // 6. 啟動自主走動 AI、在線大便檢查、臭氣粒子迴圈與深夜暖心彩蛋檢查
    this.scheduleNextWander(2600);
    this.startOnlinePoopAndStinkLoops();
    this.checkLateNightEasterEgg();

    // 7. 監聽外部 UI 事件
    this.game.events.on('pet-action', this.handleExternalAction, this);
    this.game.events.on('refresh-daynight', this.handleRefreshDayNight, this);
    this.game.events.on('start-minigame', this.handleStartMiniGame, this);
    this.game.events.on('start-outdoor', this.handleStartOutdoor, this);
    this.game.events.on('start-run', this.handleStartRun, this);
    this.game.events.on('bed-upgraded', this.playBedCelebration, this);
    this.game.events.on('train-skill', this.handleTrainSkill, this);
    this.game.events.on('shake-pet', this.handleShakePet, this);
    this.game.events.on('room-preview', this.handleRoomPreview, this);
    this.game.events.on('gift-reply', this.handleGiftReply, this);

    this.maybeLaunchDevMiniGame();

    // 還沒玩過丟玩具的話，進房間一陣子後提示一次玩法
    this.time.delayedCall(FETCH_HINT_DELAY_MS, () => {
      const state = this.petManager?.getState();
      if (!state || state.fetchDate || state.isSleeping || this.isFetching) return;
      this.onToast?.('💡 在房間空白處用手指快速滑一下，可以丟玩具給狗狗追喔 🎾');
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.soundManager?.stopSnoreLoop();
      this.cleanupAllTimers();
      this.unsubscribe?.();
      this.hotspotSystem.destroy();
      this.holidayDecor.destroy();
      this.weatherSystem.destroy();
      this.fireworksSystem.destroy();
      this.dayNightSystem.destroy();
      this.game.events.off('pet-action', this.handleExternalAction, this);
      this.game.events.off('refresh-daynight', this.handleRefreshDayNight, this);
      this.game.events.off('start-minigame', this.handleStartMiniGame, this);
      this.game.events.off('start-outdoor', this.handleStartOutdoor, this);
      this.game.events.off('start-run', this.handleStartRun, this);
      this.game.events.off('bed-upgraded', this.playBedCelebration, this);
      this.game.events.off('train-skill', this.handleTrainSkill, this);
      this.game.events.off('shake-pet', this.handleShakePet, this);
      this.game.events.off('room-preview', this.handleRoomPreview, this);
      this.game.events.off('gift-reply', this.handleGiftReply, this);
      this.game.events.emit('gift-reply-prompt', null);
    });
  }

  update(_time: number, delta: number): void {
    this.syncBedAnchor();
    this.syncFloorBounds();
    this.syncBedDepth();
    this.holidayDecor?.update();
    this.weatherSystem?.update(delta);
    this.fireworksSystem?.update(delta);
    this.fetchToy?.update();
    this.dogGiftItem?.update();
    if (this.hotspotSystem && this.petManager) {
      const state = this.petManager.getState();
      this.hotspotSystem.update(!state.isSleeping && !this.isBathingMode);
    }

    // 讓頭頂動態情緒氣泡緊跟狗狗移動並輕微上下浮動
    if (this.thoughtContainer && this.thoughtContainer.visible && this.petSprite) {
      this.thoughtBobPhase += delta * 0.005;
      const bob = Math.sin(this.thoughtBobPhase) * 3.5;
      this.thoughtContainer.setPosition(
        Phaser.Math.Clamp(this.petSprite.x, 42, GAME_WIDTH - 42),
        this.getThoughtBubbleY() + bob
      );
    }
  }

  private resetTransientStates(): void {
    this.isPlayingAction = false;
    this.isPoopSequence = false;
    this.isSeekingAttention = false;
    this.isBathingMode = false;
    this.isPointerOnPet = false;
    this.isHoldPetting = false;
    this.isWalkingToBed = false;
    this.isLeavingBed = false;
    this.isHotspotReacting = false;
    this.isFetching = false;
    this.fetchToy = undefined;
    this.fetchSwipe = undefined;
    this.isPresentingGift = false;
    this.dogGiftItem = undefined;
    this.dogGiftId = undefined;
    this.christmasGift = undefined;
    this.floorBoundsKey = '';
    this.thoughtType = 'none';
    this.thoughtContainer = undefined;
    this.petBedContainer = undefined;
    this.renderedBedType = null;
    this.poopSprites.clear();
    this.robotContainer = undefined;
    this.robotLed = undefined;
    this.robotPatrolTween = undefined;
  }

  private cleanupAllTimers(): void {
    this.wanderTimer?.remove();
    this.attentionExpireTimer?.remove();
    this.onlinePoopTimer?.remove();
    this.postFeedPoopTimer?.remove();
    this.stinkTimer?.remove();
    this.holdStartTimer?.remove();
    this.bellyRubTimer?.remove();
    this.holdTickTimer?.remove();
    this.comfortTimer?.remove();
    this.trickTipExpireTimer?.remove();
    this.nightWhisperTimer?.remove();
    this.hotspotReactTimer?.remove();
    this.christmasGiftTimer?.remove();
    this.fetchSafetyTimer?.remove();
    this.fetchToy?.destroy();
    this.fetchToy = undefined;
    this.dogGiftSafetyTimer?.remove();
    this.dogGiftItem?.destroy();
    this.dogGiftItem = undefined;
    this.thoughtHappyTimer?.remove();
    this.thoughtBlinkTween?.stop();
    this.castleSparkleTimer?.remove();
    this.stopAllPetTweens();
  }

  private stopAllPetTweens(): void {
    this.breatheTween?.stop();
    this.breatheTween = undefined;
    this.walkTween?.stop();
    this.walkTween = undefined;
    this.walkHopTween?.stop();
    this.walkHopTween = undefined;
    this.holdRockTween?.stop();
    this.holdRockTween = undefined;
    this.skillMoveTween?.stop();
    this.skillMoveTween = undefined;
    if (this.petSprite) {
      this.petSprite.setAngle(0);
    }
  }

  /** 統一切換寵物紋理與對應等比縮放（確保 pet 與 pet_extra 體型完全一致） */
  private setPetVisual(textureKey: 'pet' | 'pet_extra', frame: number): void {
    this.petSprite.anims.stop();
    this.petSprite.setTexture(textureKey, frame);
    this.activePetScale = textureKey === 'pet_extra' ? this.extraPetScale : this.basePetScale;
    this.petSprite.setScale(this.activePetScale);
  }

  private handleStartMiniGame(gameId: MiniGameId = 'catch'): void {
    const sceneKey = getMiniGameConfig(gameId).sceneKey;
    if (!sceneKey) return;
    this.soundManager?.stopSnoreLoop();
    this.exitBathMode(false);
    this.stopHoldPetting();
    this.clearAttentionBubble();
    this.isPlayingAction = false;
    this.scene.start(sceneKey);
  }

  /** 開發用：網址加上 ?game=<id> 時，第一次進房間就直接開始該小遊戲（僅 npm run dev 生效） */
  private maybeLaunchDevMiniGame(): void {
    if (!import.meta.env.DEV || this.registry.get('devGameLaunched')) return;
    this.registry.set('devGameLaunched', true);
    const gameId = new URLSearchParams(window.location.search).get('game');
    if (!isMiniGameId(gameId)) return;
    const check = this.petManager.canPlayMiniGame(gameId);
    if (!check.success) {
      console.info(`[DEV] 無法直接開始 ${gameId}：${check.message}`);
      this.time.delayedCall(600, () => this.onToast?.(`[DEV] 無法直接開始：${check.message}`));
      return;
    }
    this.time.delayedCall(300, () => this.handleStartMiniGame(gameId));
  }

  private handleStartOutdoor(): void {
    this.soundManager?.stopSnoreLoop();
    this.exitBathMode(false);
    this.stopHoldPetting();
    this.clearAttentionBubble();
    this.isPlayingAction = false;
    this.scene.start('OutdoorScene');
  }

  private handleStartRun(buddyId: string): void {
    this.soundManager?.stopSnoreLoop();
    this.exitBathMode(false);
    this.stopHoldPetting();
    this.clearAttentionBubble();
    this.isPlayingAction = false;
    this.scene.start('RunScene', { buddyId });
  }

  // ==================== 家中專屬小窩（4 款像素風造型繪製） ====================

  /** 依裝備款式動態顯示 Gemini 繪製的 16-bit 像素風小窩精靈（beds_sheet 2×2） */
  private drawPetBed(bedType: BedType): void {
    this.petBedContainer?.destroy();
    this.castleSparkleTimer?.remove();
    this.castleSparkleTimer = undefined;
    this.renderedBedType = bedType;

    const frameMap: Record<BedType, number> = {
      cardboard: 0,
      cushion: 1,
      woodhouse: 2,
      castle: 3
    };
    const scaleMap: Record<BedType, number> = {
      cardboard: 0.42,
      cushion: 0.41,
      woodhouse: 0.41,
      castle: 0.42
    };
    const shadowCfg: Record<BedType, { x: number; y: number; w: number; h: number }> = {
      cardboard: { x: 0, y: -5, w: 162, h: 24 },
      cushion: { x: -4, y: -7, w: 166, h: 28 },
      woodhouse: { x: 4, y: -6, w: 166, h: 30 },
      castle: { x: 4, y: -6, w: 174, h: 32 }
    };

    const container = this.add.container(this.bedX, this.bedY).setDepth(BED_BACK_DEPTH);
    const sc = shadowCfg[bedType];

    // 底部柔和貼地像素陰影（依款式尺寸微調）
    const shadow = this.add.ellipse(sc.x, sc.y, sc.w, sc.h, 0x000000, 0.18);

    // 去背後的小窩精靈（底部對齊原點，放大至與狗狗身形協調）
    const bedSprite = this.add
      .sprite(0, 0, 'beds', frameMap[bedType])
      .setOrigin(0.5, 1)
      .setScale(scaleMap[bedType]);

    container.add([shadow, bedSprite]);

    // 皇家黃金狗城堡：周圍定時飄出微小的閃亮金色星星粒子
    if (bedType === 'castle') {
      this.castleSparkleTimer = this.time.addEvent({
        delay: 1800,
        loop: true,
        callback: () => {
          if (!this.scene.isActive() || this.renderedBedType !== 'castle') return;
          const sx = this.bedX + (Math.random() - 0.5) * 96;
          const sy = this.bedY - 24 - Math.random() * 88;
          const star = this.add.rectangle(sx, sy, 4, 4, 0xffe680, 1).setDepth(14);
          this.tweens.add({
            targets: star,
            y: sy - 24,
            alpha: 0,
            duration: 950,
            onComplete: () => star.destroy()
          });
        }
      });
    }

    this.petBedContainer = container;
  }

  /**
   * 房間背景會依螢幕比例等比放大（Cover），地板也跟著往下延伸；
   * 小窩改以背景圖上的地板高度定位，並確保不超出畫面下緣
   */
  private computeBedY(): number {
    const anchored = this.dayNightSystem.roomToWorld(0, BED_ROOM_Y).y;
    const cam = this.cameras.main;
    const zoom = cam.zoom > 0 ? cam.zoom : 1;
    const viewBottom = GAME_HEIGHT / 2 + this.scale.height / zoom / 2;
    return Math.round(Phaser.Math.Clamp(anchored, BED_MIN_Y, viewBottom - BED_VIEW_MARGIN));
  }

  /**
   * 依目前房間的牆地交界線（跟著背景縮放）計算狗狗可走範圍，
   * 不同房間地板高度不同，避免狗狗走到牆上
   */
  private syncFloorBounds(): void {
    if (!this.dayNightSystem) return;
    const theme = this.dayNightSystem.getCurrentTheme();
    const scale = this.dayNightSystem.getRoomScale();
    const cam = this.cameras.main;
    const zoom = cam.zoom > 0 ? cam.zoom : 1;
    const viewBottom = GAME_HEIGHT / 2 + this.scale.height / zoom / 2;
    const key = `${theme}|${scale.toFixed(4)}|${Math.round(viewBottom)}`;
    if (key === this.floorBoundsKey) return;
    this.floorBoundsKey = key;

    const floorLine = getRoomThemeConfig(theme).floorLineY;
    const maxY = Math.round(Math.max(406, viewBottom - WALK_VIEW_MARGIN));
    const minY = Math.round(
      Math.min(this.dayNightSystem.roomToWorld(0, floorLine + FLOOR_FEET_MARGIN).y, maxY - 30)
    );
    this.walkMinY = minY;
    this.walkMaxY = maxY;
    this.basePetY = Phaser.Math.Clamp(PET_DEFAULT_Y, minY, maxY);
    this.frontPetY = Phaser.Math.Clamp(Math.max(PET_FRONT_Y, this.basePetY + 18), minY, maxY);

    // 已經在畫面上的大便也一起貼齊新房間的地板
    if (this.petManager) {
      for (const poop of this.petManager.getState().poops) {
        const sprite = this.poopSprites.get(poop.id);
        if (sprite?.active) {
          sprite.setY(Math.round(Phaser.Math.Clamp(poop.ry * GAME_HEIGHT, minY - 6, maxY)));
        }
      }
    }

    // 換房間或螢幕變形後，若狗狗正站在新的牆面範圍，自己走回地板上
    if (this.petSprite?.active && this.petSprite.y < minY - 1 && this.canWander() && !this.walkTween) {
      this.walkTo(this.petSprite.x, minY + 8, () => {
        if (!this.canWander()) return;
        this.applyMoodAnimation(this.currentMood, false);
        this.scheduleNextWander();
      });
    }
  }

  /**
   * 小窩在地板最前緣：醒著的狗狗跟小窩左右重疊時一定站在小窩後方，
   * 這時把小窩畫在狗狗前面（看起來是站在箱子後面，而不是踩進箱子裡）。
   * 睡覺、走去小窩、剛起床走出來時維持狗狗在上面。
   */
  private syncBedDepth(): void {
    if (!this.petBedContainer || !this.petSprite) return;
    const overlapsBed =
      this.petSprite.x - this.petSprite.displayWidth * PET_BODY_HALF_RATIO < this.bedX + BED_HALF_WIDTH;
    if (this.isLeavingBed && !overlapsBed) {
      this.isLeavingBed = false;
    }
    const inBed = this.currentMood === 'sleeping' || this.isWalkingToBed || this.isLeavingBed;
    const bedInFront = !inBed && overlapsBed && this.petSprite.y < this.bedY;
    this.petBedContainer.setDepth(bedInFront ? BED_FRONT_DEPTH : BED_BACK_DEPTH);
  }

  /** 螢幕尺寸改變時同步小窩高度；狗狗正在小窩睡覺的話一起移動 */
  private syncBedAnchor(): void {
    if (!this.dayNightSystem || !this.petBedContainer) return;
    const nextY = this.computeBedY();
    const dy = nextY - this.bedY;
    if (dy === 0) return;
    this.bedY = nextY;
    this.petBedContainer.setY(nextY);
    if (this.currentMood === 'sleeping' && !this.isWalkingToBed && !this.walkTween) {
      const spot = this.getBedSleepSpot();
      this.petSprite.setPosition(spot.x, spot.y);
      this.petShadow.setPosition(spot.x, spot.y - 5);
    }
  }

  /** 取得目前小窩對應的狗狗趴睡落點（依 4 款實機比例微調：紙箱/軟墊窩內、木屋/城堡門口軟墊） */
  private getBedSleepSpot(): { x: number; y: number } {
    const bed = this.petManager ? this.petManager.getState().currentBed : 'cardboard';
    switch (bed) {
      case 'cardboard':
        return { x: this.bedX, y: this.bedY - 16 };
      case 'cushion':
        return { x: this.bedX - 4, y: this.bedY - 18 };
      case 'woodhouse':
        return { x: this.bedX + 28, y: this.bedY - 2 };
      case 'castle':
        return { x: this.bedX + 24, y: this.bedY - 2 };
    }
  }

  /** 購買新小窩時的彩色星星粒子慶祝特效 */
  private playBedCelebration(): void {
    this.soundManager?.playHappyBark();
    const colors = [0xffe680, 0xff6b9d, 0x48dbfb, 0x7bed9f, 0xff9f43];
    for (let i = 0; i < 12; i++) {
      const fx = this.add
        .sprite(
          this.bedX + (Math.random() - 0.5) * 90,
          this.bedY - 12 - Math.random() * 48,
          'items',
          5
        )
        .setScale(0.08 + Math.random() * 0.05)
        .setTint(colors[i % colors.length])
        .setDepth(44);
      this.tweens.add({
        targets: fx,
        y: fx.y - 54 - Math.random() * 28,
        alpha: 0,
        scale: fx.scale * 1.35,
        duration: 820 + Math.random() * 350,
        ease: 'Cubic.easeOut',
        onComplete: () => fx.destroy()
      });
    }
  }

  /** 更新頭頂動態情緒氣泡（依優先級顯示對應道具圖示或月亮） */
  private syncThoughtBubble(state: PetState): void {
    if (this.isBathingMode || this.isSeekingAttention || state.isSleeping) {
      this.hideThoughtBubble();
      return;
    }

    const nextType = this.petManager.getThoughtType();
    if (nextType === 'none') {
      this.hideThoughtBubble();
      return;
    }

    // 心情極佳氣泡採偶發顯示（3 秒後自動淡出，冷卻 18 秒）
    if (nextType === 'happy') {
      if (Date.now() < this.thoughtHappyCooldownUntil) {
        if (this.thoughtType !== 'happy') this.hideThoughtBubble();
        return;
      }
      if (this.thoughtType === 'happy') return;
    } else if (nextType === this.thoughtType && this.thoughtContainer?.visible) {
      return;
    }

    this.renderThoughtBubble(nextType);
  }

  private renderThoughtBubble(type: ThoughtType): void {
    this.thoughtBlinkTween?.stop();
    this.thoughtBlinkTween = undefined;
    this.thoughtHappyTimer?.remove();
    this.thoughtContainer?.destroy();

    this.thoughtType = type;

    const container = this.add
      .container(this.petSprite.x, this.getThoughtBubbleY())
      .setDepth(44);

    // 繪製白色 16-bit 雲朵對話氣泡 + 兩顆小圓點尾端
    const g = this.add.graphics();
    g.fillStyle(0x1b1d2e, 1);
    g.fillRoundedRect(-24, -22, 48, 38, 10);
    g.fillStyle(0xfffdf5, 1);
    g.fillRoundedRect(-22, -20, 44, 34, 8);
    // 指向狗頭的小泡泡點
    g.fillStyle(0x1b1d2e, 1);
    g.fillCircle(-2, 20, 4);
    g.fillCircle(-6, 27, 2.5);
    g.fillStyle(0xfffdf5, 1);
    g.fillCircle(-2, 20, 2.5);
    g.fillCircle(-6, 27, 1.5);
    container.add(g);

    // 依情緒類型放入對應圖示（使用現有 items_sheet 或像素幾何）
    if (type === 'sick') {
      const icon = this.add.sprite(0, -3, 'items', 4).setScale(0.08);
      container.add(icon);
      // 生病求救氣泡微幅閃爍
      this.thoughtBlinkTween = this.tweens.add({
        targets: container,
        alpha: 0.45,
        duration: 460,
        yoyo: true,
        repeat: -1
      });
    } else if (type === 'lonely') {
      // 孤單焦慮氣泡：深灰像素烏雲 + 碎紅心
      const lg = this.add.graphics();
      lg.fillStyle(0x636e8a, 1);
      lg.fillRoundedRect(-14, -12, 28, 12, 5);
      lg.fillCircle(-6, -11, 6);
      lg.fillCircle(5, -12, 7);
      // 碎紅心
      lg.fillStyle(0xe8415b, 1);
      lg.fillRect(-5, 2, 4, 5);
      lg.fillRect(1, 3, 4, 5);
      container.add(lg);
      this.thoughtBlinkTween = this.tweens.add({
        targets: container,
        alpha: 0.55,
        duration: 600,
        yoyo: true,
        repeat: -1
      });
    } else if (type === 'dirty') {
      const icon = this.add.sprite(0, -3, 'items', 3).setScale(0.085);
      container.add(icon);
    } else if (type === 'hungry') {
      const icon = this.add.sprite(0, -3, 'items', 0).setScale(0.085);
      container.add(icon);
    } else if (type === 'sleepy') {
      // 像素黃色彎月圖示
      const mg = this.add.graphics();
      mg.fillStyle(0xf6c945, 1);
      mg.fillCircle(0, -3, 9);
      mg.fillStyle(0xfffdf5, 1);
      mg.fillCircle(4, -5, 7);
      container.add(mg);
    } else if (type === 'walk') {
      const icon = this.add.sprite(0, -3, 'items', 2).setScale(0.075);
      container.add(icon);
    } else if (type === 'happy') {
      const icon = this.add.sprite(0, -3, 'items', 5).setScale(0.08);
      container.add(icon);
      this.thoughtHappyCooldownUntil = Date.now() + 18000;
      this.thoughtHappyTimer = this.time.delayedCall(3000, () => {
        if (!this.thoughtContainer) return;
        this.tweens.add({
          targets: this.thoughtContainer,
          alpha: 0,
          duration: 350,
          onComplete: () => this.hideThoughtBubble()
        });
      });
    }

    // 點擊頭頂情緒氣泡給予對應引導或快速觸發散步
    container.setSize(48, 38);
    container.setInteractive({ useHandCursor: true });
    container.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!isPointerOnCanvas(this, pointer)) return;
      this.soundManager?.playClick();
      this.handleThoughtBubbleClick(type);
    });

    this.thoughtContainer = container;
  }

  private handleThoughtBubbleClick(type: ThoughtType): void {
    switch (type) {
      case 'sick':
        this.soundManager?.playGrowl();
        this.onToast?.('💉 狗狗生病求救中！快點下方「治療」或到商店買特效營養劑');
        break;
      case 'lonely':
        this.soundManager?.playWhine();
        this.onToast?.('😢 狗狗好孤單…請按住牠不放、溫柔撫摸 3 秒安撫牠吧！');
        break;
      case 'dirty':
        this.soundManager?.playGrowl();
        this.onToast?.('🧼 環境太髒或該洗澡了！點擊地板大便或按「洗澡」搓泡泡吧');
        break;
      case 'hungry':
        this.soundManager?.playWhine();
        this.onToast?.('🍖 肚子咕嚕咕嚕叫了！快點下方「餵食」或買戰斧牛排');
        break;
      case 'sleepy':
        this.onToast?.('🌙 狗狗想睡覺囉！點下方「關燈」讓牠回小窩睡個好覺吧');
        break;
      case 'walk':
        this.soundManager?.playWhine();
        this.onToast?.('🌳 狗狗好無聊想出門！馬上帶牠去公園散步吧！');
        this.game.events.emit('request-outdoor');
        break;
      case 'happy':
        this.soundManager?.playHappyBark();
        this.onToast?.('💖 狗狗現在超級幸福滿足喔！');
        break;
      default:
        break;
    }
  }

  /** 想法泡泡高度：戴帽子類服裝時往上讓開，避免壓到帽子 */
  private getThoughtBubbleY(): number {
    const outfit = this.petManager ? getOutfitConfig(this.petManager.getState().currentOutfit) : undefined;
    return this.petSprite.y - THOUGHT_BUBBLE_OFFSET_Y - (outfit?.headroom ?? 0);
  }

  private hideThoughtBubble(): void {
    this.thoughtType = 'none';
    this.thoughtBlinkTween?.stop();
    this.thoughtBlinkTween = undefined;
    this.thoughtHappyTimer?.remove();
    this.thoughtContainer?.destroy();
    this.thoughtContainer = undefined;
  }

  // ==================== 觸控互動（短按摸頭 / 長按撫摸 / 搓泡泡洗澡） ====================

  private setupPetAndSceneInput(): void {
    this.petSprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!isPointerOnCanvas(this, pointer)) return;
      if (this.isBathingMode) {
        this.lastScrubX = pointer.worldX;
        this.lastScrubY = pointer.worldY;
        return;
      }
      if (this.isPlayingAction || this.isPoopSequence || this.isFetching || this.isPresentingGift) return;

      this.isPointerOnPet = true;
      this.isHoldPetting = false;

      // 按住超過 280ms 進入「持續撫摸模式」
      this.holdStartTimer?.remove();
      this.holdStartTimer = this.time.delayedCall(280, () => {
        if (this.isPointerOnPet && !this.isPlayingAction && !this.isBathingMode) {
          this.startHoldPetting();
        }
      });
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
      // 空白處快速雙擊可替代「手機搖一搖甩毛」彩蛋（方便桌機與未授權陀螺儀時使用）
      if (currentlyOver.length === 0 && !this.isBathingMode && !this.isPlayingAction) {
        const now = Date.now();
        if (now - this.lastBgTapTime < 340) {
          this.lastBgTapTime = 0;
          this.handleShakePet();
        } else {
          this.lastBgTapTime = now;
        }
      }
      if (this.isBathingMode) {
        this.lastScrubX = pointer.worldX;
        this.lastScrubY = pointer.worldY;
      }
      // 在空白處按下：可能是要滑動丟玩具
      this.fetchSwipe =
        currentlyOver.length === 0 && !this.isBathingMode
          ? { x: pointer.worldX, y: pointer.worldY, time: this.time.now }
          : undefined;
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.isDown) return;

      // 滑動擦拭洗澡模式：在狗狗附近左右滑動搓泡泡
      if (this.isBathingMode && this.bathSponge) {
        this.handleBathScrubMove(pointer);
      }
    });

    const onRelease = () => {
      if (!this.isPointerOnPet) return;
      this.isPointerOnPet = false;
      this.holdStartTimer?.remove();

      if (this.isHoldPetting) {
        this.stopHoldPetting();
      } else if (!this.isBathingMode && !this.isPlayingAction && !this.isPoopSequence) {
        // 短按視為點擊摸頭（含撒嬌雙倍判定）
        this.handlePetTap();
      }
    };

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      onRelease();
      this.handleFetchSwipeRelease(pointer);
    });
    this.input.on('pointerupoutside', (pointer: Phaser.Input.Pointer) => {
      onRelease();
      this.handleFetchSwipeRelease(pointer);
    });
  }

  /** 開始按住撫摸（按住超過 1.5 秒切換翻肚肚撒嬌 Frame 1；孤單時啟動 3 秒安撫進度條） */
  private startHoldPetting(): void {
    if (this.currentMood === 'sleeping') return;
    this.isHoldPetting = true;
    this.isBellyRubbing = false;
    this.clearAttentionBubble();
    this.stopAllPetTweens();

    const isLonely = this.petManager.getState().isLonely;
    this.setPetVisual('pet', isLonely ? 6 : 1);

    // 輕微左右搖擺
    this.holdRockTween = this.tweens.add({
      targets: this.petSprite,
      angle: { from: -4, to: 4 },
      duration: 240,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    if (isLonely) {
      // 孤單安撫模式：持續按住 3 秒累積至 100% 解除孤單
      this.comfortElapsedMs = 0;
      this.soundManager?.playWhine();
      this.game.events.emit('comfort-hud', { active: true, progress: 0 });
      this.comfortTimer?.remove();
      this.comfortTimer = this.time.addEvent({
        delay: 100,
        loop: true,
        callback: () => {
          if (!this.isHoldPetting) return;
          this.comfortElapsedMs += 100;
          const pct = Math.min(100, Math.round((this.comfortElapsedMs / 3000) * 100));
          this.game.events.emit('comfort-hud', { active: true, progress: pct });

          if (this.comfortElapsedMs % 600 === 0) {
            this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 104, 2);
            this.soundManager?.playHappy();
          }

          if (this.comfortElapsedMs >= 3000) {
            this.completeLonelyComfort();
          }
        }
      });
      return;
    }

    // 持續按住超過 1.5 秒：翻肚肚撒嬌（pet_extra Frame 1）並左右扭動噴大量愛心！
    this.bellyRubTimer?.remove();
    this.bellyRubTimer = this.time.delayedCall(1500, () => {
      if (!this.isHoldPetting || !this.scene.isActive()) return;
      this.isBellyRubbing = true;
      this.setPetVisual('pet_extra', 1);
      this.soundManager?.playWhine();
      this.holdRockTween?.stop();
      this.holdRockTween = this.tweens.add({
        targets: this.petSprite,
        angle: { from: -7, to: 7 },
        duration: 210,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 94, 5);
    });

    // 一般按住撫摸：立即給第一次回饋，之後每 1 秒觸發一次
    const triggerTick = () => {
      const res = this.petManager.petHoldTick(this.isBellyRubbing);
      if (res.success) {
        this.onToast?.(res.message);
        if (this.isBellyRubbing) {
          this.soundManager?.playWhine();
        } else if (this.petManager.hasSqueakyToy()) {
          this.soundManager?.playSqueak();
        } else {
          this.soundManager?.playHappy();
        }
        this.spawnHeartBurst(
          this.petSprite.x,
          this.petSprite.y - 102,
          this.isBellyRubbing ? 4 : 2
        );
        res.floatingTexts?.forEach((ft) =>
          this.onFloatingText?.(
            ft.text,
            ft.tone,
            this.petSprite.x / GAME_WIDTH,
            (this.petSprite.y - 96) / GAME_HEIGHT
          )
        );
      }
    };

    triggerTick();
    this.holdTickTimer?.remove();
    this.holdTickTimer = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: triggerTick
    });
  }

  private completeLonelyComfort(): void {
    this.comfortTimer?.remove();
    this.bellyRubTimer?.remove();
    this.isHoldPetting = false;
    this.isBellyRubbing = false;
    this.isPointerOnPet = false;
    this.holdRockTween?.stop();
    this.petSprite.setAngle(0);
    this.game.events.emit('comfort-hud', { active: false, progress: 0 });

    const res = this.petManager.finishComfort();
    this.onToast?.(res.message);
    this.soundManager?.playHeal();
    this.soundManager?.playHappyBark();

    // 完成孤單安撫瞬間：開心地翻肚肚撒嬌（pet_extra Frame 1）扭動 + 滿天愛心
    this.isPlayingAction = true;
    this.setPetVisual('pet_extra', 1);
    const wiggle = this.tweens.add({
      targets: this.petSprite,
      angle: { from: -7, to: 7 },
      duration: 200,
      yoyo: true,
      repeat: 4,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        wiggle.stop();
        this.petSprite.setAngle(0);
        this.isPlayingAction = false;
        this.applyMoodAnimation(this.currentMood, false);
        this.scheduleNextWander(2000);
      }
    });
    this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 106, 8);
  }

  private stopHoldPetting(): void {
    if (!this.isHoldPetting) return;
    this.isHoldPetting = false;
    this.isBellyRubbing = false;
    this.bellyRubTimer?.remove();
    this.holdTickTimer?.remove();
    this.comfortTimer?.remove();
    this.game.events.emit('comfort-hud', { active: false, progress: 0 });
    this.holdRockTween?.stop();
    this.holdRockTween = undefined;
    this.petSprite.setAngle(0);
    if (!this.isPlayingAction && !this.isBathingMode) {
      this.applyMoodAnimation(this.currentMood, false);
      this.scheduleNextWander(2200);
    }
  }

  // ==================== 自主走動 AI（Walk / Idle / Seek Attention） ====================

  /**
   * 狗狗正在進行一段有頭有尾的演出（動作、大便、洗澡、被摸、走去睡、追玩具、送禮物），
   * 這段期間其他行為不該接手狗狗的動畫或走位。
   * 熱點反應不算在內：它只是閒晃時抬頭看看，隨時可以被打斷（見 cancelHotspotReaction）。
   */
  private isBusyWithTask(): boolean {
    return (
      this.isPlayingAction ||
      this.isPoopSequence ||
      this.isBathingMode ||
      this.isHoldPetting ||
      this.isWalkingToBed ||
      this.isFetching ||
      this.isPresentingGift
    );
  }

  private canWander(): boolean {
    return this.currentMood === 'normal' && !this.isBusyWithTask() && !this.isHotspotReacting;
  }

  /** 自主事件（送禮物、聖誕禮物）能不能開始：可以閒晃，而且沒在撒嬌、深夜撒嬌或孤單 */
  private canStartAutonomousEvent(): boolean {
    return (
      this.canWander() &&
      !this.isSeekingAttention &&
      !this.isNightWhisperActive &&
      !this.petManager.getState().isLonely
    );
  }

  private scheduleNextWander(delayMs?: number): void {
    this.wanderTimer?.remove();
    const wait = delayMs ?? Phaser.Math.Between(3000, 6000);
    this.wanderTimer = this.time.delayedCall(wait, () => {
      this.performWanderDecision();
    });
  }

  private performWanderDecision(): void {
    if (!this.canWander()) {
      this.scheduleNextWander(2500);
      return;
    }

    const state = this.petManager.getState();
    const mastered = this.petManager.getMasteredSkills();
    const roll = Math.random();

    // 0. 若有已精通 (100%) 的才藝，24% 機率主動表演才藝並開放點擊打賞 +10 金幣
    if (mastered.length > 0 && roll < 0.24) {
      const pick = mastered[Math.floor(Math.random() * mastered.length)];
      this.playSkillPerformance(pick, true);
      return;
    }

    // 1. 心情 > 70 時有 24% 機率主動走到中央偏前方撒嬌討摸
    if (state.happiness > 70 && !this.isSeekingAttention && roll < 0.48) {
      this.walkTo(this.basePetX, this.frontPetY, () => {
        if (!this.canWander()) return;
        this.enterSeekAttentionState();
      });
      return;
    }

    // 2. 55% 機率閒晃走到地板隨機位置（大便 >= 2 坨時刻意避開大便）
    if (roll < 0.83) {
      this.clearAttentionBubble();
      const target = this.pickSafeFloorPoint(state);
      this.walkTo(target.x, target.y, () => {
        if (!this.canWander()) return;
        this.applyMoodAnimation(this.currentMood, false);
        // 到達後偶爾左右轉頭張望
        if (Math.random() < 0.5) {
          this.time.delayedCall(700, () => {
            if (this.canWander() && !this.walkTween) {
              this.petSprite.setFlipX(!this.petSprite.flipX);
            }
          });
        }
        this.scheduleNextWander();
      });
      return;
    }

    // 3. 原地停下休息並轉頭張望
    this.clearAttentionBubble();
    this.petSprite.setFlipX(!this.petSprite.flipX);
    this.applyMoodAnimation(this.currentMood, false);
    this.scheduleNextWander();
  }

  /** 挑選地板行走目標點；若大便超過 2 坨則刻意避開大便周圍 */
  private pickSafeFloorPoint(state: PetState): { x: number; y: number } {
    const avoidPoops = state.poops.length >= 2;
    const minX = this.getFloorMinX();
    for (let attempt = 0; attempt < 12; attempt++) {
      const tx = Phaser.Math.Between(minX, this.walkMaxX);
      const ty = Phaser.Math.Between(this.walkMinY, this.walkMaxY);
      if (Math.hypot(tx - this.petSprite.x, ty - this.petSprite.y) < 36) continue;

      if (avoidPoops) {
        const tooClose = state.poops.some((p) => {
          const px = p.rx * GAME_WIDTH;
          const py = p.ry * GAME_HEIGHT;
          return Math.hypot(tx - px, ty - py) < 70;
        });
        if (tooClose) continue;
      }
      return { x: tx, y: ty };
    }
    return {
      x: Phaser.Math.Between(minX, this.walkMaxX),
      y: Phaser.Math.Between(this.walkMinY, this.walkMaxY)
    };
  }

  /** 大便不落在小窩範圍內（小窩可能畫在前面蓋住大便） */
  private getPoopMinX(): number {
    return this.bedX + BED_HALF_WIDTH + 14;
  }

  /** 醒著走動時的最左邊界：左側地板是小窩，狗狗不要站進去 */
  private getFloorMinX(): number {
    return Math.max(this.walkMinX, this.bedX + BED_CLEARANCE_X);
  }

  /** 讓狗狗平滑走到目標座標：往牆壁後方走時切換背影搖尾巴 (pet_extra Frame 2)，戴墨鏡時用墨鏡造型 */
  private walkTo(
    targetX: number,
    targetY: number,
    onArrive?: () => void,
    opts: { msPerPx?: number; frame?: number; allowBackView?: boolean } = {}
  ): void {
    this.stopAllPetTweens();
    const walkingAway = (opts.allowBackView ?? true) && targetY < this.petSprite.y - 10;
    const wearShades = this.petManager.getState().sunglassesMode;

    if (walkingAway) {
      this.setPetVisual('pet_extra', 2); // 背影搖尾巴往牆壁方向走
      this.petSprite.setFlipX(targetX < this.petSprite.x);
    } else if (wearShades) {
      this.setPetVisual('pet_extra', 3); // 酷炫墨鏡造型（原圖面朝左）
      this.petSprite.setFlipX(targetX > this.petSprite.x);
    } else {
      this.setPetVisual('pet', opts.frame ?? 3); // 一般走路幀（可指定：追玩具吐舌、叼玩具閉嘴）
      this.petSprite.setFlipX(targetX < this.petSprite.x);
    }

    const dist = Math.hypot(targetX - this.petSprite.x, targetY - this.petSprite.y);
    const msPerPx = opts.msPerPx ?? 11;
    const duration = Math.max(msPerPx < 11 ? 300 : 550, Math.min(2200, Math.round(dist * msPerPx)));

    // 走路輕快小跳動
    this.walkHopTween = this.tweens.add({
      targets: this.petSprite,
      scaleY: this.activePetScale * 1.06,
      scaleX: this.activePetScale * 0.96,
      duration: 165,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.walkTween = this.tweens.add({
      targets: this.petSprite,
      x: targetX,
      y: targetY,
      duration,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        this.petShadow.setPosition(this.petSprite.x, this.petSprite.y - 5);
        // 狗狗深度限制在 20 ~ 29 之間，確保海綿、針筒、泡泡與愛心永遠在狗狗上方
        this.petSprite.setDepth(20 + Math.max(0, Math.min(9, Math.round((this.petSprite.y - 320) / 10))));
      },
      onComplete: () => {
        this.walkTween = undefined;
        this.walkHopTween?.stop();
        this.walkHopTween = undefined;
        this.petSprite.setScale(this.activePetScale);
        onArrive?.();
      }
    });
  }

  /** 進入主動討摸／撒嬌狀態，透過原生高解析度 DOM 顯示「汪！💖」氣泡 */
  private enterSeekAttentionState(): void {
    this.clearAttentionBubble();
    this.isSeekingAttention = true;
    this.applyMoodAnimation('normal', false);

    this.game.events.emit('attention-bubble', true);
    this.soundManager?.playBark();

    // 撒嬌等待 5.5 秒，沒點到就自然結束繼續自由活動
    this.attentionExpireTimer = this.time.delayedCall(5500, () => {
      this.clearAttentionBubble();
      this.scheduleNextWander(2000);
    });
  }

  private clearAttentionBubble(): void {
    this.isSeekingAttention = false;
    this.attentionExpireTimer?.remove();
    this.attentionExpireTimer = undefined;
    this.game.events.emit('attention-bubble', false);
  }

  // ==================== 擬真在線大便與臭氣粒子 ====================

  private startOnlinePoopAndStinkLoops(): void {
    // 在線每 12 分鐘檢查一次（55% 機率），避免在線遊玩時過度頻繁大便
    this.onlinePoopTimer = this.time.addEvent({
      delay: 720000,
      loop: true,
      callback: () => {
        const cooledDown = Date.now() - this.lastOnlinePoopAt >= 240000;
        if (
          cooledDown &&
          this.canWander() &&
          this.petManager.getState().poops.length < 3 &&
          Math.random() < 0.55
        ) {
          this.triggerLivePoopSequence();
        }
      }
    });

    // 若大便 >= 2 坨，每 2.2 秒在狗狗頭頂冒出臭臭煙霧／蒼蠅粒子
    this.stinkTimer = this.time.addEvent({
      delay: 2200,
      loop: true,
      callback: () => {
        const state = this.petManager.getState();
        if (state.poops.length >= 2 && !state.isSleeping && this.petSprite.active) {
          this.spawnStinkParticles(this.petSprite.x, this.petSprite.y - 108);
        }
      }
    });
  }

  /** 餵食後排程一段消化時間（45% 機率、45~75 秒後且有 4 分鐘冷卻），擬真觸發上廁所預告 */
  private schedulePostFeedPoop(): void {
    this.postFeedPoopTimer?.remove();
    if (Date.now() - this.lastOnlinePoopAt < 240000) return;
    if (Math.random() > 0.45) return;

    const delay = Phaser.Math.Between(45000, 75000);
    this.postFeedPoopTimer = this.time.delayedCall(delay, () => {
      const cooledDown = Date.now() - this.lastOnlinePoopAt >= 240000;
      if (cooledDown && this.canWander() && this.petManager.getState().poops.length < 3) {
        this.triggerLivePoopSequence();
      }
    });
  }

  /** 擬真大便表演：轉身背對鏡頭 (pet_extra Frame 2) 發抖臉紅 1.5 秒 -> 屁股後方生成大便 -> 主動走開 */
  private triggerLivePoopSequence(): void {
    if (this.isPoopSequence || this.isPlayingAction || this.isBathingMode) return;
    if (this.petManager.getState().poops.length >= 3) return;

    this.isPoopSequence = true;
    this.clearAttentionBubble();
    this.stopAllPetTweens();
    this.setPetVisual('pet_extra', 2); // 轉身背影搖尾巴準備上廁所
    this.petSprite.setTint(0xffb4c4); // 害羞臉紅效果

    const originX = this.petSprite.x;
    const originY = this.petSprite.y;

    // 微微左右發抖 1.5 秒
    const shiver = this.tweens.add({
      targets: this.petSprite,
      x: originX + 3,
      duration: 60,
      yoyo: true,
      repeat: 12
    });

    this.time.delayedCall(1500, () => {
      shiver.stop();
      if (!this.scene.isActive()) return;

      this.petSprite.clearTint();
      this.petSprite.x = originX;

      // 在狗狗當下站立位置的後方生成一坨大便
      const behindOffset = this.petSprite.flipX ? 44 : -44;
      const poopX = Phaser.Math.Clamp(originX + behindOffset, this.getPoopMinX(), GAME_WIDTH - 46);
      const poopY = Phaser.Math.Clamp(originY - 8, 322, 404);
      const rx = poopX / GAME_WIDTH;
      const ry = poopY / GAME_HEIGHT;

      const created = this.petManager.spawnPoopAt(rx, ry);
      if (created) {
        this.lastOnlinePoopAt = Date.now();
        this.soundManager?.playPoop();
        this.onToast?.('💩 噗～狗狗上廁所了！直接點大便可以鏟除喔');
      }

      // 大便後主動往前方走開
      const escapeDir = this.petSprite.flipX ? -1 : 1;
      const escapeX = Phaser.Math.Clamp(originX + escapeDir * 72, this.getFloorMinX(), this.walkMaxX);
      const escapeY = Phaser.Math.Clamp(originY - 12, this.walkMinY, this.walkMaxY);

      this.isPoopSequence = false;
      this.walkTo(escapeX, escapeY, () => {
        this.applyMoodAnimation(this.currentMood, false);
        this.scheduleNextWander();
      });
    });
  }

  private spawnStinkParticles(originX: number, originY: number): void {
    // 綠色像素臭氣煙霧
    for (let i = 0; i < 3; i++) {
      const puff = this.add
        .rectangle(
          originX + (Math.random() - 0.5) * 44,
          originY + (Math.random() - 0.5) * 14,
          6,
          6,
          0x8bc34a,
          0.85
        )
        .setDepth(42);
      this.tweens.add({
        targets: puff,
        y: puff.y - 32,
        x: puff.x + (Math.random() - 0.5) * 20,
        alpha: 0,
        duration: 950,
        ease: 'Sine.easeOut',
        onComplete: () => puff.destroy()
      });
    }
    // 嗡嗡小黑點（像素蒼蠅）
    const fly = this.add
      .rectangle(originX + (Math.random() - 0.5) * 40, originY - 6, 4, 4, 0x111111, 1)
      .setDepth(43);
    this.tweens.add({
      targets: fly,
      x: fly.x + (Math.random() < 0.5 ? 28 : -28),
      y: fly.y - 18,
      alpha: 0,
      duration: 800,
      onComplete: () => fly.destroy()
    });
  }

  // ==================== 滑動擦拭洗澡（搓泡泡模式） ====================

  private startScrubBathMode(): void {
    if (this.isBathingMode) {
      this.onToast?.('🫧 繼續用手指在狗狗身上左右滑動搓泡泡！');
      return;
    }

    this.isBathingMode = true;
    this.bathProgress = 0;
    this.clearAttentionBubble();
    this.stopAllPetTweens();
    this.petSprite.anims.stop();
    this.petSprite.setFrame(1);

    // 讓狗狗移回偏中央方便手機單手搓泡泡
    this.petSprite.setPosition(this.basePetX, this.basePetY);
    this.petShadow.setPosition(this.basePetX, this.basePetY - 5);

    // 身上顯示可隨手指滑動的海綿 (items_sheet Frame 3)，層級高於狗狗本體
    this.bathSponge = this.add
      .sprite(this.basePetX + 36, this.basePetY - 62, 'items', 3)
      .setScale(0.21)
      .setDepth(48);

    // 通知外部原生高解析度 DOM 顯示洗澡進度條
    this.game.events.emit('bath-hud', { active: true, progress: 0 });
    this.soundManager?.playBark();
  }

  private handleBathScrubMove(pointer: Phaser.Input.Pointer): void {
    if (!this.bathSponge) return;

    const px = pointer.worldX;
    const py = pointer.worldY;
    const sx = Phaser.Math.Clamp(px, this.petSprite.x - 86, this.petSprite.x + 86);
    const sy = Phaser.Math.Clamp(py, this.petSprite.y - 120, this.petSprite.y - 10);
    this.bathSponge.setPosition(sx, sy);

    const dist = Math.hypot(px - this.lastScrubX, py - this.lastScrubY);
    this.lastScrubX = px;
    this.lastScrubY = py;

    const nearDog =
      Math.abs(px - this.petSprite.x) < 96 &&
      py > this.petSprite.y - 135 &&
      py < this.petSprite.y + 15;

    if (!nearDog || dist < 4) return;

    this.bathProgress = Math.min(100, this.bathProgress + dist * 0.22);
    this.game.events.emit('bath-hud', { active: true, progress: Math.round(this.bathProgress) });

    const now = this.time.now;
    if (now > this.bathBubbleCooldown) {
      this.bathBubbleCooldown = now + 95;
      this.spawnBubbleSparkles(sx, sy);
    }

    if (this.bathProgress >= 100) {
      this.exitBathMode(true);
    }
  }

  private exitBathMode(completed: boolean): void {
    if (!this.isBathingMode) return;
    this.isBathingMode = false;

    this.bathSponge?.destroy();
    this.bathSponge = undefined;
    this.game.events.emit('bath-hud', { active: false, progress: 0 });

    if (completed) {
      this.soundManager?.playClean();
      this.soundManager?.playHappyBark();
      const res = this.petManager.finishScrubBath();
      this.onToast?.(res.message);
      this.onFloatingText?.(
        '+45 清潔',
        'good',
        this.petSprite.x / GAME_WIDTH,
        (this.petSprite.y - 105) / GAME_HEIGHT
      );

      // 閃出潔淨光芒與滿溢愛心星星
      const flash = this.add
        .circle(this.petSprite.x, this.petSprite.y - 56, 20, 0xffffff, 0.75)
        .setDepth(44);
      this.tweens.add({
        targets: flash,
        scale: 5,
        alpha: 0,
        duration: 420,
        ease: 'Cubic.easeOut',
        onComplete: () => flash.destroy()
      });
      this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 108, 4);

      // 洗完澡後邀請玩泡泡戳戳樂（每日次數用完就不打擾）
      this.time.delayedCall(1100, () => {
        if (this.petManager.canPlayMiniGame('bubble').success) {
          this.game.events.emit('bath-bonus-offer', this.petManager.getBubblePlaysLeft());
        }
      });
    }

    this.applyMoodAnimation(this.currentMood, false);
    this.scheduleNextWander(2400);
  }

  // ==================== 狀態同步 ====================

  private handleRoomPreview(payload: { themeId: RoomThemeId | null; period?: TimePeriod | null }): void {
    const targetRoom = payload.themeId ?? (this.petManager ? this.petManager.getState().currentRoom : 'living');
    this.dayNightSystem.setRoomTheme(targetRoom, true);
    this.dayNightSystem.setPreviewPeriod(payload.period ?? null, true);
  }

  private handleRefreshDayNight(): void {
    this.dayNightSystem.refreshBySystemTime(true);
    if (this.petManager) {
      this.dayNightSystem.setLightsOff(this.petManager.getState().isSleeping);
    }
  }

  private syncSceneWithState(state: PetState, mood: PetMoodState): void {
    if (this.previousMood !== null && this.previousMood !== mood) {
      if (mood === 'sick') {
        this.soundManager?.playGrowl();
      } else if (mood === 'sad') {
        const isTooDirty = state.poops.length >= 2 || state.hygiene < 30;
        if (isTooDirty) {
          this.soundManager?.playGrowl();
        } else {
          this.soundManager?.playWhine();
        }
      }
    }
    this.previousMood = mood;
    this.currentMood = mood;

    // 依睡眠狀態與目前裝備小窩同步打呼排程（含重開 App 原本就在睡覺、睡眠中切換／購買新小窩）
    if (mood === 'sleeping' && !this.isWalkingToBed) {
      this.soundManager?.startSnoreLoop(state.currentBed);
    } else if (mood !== 'sleeping') {
      this.soundManager?.stopSnoreLoop();
    }

    // 依目前裝備款式即時重繪房間小窩
    if (state.currentBed !== this.renderedBedType) {
      this.drawPetBed(state.currentBed);
    }

    if (state.currentRoom !== this.dayNightSystem.getCurrentTheme()) {
      this.dayNightSystem.setRoomTheme(state.currentRoom, true);
      if (mood === 'normal' && !this.isPlayingAction) {
        this.tweens.add({
          targets: this.petSprite,
          y: this.petSprite.y - 18,
          duration: 150,
          yoyo: true,
          ease: 'Quad.easeOut'
        });
      }
    }

    // 睡眠時若正在走往小窩途中，等抵達小窩再熄燈；其餘立即同步
    if (!this.isWalkingToBed) {
      this.dayNightSystem.setLightsOff(state.isSleeping);
    }
    this.syncPoops(state);
    this.syncRobotVacuum(state);
    this.syncThoughtBubble(state);

    if (mood !== 'normal' || state.isLonely) {
      this.interruptActivities();
    }

    if (mood !== 'normal') {
      this.clearAttentionBubble();
      if (mood === 'sleeping') {
        this.exitBathMode(false);
        this.stopHoldPetting();
      }
    }

    if (!this.isBusyWithTask() && !this.isHotspotReacting && !this.walkTween) {
      // 剛開啟網頁時若原本就是睡眠狀態，直接讓狗狗睡在小窩上
      if (mood === 'sleeping') {
        const spot = this.getBedSleepSpot();
        this.petSprite.setPosition(spot.x, spot.y);
        this.applyMoodAnimation('sleeping', false);
      } else if (state.isLonely) {
        // 孤單焦慮狀態：主動坐在中央偏前方流淚等待安撫
        this.petSprite.setPosition(this.basePetX, this.frontPetY);
        this.applyMoodAnimation('sad', false);
      } else {
        this.applyMoodAnimation(mood, mood === 'sick');
      }
    }
  }

  /** 同步地板大便精靈，每坨大便皆支援「直接點擊鏟除並賺取勤勞金幣」 */
  private syncPoops(state: PetState): void {
    const activeIds = new Set(state.poops.map((p) => p.id));

    for (const [id, sprite] of this.poopSprites.entries()) {
      if (!activeIds.has(id)) {
        this.tweens.add({
          targets: sprite,
          scale: 0,
          alpha: 0,
          duration: 240,
          ease: 'Back.easeIn',
          onComplete: () => sprite.destroy()
        });
        this.poopSprites.delete(id);
      }
    }

    for (const poop of state.poops) {
      if (!this.poopSprites.has(poop.id)) {
        // 舊存檔可能有落在小窩範圍的大便，畫的時候挪到小窩右邊
        const px = Math.max(Math.round(poop.rx * GAME_WIDTH), this.getPoopMinX());
        // 舊存檔或離線產生的大便可能落在別間房間的牆面高度，畫面上一律貼齊地板
        const py = Math.round(Phaser.Math.Clamp(poop.ry * GAME_HEIGHT, this.walkMinY - 6, this.walkMaxY));
        const sprite = this.add
          .sprite(px, py, 'items', 1)
          .setScale(0.14)
          .setDepth(15)
          .setInteractive({ useHandCursor: true });

        // 直接點擊地板大便即可鏟除！
        sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          if (!isPointerOnCanvas(this, pointer)) return;
          const res = this.petManager.cleanSinglePoop(poop.id);
          if (res.success) {
            this.soundManager?.playClean();
            this.soundManager?.playBark();
            this.onToast?.(res.message);
            this.spawnHeartBurst(px, py - 18, 2);
            this.onFloatingText?.('+12 清潔', 'good', px / GAME_WIDTH, (py - 18) / GAME_HEIGHT);
            if (res.bonusCoins && res.bonusCoins > 0) {
              this.onFloatingText?.(
                `+${res.bonusCoins} 🪙`,
                'coin',
                px / GAME_WIDTH,
                (py - 42) / GAME_HEIGHT
              );
            }
          }
        });

        this.tweens.add({
          targets: sprite,
          y: py - 4,
          duration: 900 + Math.random() * 400,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });

        this.poopSprites.set(poop.id, sprite);
      }
    }
  }

  /** 同步房間右下角像素自動掃地機器人 */
  private syncRobotVacuum(state: PetState): void {
    if (!state.unlockedItems.robotVacuum) {
      if (this.robotContainer) {
        this.robotPatrolTween?.stop();
        this.robotContainer.destroy();
        this.robotContainer = undefined;
        this.robotLed = undefined;
      }
      return;
    }

    if (!this.robotContainer) {
      const container = this.add.container(306, 404).setDepth(16);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.28);
      g.fillEllipse(0, 10, 44, 12);
      g.fillStyle(0x16192b, 1);
      g.fillRoundedRect(-22, -10, 44, 20, 8);
      g.fillStyle(0xdbe3f5, 1);
      g.fillRoundedRect(-19, -8, 38, 12, 6);
      g.fillStyle(0x9aa6c9, 1);
      g.fillRect(-16, 2, 32, 4);
      g.fillStyle(0x3a4366, 1);
      g.fillRect(-14, -4, 28, 4);

      const led = this.add.rectangle(0, -2, 6, 4, 0x4ef08a, 1);
      container.add([g, led]);

      container.setSize(48, 28);
      container.setInteractive({ useHandCursor: true });
      container.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (!isPointerOnCanvas(this, pointer)) return;
        this.soundManager?.playClick();
        const cur = this.petManager.getState();
        if (cur.robotCharges <= 0) {
          const res = this.petManager.rechargeRobot();
          this.onToast?.(res.message);
          if (res.success) this.soundManager?.playClean();
          else this.soundManager?.playAlert();
        } else {
          this.onToast?.(`🧹 掃地機器人待命中（剩餘電量 ${cur.robotCharges}/3 次）`);
        }
      });

      this.robotContainer = container;
      this.robotLed = led;
    }

    const hasPower = state.robotCharges > 0;
    this.robotLed?.setFillStyle(hasPower ? 0x4ef08a : 0xff4757, 1);

    if (hasPower && !this.robotPatrolTween) {
      this.robotPatrolTween = this.tweens.add({
        targets: this.robotContainer,
        x: 288,
        duration: 2400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    } else if (!hasPower && this.robotPatrolTween) {
      this.robotPatrolTween.stop();
      this.robotPatrolTween = undefined;
    }
  }

  private applyMoodAnimation(mood: PetMoodState, resetToCenter = true): void {
    this.stopAllPetTweens();
    if (resetToCenter) {
      this.petSprite.setFlipX(false);
      this.petSprite.setPosition(this.basePetX, this.basePetY);
    }

    const isLyingDown = mood === 'sleeping' || mood === 'sick';
    this.petShadow.setPosition(this.petSprite.x, this.petSprite.y - 5);
    this.petShadow.setSize(isLyingDown ? 148 : 114, isLyingDown ? 18 : 20);

    switch (mood) {
      case 'sleeping':
        this.activePetScale = this.basePetScale;
        this.petSprite.setTexture('pet', 4).setScale(this.basePetScale).play('pet-sleep', true);
        this.startBreathingTween(0.025, 1600);
        break;
      case 'sick':
        this.activePetScale = this.basePetScale;
        this.petSprite.setTexture('pet', 7).setScale(this.basePetScale).play('pet-sick', true);
        break;
      case 'sad':
        this.activePetScale = this.basePetScale;
        this.petSprite.setTexture('pet', 6).setScale(this.basePetScale).play('pet-sad', true);
        break;
      case 'normal':
      default:
        if (this.petManager && this.petManager.getState().sunglassesMode) {
          // 酷炫墨鏡待機造型（pet_extra Frame 3）
          this.setPetVisual('pet_extra', 3);
        } else {
          this.activePetScale = this.basePetScale;
          this.petSprite.setTexture('pet', 0).setScale(this.basePetScale).play('pet-idle', true);
        }
        this.startBreathingTween(0.03, 1100);
        break;
    }
  }

  private startBreathingTween(amount: number, duration: number): void {
    this.breatheTween?.stop();
    this.breatheTween = this.tweens.add({
      targets: this.petSprite,
      scaleY: this.activePetScale * (1 + amount),
      scaleX: this.activePetScale * (1 - amount * 0.4),
      duration,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  // ==================== 互動觸發與特效演出 ====================

  private handleExternalAction(action: PetActionType): void {
    // 任何照顧動作都會打斷追玩具、送禮物與看熱點
    this.interruptActivities();
    if (action === 'sleep') {
      this.exitBathMode(false);
      this.stopHoldPetting();
      this.clearAttentionBubble();
      this.hideThoughtBubble();
      this.isPlayingAction = false;

      const isNowSleeping = this.petManager.getState().isSleeping;
      if (isNowSleeping) {
        this.isLeavingBed = false;
        // 先自動走到左側小窩對應落點，抵達後再趴下睡覺並關燈
        this.isWalkingToBed = true;
        const spot = this.getBedSleepSpot();
        this.walkTo(spot.x, spot.y, () => {
          this.isWalkingToBed = false;
          if (!this.scene.isActive()) return;
          const bedTier = this.petManager.getState().currentBed;
          this.dayNightSystem.setLightsOff(true);
          this.applyMoodAnimation('sleeping', false);
          this.soundManager?.playGoodnight(bedTier);
          this.soundManager?.startSnoreLoop(bedTier);
        });
      } else {
        // 開燈醒來：立刻停止打呼，從小窩站起並伸懶腰，再恢復自由走動
        this.isWalkingToBed = false;
        this.soundManager?.stopSnoreLoop();
        this.dayNightSystem.setLightsOff(false);
        this.playWakeUpStretch();
      }
      return;
    }

    if (action === 'clean') {
      if (this.isPlayingAction || this.isPoopSequence) return;
      this.startScrubBathMode();
      return;
    }

    if (this.isPlayingAction || this.isPoopSequence) {
      return;
    }
    if (this.isBathingMode) {
      this.exitBathMode(false);
    }
    this.clearAttentionBubble();

    switch (action) {
      case 'feed':
        this.playFeedEffect();
        break;
      case 'play':
        this.playBallEffect();
        break;
      case 'heal':
        this.playHealEffect();
        break;
      case 'cake':
        this.playCakeCelebrationEffect();
        break;
      default:
        break;
    }
  }

  /** 睡醒時從小窩站起並伸懶腰（微幅拉長 ScaleY），再走回房間活動 */
  private playWakeUpStretch(): void {
    this.soundManager?.stopSnoreLoop();
    this.isPlayingAction = true;
    // 從小窩裡站起來到走出小窩之前，狗狗都畫在小窩上面
    this.isLeavingBed = true;
    this.stopAllPetTweens();
    this.petSprite.anims.stop();
    this.petSprite.setFrame(1);
    this.petSprite.setFlipX(false);
    this.soundManager?.playBark();

    this.tweens.add({
      targets: this.petSprite,
      scaleY: this.basePetScale * 1.16,
      scaleX: this.basePetScale * 0.9,
      duration: 320,
      yoyo: true,
      hold: 240,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.petSprite.setScale(this.basePetScale);
        this.isPlayingAction = false;
        // 先走到完全離開小窩的位置，之後再閒晃（避免走到一半小窩突然蓋到狗狗身上）
        this.walkTo(Math.max(this.basePetX, WAKE_UP_CLEAR_X), this.basePetY, () => {
          this.applyMoodAnimation(this.currentMood, false);
          this.syncThoughtBubble(this.petManager.getState());
          this.scheduleNextWander(2500);
        });
      }
    });
  }

  /** 短按點擊寵物：優先處理深夜彩蛋、才藝打賞、撒嬌雙倍或一般摸頭 */
  private handlePetTap(): void {
    // 1. 深夜暖心氣泡進行中：撫摸獲得熬夜陪伴獎章
    if (this.isNightWhisperActive) {
      this.isNightWhisperActive = false;
      this.nightWhisperTimer?.remove();
      this.game.events.emit('night-whisper', false);
      const res = this.petManager.claimNightCompanionReward();
      this.onToast?.(res.message);
      this.soundManager?.playHeal();
      this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 108, 4);
      if (this.currentMood === 'sleeping') {
        this.applyMoodAnimation('sleeping', false);
      }
      return;
    }

    // 2. 自主才藝表演打賞（+10 金幣）
    if (this.activeTrickTip) {
      const skill = this.activeTrickTip;
      this.activeTrickTip = null;
      this.trickTipExpireTimer?.remove();
      const res = this.petManager.claimTrickTip(skill);
      this.onToast?.(res.message);
      this.soundManager?.playClean();
      this.soundManager?.playHappyBark();
      this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 110, 5);
      this.onFloatingText?.(
        '+10 🪙',
        'coin',
        this.petSprite.x / GAME_WIDTH,
        (this.petSprite.y - 116) / GAME_HEIGHT
      );
      return;
    }

    // 3. 孤單時提示需要「按住 3 秒」安撫
    if (this.petManager.getState().isLonely) {
      this.onToast?.('😢 狗狗好孤單…請按住狗狗不放持續撫摸 3 秒安撫牠！');
      this.soundManager?.playWhine();
      return;
    }

    const wasSeeking = this.isSeekingAttention;
    this.clearAttentionBubble();

    const result = this.petManager.petTouch(wasSeeking);
    this.onToast?.(result.message);
    result.floatingTexts?.forEach((ft) =>
      this.onFloatingText?.(
        ft.text,
        ft.tone,
        this.petSprite.x / GAME_WIDTH,
        (this.petSprite.y - 102) / GAME_HEIGHT
      )
    );

    if (wasSeeking) {
      this.soundManager?.playHappyBark();
    } else if (this.petManager.hasSqueakyToy()) {
      this.soundManager?.playSqueak();
      this.soundManager?.playBark();
    } else {
      this.soundManager?.playBark();
    }

    this.tweens.add({
      targets: this.petSprite,
      scaleX: this.activePetScale * 1.14,
      scaleY: this.activePetScale * 0.88,
      duration: 100,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!this.isPlayingAction) {
          this.petSprite.setScale(this.activePetScale);
        }
      }
    });

    this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 108, wasSeeking ? 5 : 2);
  }

  // ==================== 房間互動熱點 ====================

  private handleHotspotTap(hotspot: RoomHotspotConfig, bounds: HotspotBounds): void {
    if (this.isBathingMode || this.isPoopSequence) return;
    const state = this.petManager.getState();
    if (state.isSleeping) {
      this.onToast?.('噓～狗狗正在睡覺，別吵醒牠囉 💤');
      return;
    }

    const period = this.dayNightSystem.getCurrentPeriod();
    const fx = this.hotspotSystem.playEffects(hotspot, bounds, period);
    if (fx.glowOn !== undefined || fx.landing) {
      this.soundManager?.playClick();
    }
    this.soundManager?.playPop();

    const res = this.petManager.claimRoomHotspot(hotspot.id);
    const rewards = res.floatingTexts ?? [];
    rewards.forEach((ft, i) =>
      this.time.delayedCall(i * 180, () =>
        showSceneFloatingText(this, bounds.x, bounds.y - bounds.h * 0.2 - i * 4, ft.text, ft.tone)
      )
    );
    if (rewards.length > 0) {
      this.soundManager?.playHappy();
    }
    this.hotspotSystem.refreshHints();

    const lines = hotspot.periodLines?.[period] ?? hotspot.lines;
    const line = lines[Math.floor(Math.random() * lines.length)];
    this.onToast?.(rewards.length > 0 ? `${line}（今日首次發現 ✨）` : line);

    this.reactToHotspot(hotspot, bounds, fx.landing);
  }

  /** 狗狗走到熱點下方抬頭看（或走到掉落物旁邊聞聞），興奮型熱點會跳一跳汪汪 */
  private reactToHotspot(
    hotspot: RoomHotspotConfig,
    bounds: HotspotBounds,
    landing?: { x: number; y: number }
  ): void {
    // 熱點反應中再點另一個熱點可以改去看新的（isBusyWithTask 不含熱點反應）
    const canReact =
      this.currentMood === 'normal' && !this.isBusyWithTask() && !this.petManager.getState().isLonely;
    if (!canReact) return;

    this.clearAttentionBubble();
    this.wanderTimer?.remove();
    this.isHotspotReacting = true;
    // 保險：被其他動作打斷（餵食、洗澡…）時 5 秒後自動恢復閒晃
    this.hotspotReactTimer?.remove();
    this.hotspotReactTimer = this.time.delayedCall(5000, () => this.finishHotspotReaction());

    let targetX: number;
    let targetY: number;
    if (landing) {
      // 站在掉落物旁邊（靠小窩那側空間不夠時改站右邊）
      const side = landing.x > this.petSprite.x && landing.x - 64 >= this.getFloorMinX() ? -1 : 1;
      targetX = Phaser.Math.Clamp(landing.x + side * 64, this.walkMinX, this.walkMaxX);
      targetY = Phaser.Math.Clamp(landing.y + 4, this.walkMinY, this.walkMaxY);
    } else {
      targetX = Phaser.Math.Clamp(bounds.x, this.walkMinX, this.walkMaxX);
      targetY = this.walkMinY + 6;
    }
    // 小窩在左側地板：別走到小窩後面造成狗狗疊在小窩上
    targetX = Math.max(targetX, this.getFloorMinX());

    this.walkTo(targetX, targetY, () => {
      if (!this.isHotspotReacting) return;
      if (landing) {
        // 面向掉落物低頭聞聞
        this.applyMoodAnimation('normal', false);
        this.petSprite.setFlipX(landing.x < this.petSprite.x);
      } else {
        // 背對鏡頭抬頭看家具，搖尾巴
        this.setPetVisual('pet_extra', 2);
        this.petSprite.setFlipX(bounds.x < this.petSprite.x);
      }

      if (hotspot.reaction === 'excited') {
        this.soundManager?.playHappyBark();
        this.tweens.add({
          targets: this.petSprite,
          y: this.petSprite.y - 14,
          duration: 150,
          yoyo: true,
          repeat: 1,
          ease: 'Quad.easeOut'
        });
      } else {
        this.tweens.add({
          targets: this.petSprite,
          angle: { from: -4, to: 4 },
          duration: 260,
          yoyo: true,
          repeat: 1,
          ease: 'Sine.easeInOut',
          onComplete: () => this.petSprite.setAngle(0)
        });
      }

      this.hotspotReactTimer?.remove();
      this.hotspotReactTimer = this.time.delayedCall(1700, () => this.finishHotspotReaction());
    });
  }

  private finishHotspotReaction(): void {
    if (!this.isHotspotReacting) return;
    this.isHotspotReacting = false;
    this.hotspotReactTimer?.remove();
    this.hotspotReactTimer = undefined;
    // 有別的演出接手狗狗時（例如追玩具），不要重設動畫，否則會停掉牠的走路補間
    if (this.currentMood === 'normal' && !this.isBusyWithTask()) {
      this.petSprite.setAngle(0);
      this.applyMoodAnimation('normal', false);
    }
    this.scheduleNextWander();
  }

  /** 中斷熱點反應但不動狗狗的動畫（交給接手的演出處理） */
  private cancelHotspotReaction(): void {
    if (!this.isHotspotReacting) return;
    this.isHotspotReacting = false;
    this.hotspotReactTimer?.remove();
    this.hotspotReactTimer = undefined;
  }

  // ==================== 🎾 丟玩具追逐 ====================

  /** 空白處快速滑動放開 → 往滑動方向丟出玩具 */
  private handleFetchSwipeRelease(pointer: Phaser.Input.Pointer): void {
    const swipe = this.fetchSwipe;
    this.fetchSwipe = undefined;
    if (!swipe) return;
    const dx = pointer.worldX - swipe.x;
    const dy = pointer.worldY - swipe.y;
    const len = Math.hypot(dx, dy);
    if (len < FETCH_MIN_SWIPE || this.time.now - swipe.time > FETCH_MAX_SWIPE_MS) return;
    // 滑動不是雙擊：避免緊接著的點擊誤觸甩毛彩蛋
    this.lastBgTapTime = 0;
    this.throwFetchToy(pointer.worldX, pointer.worldY, dx / len, dy / len, len);
  }

  private throwFetchToy(sx: number, sy: number, dirX: number, dirY: number, swipeLen: number): void {
    if (this.isBusyWithTask()) return;

    const refusal =
      (this.isNightWhisperActive ? '狗狗半夜想撒嬌，先摸摸牠的頭吧 🌙' : null) ??
      this.petManager.getFetchRefusal() ??
      (this.currentMood !== 'normal' ? '狗狗現在沒力氣追玩具，先照顧一下牠吧！' : null);
    if (refusal) {
      // 連續亂滑不要一直跳訊息
      if (this.time.now - this.fetchRefusalToastAt > 2500) {
        this.fetchRefusalToastAt = this.time.now;
        this.onToast?.(refusal);
      }
      return;
    }

    // 打斷閒晃、撒嬌、看家具等次要行為
    this.finishHotspotReaction();
    this.wanderTimer?.remove();
    this.clearAttentionBubble();
    this.isFetching = true;
    this.resetFetchSafetyTimer();

    const bounds = this.getFetchToyBounds();
    const startGroundY = Phaser.Math.Clamp(sy, bounds.minY, bounds.maxY);
    const throwLen = Phaser.Math.Clamp(swipeLen * 1.7, 90, 250);
    // 往上滑 = 往房間深處丟（透視縮短），往下滑 = 往前丟
    const landing = {
      x: Phaser.Math.Clamp(sx + dirX * throwLen, bounds.minX, bounds.maxX),
      y: Phaser.Math.Clamp(startGroundY + dirY * throwLen * 0.5, bounds.minY, bounds.maxY)
    };

    const toy = new FetchToy(this, this.petManager.getFetchToy(), { x: sx, y: sy });
    this.fetchToy = toy;
    this.soundManager?.playPop(toy.toyId === 'golden');

    // 狗狗看向玩具、興奮地準備衝
    this.stopAllPetTweens();
    this.setFetchPose(1);
    this.petSprite.setFlipX(this.isFacingRightFlip(landing.x >= this.petSprite.x));
    this.soundManager?.playBark();

    toy.throwTo(startGroundY, landing, bounds, () => {
      if (!this.isFetching || this.fetchToy !== toy) return;
      if (toy.toyId === 'squeaky') this.soundManager?.playSqueak();
      this.runToFetchToy(toy);
    });
  }

  /** 狗狗衝到玩具旁邊（嘴巴對準玩具）叼起來 */
  private runToFetchToy(toy: FetchToy): void {
    this.resetFetchSafetyTimer();
    const p = toy.position;
    const mouth = this.getMouthOffset();
    const minX = this.getFloorMinX();
    // 從狗狗目前所在那一側接近玩具；那一側空間不夠時換邊
    let facingRight = p.x >= this.petSprite.x;
    let dogX = p.x - (facingRight ? mouth.x : -mouth.x);
    if (dogX < minX || dogX > this.walkMaxX) {
      facingRight = !facingRight;
      dogX = p.x - (facingRight ? mouth.x : -mouth.x);
    }
    dogX = Phaser.Math.Clamp(dogX, minX, this.walkMaxX);
    const dogY = Phaser.Math.Clamp(p.y + 2, this.walkMinY, this.walkMaxY);

    this.walkTo(
      dogX,
      dogY,
      () => {
        if (!this.isFetching || this.fetchToy !== toy) return;
        this.setFetchPose(0);
        this.petSprite.setFlipX(this.isFacingRightFlip(facingRight));
        // 低頭叼起
        this.tweens.add({
          targets: this.petSprite,
          angle: facingRight ? 6 : -6,
          duration: 120,
          yoyo: true,
          onComplete: () => this.petSprite.setAngle(0)
        });
        if (toy.toyId === 'squeaky') this.soundManager?.playSqueak();
        toy.pickUp(
          () => this.getMouthWorld(),
          () => {
            if (!this.isFetching || this.fetchToy !== toy) return;
            this.time.delayedCall(220, () => this.carryFetchToyBack(toy));
          }
        );
      },
      { msPerPx: 4.2, frame: 1 }
    );
  }

  /** 叼著玩具跑回主人面前放下，領取獎勵 */
  private carryFetchToyBack(toy: FetchToy): void {
    if (!this.isFetching || this.fetchToy !== toy) return;
    this.resetFetchSafetyTimer();
    const targetX = Phaser.Math.Clamp(
      this.basePetX + Phaser.Math.Between(-30, 30),
      this.getFloorMinX(),
      this.walkMaxX
    );
    // 叼著玩具時不轉成背影（背影看不到嘴巴）
    this.walkTo(
      targetX,
      this.frontPetY,
      () => {
        if (!this.isFetching || this.fetchToy !== toy) return;
        const facingRight = this.isPetFacingRight();
        this.setFetchPose(0);
        this.petSprite.setFlipX(this.isFacingRightFlip(facingRight));
        const mouth = this.getMouthWorld();
        const bounds = this.getFetchToyBounds();
        const dropX = Phaser.Math.Clamp(mouth.x + (facingRight ? 10 : -10), bounds.minX, bounds.maxX);
        toy.drop({ x: dropX, y: this.petSprite.y + 6 }, () => {
          if (!this.isFetching || this.fetchToy !== toy) return;
          if (toy.toyId === 'squeaky') this.soundManager?.playSqueak();
          this.celebrateFetch(toy);
        });
      },
      { msPerPx: 6, frame: 0, allowBackView: false }
    );
  }

  private celebrateFetch(toy: FetchToy): void {
    const res = this.petManager.claimFetch();
    if (!res.success) {
      this.onToast?.(res.message);
      this.endFetch();
      return;
    }
    this.setFetchPose(1);
    this.soundManager?.playHappyBark();
    this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 106, toy.toyId === 'golden' ? 5 : 3);
    (res.floatingTexts ?? []).forEach((ft, i) =>
      this.time.delayedCall(i * 180, () =>
        showSceneFloatingText(this, this.petSprite.x, this.petSprite.y - 120 - i * 4, ft.text, ft.tone)
      )
    );
    if (res.message) this.onToast?.(res.message);
    // 開心跳兩下，搖頭晃腦
    this.tweens.add({
      targets: this.petSprite,
      y: this.petSprite.y - 12,
      duration: 140,
      yoyo: true,
      repeat: 1,
      ease: 'Quad.easeOut'
    });
    toy.fadeOut(1300);
    this.fetchSafetyTimer?.remove();
    this.fetchSafetyTimer = this.time.delayedCall(1100, () => this.endFetch());
  }

  /** 正常結束：回到待機並恢復閒晃 */
  private endFetch(): void {
    if (!this.isFetching) return;
    this.isFetching = false;
    this.fetchSafetyTimer?.remove();
    this.fetchSafetyTimer = undefined;
    if (this.fetchToy?.active) this.fetchToy.fadeOut();
    this.fetchToy = undefined;
    if (this.currentMood === 'normal' && !this.isPlayingAction && !this.isBathingMode && !this.isWalkingToBed) {
      this.petSprite.setAngle(0);
      this.applyMoodAnimation(this.currentMood, false);
    }
    this.scheduleNextWander(3500);
  }

  /** 被其他動作打斷：玩具直接消失，不給獎勵 */
  private cancelFetch(): void {
    if (!this.isFetching && !this.fetchToy) return;
    this.isFetching = false;
    this.fetchSafetyTimer?.remove();
    this.fetchSafetyTimer = undefined;
    this.fetchToy?.fadeOut();
    this.fetchToy = undefined;
    this.walkTween?.stop();
    this.walkTween = undefined;
    this.walkHopTween?.stop();
    this.walkHopTween = undefined;
    this.petSprite.setAngle(0);
  }

  /** 保險：任何一段卡住超過 6 秒就結束追逐 */
  private resetFetchSafetyTimer(): void {
    this.fetchSafetyTimer?.remove();
    this.fetchSafetyTimer = this.time.delayedCall(6000, () => this.endFetch());
  }

  /** 玩具可落地的範圍：狗狗走得到、且不會掉進左側小窩 */
  private getFetchToyBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
    return {
      minX: this.bedX + 110,
      maxX: this.walkMaxX + 24,
      minY: this.walkMinY,
      maxY: this.walkMaxY
    };
  }

  /** 追玩具姿勢：0 = 站立（叼著），1 = 吐舌興奮；戴墨鏡時維持墨鏡造型 */
  private setFetchPose(frame: 0 | 1): void {
    if (this.petManager.getState().sunglassesMode) {
      this.setPetVisual('pet_extra', 3);
    } else {
      this.setPetVisual('pet', frame);
    }
  }

  /** 墨鏡造型原圖面朝左，其餘面朝右；回傳要朝向 facingRight 時的 flipX */
  private isFacingRightFlip(facingRight: boolean): boolean {
    const nativeRight = this.petSprite.texture.key !== 'pet_extra' || Number(this.petSprite.frame.name) !== 3;
    return nativeRight ? !facingRight : facingRight;
  }

  private isPetFacingRight(): boolean {
    const nativeRight = this.petSprite.texture.key !== 'pet_extra' || Number(this.petSprite.frame.name) !== 3;
    return nativeRight ? !this.petSprite.flipX : this.petSprite.flipX;
  }

  /** 嘴巴相對腳底中心的位移（依目前顯示大小換算） */
  private getMouthOffset(): { x: number; y: number } {
    return {
      x: this.petSprite.displayWidth * FETCH_MOUTH_X,
      y: this.petSprite.displayHeight * FETCH_MOUTH_Y
    };
  }

  private getMouthWorld(): { x: number; y: number; depth: number } {
    const off = this.getMouthOffset();
    const dir = this.isPetFacingRight() ? 1 : -1;
    return {
      x: this.petSprite.x + dir * off.x,
      y: this.petSprite.y - off.y,
      depth: this.petSprite.depth + 0.01
    };
  }

  /** 照顧動作、才藝、甩毛、深夜撒嬌或心情變差時，中斷可以被打斷的活動 */
  private interruptActivities(): void {
    this.cancelFetch();
    this.cancelDogGiftPresentation();
    this.cancelHotspotReaction();
  }

  // ==================== 🎁 狗狗主動叼來小禮物 ====================

  /** 每 4 秒檢查：心情好又有空時，偶爾去牆邊叼一個小禮物回來送主人 */
  private maybePresentDogGift(): void {
    if (!this.petManager || this.dogGiftItem?.active || this.christmasGift?.active) return;
    if (!this.canStartAutonomousEvent()) return;
    if (!this.petManager.canPresentDogGift()) return;
    if (!isDogGiftDevForce() && Math.random() > DOG_GIFT_CHECK_CHANCE) return;

    const gift = this.petManager.takeDogGift();
    this.isPresentingGift = true;
    this.wanderTimer?.remove();
    this.clearAttentionBubble();
    this.dogGiftSafetyTimer?.remove();
    this.dogGiftSafetyTimer = this.time.delayedCall(14000, () => this.cancelDogGiftPresentation());

    // 1. 小跑到牆邊找東西
    const spot = {
      x: Phaser.Math.Between(this.getFloorMinX(), this.walkMaxX),
      y: this.walkMinY + Phaser.Math.Between(0, 10)
    };
    this.walkTo(
      spot.x,
      spot.y,
      () => {
        if (!this.isPresentingGift) return;
        // 2. 低頭聞一聞
        this.tweens.add({
          targets: this.petSprite,
          angle: { from: -5, to: 5 },
          duration: 180,
          yoyo: true,
          repeat: 2,
          onComplete: () => this.petSprite.setAngle(0)
        });
        this.time.delayedCall(800, () => {
          if (!this.isPresentingGift) return;
          // 3. 轉身叼起禮物
          this.setFetchPose(0);
          this.petSprite.setFlipX(this.isFacingRightFlip(this.petSprite.x < this.basePetX));
          const mouth = this.getMouthWorld();
          const item = new FetchToy(this, 'tennis', mouth, {
            texture: getDogGiftTextureKey(gift.id),
            width: DOG_GIFT_DISPLAY_WIDTH
          });
          this.dogGiftItem = item;
          this.dogGiftId = gift.id;
          this.soundManager?.playPop();
          item.pickUp(
            () => this.getMouthWorld(),
            () => this.time.delayedCall(250, () => this.carryDogGiftToOwner(item))
          );
        });
      },
      { msPerPx: 8 }
    );
  }

  /** 叼著禮物跑到主人面前放下，搖尾巴等主人收 */
  private carryDogGiftToOwner(item: FetchToy): void {
    if (!this.isPresentingGift || this.dogGiftItem !== item) return;
    const targetX = Phaser.Math.Clamp(
      this.basePetX + Phaser.Math.Between(-24, 24),
      this.getFloorMinX(),
      this.walkMaxX - 30
    );
    this.walkTo(
      targetX,
      this.frontPetY,
      () => {
        if (!this.isPresentingGift || this.dogGiftItem !== item) return;
        // 面向右邊放下（左邊是小窩）
        this.setFetchPose(0);
        this.petSprite.setFlipX(this.isFacingRightFlip(true));
        const mouth = this.getMouthWorld();
        const bounds = this.getFetchToyBounds();
        item.drop(
          { x: Phaser.Math.Clamp(mouth.x + 16, bounds.minX, bounds.maxX), y: this.petSprite.y + 8 },
          () => {
            if (this.dogGiftItem !== item) return;
            this.isPresentingGift = false;
            this.dogGiftSafetyTimer?.remove();
            item.makeTappable(() => this.collectDogGift());
            if (isDogGiftDevForce()) {
              const p = item.spritePosition;
              console.info(`[DEV] 小禮物放在 (${Math.round(p.x)}, ${Math.round(p.y)})`);
            }
            this.setFetchPose(1);
            this.soundManager?.playHappyBark();
            this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 106, 3);
            this.onToast?.('🎁 狗狗叼來一個小禮物送你！點一下收下吧');
            this.time.delayedCall(1200, () => {
              if (this.canWander()) this.applyMoodAnimation(this.currentMood, false);
            });
            this.scheduleNextWander(6000);
          }
        );
      },
      { msPerPx: 9, frame: 0, allowBackView: false }
    );
  }

  private collectDogGift(): void {
    const item = this.dogGiftItem;
    const id = this.dogGiftId;
    this.dogGiftItem = undefined;
    this.dogGiftId = undefined;
    if (!item || !id) return;
    const res = this.petManager.claimDogGift(id);
    const at = item.spritePosition;
    item.collect();
    if (!res.success) return;
    this.soundManager?.playPop(true);
    this.soundManager?.playHappy();
    (res.floatingTexts ?? []).forEach((ft, i) =>
      this.time.delayedCall(i * 180, () => showSceneFloatingText(this, at.x, at.y - 18 - i * 4, ft.text, ft.tone))
    );
    this.onToast?.(res.message);
    // 收下後讓主人回應狗狗（摸摸牠／回送餅乾）
    const gift = getDogGift(id);
    this.game.events.emit('gift-reply-prompt', {
      label: gift ? `${gift.icon} ${gift.name}` : '小禮物',
      biscuits: this.petManager.getState().inventory.dogBiscuit
    });
  }

  /** 回應狗狗的禮物：摸摸牠開心吐舌冒愛心；回送餅乾播放吃東西動畫 */
  private handleGiftReply(choice: 'pet' | 'treat'): void {
    if (!this.petManager) return;
    const res = this.petManager.replyDogGift(choice);
    this.onToast?.(res.message);
    if (!res.success) {
      this.soundManager?.playAlert();
      return;
    }
    const at = { x: this.petSprite.x, y: this.petSprite.y - 120 };
    (res.floatingTexts ?? []).forEach((ft, i) =>
      this.time.delayedCall(i * 180, () => showSceneFloatingText(this, at.x, at.y - i * 4, ft.text, ft.tone))
    );
    if (res.triggerRoomAction) {
      // 回送餅乾：沿用一般餵食的吃東西動畫
      this.handleExternalAction(res.triggerRoomAction);
      return;
    }
    this.soundManager?.playHappyBark();
    this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 108, 4);
    if (this.currentMood !== 'normal' || this.isBusyWithTask()) return;
    // 停下來吐舌開心跳一下，再回去閒晃
    this.interruptActivities();
    this.wanderTimer?.remove();
    this.stopAllPetTweens();
    this.setPetVisual('pet', 1);
    const baseY = this.petSprite.y;
    this.tweens.add({ targets: this.petSprite, y: baseY - 16, duration: 160, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
    this.time.delayedCall(1500, () => {
      if (this.currentMood === 'normal' && !this.isBusyWithTask() && !this.isHotspotReacting && !this.walkTween) {
        this.applyMoodAnimation('normal', false);
      }
      this.scheduleNextWander(1500);
    });
  }

  /** 叼禮物途中被打斷：禮物消失（還沒放下的那份不會補發） */
  private cancelDogGiftPresentation(): void {
    if (!this.isPresentingGift) return;
    this.isPresentingGift = false;
    this.dogGiftSafetyTimer?.remove();
    this.dogGiftItem?.fadeOut();
    this.dogGiftItem = undefined;
    this.dogGiftId = undefined;
    this.walkTween?.stop();
    this.walkTween = undefined;
    this.walkHopTween?.stop();
    this.walkHopTween = undefined;
    this.petSprite.setAngle(0);
    if (this.canWander()) {
      this.applyMoodAnimation(this.currentMood, false);
      this.scheduleNextWander(3000);
    }
  }

  // ==================== 🌦️ 窗外天氣：跑去窗邊看雪、聽雨、看櫻花 ====================

  /** 每 4 秒檢查：窗外有天氣時跑到窗邊看（當天第一次很快就會去，之後偶爾才去） */
  private maybeWatchWeather(): void {
    const kind = this.weatherSystem?.getVisibleWeather();
    if (!this.petManager || !kind) return;
    if (!this.canStartAutonomousEvent()) return;
    const firstToday = this.petManager.isWeatherWatchRewardAvailable();
    if (!firstToday && this.time.now - this.lastWindowWatchAt < SNOW_WATCH_COOLDOWN_MS) return;
    if (Math.random() > (firstToday ? SNOW_WATCH_FIRST_CHANCE : SNOW_WATCH_CHANCE)) return;
    const windowX = getWeatherWindowCenterX(kind, this.dayNightSystem.getCurrentTheme());
    if (windowX === null) return;
    this.lastWindowWatchAt = this.time.now;
    this.watchOutWindow(
      windowX,
      () => this.petManager.claimWeatherWatch(kind),
      // 下雨天聽完雨聲窩到小窩旁邊趴著
      kind === 'rain' ? () => this.curlUpBesideBed() : undefined
    );
  }

  /** 下雨天：走到小窩旁邊趴下休息一會兒，再回去閒晃 */
  private curlUpBesideBed(): void {
    if (!this.isHotspotReacting) return;
    this.hotspotReactTimer?.remove();
    // 保險：走路途中被卡住時也會恢復
    this.hotspotReactTimer = this.time.delayedCall(RAIN_CURL_DURATION_MS + 4000, () => this.finishHotspotReaction());
    const x = Math.min(this.getFloorMinX() + 6, this.walkMaxX);
    const y = Phaser.Math.Clamp(this.bedY - 4, this.walkMinY, this.walkMaxY);
    this.walkTo(
      x,
      y,
      () => {
        if (!this.isHotspotReacting) return;
        this.setPetVisual('pet', 7);
        this.petSprite.setFlipX(true); // 面向左邊的小窩
        this.hotspotReactTimer?.remove();
        this.hotspotReactTimer = this.time.delayedCall(RAIN_CURL_DURATION_MS, () => this.finishHotspotReaction());
      },
      { allowBackView: false }
    );
  }

  /** 每 4 秒檢查：跨年夜窗外放煙火時跑去窗邊看（當年第一次很快就會去，有獎勵） */
  private maybeWatchFireworks(): void {
    if (!this.petManager || !this.fireworksSystem?.isShowingHere()) return;
    if (!this.canStartAutonomousEvent()) return;
    const first = this.petManager.isFireworksWatchRewardAvailable();
    if (!first && this.time.now - this.lastWindowWatchAt < SNOW_WATCH_COOLDOWN_MS) return;
    if (Math.random() > (first ? SNOW_WATCH_FIRST_CHANCE : SNOW_WATCH_CHANCE)) return;
    const windowX = getWindowCenterX(this.dayNightSystem.getCurrentTheme());
    if (windowX === null) return;
    this.lastWindowWatchAt = this.time.now;
    this.watchOutWindow(windowX, () => this.petManager.claimFireworksWatch());
  }

  /** 遊戲開著時跨過午夜：放一大串煙火祝新年快樂 */
  private checkNewYearMidnight(): void {
    const year = new Date().getFullYear();
    if (year === this.lastSeenYear) return;
    this.lastSeenYear = year;
    this.celebrateNewYear();
  }

  private celebrateNewYear(): void {
    this.fireworksSystem?.celebrate();
    this.soundManager?.playHappyBark();
    this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 108, 5);
    this.onToast?.(`🎉 新年快樂！${getNewYearKey()} 年也請多多陪伴狗狗喔～`);
  }

  /**
   * 走到窗戶下方背對鏡頭看窗外（天氣、煙火）、搖尾巴，抵達時呼叫 claim 領當天／當年第一次的獎勵；
   * 看完後呼叫 after（沒給就回去閒晃）。
   * 沿用熱點反應的狀態（isHotspotReacting），所以照顧動作、丟玩具等都能直接打斷，結束後回到閒晃。
   */
  private watchOutWindow(windowLogicalX: number, claim: () => ActionResult, after?: () => void): void {
    this.clearAttentionBubble();
    this.wanderTimer?.remove();
    this.isHotspotReacting = true;
    this.hotspotReactTimer?.remove();
    this.hotspotReactTimer = this.time.delayedCall(6000, () => this.finishHotspotReaction());

    const windowX = this.dayNightSystem.roomToWorld(windowLogicalX, 0).x;
    // 小窩在左側地板：窗戶在小窩上方時站到小窩旁邊，面向窗戶看
    const targetX = Math.max(Phaser.Math.Clamp(windowX, this.walkMinX, this.walkMaxX), this.getFloorMinX());
    this.walkTo(targetX, this.walkMinY + 6, () => {
      if (!this.isHotspotReacting) return;
      this.setPetVisual('pet_extra', 2);
      this.petSprite.setFlipX(windowX < this.petSprite.x - 8);
      this.tweens.add({
        targets: this.petSprite,
        angle: { from: -3, to: 3 },
        duration: 320,
        yoyo: true,
        repeat: 3,
        ease: 'Sine.easeInOut',
        onComplete: () => this.petSprite.setAngle(0)
      });

      const res = claim();
      if (res.success) {
        this.soundManager?.playHappy();
        const at = { x: this.petSprite.x, y: this.petSprite.y - 120 };
        (res.floatingTexts ?? []).forEach((ft, i) =>
          this.time.delayedCall(i * 180, () => showSceneFloatingText(this, at.x, at.y - i * 4, ft.text, ft.tone))
        );
        this.onToast?.(res.message);
      }

      this.hotspotReactTimer?.remove();
      this.hotspotReactTimer = this.time.delayedCall(SNOW_WATCH_DURATION_MS, () =>
        after ? after() : this.finishHotspotReaction()
      );
    });
  }

  // ==================== 🎁 聖誕禮物 ====================

  /** 聖誕禮物日每 4 秒檢查一次：狗狗醒著、沒在忙時走到前面放下禮物 */
  private maybePresentChristmasGift(): void {
    if (this.christmasGift?.active) return;
    const kind = this.getPendingHolidayGift();
    if (!kind) return;
    if (!this.canStartAutonomousEvent()) return;

    this.wanderTimer?.remove();
    this.walkTo(this.basePetX, this.frontPetY, () => {
      if (this.christmasGift?.active || this.getPendingHolidayGift() !== kind) return;
      this.applyMoodAnimation(this.currentMood, false);
      this.petSprite.setFlipX(false);
      this.spawnChristmasGift(
        Phaser.Math.Clamp(this.petSprite.x + 80, this.walkMinX, this.walkMaxX + 24),
        this.petSprite.y,
        kind
      );
      this.soundManager?.playHappyBark();
      this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 108, 3);
      this.onToast?.(
        kind === 'christmas'
          ? '🎁 狗狗叼來一份聖誕禮物！點一下打開看看～'
          : kind === 'redEnvelope'
            ? '🧧 狗狗叼來一個新年紅包！點一下打開看看～'
            : '📜 狗狗叼來今天的英文小卡！點一下看看～'
      );
      this.scheduleNextWander(6000);
    });
  }

  /** 現在可以送的節日禮物（聖誕禮物優先，其次新年紅包） */
  private getPendingHolidayGift(): HolidayGiftKind | null {
    if (this.petManager?.canClaimChristmasGift()) return 'christmas';
    if (this.petManager?.canClaimRedEnvelope()) return 'redEnvelope';
    if (this.time.now - this.roomEnteredAt >= DAILY_PHRASE_DELAY_MS && this.petManager?.canClaimDailyPhrase()) {
      return 'dailyPhrase';
    }
    return null;
  }

  /** 新年紅包的像素圖（第一次用到時用程式畫出來） */
  private ensureRedEnvelopeTexture(): string {
    const key = 'red_envelope';
    if (this.textures.exists(key)) return key;
    const g = this.make.graphics({}, false);
    // 16×20 像素：暗紅外框、紅色封身、上蓋、金色圓扣
    g.fillStyle(0x5c0a0a).fillRect(0, 0, 16, 20);
    g.fillStyle(0xd62f2f).fillRect(1, 1, 14, 18);
    g.fillStyle(0x8f1212).fillTriangle(1, 1, 15, 1, 8, 9);
    g.fillStyle(0x5c0a0a).fillRect(1, 1, 14, 1);
    g.fillStyle(0xe85a4a).fillRect(2, 11, 1, 6);
    g.fillStyle(0xffd34d).fillRect(6, 7, 4, 4);
    g.fillStyle(0xc98a12).fillRect(7, 8, 2, 2);
    g.fillStyle(0xffd34d).fillRect(3, 16, 10, 1);
    g.generateTexture(key, 16, 20);
    g.destroy();
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    return key;
  }

  /** 今日英文小卡的像素圖：米色卷軸卡片 + 藍色字跡 + 紅色緞帶 */
  private ensurePhraseCardTexture(): string {
    const key = 'phrase_card';
    if (this.textures.exists(key)) return key;
    const g = this.make.graphics({}, false);
    // 20×16 像素
    g.fillStyle(0x5d4037).fillRect(0, 1, 20, 14);
    g.fillStyle(0xfff4d6).fillRect(1, 2, 18, 12);
    g.fillStyle(0xe8d3a8).fillRect(1, 12, 18, 2);
    g.fillStyle(0x3949ab).fillRect(3, 4, 9, 1).fillRect(3, 7, 12, 1).fillRect(3, 10, 7, 1);
    g.fillStyle(0xd62f2f).fillRect(15, 0, 3, 6);
    g.fillStyle(0x8f1212).fillRect(15, 5, 1, 2).fillRect(17, 5, 1, 2);
    g.generateTexture(key, 20, 16);
    g.destroy();
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    return key;
  }

  private spawnChristmasGift(x: number, y: number, kind: HolidayGiftKind): void {
    this.holidayGiftKind = kind;
    const texture =
      kind === 'christmas'
        ? 'xmas_gift'
        : kind === 'redEnvelope'
          ? this.ensureRedEnvelopeTexture()
          : this.ensurePhraseCardTexture();
    // 禮物畫在狗狗前面（狗狗深度 20～29），避免被身體擋住點不到
    const gift = this.add.image(x, y - 70, texture).setOrigin(0.5, 1).setDepth(30).setAlpha(0);
    if (import.meta.env.DEV) console.info(`[DEV] 節日禮物放在 (${Math.round(x)}, ${Math.round(y - 18)})`);
    const baseScale = (kind === 'dailyPhrase' ? 30 : 36) / gift.height;
    gift.setScale(baseScale).setInteractive({ useHandCursor: true });
    this.christmasGift = gift;

    this.tweens.add({ targets: gift, alpha: 1, duration: 150 });
    this.tweens.add({
      targets: gift,
      y,
      duration: 620,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        if (!gift.active) return;
        // 落地後輕輕跳動吸引點擊
        this.tweens.add({
          targets: gift,
          scaleY: baseScale * 0.9,
          scaleX: baseScale * 1.08,
          duration: 380,
          yoyo: true,
          repeat: -1,
          repeatDelay: 900,
          ease: 'Sine.easeInOut'
        });
      }
    });

    gift.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!isPointerOnCanvas(this, pointer)) return;
      gift.removeAllListeners('pointerdown');
      this.openChristmasGift(gift);
    });
  }

  private openChristmasGift(gift: Phaser.GameObjects.Image): void {
    const kind = this.holidayGiftKind;
    const res =
      kind === 'christmas'
        ? this.petManager.claimChristmasGift()
        : kind === 'redEnvelope'
          ? this.petManager.claimRedEnvelope()
          : this.petManager.claimDailyPhrase();
    this.tweens.killTweensOf(gift);
    gift.disableInteractive();
    this.tweens.add({
      targets: gift,
      scale: gift.scale * 1.5,
      alpha: 0,
      duration: 320,
      ease: 'Back.easeIn',
      onComplete: () => gift.destroy()
    });
    this.christmasGift = undefined;
    if (!res.success) return;

    this.soundManager?.playHappy();
    this.soundManager?.playHappyBark();
    this.spawnHeartBurst(gift.x, gift.y - 30, 6);
    this.spawnBubbleSparkles(gift.x, gift.y - 20);
    res.floatingTexts?.forEach((ft, i) =>
      this.time.delayedCall(i * 200, () =>
        showSceneFloatingText(this, gift.x, gift.y - 44 - i * 4, ft.text, ft.tone)
      )
    );
    this.onToast?.(res.message);
    if (kind === 'dailyPhrase') this.game.events.emit('daily-phrase-show');
  }

  // ==================== 才藝訓練演出、深夜彩蛋與手機搖一搖甩毛 ====================

  private handleTrainSkill(skillId: SkillId): void {
    if (this.isPlayingAction || this.isPoopSequence || this.isBathingMode) return;
    this.interruptActivities();
    this.playSkillPerformance(skillId, false);
  }

  /** 播放才藝演出（基礎：握手 / 坐下 / 轉圈圈 / 裝死；進階：翻滾 / 拜拜 / 鞠躬 / 後空翻）；自主表演時開放點擊打賞 +10 🪙 */
  private playSkillPerformance(skillId: SkillId, isAutonomous: boolean): void {
    this.isPlayingAction = true;
    this.clearAttentionBubble();
    this.stopAllPetTweens();
    this.petSprite.anims.stop();

    if (isAutonomous) {
      this.activeTrickTip = skillId;
      this.onToast?.('🌟 狗狗主動表演才藝囉！快點牠給 +10 🪙 打賞！');
      this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 118, 3);
      this.trickTipExpireTimer?.remove();
      this.trickTipExpireTimer = this.time.delayedCall(5200, () => {
        this.activeTrickTip = null;
      });
    }

    const finish = () => {
      if (!this.scene.isActive()) return;
      this.isPlayingAction = false;
      this.skillMoveTween = undefined;
      this.petSprite.setAngle(0);
      this.petSprite.setScale(this.activePetScale);
      this.applyMoodAnimation(this.currentMood, false);
      this.scheduleNextWander(2600);
    };

    if (skillId === 'shake') {
      // 握手（Shake Hands）：顯示 pet_extra Frame 0 舉手握手維持 2.5 秒 + 星星氣泡
      this.setPetVisual('pet_extra', 0);
      this.soundManager?.playHappyBark();
      this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 114, 3);
      this.tweens.add({
        targets: this.petSprite,
        y: this.petSprite.y - 6,
        duration: 280,
        yoyo: true,
        repeat: 2,
        ease: 'Sine.easeInOut'
      });
      this.time.delayedCall(2500, () => finish());
    } else if (skillId === 'sit') {
      // 坐下：站立 Frame 0 -> 坐姿 Frame 2 維持 2 秒
      this.setPetVisual('pet', 0);
      this.time.delayedCall(320, () => {
        if (!this.scene.isActive()) return;
        this.setPetVisual('pet', 2);
        this.soundManager?.playHappyBark();
        this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 108, 2);
        this.time.delayedCall(2000, () => finish());
      });
    } else if (skillId === 'spin') {
      // 轉圈圈：連續快速切換 setFlipX 4 次搭配小跳躍 Tween
      this.setPetVisual('pet', 1);
      this.soundManager?.playHappyBark();
      let flips = 0;
      const baseY = this.petSprite.y;
      this.time.addEvent({
        delay: 240,
        repeat: 3,
        callback: () => {
          flips++;
          this.petSprite.setFlipX(!this.petSprite.flipX);
          this.tweens.add({
            targets: this.petSprite,
            y: baseY - 18,
            duration: 110,
            yoyo: true,
            ease: 'Quad.easeOut'
          });
          if (flips === 4) {
            this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 110, 3);
            this.time.delayedCall(350, () => finish());
          }
        }
      });
    } else if (skillId === 'rollOver') {
      this.playRollOverTrick(finish);
    } else if (skillId === 'beg') {
      this.playBegTrick(finish);
    } else if (skillId === 'bow') {
      this.playBowTrick(finish);
    } else if (skillId === 'backflip') {
      this.playBackflipTrick(finish);
    } else {
      // 裝死：趴地 Frame 7 不動 2.5 秒 -> 跳起吐舌開心 Frame 1 冒愛心
      this.setPetVisual('pet', 7);
      this.soundManager?.playClick();
      this.time.delayedCall(2500, () => {
        if (!this.scene.isActive()) return;
        this.setPetVisual('pet', 1);
        this.soundManager?.playHappyBark();
        const baseY = this.petSprite.y;
        this.tweens.add({
          targets: this.petSprite,
          y: baseY - 28,
          duration: 190,
          yoyo: true,
          ease: 'Back.easeOut',
          onComplete: () => {
            this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 110, 4);
            finish();
          }
        });
      });
    }
  }

  /** 狗狗面向右邊時為 1、面向左邊（flipX）時為 -1：用來決定「抬頭 / 低頭 / 往後翻」的旋轉方向 */
  private petFacingSign(): number {
    return this.petSprite.flipX ? -1 : 1;
  }

  /** 翻滾：趴下 (Frame 7) -> 翻肚 (pet_extra Frame 1) -> 翻回另一側趴下 -> 跳起吐舌，整段往房間中央滾一小段 */
  private playRollOverTrick(finish: () => void): void {
    const startX = this.petSprite.x;
    const dir = startX <= this.basePetX ? 1 : -1;
    const step = 22 * dir;
    this.setPetVisual('pet', 7);
    this.soundManager?.playClick();
    const poses: Array<() => void> = [
      () => this.setPetVisual('pet_extra', 1),
      () => {
        this.setPetVisual('pet', 7);
        this.petSprite.setFlipX(!this.petSprite.flipX);
      },
      () => {
        this.setPetVisual('pet', 1);
        this.soundManager?.playHappyBark();
      }
    ];
    poses.forEach((pose, i) => {
      this.time.delayedCall(420 * (i + 1), () => {
        if (!this.scene.isActive() || !this.isPlayingAction) return;
        pose();
        this.tweens.add({
          targets: this.petSprite,
          x: startX + step * (i + 1),
          duration: 220,
          ease: 'Sine.easeOut'
        });
      });
    });
    this.time.delayedCall(420 * 3 + 260, () => {
      if (!this.scene.isActive()) return;
      this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 110, 3);
      this.time.delayedCall(500, () => finish());
    });
  }

  /** 拜拜：以後腳為支點把身體抬起來（旋轉抬頭），前腳上下拜託 3 下 */
  private playBegTrick(finish: () => void): void {
    this.setPetVisual('pet', 1);
    const lift = -24 * this.petFacingSign();
    this.soundManager?.playClick();
    this.tweens.add({
      targets: this.petSprite,
      angle: lift,
      duration: 260,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!this.scene.isActive()) return;
        this.soundManager?.playHappyBark();
        this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 120, 2);
        this.tweens.add({
          targets: this.petSprite,
          angle: lift * 0.7,
          duration: 200,
          yoyo: true,
          repeat: 2,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            if (!this.scene.isActive()) return;
            this.tweens.add({
              targets: this.petSprite,
              angle: 0,
              duration: 220,
              ease: 'Quad.easeIn',
              onComplete: () => {
                this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 110, 3);
                this.time.delayedCall(350, () => finish());
              }
            });
          }
        });
      }
    });
  }

  /** 鞠躬：前身壓低行禮（往頭的方向傾斜）停 1 秒，再抬頭吐舌 */
  private playBowTrick(finish: () => void): void {
    this.setPetVisual('pet', 0);
    const tilt = 13 * this.petFacingSign();
    this.tweens.add({
      targets: this.petSprite,
      angle: tilt,
      duration: 420,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (!this.scene.isActive()) return;
        this.soundManager?.playClick();
        this.time.delayedCall(1000, () => {
          if (!this.scene.isActive()) return;
          this.setPetVisual('pet', 1);
          this.soundManager?.playHappyBark();
          this.tweens.add({
            targets: this.petSprite,
            angle: 0,
            duration: 260,
            ease: 'Back.easeOut',
            onComplete: () => {
              this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 110, 3);
              this.time.delayedCall(450, () => finish());
            }
          });
        });
      }
    });
  }

  /** 後空翻：蹲低蓄力 -> 以身體中心為軸跳起往後翻一整圈 -> 落地壓扁回彈（精靈原點在腳底，翻轉時即時換算位置） */
  private playBackflipTrick(finish: () => void): void {
    this.setPetVisual('pet', 1);
    const baseX = this.petSprite.x;
    const baseY = this.petSprite.y;
    const scale = this.activePetScale;
    const halfH = this.petSprite.displayHeight / 2;
    const spin = -360 * this.petFacingSign();
    const jump = 70;

    // 1. 蹲低蓄力
    this.tweens.add({
      targets: this.petSprite,
      scaleY: scale * 0.82,
      scaleX: scale * 1.08,
      duration: 180,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!this.scene.isActive() || !this.isPlayingAction) return;
        this.petSprite.setScale(scale);
        this.soundManager?.playHappyBark();
        // 2. 空翻：t 0 -> 1，中心沿拋物線上升再落下，同時旋轉 360°
        this.skillMoveTween = this.tweens.addCounter({
          from: 0,
          to: 1,
          duration: 720,
          ease: 'Linear',
          onUpdate: (tw) => {
            const t = tw.getValue() ?? 0;
            const theta = spin * t;
            const rad = Phaser.Math.DegToRad(theta);
            const cy = baseY - halfH - jump * 4 * t * (1 - t);
            this.petSprite.setAngle(theta);
            this.petSprite.setPosition(baseX - halfH * Math.sin(rad), cy + halfH * Math.cos(rad));
          },
          onStop: () => {
            this.petSprite.setPosition(baseX, baseY);
            this.petSprite.setAngle(0);
          },
          onComplete: () => {
            this.skillMoveTween = undefined;
            this.petSprite.setPosition(baseX, baseY);
            this.petSprite.setAngle(0);
            // 3. 落地壓扁回彈 + 滿天愛心
            this.tweens.add({
              targets: this.petSprite,
              scaleY: scale * 0.86,
              scaleX: scale * 1.06,
              duration: 120,
              yoyo: true,
              ease: 'Quad.easeOut',
              onComplete: () => {
                this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 115, 5);
                this.time.delayedCall(450, () => finish());
              }
            });
          }
        });
      }
    });
  }

  /** 深夜暖心彩蛋（00:30 ~ 05:00）：即使正在睡覺也短暫睜眼關心主人 */
  private checkLateNightEasterEgg(): void {
    if (this.nightWhisperShownThisSession || !this.petManager.isLateNightTime()) return;
    this.nightWhisperShownThisSession = true;

    this.time.delayedCall(1200, () => {
      if (!this.scene.isActive()) return;
      this.interruptActivities();
      this.isNightWhisperActive = true;
      this.stopAllPetTweens();
      this.petSprite.anims.stop();
      this.petSprite.setFrame(0); // 短暫睜眼看向玩家
      this.game.events.emit('night-whisper', true);
      this.soundManager?.playWhine();

      this.nightWhisperTimer = this.time.delayedCall(8000, () => {
        this.isNightWhisperActive = false;
        this.game.events.emit('night-whisper', false);
        // 撒嬌期間開始的演出（例如按了睡覺正走去小窩）自己會收尾，別重設動畫打斷牠
        if (!this.isBusyWithTask()) {
          this.applyMoodAnimation(this.currentMood, false);
        }
      });
    });
  }

  /** 手機搖一搖（或雙擊背景）：狗狗快速左右晃動甩毛，每日最多 3 次甩出 3~8 金幣 */
  private handleShakePet(): void {
    if (this.isPlayingAction || this.isBathingMode || this.isPoopSequence) return;
    this.interruptActivities();
    const res = this.petManager.triggerShakeFuzz();
    this.onToast?.(res.message);
    if (!res.success) {
      this.soundManager?.playAlert();
      return;
    }

    this.isPlayingAction = true;
    this.stopAllPetTweens();
    this.petSprite.anims.stop();
    this.petSprite.setFrame(1);
    this.soundManager?.playClean();
    if (res.bonusCoins && res.bonusCoins > 0) {
      this.soundManager?.playHappyBark();
    } else {
      this.soundManager?.playBark();
    }

    const originX = this.petSprite.x;
    // 快速左右晃動模擬甩毛
    this.tweens.add({
      targets: this.petSprite,
      x: originX + 7,
      angle: { from: -9, to: 9 },
      duration: 60,
      yoyo: true,
      repeat: 7,
      onComplete: () => {
        this.petSprite.x = originX;
        this.petSprite.setAngle(0);
        this.isPlayingAction = false;
        this.applyMoodAnimation(this.currentMood, false);
      }
    });

    // 噴出毛髮星星與金幣飄字
    this.spawnHeartBurst(originX, this.petSprite.y - 84, 3);
    if (res.bonusCoins && res.bonusCoins > 0) {
      this.onFloatingText?.(
        `+${res.bonusCoins} 🪙`,
        'coin',
        originX / GAME_WIDTH,
        (this.petSprite.y - 112) / GAME_HEIGHT
      );
    }
  }

  /** 1. 🍖 餵食：狗碗 (Frame 0) 出現 3 秒，吃完後排程消化上廁所 */
  private playFeedEffect(): void {
    this.isPlayingAction = true;
    this.stopAllPetTweens();
    this.petSprite.anims.stop();
    this.petSprite.setFlipX(false);
    this.petSprite.setPosition(this.basePetX, this.basePetY);
    this.petShadow.setPosition(this.basePetX, this.basePetY - 5);

    const bowl = this.add
      .sprite(this.basePetX + 80, this.basePetY - 12, 'items', 0)
      .setScale(0)
      .setDepth(25);

    this.tweens.add({
      targets: bowl,
      scale: 0.17,
      duration: 240,
      ease: 'Back.easeOut'
    });

    this.petSprite.setFrame(2);

    this.time.delayedCall(900, () => {
      if (!this.scene.isActive()) return;
      this.petSprite.setFrame(3);
      this.soundManager?.playChew();
      this.spawnHeartBurst(this.basePetX, this.basePetY - 110, 3);

      this.tweens.add({
        targets: this.petSprite,
        y: this.basePetY - 8,
        duration: 220,
        yoyo: true,
        repeat: 3,
        ease: 'Sine.easeInOut'
      });
    });

    this.time.delayedCall(3000, () => {
      this.tweens.add({
        targets: bowl,
        scale: 0,
        alpha: 0,
        duration: 220,
        onComplete: () => bowl.destroy()
      });
      this.isPlayingAction = false;
      this.applyMoodAnimation(this.currentMood, false);
      this.scheduleNextWander(2500);
      // 餵食後過一段時間自然觸發上廁所預告
      this.schedulePostFeedPoop();
    });
  }

  /** 3. 🎾 玩耍：丟出網球（傳說黃金球附帶金色星星尾跡） */
  private playBallEffect(): void {
    this.isPlayingAction = true;
    this.stopAllPetTweens();
    this.petSprite.anims.stop();
    this.petSprite.setPosition(this.basePetX, this.basePetY);
    this.petShadow.setPosition(this.basePetX, this.basePetY - 5);
    this.petSprite.setFrame(3);
    this.soundManager?.playBark();

    const hasGoldenBall = this.petManager.hasGoldenBall();
    const ball = this.add
      .sprite(36, 170, 'items', 2)
      .setScale(hasGoldenBall ? 0.16 : 0.14)
      .setDepth(30);

    let trailTimer: Phaser.Time.TimerEvent | undefined;
    if (hasGoldenBall) {
      ball.setTint(0xffd700);
      trailTimer = this.time.addEvent({
        delay: 75,
        loop: true,
        callback: () => {
          if (!ball.active) return;
          const star = this.add
            .sprite(
              ball.x + (Math.random() - 0.5) * 14,
              ball.y + (Math.random() - 0.5) * 14,
              'items',
              5
            )
            .setScale(0.065)
            .setTint(0xffdf4d)
            .setDepth(29);
          this.tweens.add({
            targets: star,
            alpha: 0,
            scale: 0.02,
            y: star.y - 16,
            duration: 380,
            onComplete: () => star.destroy()
          });
        }
      });
    }

    this.tweens.add({
      targets: ball,
      x: 316,
      angle: 720,
      duration: 1200,
      yoyo: true,
      ease: 'Sine.easeInOut'
    });

    this.tweens.add({
      targets: ball,
      y: 354,
      duration: 380,
      yoyo: true,
      repeat: 5,
      ease: 'Bounce.easeOut'
    });

    this.tweens.chain({
      targets: this.petSprite,
      tweens: [
        {
          x: this.basePetX + 74,
          duration: 600,
          ease: 'Sine.easeInOut',
          onStart: () => this.petSprite.setFlipX(false),
          onUpdate: () => {
            this.petShadow.x = this.petSprite.x;
          },
          onComplete: () => this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 106, 2)
        },
        {
          x: this.basePetX - 74,
          duration: 850,
          ease: 'Sine.easeInOut',
          onStart: () => this.petSprite.setFlipX(true),
          onUpdate: () => {
            this.petShadow.x = this.petSprite.x;
          },
          onComplete: () => this.spawnHeartBurst(this.petSprite.x, this.petSprite.y - 106, 2)
        },
        {
          x: this.basePetX,
          duration: 550,
          ease: 'Sine.easeInOut',
          onStart: () => this.petSprite.setFlipX(false),
          onUpdate: () => {
            this.petShadow.x = this.petSprite.x;
          }
        }
      ],
      onComplete: () => {
        trailTimer?.remove();
        ball.destroy();
        this.spawnHeartBurst(this.basePetX, this.basePetY - 112, hasGoldenBall ? 6 : 3);
        this.isPlayingAction = false;
        this.applyMoodAnimation(this.currentMood, false);
        this.scheduleNextWander(2500);
      }
    });
  }

  /** 4. 💉 治療：針筒靠近，寵物發抖後恢復 + 治癒音效 */
  private playHealEffect(): void {
    this.isPlayingAction = true;
    this.stopAllPetTweens();
    this.petSprite.anims.stop();
    this.petSprite.setFlipX(false);
    this.petSprite.setPosition(this.basePetX, this.basePetY);
    this.petShadow.setPosition(this.basePetX, this.basePetY - 5);
    this.petSprite.setFrame(7);

    const syringe = this.add
      .sprite(GAME_WIDTH - 40, this.basePetY - 82, 'items', 4)
      .setScale(0.2)
      .setDepth(35);

    this.tweens.add({
      targets: syringe,
      x: this.basePetX + 58,
      y: this.basePetY - 44,
      duration: 650,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.soundManager?.playHeal();
        this.tweens.add({
          targets: this.petSprite,
          x: this.basePetX + 5,
          duration: 55,
          yoyo: true,
          repeat: 8,
          onComplete: () => {
            this.petSprite.x = this.basePetX;
            this.petSprite.setFrame(1);
            this.spawnHeartBurst(this.basePetX, this.basePetY - 110, 4);

            this.tweens.add({
              targets: syringe,
              x: GAME_WIDTH + 30,
              alpha: 0,
              duration: 350,
              onComplete: () => {
                syringe.destroy();
                this.isPlayingAction = false;
                this.applyMoodAnimation(this.currentMood, false);
                this.scheduleNextWander(2500);
              }
            });
          }
        });
      }
    });
  }

  /** 5. 🎂 豪華寵物蛋糕：滿屏愛心星星粒子慶祝特效 */
  private playCakeCelebrationEffect(): void {
    this.isPlayingAction = true;
    this.stopAllPetTweens();
    this.petSprite.anims.stop();
    this.petSprite.setPosition(this.basePetX, this.basePetY);
    this.petShadow.setPosition(this.basePetX, this.basePetY - 5);
    this.petSprite.setFrame(3);
    this.soundManager?.playChew();

    this.tweens.add({
      targets: this.petSprite,
      y: this.basePetY - 12,
      duration: 210,
      yoyo: true,
      repeat: 4,
      ease: 'Sine.easeInOut'
    });

    for (let wave = 0; wave < 3; wave++) {
      this.time.delayedCall(wave * 420, () => {
        if (!this.scene.isActive()) return;
        if (wave === 1) this.soundManager?.playHappyBark();
        else if (wave > 1) this.soundManager?.playHappy();
        for (let i = 0; i < 8; i++) {
          const sx = 24 + Math.random() * (GAME_WIDTH - 48);
          const sy = 90 + Math.random() * 260;
          const fx = this.add
            .sprite(sx, sy, 'items', 5)
            .setScale(0.08 + Math.random() * 0.07)
            .setDepth(42);
          this.tweens.add({
            targets: fx,
            y: sy - 70 - Math.random() * 40,
            alpha: 0,
            scale: fx.scale * 1.35,
            duration: 900 + Math.random() * 450,
            ease: 'Cubic.easeOut',
            onComplete: () => fx.destroy()
          });
        }
      });
    }

    this.time.delayedCall(2400, () => {
      this.isPlayingAction = false;
      this.applyMoodAnimation(this.currentMood, false);
      this.scheduleNextWander(2500);
      this.schedulePostFeedPoop();
    });
  }

  // ==================== 粒子特效輔助 ====================

  private spawnHeartBurst(originX: number, originY: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const offsetX = (Math.random() - 0.5) * 76;
      const offsetY = (Math.random() - 0.5) * 20;
      const fx = this.add
        .sprite(originX + offsetX, originY + offsetY, 'items', 5)
        .setScale(0.08 + Math.random() * 0.05)
        .setDepth(50);

      this.tweens.add({
        targets: fx,
        y: fx.y - 46 - Math.random() * 24,
        alpha: 0,
        scale: fx.scale * 1.25,
        duration: 750 + Math.random() * 350,
        ease: 'Cubic.easeOut',
        onComplete: () => fx.destroy()
      });
    }
  }

  private spawnBubbleSparkles(originX: number, originY: number): void {
    for (let i = 0; i < 5; i++) {
      const bx = originX + (Math.random() - 0.5) * 74;
      const by = originY + (Math.random() - 0.5) * 36;
      const radius = 4 + Math.random() * 5;
      const bubble = this.add
        .circle(bx, by, radius, 0xd8f3ff, 0.88)
        .setStrokeStyle(2, 0xffffff)
        .setDepth(49);

      this.tweens.add({
        targets: bubble,
        y: by - 38 - Math.random() * 22,
        alpha: 0,
        scale: 1.3,
        duration: 580 + Math.random() * 240,
        ease: 'Sine.easeOut',
        onComplete: () => bubble.destroy()
      });
    }
  }
}
