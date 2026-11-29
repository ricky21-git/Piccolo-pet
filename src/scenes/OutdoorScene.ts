import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import {
  pickRandomEncounter,
  resolveOutdoorTimePeriod,
  type EncounterConfig,
  type EncounterSoundKey
} from '../data/encounters';
import { bindResponsiveCamera, GAME_HEIGHT, GAME_WIDTH } from '../game/config';
import type { TimePeriod } from '../game/systems/DayNightSystem';
import type { SoundManager } from '../managers/SoundManager';
import type { OutdoorSummary } from '../types/pet';

export type OutdoorEventKind = 'treasure' | 'butterfly' | 'sniff' | 'poop';

export interface OutdoorEventPayload {
  kind: OutdoorEventKind;
  title: string;
  desc: string;
  actionLabel: string;
}

type FloatingTextFn = (
  text: string,
  tone?: 'good' | 'coin' | 'warn',
  rx?: number,
  ry?: number
) => void;

/** 單次 20 秒散步觸發 1 次特殊遭遇角色的機率（70%） */
const SPECIAL_ENCOUNTER_CHANCE = 0.7;

/** 特殊遭遇可登場的剩餘秒數候選（6s ~ 14s，避開 10s 的既有事件） */
const SPECIAL_ENCOUNTER_MARKS = [14, 13, 12, 11, 9, 8, 7, 6];

/** 遭遇角色點擊感應區向外擴大的安全邊界（螢幕像素，提升手機單手點擊友善度） */
const HIT_AREA_EXPAND_PX = 14;

/** 杜賓犬長按安撫所需時間（ms） */
const HOLD_INTERACT_DURATION_MS = 850;

/** 互動完成（成功／逾時）後保留結果氣泡與角色的可視時間（ms），讓玩家看清楚效果 */
const ENCOUNTER_RESULT_DISPLAY_MS = 2200;

/**
 * 戶外公園散步場景（20 秒散步旅程 + 既有 3 次隨機互動事件 + 限時特殊角色遭遇）
 * - 同步現實時間的白天／黃昏／夜晚天空色調
 * - 草地、小花、遠山持續向左捲動，狗狗開心奔跑
 * - 6s~14s 之間有 70% 機率登場 1 位 16-bit 特殊遭遇角色（含氣泡、限時互動與未遇過優先圖鑑加權）
 * - 既有事件對話與結算卡透過事件交由原生高解析度 DOM 呈現
 */
export class OutdoorScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;
  private onFloatingText?: FloatingTextFn;

  private petSprite!: Phaser.GameObjects.Sprite;
  private runHopTween?: Phaser.Tweens.Tween;

  // 捲動背景物件
  private scrollProps: Phaser.GameObjects.GameObject[] = [];
  private clouds: Phaser.GameObjects.Graphics[] = [];

  // 進行中事件物件、動畫與特效追蹤（便於結束、返家、切背景時完整清理）
  private activeProp?: Phaser.GameObjects.GameObject;
  private activeEncounterObjects: Phaser.GameObjects.GameObject[] = [];
  private activeEncounterTweens: Phaser.Tweens.Tween[] = [];
  private activeFxObjects: Phaser.GameObjects.GameObject[] = [];

  // 散步旅程狀態
  private timeLeft = 20;
  private currentPeriod: TimePeriod = 'day';
  private isPausedForEvent = false;
  private isBackgroundPaused = false;
  private isFinished = false;
  private activeEventKind: OutdoorEventKind | null = null;
  private triggeredEventMarks: Set<number> = new Set();

  // 特殊遭遇角色排程與即時互動狀態
  private plannedEncounterMark: number | null = null;
  private specialEncounterTriggered = false;
  private activeEncounter: EncounterConfig | null = null;
  private encounterResolved = false;
  private encounterStayDurationMs = 5500;
  private encounterStayElapsedMs = 0;
  private isHoldingEncounter = false;
  private holdElapsedMs = 0;
  private floatingTimers: Phaser.Time.TimerEvent[] = [];

  // 本次散步累計戰利品與數值
  private summary: OutdoorSummary = {
    coins: 0,
    dentalBones: 0,
    happinessDelta: 5, // 出門散步基礎保底心情 +5
    healthDelta: 0,
    hygieneDelta: 0,
    hungerDelta: 0,
    skillDelta: 0,
    eventsCount: 0
  };

  private countdownEvent?: Phaser.Time.TimerEvent;
  private resumeRunTimer?: Phaser.Time.TimerEvent;
  private encounterExitTimer?: Phaser.Time.TimerEvent;
  private visibilityListenerBound = false;

  private readonly dogX = 112;
  private readonly dogY = 368;
  private readonly dogScale = 0.36;

  constructor() {
    super({ key: 'OutdoorScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;
    this.onFloatingText = this.registry.get('onFloatingText') as FloatingTextFn | undefined;

    this.timeLeft = 20;
    this.currentPeriod = resolveOutdoorTimePeriod();
    this.isPausedForEvent = false;
    this.isBackgroundPaused = false;
    this.isFinished = false;
    this.activeEventKind = null;
    this.triggeredEventMarks.clear();

    // 決定本次 20 秒散步是否觸發 1 次特殊角色遭遇（70% 機率，安排於 6s~14s 之間）
    this.specialEncounterTriggered = false;
    this.plannedEncounterMark =
      Math.random() < SPECIAL_ENCOUNTER_CHANCE
        ? SPECIAL_ENCOUNTER_MARKS[Math.floor(Math.random() * SPECIAL_ENCOUNTER_MARKS.length)]
        : null;
    this.resetEncounterInteractionState();

    this.scrollProps = [];
    this.clouds = [];
    this.activeEncounterObjects = [];
    this.activeEncounterTweens = [];
    this.activeFxObjects = [];
    this.summary = {
      coins: 0,
      dentalBones: 0,
      happinessDelta: 5,
      healthDelta: 0,
      hygieneDelta: 0,
      hungerDelta: 0,
      skillDelta: 0,
      eventsCount: 0
    };

    // 通知外部 UI 切換為散步模式
    this.game.events.emit('outdoor-state', true);
    this.game.events.emit('outdoor-hud-update', { timeLeft: this.timeLeft });

    // 1. 繪製同步現實時間的公園天空、遠山、草地與可捲動花草樹木
    this.buildOutdoorScenery(this.currentPeriod);

    // 2. 建立奔跑中的羅威納犬與腳底陰影
    this.add
      .ellipse(this.dogX, this.dogY - 5, 92, 16, 0x000000, 0.25)
      .setDepth(15);

    this.petSprite = this.add
      .sprite(this.dogX, this.dogY, 'pet', 3)
      .setOrigin(0.5, 1)
      .setScale(this.dogScale)
      .setDepth(20);
    attachOutfitLayer(this, this.petSprite);

    this.startRunningAnim();
    // 出門散步興奮短吠
    this.soundManager?.playBark();

    // 3. 點擊畫面處理：既有事件互動、結果提早繼續，以及全域釋放長按
    this.input.on('pointerdown', () => {
      if (this.isBackgroundPaused) return;
      if (this.isPausedForEvent && this.activeEventKind) {
        this.resolveCurrentClassicEvent();
        return;
      }
      // 互動結果展示期間，若玩家看完了再點一下即可提前恢復奔跑
      if (this.activeEncounter && this.encounterResolved) {
        this.finishSpecialEncounterDisplay();
      }
    });
    this.input.on('pointerup', () => {
      this.isHoldingEncounter = false;
    });
    this.input.on('pointerupoutside', () => {
      this.isHoldingEncounter = false;
    });

    // 4. 監聽外部 DOM 按鈕、高解析度遭遇氣泡互動與頁面可見性切換
    this.game.events.on('outdoor-event-action', this.resolveCurrentClassicEvent, this);
    this.game.events.on('outdoor-return-home', this.returnHome, this);
    this.game.events.on('outdoor-encounter-pointerdown', this.handleEncounterPointerDown, this);
    this.game.events.on('outdoor-encounter-pointerup', this.handleEncounterPointerUp, this);

    if (typeof document !== 'undefined' && !this.visibilityListenerBound) {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerBound = true;
    }

    // 5. 啟動 20 秒散步倒數：
    //    - 保留原本第 16s、10s、5s 的 3 次既有公園互動事件
    //    - 並在 6s~14s 的預排秒數觸發 1 次 16-bit 特殊角色限時遭遇
    this.countdownEvent = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.isPausedForEvent || this.isBackgroundPaused || this.isFinished) return;
        this.timeLeft = Math.max(0, this.timeLeft - 1);
        this.game.events.emit('outdoor-hud-update', { timeLeft: this.timeLeft });

        // 檢查是否到達特殊遭遇排程秒數
        if (
          !this.specialEncounterTriggered &&
          this.plannedEncounterMark !== null &&
          this.timeLeft === this.plannedEncounterMark
        ) {
          this.specialEncounterTriggered = true;
          this.triggerSpecialEncounter();
          return;
        }

        // 既有 3 次散步事件
        if (
          (this.timeLeft === 16 || this.timeLeft === 10 || this.timeLeft === 5) &&
          !this.triggeredEventMarks.has(this.timeLeft)
        ) {
          this.triggeredEventMarks.add(this.timeLeft);
          this.triggerClassicEvent();
          return;
        }

        if (this.timeLeft <= 0) {
          this.finishWalk();
        }
      }
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneCleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.handleSceneCleanup, this);
  }

  update(_time: number, delta: number): void {
    if (this.isBackgroundPaused || this.isFinished) return;

    // 處理進行中的特殊角色限時互動與杜賓犬長按進度
    if (this.activeEncounter && !this.encounterResolved) {
      this.updateActiveEncounterProgress(delta);
      return;
    }

    if (this.isPausedForEvent) return;

    const dt = delta / 1000;
    // 地面小花與灌木向左捲動營造前進感
    for (const obj of this.scrollProps) {
      const sprite = obj as Phaser.GameObjects.Container;
      sprite.x -= 95 * dt;
      if (sprite.x < -36) {
        sprite.x = GAME_WIDTH + 36 + Math.random() * 40;
      }
    }

    // 雲朵緩慢飄移
    for (const cloud of this.clouds) {
      cloud.x -= 18 * dt;
      if (cloud.x < -80) {
        cloud.x = GAME_WIDTH + 40;
      }
    }
  }

  // ==================== 生命週期與背景切換清理 ====================

  private resetEncounterInteractionState(): void {
    this.activeEncounter = null;
    this.encounterResolved = false;
    this.encounterStayElapsedMs = 0;
    this.isHoldingEncounter = false;
    this.holdElapsedMs = 0;
  }

  /** 切到背景時立即清理遭遇事件精靈、氣泡與計時器，避免回前景後殘留或錯亂 */
  private handleVisibilityChange = (): void => {
    if (!this.scene.isActive()) return;

    if (document.visibilityState === 'hidden') {
      this.isBackgroundPaused = true;
      this.clearAllDelayTimers();
      this.clearActiveEventVisuals();
      this.activeEventKind = null;
      this.resetEncounterInteractionState();
      this.isPausedForEvent = false;
      this.runHopTween?.pause();
      this.game.events.emit('outdoor-event-cancel');
      this.game.events.emit('outdoor-encounter-hide');
    } else if (document.visibilityState === 'visible') {
      if (!this.isBackgroundPaused) return;
      this.isBackgroundPaused = false;
      if (!this.isFinished && !this.isPausedForEvent) {
        this.startRunningAnim();
      }
    }
  };

  /** 清理單次事件的場景物件、氣泡與動畫 */
  private clearActiveEventVisuals(): void {
    for (const tween of this.activeEncounterTweens) {
      tween.stop();
      tween.remove();
    }
    this.activeEncounterTweens = [];

    for (const obj of this.activeEncounterObjects) {
      obj.destroy();
    }
    this.activeEncounterObjects = [];

    for (const fx of this.activeFxObjects) {
      fx.destroy();
    }
    this.activeFxObjects = [];

    this.activeProp?.destroy();
    this.activeProp = undefined;
  }

  private clearAllDelayTimers(): void {
    this.resumeRunTimer?.remove(false);
    this.resumeRunTimer = undefined;
    this.encounterExitTimer?.remove(false);
    this.encounterExitTimer = undefined;
    for (const t of this.floatingTimers) {
      t.remove(false);
    }
    this.floatingTimers = [];
  }

  /** 場景結束、返回室內或銷毀時完整回收所有事件、精靈、氣泡與計時器 */
  private handleSceneCleanup(): void {
    this.countdownEvent?.remove(false);
    this.countdownEvent = undefined;
    this.clearAllDelayTimers();
    this.clearActiveEventVisuals();

    this.runHopTween?.stop();
    this.runHopTween = undefined;

    this.activeEventKind = null;
    this.resetEncounterInteractionState();
    this.isPausedForEvent = false;
    this.isBackgroundPaused = false;

    this.game.events.emit('outdoor-encounter-hide');
    this.game.events.off('outdoor-event-action', this.resolveCurrentClassicEvent, this);
    this.game.events.off('outdoor-return-home', this.returnHome, this);
    this.game.events.off('outdoor-encounter-pointerdown', this.handleEncounterPointerDown, this);
    this.game.events.off('outdoor-encounter-pointerup', this.handleEncounterPointerUp, this);

    if (typeof document !== 'undefined' && this.visibilityListenerBound) {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerBound = false;
    }
  }

  // ==================== 同步現實時間的公園背景 ====================

  private buildOutdoorScenery(period: TimePeriod): void {
    const isDay = period === 'day';
    const isDusk = period === 'dusk';

    const g = this.add.graphics().setDepth(0);
    const padX = 240;
    const padY = 240;
    const fullW = GAME_WIDTH + padX * 2;

    if (isDay) {
      // 白天：清澈藍天
      g.fillStyle(0x5eb8ff, 1);
      g.fillRect(-padX, -padY, fullW, 140 + padY);
      g.fillStyle(0x8cd0ff, 1);
      g.fillRect(-padX, 140, fullW, 120);
      g.fillStyle(0xc4ebff, 1);
      g.fillRect(-padX, 260, fullW, 70);
      // 遠山與草地
      g.fillStyle(0x63c778, 1);
      g.fillRoundedRect(-180, 270, 360, 80, 36);
      g.fillRoundedRect(130, 258, 420, 90, 40);
      g.fillStyle(0x47b362, 1);
      g.fillRect(-padX, 318, fullW, GAME_HEIGHT - 318 + padY);
      g.fillStyle(0x3a9952, 1);
      g.fillRect(-padX, 318, fullW, 6);
    } else if (isDusk) {
      // 黃昏：浪漫橘紅晚霞
      g.fillStyle(0x5c427a, 1);
      g.fillRect(-padX, -padY, fullW, 95 + padY);
      g.fillStyle(0xc25468, 1);
      g.fillRect(-padX, 95, fullW, 85);
      g.fillStyle(0xf27d52, 1);
      g.fillRect(-padX, 180, fullW, 80);
      g.fillStyle(0xffc36b, 1);
      g.fillRect(-padX, 260, fullW, 70);
      // 夕陽落日
      g.fillStyle(0xfff1a8, 1);
      g.fillCircle(284, 216, 26);
      // 夕陽山丘與草地
      g.fillStyle(0x526b4f, 1);
      g.fillRoundedRect(-180, 270, 360, 80, 36);
      g.fillRoundedRect(130, 258, 420, 90, 40);
      g.fillStyle(0x4a7545, 1);
      g.fillRect(-padX, 318, fullW, GAME_HEIGHT - 318 + padY);
      g.fillStyle(0x3b5e37, 1);
      g.fillRect(-padX, 318, fullW, 6);
    } else {
      // 夜晚：深藍星空與彎月
      g.fillStyle(0x0f1530, 1);
      g.fillRect(-padX, -padY, fullW, 170 + padY);
      g.fillStyle(0x1b234a, 1);
      g.fillRect(-padX, 170, fullW, 150);
      // 黃色彎月
      g.fillStyle(0xffe670, 1);
      g.fillCircle(286, 86, 18);
      g.fillStyle(0x0f1530, 1);
      g.fillCircle(295, 80, 15);
      // 像素星星
      g.fillStyle(0xfff7cc, 1);
      for (const [sx, sy] of [
        [44, 62],
        [98, 92],
        [164, 54],
        [218, 108],
        [324, 132],
        [68, 138]
      ]) {
        g.fillRect(sx, sy, 4, 4);
      }
      // 夜晚山丘與深綠草地
      g.fillStyle(0x1f3834, 1);
      g.fillRoundedRect(-180, 270, 360, 80, 36);
      g.fillRoundedRect(130, 258, 420, 90, 40);
      g.fillStyle(0x214738, 1);
      g.fillRect(-padX, 318, fullW, GAME_HEIGHT - 318 + padY);
      g.fillStyle(0x173328, 1);
      g.fillRect(-padX, 318, fullW, 6);
    }

    // 雲朵（白天與黃昏顯示）
    if (isDay || isDusk) {
      const cloudColor = isDay ? 0xffffff : 0xffb38a;
      for (const [cx, cy] of [
        [52, 82],
        [210, 114]
      ]) {
        const c = this.add.graphics().setDepth(2);
        c.fillStyle(cloudColor, 0.9);
        c.fillRect(0, 8, 54, 12);
        c.fillRect(10, 0, 28, 10);
        c.setPosition(cx, cy);
        this.clouds.push(c);
      }
    }

    // 可捲動的像素小花與小灌木
    const flowerColors = [0xffe66d, 0xff8fab, 0xffffff, 0x90e0ef];
    for (let i = 0; i < 6; i++) {
      const x = i * 72 + 24;
      const y = i % 2 === 0 ? 336 : 398;
      const prop = this.add.container(x, y).setDepth(i % 2 === 0 ? 12 : 25);
      const pg = this.add.graphics();
      // 葉子
      pg.fillStyle(0x2d7a47, 1);
      pg.fillRect(-6, 0, 12, 6);
      // 花瓣
      pg.fillStyle(flowerColors[i % flowerColors.length], 1);
      pg.fillRect(-4, -6, 8, 6);
      pg.fillStyle(0xffb703, 1);
      pg.fillRect(-1, -4, 2, 2);
      prop.add(pg);
      this.scrollProps.push(prop);
    }
  }

  private startRunningAnim(): void {
    this.runHopTween?.stop();
    this.petSprite.setFrame(3);
    this.petSprite.setPosition(this.dogX, this.dogY);
    this.petSprite.setScale(this.dogScale);
    this.runHopTween = this.tweens.add({
      targets: this.petSprite,
      y: this.dogY - 7,
      scaleY: this.dogScale * 1.05,
      duration: 190,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  private pauseRunningAnim(frame: number): void {
    this.runHopTween?.stop();
    this.petSprite.setPosition(this.dogX, this.dogY);
    this.petSprite.setScale(this.dogScale);
    this.petSprite.setFrame(frame);
  }

  // ==================== 新版 16-bit 特殊遭遇角色系統 ====================

  /** 依目前時段與圖鑑未遇過加權抽出 1 位特殊遭遇角色，進場並啟動限時氣泡互動 */
  private triggerSpecialEncounter(): void {
    const seenSet = new Set(this.petManager.getSeenEncounters());
    const encounter = pickRandomEncounter(this.currentPeriod, seenSet);
    if (!encounter || !this.textures.exists(encounter.spriteKey)) {
      return;
    }

    this.clearAllDelayTimers();
    this.clearActiveEventVisuals();
    this.resetEncounterInteractionState();

    this.isPausedForEvent = true;
    this.activeEventKind = null;
    this.activeEncounter = encounter;
    this.encounterResolved = false;
    // 放寬停留時間讓玩家從容看清楚台詞再互動：一般 5.2~5.8s、杜賓犬長按 6.5s
    this.encounterStayDurationMs =
      encounter.interactionType === 'hold' ? 6500 : 5200 + Math.floor(Math.random() * 600);
    this.encounterStayElapsedMs = 0;
    this.summary.eventsCount += 1;

    // 依類別設定 Piccolo 站姿（干擾物／警戒角色專注盯著，其餘開心吐舌）
    this.pauseRunningAnim(
      encounter.category === 'obstacle' || encounter.interactionType === 'hold' ? 0 : 1
    );

    const targetX = encounter.placement === 'hanging' ? 256 : 262;
    const targetY =
      encounter.placement === 'air'
        ? 258
        : encounter.placement === 'hanging'
          ? 214
          : this.dogY;
    const originY = encounter.placement === 'ground' ? 1 : 0.5;

    // 建立遭遇角色精靈（統一朝左面對 Piccolo）
    const sprite = this.add
      .image(GAME_WIDTH + 76, targetY, encounter.spriteKey)
      .setOrigin(0.5, originY)
      .setDepth(encounter.placement === 'ground' ? 22 : 26);

    const scale = encounter.displayHeight / Math.max(1, sprite.height);
    sprite.setScale(scale);

    // 點擊感應區比角色圖片邊界向外擴大 14px，單手拇指點擊更順手
    const padLocal = HIT_AREA_EXPAND_PX / Math.max(0.05, scale);
    const hitRect = new Phaser.Geom.Rectangle(
      -padLocal,
      -padLocal,
      sprite.width + padLocal * 2,
      sprite.height + padLocal * 2
    );
    sprite.setInteractive(hitRect, Phaser.Geom.Rectangle.Contains);
    sprite.input!.cursor = 'pointer';
    this.activeEncounterObjects.push(sprite);

    // 地面角色加上腳底柔和陰影
    let shadow: Phaser.GameObjects.Ellipse | undefined;
    if (encounter.placement === 'ground') {
      const shadowW = Math.max(46, Math.min(104, sprite.displayWidth * 0.72));
      shadow = this.add
        .ellipse(GAME_WIDTH + 76, targetY - 4, shadowW, 13, 0x000000, 0.24)
        .setDepth(16);
      this.activeEncounterObjects.push(shadow);
    }

    // 透過高解析度原生 DOM 顯示清晰不模糊的遭遇互動氣泡
    const isObstacle = encounter.category === 'obstacle';
    const isRare = encounter.category === 'rare';
    const isHold = encounter.interactionType === 'hold';
    const displayName = isRare
      ? `★ ${encounter.name}`
      : isObstacle
        ? `⚠️ ${encounter.name}`
        : encounter.name;
    const hintLabel = isHold
      ? '👇 長按或連點安撫'
      : isObstacle
        ? '⚡ 快點擊化解！'
        : '👆 點擊互動';

    this.game.events.emit('outdoor-encounter-show', {
      name: displayName,
      text: encounter.introBubble,
      hint: hintLabel,
      theme: isRare ? 'rare' : isObstacle ? 'obstacle' : 'normal',
      isHold,
      initialPct: isHold ? 0 : 100
    });

    // 綁定角色本身的點擊／長按互動
    sprite.on('pointerdown', this.handleEncounterPointerDown, this);

    // 登場滑入動畫
    const enterTween = this.tweens.add({
      targets: shadow ? [sprite, shadow] : [sprite],
      x: targetX,
      duration: 300,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!sprite.active) return;
        if (encounter.placement === 'air') {
          const floatTw = this.tweens.add({
            targets: sprite,
            y: targetY - 12,
            duration: 580,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
          });
          this.activeEncounterTweens.push(floatTw);
        } else if (encounter.placement === 'hanging') {
          const swayTw = this.tweens.add({
            targets: sprite,
            angle: { from: -4, to: 4 },
            duration: 680,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
          });
          this.activeEncounterTweens.push(swayTw);
        } else {
          const idleTw = this.tweens.add({
            targets: sprite,
            scaleY: scale * 1.04,
            duration: 390,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
          });
          this.activeEncounterTweens.push(idleTw);
        }
      }
    });
    this.activeEncounterTweens.push(enterTween);

    // 播放登場音效
    this.playEncounterSound(encounter.introSound);
  }

  /** 處理角色精靈或高解析度 DOM 氣泡的點擊／長按開始 */
  private handleEncounterPointerDown(): void {
    if (!this.activeEncounter || this.isBackgroundPaused) return;
    // 若已進入結果展示狀態，再次點擊可提前恢復奔跑
    if (this.encounterResolved) {
      this.finishSpecialEncounterDisplay();
      return;
    }

    if (this.activeEncounter.interactionType === 'hold') {
      this.isHoldingEncounter = true;
      // 連點也能累積進度（每點一下 +34%，約連點 3 下或按住 0.85 秒即可安撫成功）
      this.holdElapsedMs = Math.min(
        HOLD_INTERACT_DURATION_MS,
        this.holdElapsedMs + HOLD_INTERACT_DURATION_MS * 0.34
      );
      this.game.events.emit(
        'outdoor-encounter-progress',
        (this.holdElapsedMs / HOLD_INTERACT_DURATION_MS) * 100
      );
      this.soundManager?.playClick();
      if (this.holdElapsedMs >= HOLD_INTERACT_DURATION_MS) {
        this.resolveSpecialEncounter(true);
      }
    } else {
      this.resolveSpecialEncounter(true);
    }
  }

  private handleEncounterPointerUp(): void {
    this.isHoldingEncounter = false;
  }

  /** 每幀更新限時停留倒數與杜賓犬長按安撫進度 */
  private updateActiveEncounterProgress(delta: number): void {
    const encounter = this.activeEncounter;
    if (!encounter || this.encounterResolved) return;

    if (encounter.interactionType === 'hold') {
      if (this.isHoldingEncounter) {
        this.holdElapsedMs = Math.min(HOLD_INTERACT_DURATION_MS, this.holdElapsedMs + delta);
        this.game.events.emit(
          'outdoor-encounter-progress',
          (this.holdElapsedMs / HOLD_INTERACT_DURATION_MS) * 100
        );
        if (this.holdElapsedMs >= HOLD_INTERACT_DURATION_MS) {
          this.resolveSpecialEncounter(true);
          return;
        }
        // 按住安撫途中暫停逾時倒數，避免差一點點就逾時
        return;
      }

      this.encounterStayElapsedMs += delta;
      if (this.encounterStayElapsedMs >= this.encounterStayDurationMs) {
        this.resolveSpecialEncounter(false);
      }
      return;
    }

    // 一般點擊／干擾物限時倒數
    this.encounterStayElapsedMs += delta;
    const remainPct = Math.max(
      0,
      (1 - this.encounterStayElapsedMs / Math.max(1, this.encounterStayDurationMs)) * 100
    );
    this.game.events.emit('outdoor-encounter-progress', remainPct);
    if (this.encounterStayElapsedMs >= this.encounterStayDurationMs) {
      this.resolveSpecialEncounter(false);
    }
  }

  /** 結算特殊遭遇互動結果（成功／逾時未處理）並納入散步結算與圖鑑 */
  private resolveSpecialEncounter(success: boolean): void {
    const encounter = this.activeEncounter;
    if (!encounter || this.encounterResolved) return;

    this.encounterResolved = true;
    this.isHoldingEncounter = false;

    const badges: Array<{ text: string; tone: 'good' | 'coin' | 'warn' }> = [];

    if (success) {
      const isNewSeen = this.petManager.recordSeenEncounter(encounter.id);
      const { rewards } = encounter;

      if (isNewSeen) {
        badges.push({ text: '📖 新圖鑑解鎖！', tone: 'coin' });
      }
      if (rewards.happiness) {
        this.summary.happinessDelta += rewards.happiness;
        badges.push({ text: `💖 心情 +${rewards.happiness}`, tone: 'good' });
      }
      if (rewards.coins) {
        const coinBonus = this.petManager.getState().sunglassesMode ? 2 : 0;
        const gainedCoins = rewards.coins + coinBonus;
        this.summary.coins += gainedCoins;
        badges.push({ text: `🪙 金幣 +${gainedCoins}`, tone: 'coin' });
      }
      if (rewards.hunger) {
        this.summary.hungerDelta = (this.summary.hungerDelta ?? 0) + rewards.hunger;
        badges.push({ text: `🍖 飽食 +${rewards.hunger}`, tone: 'good' });
      }
      if (rewards.health) {
        this.summary.healthDelta += rewards.health;
        badges.push({ text: `❤️ 健康 +${rewards.health}`, tone: 'good' });
      }
      if (rewards.hygiene) {
        this.summary.hygieneDelta += rewards.hygiene;
        badges.push({ text: `🫧 清潔 +${rewards.hygiene}`, tone: 'good' });
      }
      if (rewards.skill) {
        this.summary.skillDelta = (this.summary.skillDelta ?? 0) + rewards.skill;
        badges.push({ text: `✨ 才藝 +${rewards.skill}`, tone: 'good' });
      }

      // 播放成功音效與跳躍／愛心回饋
      this.playEncounterSound(encounter.successSound);
      this.game.events.emit('outdoor-encounter-result', {
        text: encounter.successBubble,
        hint: '✨ 點擊繼續',
        badges,
        barPct: 100
      });

      const hopTw = this.tweens.add({
        targets: this.petSprite,
        y: this.dogY - 42,
        duration: 210,
        yoyo: true,
        ease: 'Quad.easeOut'
      });
      this.activeEncounterTweens.push(hopTw);
      this.spawnHeartBurst(this.dogX + 24, this.dogY - 98, encounter.category === 'rare' ? 6 : 4);

      // 錯開 180ms 依序飄出高解析度浮動加分提示，不重疊
      badges.forEach((item, idx) => {
        const timer = this.time.delayedCall(idx * 180, () => {
          if (!this.scene.isActive() || this.isBackgroundPaused) return;
          this.onFloatingText?.(item.text, item.tone, 0.56, 0.52 - idx * 0.05);
        });
        this.floatingTimers.push(timer);
      });
    } else {
      // 逾時未點擊：只有干擾物會扣分，其餘友善退場
      if (encounter.category === 'obstacle' && encounter.penalty) {
        const { penalty } = encounter;
        this.playEncounterSound('growl');

        if (penalty.happiness) {
          this.summary.happinessDelta += penalty.happiness;
          badges.push({ text: `😿 心情 ${penalty.happiness}`, tone: 'warn' });
        }
        if (penalty.hygiene) {
          this.summary.hygieneDelta += penalty.hygiene;
          badges.push({ text: `💦 清潔 ${penalty.hygiene}`, tone: 'warn' });
        }

        this.game.events.emit('outdoor-encounter-result', {
          text: encounter.failBubble,
          hint: '💦 來不及閃開',
          badges,
          barPct: 0
        });

        badges.forEach((item, idx) => {
          const timer = this.time.delayedCall(idx * 180, () => {
            if (!this.scene.isActive() || this.isBackgroundPaused) return;
            this.onFloatingText?.(item.text, 'warn', 0.54, 0.52 - idx * 0.05);
          });
          this.floatingTimers.push(timer);
        });

        const shakeTw = this.tweens.add({
          targets: this.petSprite,
          x: this.dogX - 8,
          duration: 70,
          yoyo: true,
          repeat: 2,
          onComplete: () => {
            if (this.petSprite.active) this.petSprite.setX(this.dogX);
          }
        });
        this.activeEncounterTweens.push(shakeTw);
      } else {
        this.game.events.emit('outdoor-encounter-result', {
          text: encounter.failBubble,
          hint: '👋 擦肩而過',
          badges: [],
          barPct: 0
        });
      }
    }

    // 保留 2.2 秒讓玩家看清楚結果台詞與獎勵徽章（期間點擊也可提早繼續）
    this.encounterExitTimer?.remove(false);
    this.encounterExitTimer = this.time.delayedCall(ENCOUNTER_RESULT_DISPLAY_MS, () => {
      this.finishSpecialEncounterDisplay();
    });
  }

  /** 結束特殊遭遇結果展示並恢復奔跑 */
  private finishSpecialEncounterDisplay(): void {
    this.encounterExitTimer?.remove(false);
    this.encounterExitTimer = undefined;
    if (!this.scene.isActive() || this.isFinished || this.isBackgroundPaused) return;
    this.game.events.emit('outdoor-encounter-hide');
    this.clearActiveEventVisuals();
    this.resetEncounterInteractionState();
    this.isPausedForEvent = false;
    this.startRunningAnim();
  }

  // ==================== 既有 4 種公園散步互動事件 ====================

  private triggerClassicEvent(): void {
    this.clearAllDelayTimers();
    this.clearActiveEventVisuals();

    this.isPausedForEvent = true;
    this.summary.eventsCount += 1;

    const classicKinds: OutdoorEventKind[] = ['treasure', 'butterfly', 'sniff', 'poop'];
    const kind = classicKinds[Math.floor(Math.random() * classicKinds.length)];
    this.activeEventKind = kind;

    let payload: OutdoorEventPayload;

    if (kind === 'treasure') {
      this.pauseRunningAnim(1);
      // 草叢閃光星星
      const sparkle = this.add.sprite(244, 344, 'items', 5).setScale(0.16).setDepth(24);
      const tw = this.tweens.add({
        targets: sparkle,
        scale: 0.22,
        duration: 380,
        yoyo: true,
        repeat: -1
      });
      this.activeEncounterTweens.push(tw);
      this.activeProp = sparkle;
      this.soundManager?.playBark();
      payload = {
        kind,
        title: '✨ 草叢裡有亮晶晶的東西！',
        desc: '狗狗興奮地對著草叢挖呀挖，快看看撿到什麼寶物！',
        actionLabel: '🎁 查看寶物'
      };
    } else if (kind === 'butterfly') {
      this.pauseRunningAnim(1);
      // 繪製一隻會翩翩飛舞的像素小蝴蝶
      const bf = this.add.container(252, 236).setDepth(26);
      const bg = this.add.graphics();
      bg.fillStyle(0xffe066, 1);
      bg.fillRect(-10, -8, 8, 8);
      bg.fillRect(2, -8, 8, 8);
      bg.fillStyle(0x48dbfb, 1);
      bg.fillRect(-8, 0, 6, 6);
      bg.fillRect(2, 0, 6, 6);
      bg.fillStyle(0x1b1d2e, 1);
      bg.fillRect(-2, -6, 4, 14);
      bf.add(bg);
      const tw = this.tweens.add({
        targets: bf,
        y: 210,
        x: 226,
        duration: 500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      this.activeEncounterTweens.push(tw);
      this.activeProp = bf;
      this.soundManager?.playBark();
      payload = {
        kind,
        title: '🦋 一隻可愛的蝴蝶飛過！',
        desc: '點擊讓狗狗高高跳起來追蝴蝶，牠會超開心喔！',
        actionLabel: '🐾 跳起來追！'
      };
    } else if (kind === 'sniff') {
      this.pauseRunningAnim(2); // 坐下低頭嗅聞
      const clover = this.add.circle(214, 356, 12, 0x7bed9f, 0.45).setDepth(18);
      this.activeProp = clover;
      this.soundManager?.playClick();
      payload = {
        kind,
        title: '👃 狗狗在路邊用力聞聞...',
        desc: '草地裡似乎藏著特別的味道，會發現幸運草還是泥巴呢？',
        actionLabel: '🍀 湊近看看'
      };
    } else {
      // 戶外解放
      this.pauseRunningAnim(2);
      const poop = this.add
        .sprite(this.dogX - 42, this.dogY - 12, 'items', 1)
        .setScale(0.14)
        .setDepth(18);
      this.activeProp = poop;
      this.soundManager?.playPoop();
      payload = {
        kind,
        title: '💩 狗狗在草地上解放了！',
        desc: '戶外上廁所不弄髒家裡，當個模範飼主把它撿起來吧！',
        actionLabel: '🧹 勤勞撿便 (+10🪙)'
      };
    }

    this.game.events.emit('outdoor-event-show', payload);
  }

  private resolveCurrentClassicEvent(): void {
    if (!this.isPausedForEvent || !this.activeEventKind || this.isBackgroundPaused) return;
    const kind = this.activeEventKind;
    this.activeEventKind = null;

    let toastMsg = '';

    if (kind === 'treasure') {
      // 開啟墨鏡造型時，散步撿到金幣的機率額外 +10%（70% -> 80%）
      const coinChance = this.petManager.getState().sunglassesMode ? 0.8 : 0.7;
      if (Math.random() < coinChance) {
        const coins = 10 + Math.floor(Math.random() * 21);
        this.summary.coins += coins;
        toastMsg = this.petManager.getState().sunglassesMode
          ? `🕶️ 墨鏡好運加成！草叢裡撿到 +${coins} 金幣！`
          : `🪙 太棒了！草叢裡撿到 +${coins} 金幣！`;
      } else {
        this.summary.dentalBones += 1;
        toastMsg = '🦴 幸運撿到 1 根免費潔牙骨（已存入背包）！';
      }
      this.soundManager?.playClean();
      this.soundManager?.playHappyBark();
      this.spawnHeartBurst(this.dogX + 30, this.dogY - 96, 4);
    } else if (kind === 'butterfly') {
      this.summary.happinessDelta += 15;
      toastMsg = '🦋 狗狗開心地跳起來追蝴蝶！心情 +15';
      this.soundManager?.playHappyBark();
      const jumpTw = this.tweens.add({
        targets: this.petSprite,
        y: this.dogY - 56,
        duration: 240,
        yoyo: true,
        ease: 'Quad.easeOut'
      });
      this.activeEncounterTweens.push(jumpTw);
      this.spawnHeartBurst(this.dogX + 12, this.dogY - 110, 5);
    } else if (kind === 'sniff') {
      if (Math.random() < 0.6) {
        this.summary.healthDelta += 10;
        this.summary.happinessDelta += 5;
        toastMsg = '🍀 發現四葉幸運草！健康 +10、心情 +5';
        this.soundManager?.playHappyBark();
        this.spawnHeartBurst(this.dogX, this.dogY - 102, 3);
      } else {
        this.summary.hygieneDelta -= 10;
        toastMsg = '💦 哎呀踩到泥巴了！清潔 -10（回家記得洗澡喔）';
        this.soundManager?.playGrowl();
      }
    } else {
      // 模範飼主撿便獎勵
      this.summary.coins += 10;
      toastMsg = '🏆 模範飼主！撿便完成獲得 +10 金幣獎勵！';
      this.soundManager?.playClean();
      this.soundManager?.playBark();
      this.spawnHeartBurst(this.dogX - 30, this.dogY - 54, 3);
    }

    this.clearActiveEventVisuals();
    this.game.events.emit('outdoor-event-resolved', toastMsg);

    // 稍等 0.65 秒恢復奔跑繼續散步
    this.resumeRunTimer?.remove(false);
    this.resumeRunTimer = this.time.delayedCall(650, () => {
      this.resumeRunTimer = undefined;
      if (!this.scene.isActive() || this.isFinished || this.isBackgroundPaused) return;
      this.isPausedForEvent = false;
      this.startRunningAnim();
    });
  }

  /** 依設定檔鍵值觸發 SoundManager 對應音效 */
  private playEncounterSound(key: EncounterSoundKey): void {
    switch (key) {
      case 'happyBark':
        this.soundManager?.playHappyBark();
        break;
      case 'bark':
        this.soundManager?.playBark();
        break;
      case 'whine':
        this.soundManager?.playWhine();
        break;
      case 'growl':
        this.soundManager?.playGrowl();
        break;
      case 'chew':
        this.soundManager?.playChew();
        break;
      case 'clean':
        this.soundManager?.playClean();
        break;
      case 'alert':
        this.soundManager?.playAlert();
        break;
      case 'click':
      default:
        this.soundManager?.playClick();
        break;
    }
  }

  private spawnHeartBurst(originX: number, originY: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const fx = this.add
        .sprite(originX + (Math.random() - 0.5) * 60, originY, 'items', 5)
        .setScale(0.1)
        .setDepth(35);
      this.activeFxObjects.push(fx);
      const tw = this.tweens.add({
        targets: fx,
        y: fx.y - 50,
        alpha: 0,
        duration: 700,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.activeFxObjects = this.activeFxObjects.filter((item) => item !== fx);
          fx.destroy();
        }
      });
      this.activeEncounterTweens.push(tw);
    }
  }

  // ==================== 散步結束結算 ====================

  private finishWalk(): void {
    this.isFinished = true;
    this.countdownEvent?.remove(false);
    this.countdownEvent = undefined;
    this.clearAllDelayTimers();
    this.clearActiveEventVisuals();
    this.game.events.emit('outdoor-encounter-hide');
    this.activeEventKind = null;
    this.resetEncounterInteractionState();
    this.pauseRunningAnim(1);
    this.soundManager?.playHappyBark();

    // 寫入本次散步戰利品與數值變化並存檔
    this.petManager.applyOutdoorResult(this.summary);
    this.game.events.emit('outdoor-result', this.summary);
  }

  private returnHome(): void {
    this.handleSceneCleanup();
    this.game.events.emit('outdoor-state', false);
    this.scene.start('RoomScene');
  }
}
