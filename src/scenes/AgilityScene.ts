import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, showSceneFloatingText, type FloatingTextTone } from '../game/config';
import { GAME_WIDTH } from '../game/constants';
import { drawParkBackdrop } from '../game/parkBackdrop';
import { resolveOutdoorTimePeriod } from '../data/encounters';
import type { SoundManager } from '../managers/SoundManager';

type ObstacleKind = 'tunnel' | 'seesaw' | 'hoop' | 'hurdle' | 'weave';

/** iOS 13+ DeviceOrientationEvent 權限請求型別擴充 */
interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

const GAME_ID = 'agility' as const;
const ALL_OBSTACLES: readonly ObstacleKind[] = ['tunnel', 'seesaw', 'hoop', 'hurdle', 'weave'];
const STATIONS = ALL_OBSTACLES.length;

const GRASS_TOP = 256;
const GROUND_Y = 364;
const OB_X = GAME_WIDTH / 2;
const WAIT_X = 76;
const PET_SCALE = 0.29;
const BASE_SCORE = 420;
const SCORE_PER_SEC = 8;
const MIN_SCORE = 30;
const CLEAN_BONUS = 20;

/** 隧道：往右滑動最小距離 */
const TUNNEL_SWIPE_MIN = 45;
/** 蹺蹺板：需在平衡區累積的時間與寬鬆綠區 */
const SEESAW_HOLD_MS = 2200;
const SEESAW_ZONE = 0.4;
const SEESAW_PLANK_W = 166;
/** 跳圈：時機條 */
const HOOP_BAR_W = 186;
const HOOP_ZONE = 0.22;
/** 跨欄：兩道欄杆位置與助跑速度 */
const HURDLE_XS = [166, 276] as const;
const HURDLE_RUN_SPEED = 114;
const HURDLE_JUMP_DURATION = 390;
/** 繞桿：4 根柱子、左右交替 6 次 */
const WEAVE_POLE_XS = [108, 158, 208, 258] as const;
const WEAVE_STEPS = 6;

const MISTAKE_PENALTY_MS = 1000;

/**
 * 狗狗障礙賽（5 種障礙關卡，計時挑戰）
 * 1. 隧道（tunnel）：往右快速滑動鑽過
 * 2. 蹺蹺板（seesaw）：支援手機左右傾斜感應（陀螺儀）＋ 畫面左右按鈕 / 鍵盤方向鍵保持平衡
 * 3. 跳彩圈（hoop）：時機條指針進入綠色區時點擊跳躍
 * 4. 跨欄連跳（hurdle）：狗狗自動助跑，進入起跳光圈時點擊連跨兩道欄杆
 * 5. 繞桿衝刺（weave）：照亮燈提示左右交替點擊 6 次，S 型蛇行穿過繞桿
 */
export class AgilityScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private pet!: Phaser.GameObjects.Sprite;
  private course: ObstacleKind[] = [];
  private stationIndex = 0;
  private stationObjects: Phaser.GameObjects.GameObject[] = [];
  private active: ObstacleKind | null = null;
  private stationMistakes = 0;
  private cleanStations = 0;

  private startedAt = 0;
  private penaltyMs = 0;
  private finishedMs = 0;
  private isGameOver = false;

  // 常駐關卡指引條（讓玩家每一關都清楚怎麼操作）
  private bannerBg?: Phaser.GameObjects.Graphics;
  private bannerText?: Phaser.GameObjects.Text;

  // 鍵盤支援（桌面操作）
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;

  // 隧道
  private swipeStart: { x: number; y: number } | null = null;

  // 蹺蹺板（含手機傾斜感應）
  private balance = 0;
  private balanceVel = 0;
  private driftDir = 1;
  private driftTimer = 0;
  private seesawGraceMs = 0;
  private holdProgressMs = 0;
  private plank?: Phaser.GameObjects.Container;
  private meterMarker?: Phaser.GameObjects.Rectangle;
  private progressFill?: Phaser.GameObjects.Rectangle;
  private seesawStatusText?: Phaser.GameObjects.Text;
  private seesawTiltBadge?: Phaser.GameObjects.Text;
  private seesawLeftBtn?: Phaser.GameObjects.Container;
  private seesawRightBtn?: Phaser.GameObjects.Container;
  private seesawTouchDir: -1 | 0 | 1 = 0;

  // 手機陀螺儀狀態
  private tiltGamma = 0;
  private tiltDetected = false;
  private tiltPermissionState: 'unknown' | 'needed' | 'granted' | 'denied' = 'unknown';
  private orientationListener?: (e: DeviceOrientationEvent) => void;

  // 跳圈
  private hoopCursor?: Phaser.GameObjects.Rectangle;
  private hoopPhase = 0;
  private hoopSpeed = 2.5;

  // 跨欄
  private hurdleCleared = 0;
  private hurdleJumping = false;
  private hurdleJumpElapsed = 0;
  private hurdleJumpStartX = 0;
  private hurdleHitCooldownMs = 0;
  private hurdleZones: Phaser.GameObjects.Arc[] = [];

  // 繞桿
  private weaveStep = 0;
  private weaveExpected: 'left' | 'right' = 'left';
  private weaveLeftBg?: Phaser.GameObjects.Rectangle;
  private weaveRightBg?: Phaser.GameObjects.Rectangle;
  private weaveLeftLabel?: Phaser.GameObjects.Text;
  private weaveRightLabel?: Phaser.GameObjects.Text;
  private weaveProgressFill?: Phaser.GameObjects.Rectangle;

  private hudTimer?: Phaser.Time.TimerEvent;

  constructor() {
    super({ key: 'AgilityScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.course = this.buildCourse();
    this.stationIndex = 0;
    this.stationObjects = [];
    this.active = null;
    this.cleanStations = 0;
    this.penaltyMs = 0;
    this.finishedMs = 0;
    this.isGameOver = false;
    this.swipeStart = null;
    this.seesawTouchDir = 0;
    this.tiltGamma = 0;
    this.tiltDetected = false;

    this.game.events.emit('minigame-state', true, GAME_ID);

    drawParkBackdrop(this, resolveOutdoorTimePeriod(), GRASS_TOP);
    this.drawCourseDecor();
    this.createBanner();

    this.pet = this.add
      .sprite(-40, GROUND_Y, 'pet', 3)
      .setOrigin(0.5, 1)
      .setScale(PET_SCALE)
      .setDepth(20);
    attachOutfitLayer(this, this.pet);

    this.cursors = this.input.keyboard?.createCursorKeys();
    this.setupDeviceOrientation();

    this.input.on('pointerdown', this.handleDown, this);
    this.input.on('pointerup', this.handleUp, this);
    this.input.on('pointerupoutside', this.handleUp, this);
    this.input.keyboard?.on('keydown-SPACE', this.handleSpaceKey, this);
    this.input.keyboard?.on('keydown-UP', this.handleSpaceKey, this);
    this.input.keyboard?.on('keydown-LEFT', this.handleLeftKey, this);
    this.input.keyboard?.on('keydown-RIGHT', this.handleRightKey, this);

    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.hudTimer?.remove();
      this.teardownDeviceOrientation();
      this.input.keyboard?.off('keydown-SPACE', this.handleSpaceKey, this);
      this.input.keyboard?.off('keydown-UP', this.handleSpaceKey, this);
      this.input.keyboard?.off('keydown-LEFT', this.handleLeftKey, this);
      this.input.keyboard?.off('keydown-RIGHT', this.handleRightKey, this);
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });

    this.emitHud();
    this.setBanner('🏁 準備出發！共 5 種障礙挑戰');
    this.popup(OB_X, 195, '🏁 預備…開始！', 'coin');
    this.time.delayedCall(700, () => {
      this.startedAt = this.time.now;
      this.hudTimer = this.time.addEvent({ delay: 100, loop: true, callback: () => this.emitHud() });
      this.enterStation();
    });
  }

  update(_time: number, delta: number): void {
    if (this.isGameOver) return;
    if (this.active === 'seesaw') this.updateSeesaw(delta);
    else if (this.active === 'hoop') this.updateHoop(delta);
    else if (this.active === 'hurdle') this.updateHurdle(delta);
  }

  /** 5 關：5 種障礙各出現一次，隨機打亂順序 */
  private buildCourse(): ObstacleKind[] {
    return Phaser.Utils.Array.Shuffle<ObstacleKind>([...ALL_OBSTACLES]);
  }

  // ==================== 手機陀螺儀感應 ====================

  private setupDeviceOrientation(): void {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      this.tiltPermissionState = 'denied';
      return;
    }
    const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
    if (typeof ctor.requestPermission === 'function') {
      // iOS 13+ 需要在使用者點擊事件中請求權限
      this.tiltPermissionState = 'needed';
      return;
    }
    this.tiltPermissionState = 'granted';
    this.bindOrientationEvent();
  }

  private bindOrientationEvent(): void {
    if (this.orientationListener || typeof window === 'undefined') return;
    this.orientationListener = (event: DeviceOrientationEvent) => {
      if (typeof event.gamma !== 'number' || Number.isNaN(event.gamma)) return;
      this.tiltGamma = event.gamma;
      if (!this.tiltDetected && Math.abs(event.gamma) > 2.5) {
        this.tiltDetected = true;
      }
    };
    window.addEventListener('deviceorientation', this.orientationListener, true);
  }

  private teardownDeviceOrientation(): void {
    if (this.orientationListener && typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this.orientationListener, true);
      this.orientationListener = undefined;
    }
  }

  private async requestTiltPermission(): Promise<void> {
    const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
    if (typeof ctor?.requestPermission !== 'function') return;
    try {
      const res = await ctor.requestPermission();
      if (res === 'granted') {
        this.tiltPermissionState = 'granted';
        this.bindOrientationEvent();
        this.popup(OB_X, 185, '📱 傾斜感應已開啟！', 'good');
      } else {
        this.tiltPermissionState = 'denied';
        this.popup(OB_X, 185, '請使用下方左右按鈕平衡', 'warn');
      }
    } catch {
      this.tiltPermissionState = 'denied';
    }
  }

  // ==================== 關卡流程 ====================

  private enterStation(): void {
    if (this.isGameOver) return;
    const kind = this.course[this.stationIndex];
    this.stationMistakes = 0;
    this.seesawTouchDir = 0;
    this.buildStation(kind);
    this.emitHud();

    // 狗狗跑進場，在障礙前停下
    const startX = kind === 'hurdle' ? 44 : WAIT_X;
    this.pet
      .setTexture('pet', 3)
      .setFlipX(false)
      .setX(-40)
      .setY(GROUND_Y)
      .setAngle(0)
      .setDepth(20)
      .setVisible(true);

    this.tweens.add({
      targets: this.pet,
      x: startX,
      duration: 480,
      ease: 'Sine.easeOut',
      onComplete: () => this.startChallenge(kind)
    });
  }

  private startChallenge(kind: ObstacleKind): void {
    if (this.isGameOver) return;
    this.pet.setTexture('pet', 0);
    this.active = kind;

    if (kind === 'tunnel') {
      this.setBanner('🚇 往右快速滑動，鑽過隧道！');
      this.popup(OB_X, 195, '👉 往右滑動！', 'coin');
    } else if (kind === 'seesaw') {
      this.balance = 0;
      this.balanceVel = 0;
      this.holdProgressMs = 0;
      this.seesawGraceMs = 450;
      this.driftDir = Math.random() < 0.5 ? -1 : 1;
      this.driftTimer = 900;
      this.pet.setPosition(OB_X - SEESAW_PLANK_W / 2 + 14, GROUND_Y - 36);
      this.setBanner('⚖️ 左右傾斜手機 或 按左右鍵保持在綠區！');
    } else if (kind === 'hoop') {
      this.hoopPhase = 0;
      this.hoopSpeed = 2.35 + this.stationIndex * 0.2;
      this.setBanner('⭕ 指針進入綠色區時點擊跳躍！');
    } else if (kind === 'hurdle') {
      this.hurdleCleared = 0;
      this.hurdleJumping = false;
      this.hurdleJumpElapsed = 0;
      this.hurdleHitCooldownMs = 0;
      this.pet.setTexture('pet', 3);
      this.setBanner('🚧 進入發光起跳區時點擊跨欄！（0/2）');
    } else {
      this.weaveStep = 0;
      this.weaveExpected = 'left';
      this.refreshWeaveButtons();
      this.setBanner('⚡ 照亮燈方向左右交替點擊！（0/6）');
    }
  }

  private clearStation(): void {
    if (!this.active) return;
    const kind = this.active;
    this.active = null;
    this.seesawTouchDir = 0;

    if (this.stationMistakes === 0) {
      this.cleanStations += 1;
      this.popup(OB_X, 185, `✨ 漂亮過關！+${CLEAN_BONUS}`, 'coin');
    } else {
      this.popup(OB_X, 185, '👍 過關！', 'good');
    }
    this.soundManager?.playHappy();

    const exit = (): void => {
      this.pet.setTexture('pet', 3).setFlipX(false).setAngle(0).setDepth(20);
      this.tweens.add({
        targets: this.pet,
        x: GAME_WIDTH + 50,
        y: GROUND_Y,
        duration: 420,
        ease: 'Sine.easeIn',
        onComplete: () => this.nextStation()
      });
    };

    if (kind === 'tunnel') {
      this.pet.setTexture('pet', 3);
      this.tweens.add({
        targets: this.pet,
        x: OB_X - 38,
        duration: 160,
        onComplete: () => {
          this.pet.setVisible(false);
          this.time.delayedCall(260, () => {
            this.pet.setVisible(true).setX(OB_X + 54);
            exit();
          });
        }
      });
    } else if (kind === 'hoop') {
      this.pet.setTexture('pet', 1).setDepth(22);
      const sx = this.pet.x;
      const tween = { t: 0 };
      this.tweens.add({
        targets: tween,
        t: 1,
        duration: 420,
        onUpdate: () => {
          this.pet.setPosition(
            Phaser.Math.Linear(sx, OB_X + 74, tween.t),
            GROUND_Y - Math.sin(Math.PI * tween.t) * 76
          );
        },
        onComplete: exit
      });
    } else if (kind === 'seesaw') {
      this.tweens.add({
        targets: this.pet,
        y: GROUND_Y,
        x: this.pet.x + 34,
        angle: 0,
        duration: 210,
        onComplete: exit
      });
    } else {
      exit();
    }
  }

  private nextStation(): void {
    this.destroyStation();
    this.stationIndex += 1;
    if (this.stationIndex >= STATIONS) {
      this.finishGame();
      return;
    }
    this.enterStation();
  }

  private addMistake(text: string): void {
    this.stationMistakes += 1;
    this.penaltyMs += MISTAKE_PENALTY_MS;
    this.soundManager?.playGrowl();
    this.cameras.main.shake(120, 0.006);
    this.popup(OB_X, 200, `${text}（+1 秒）`, 'warn');
  }

  // ==================== 輸入處理 ====================

  private handleDown(pointer: Phaser.Input.Pointer): void {
    if (this.active === 'tunnel') {
      this.swipeStart = { x: pointer.worldX, y: pointer.worldY };
    } else if (this.active === 'hoop') {
      this.tryHoop();
    } else if (this.active === 'hurdle') {
      this.tryHurdleJump();
    } else if (this.active === 'seesaw') {
      // 忽略點擊上方傾斜權限按鈕的區域
      if (pointer.worldY > 195) {
        this.seesawTouchDir = pointer.worldX < GAME_WIDTH / 2 ? -1 : 1;
        this.updateSeesawButtonHighlight();
      }
    }
  }

  private handleUp(pointer: Phaser.Input.Pointer): void {
    if (this.active === 'seesaw') {
      this.seesawTouchDir = 0;
      this.updateSeesawButtonHighlight();
    }
    if (this.active !== 'tunnel' || !this.swipeStart) return;
    const dx = pointer.worldX - this.swipeStart.x;
    const dy = pointer.worldY - this.swipeStart.y;
    this.swipeStart = null;
    if (dx >= TUNNEL_SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
      this.soundManager?.playClick();
      this.clearStation();
    } else if (Math.hypot(dx, dy) > 20) {
      this.addMistake('方向不對！往右滑');
    }
  }

  private handleSpaceKey(): void {
    if (this.active === 'hoop') this.tryHoop();
    else if (this.active === 'hurdle') this.tryHurdleJump();
    else if (this.active === 'tunnel') {
      this.soundManager?.playClick();
      this.clearStation();
    }
  }

  private handleLeftKey(): void {
    if (this.active === 'weave') this.tryWeave('left');
  }

  private handleRightKey(): void {
    if (this.active === 'weave') this.tryWeave('right');
    else if (this.active === 'tunnel') {
      this.soundManager?.playClick();
      this.clearStation();
    }
  }

  // ==================== 2. 蹺蹺板（支援傾斜感應 + 按鈕 + 鍵盤） ====================

  private updateSeesaw(delta: number): void {
    const dt = delta / 1000;

    // 剛踏上蹺蹺板的前 0.45 秒緩衝，避免還沒看清就滑掉
    if (this.seesawGraceMs > 0) {
      this.seesawGraceMs = Math.max(0, this.seesawGraceMs - delta);
    }

    this.driftTimer -= delta;
    if (this.driftTimer <= 0) {
      this.driftDir = Math.random() < 0.5 ? -1 : 1;
      this.driftTimer = Phaser.Math.Between(900, 1500);
    }
    const graceScale = this.seesawGraceMs > 0 ? 0.35 : 1;
    const driftForce = (1.25 + this.stationIndex * 0.1) * graceScale;

    // 整合三種操作：觸控按壓 > 鍵盤方向鍵 > 手機左右傾斜（gamma）
    let keyPush = 0;
    if (this.cursors?.left.isDown) keyPush -= 1;
    if (this.cursors?.right.isDown) keyPush += 1;

    let tiltPush = 0;
    if (this.tiltPermissionState === 'granted' && Math.abs(this.tiltGamma) > 3) {
      tiltPush = Phaser.Math.Clamp(this.tiltGamma / 20, -1, 1);
    }

    const push = this.seesawTouchDir !== 0 ? this.seesawTouchDir : keyPush !== 0 ? keyPush : tiltPush;

    this.balanceVel += (this.driftDir * driftForce + push * 3.9) * dt;
    // 較穩定的阻尼讓平衡手感可控、不會亂甩
    this.balanceVel *= Math.max(0, 1 - 2.3 * dt);
    this.balance += this.balanceVel * dt;

    if (Math.abs(this.balance) >= 1) {
      this.addMistake('滑下來了！');
      this.balance = 0;
      this.balanceVel = 0;
      this.seesawGraceMs = 350;
      this.holdProgressMs = Math.max(0, this.holdProgressMs - 500);
    }

    const inZone = Math.abs(this.balance) <= SEESAW_ZONE;
    if (inZone) {
      this.holdProgressMs += delta;
    }

    // 更新畫面
    const progress = Math.min(1, this.holdProgressMs / SEESAW_HOLD_MS);
    const angle = this.balance * 17;
    this.plank?.setAngle(angle);
    this.meterMarker?.setX(OB_X + this.balance * 80);
    this.meterMarker?.setFillStyle(inZone ? 0x7bed9f : 0xff6b81);
    this.progressFill?.setSize(Math.max(0, 160 * progress), 7);

    // 即時文字提示往哪邊修正
    if (this.seesawStatusText) {
      if (inZone) {
        this.seesawStatusText.setText('✨ 平衡中！保持在綠區').setColor('#7bed9f');
      } else if (this.balance > 0) {
        this.seesawStatusText.setText('◀ 偏右了！往左傾斜 / 按左鍵').setColor('#ff9f43');
      } else {
        this.seesawStatusText.setText('偏左了！往右傾斜 / 按右鍵 ▶').setColor('#ff9f43');
      }
    }

    if (this.seesawTiltBadge && this.tiltDetected) {
      this.seesawTiltBadge.setText('📱 手機傾斜感應中').setColor('#7bed9f');
    }

    const along = -SEESAW_PLANK_W / 2 + 16 + (SEESAW_PLANK_W - 32) * progress;
    const rad = Phaser.Math.DegToRad(angle);
    this.pet.setPosition(OB_X + along * Math.cos(rad), GROUND_Y - 36 + along * Math.sin(rad));
    this.pet.setAngle(angle).setTexture('pet', 3);

    if (progress >= 1) this.clearStation();
  }

  private updateSeesawButtonHighlight(): void {
    const leftBg = this.seesawLeftBtn?.first as Phaser.GameObjects.Rectangle | undefined;
    const rightBg = this.seesawRightBtn?.first as Phaser.GameObjects.Rectangle | undefined;
    leftBg?.setFillStyle(this.seesawTouchDir === -1 ? 0x2e7d4f : 0x24304a, 0.92);
    rightBg?.setFillStyle(this.seesawTouchDir === 1 ? 0x2e7d4f : 0x24304a, 0.92);
  }

  // ==================== 3. 跳彩圈 ====================

  private updateHoop(delta: number): void {
    this.hoopPhase += (delta / 1000) * this.hoopSpeed;
    const pos = Math.sin(this.hoopPhase);
    this.hoopCursor?.setX(OB_X + pos * (HOOP_BAR_W / 2 - 4));
  }

  private tryHoop(): void {
    const pos = Math.sin(this.hoopPhase);
    if (Math.abs(pos) <= HOOP_ZONE) {
      this.soundManager?.playClick();
      this.clearStation();
    } else {
      this.addMistake('時機差一點！');
    }
  }

  // ==================== 4. 跨欄連跳（新增關卡） ====================

  private updateHurdle(delta: number): void {
    const dt = delta / 1000;
    if (this.hurdleHitCooldownMs > 0) {
      this.hurdleHitCooldownMs = Math.max(0, this.hurdleHitCooldownMs - delta);
      return;
    }

    if (this.hurdleJumping) {
      this.hurdleJumpElapsed += delta;
      const t = Math.min(1, this.hurdleJumpElapsed / HURDLE_JUMP_DURATION);
      const jumpSpan = 74;
      this.pet.x = this.hurdleJumpStartX + jumpSpan * t;
      this.pet.y = GROUND_Y - Math.sin(Math.PI * t) * 66;
      this.pet.setTexture('pet', 1);

      if (t >= 1) {
        this.hurdleJumping = false;
        this.pet.y = GROUND_Y;
        this.pet.setTexture('pet', 3);

        // 檢查是否剛跨過下一道欄杆
        const targetX = HURDLE_XS[this.hurdleCleared];
        if (targetX !== undefined && this.pet.x >= targetX + 8) {
          this.hurdleCleared += 1;
          this.soundManager?.playClick();
          this.hurdleZones[this.hurdleCleared - 1]?.setFillStyle(0x7bed9f, 0.35);
          this.setBanner(`🚧 進入發光起跳區時點擊跨欄！（${this.hurdleCleared}/${HURDLE_XS.length}）`);
          this.popup(targetX, GROUND_Y - 76, '✨ 漂亮跨過！', 'good');

          if (this.hurdleCleared >= HURDLE_XS.length) {
            this.clearStation();
          }
        }
      }
      return;
    }

    // 地面助跑
    this.pet.x += HURDLE_RUN_SPEED * dt;
    this.pet.setTexture('pet', 3);

    const nextHurdleX = HURDLE_XS[this.hurdleCleared];
    if (nextHurdleX === undefined) {
      this.clearStation();
      return;
    }

    // 撞到跨欄：扣罰時並退回欄杆前重來
    if (this.pet.x >= nextHurdleX - 10) {
      this.addMistake('撞到欄杆了！');
      this.hurdleHitCooldownMs = 360;
      this.tweens.add({
        targets: this.pet,
        x: Math.max(36, nextHurdleX - 78),
        duration: 260,
        ease: 'Sine.easeOut'
      });
    }
  }

  private tryHurdleJump(): void {
    if (this.hurdleJumping || this.hurdleHitCooldownMs > 0) return;
    const nextHurdleX = HURDLE_XS[this.hurdleCleared];
    if (nextHurdleX === undefined) return;

    const dist = nextHurdleX - this.pet.x;
    if (dist > 78) {
      // 太早跳提醒但不必硬卡住，直接讓狗狗小跳
      this.popup(this.pet.x, GROUND_Y - 56, '再靠近一點跳！', 'warn');
    }
    this.hurdleJumping = true;
    this.hurdleJumpElapsed = 0;
    this.hurdleJumpStartX = this.pet.x;
    this.soundManager?.playClick();
  }

  // ==================== 5. 繞桿衝刺（新增關卡） ====================

  private tryWeave(dir: 'left' | 'right'): void {
    if (this.active !== 'weave') return;
    if (dir !== this.weaveExpected) {
      this.addMistake('方向按錯囉！');
      return;
    }

    this.weaveStep += 1;
    this.soundManager?.playClick();
    this.weaveExpected = this.weaveExpected === 'left' ? 'right' : 'left';
    this.refreshWeaveButtons();

    const progress = this.weaveStep / WEAVE_STEPS;
    this.weaveProgressFill?.setSize(160 * progress, 7);
    this.setBanner(`⚡ 照亮燈方向左右交替點擊！（${this.weaveStep}/${WEAVE_STEPS}）`);

    // 狗狗沿著繞桿 S 型前進並切換前後景層次
    const targetX = Phaser.Math.Linear(86, 286, progress);
    const inFront = this.weaveStep % 2 === 1;
    const targetY = inFront ? GROUND_Y + 6 : GROUND_Y - 12;
    this.pet.setDepth(inFront ? 26 : 16).setTexture('pet', 3);

    this.tweens.add({
      targets: this.pet,
      x: targetX,
      y: targetY,
      duration: 140,
      ease: 'Sine.easeOut'
    });

    if (this.weaveStep >= WEAVE_STEPS) {
      this.time.delayedCall(150, () => this.clearStation());
    }
  }

  private refreshWeaveButtons(): void {
    const leftActive = this.weaveExpected === 'left';
    this.weaveLeftBg
      ?.setFillStyle(leftActive ? 0x2e7d4f : 0x1e2538, 0.95)
      .setStrokeStyle(2.5, leftActive ? 0xffe680 : 0x4b5775);
    this.weaveRightBg
      ?.setFillStyle(!leftActive ? 0x2e7d4f : 0x1e2538, 0.95)
      .setStrokeStyle(2.5, !leftActive ? 0xffe680 : 0x4b5775);
    this.weaveLeftLabel?.setColor(leftActive ? '#fff7cc' : '#8a95b2');
    this.weaveRightLabel?.setColor(!leftActive ? '#fff7cc' : '#8a95b2');
  }

  // ==================== 繪製關卡（使用 Gemini 生成之 16-bit 像素素材） ====================

  private buildStation(kind: ObstacleKind): void {
    this.destroyStation();
    const add = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      this.stationObjects.push(obj);
      return obj;
    };

    if (kind === 'tunnel') {
      // 像素風藍黃條紋隧道
      add(
        this.add
          .image(OB_X + 12, GROUND_Y + 4, 'agility_tunnel')
          .setOrigin(0.5, 1)
          .setDisplaySize(134, 82)
          .setDepth(25)
      );
      // 動態往右滑動提示箭頭
      const arrow = add(
        this.add
          .text(OB_X + 10, GROUND_Y - 104, '👉  👉  👉', {
            fontSize: '18px',
            fontStyle: 'bold',
            color: '#ffe680',
            stroke: '#1b1d2e',
            strokeThickness: 4
          })
          .setOrigin(0.5)
          .setDepth(30)
      );
      this.tweens.add({
        targets: arrow,
        x: OB_X + 26,
        duration: 550,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    } else if (kind === 'seesaw') {
      // 像素風木製 A 字支點底座 + 可旋轉藍黃接觸區木板
      add(
        this.add
          .image(OB_X, GROUND_Y + 2, 'agility_seesaw_base')
          .setOrigin(0.5, 1)
          .setDisplaySize(48, 42)
          .setDepth(18)
      );
      const boardSprite = this.add
        .image(0, 0, 'agility_seesaw_plank')
        .setOrigin(0.5, 0.5)
        .setDisplaySize(SEESAW_PLANK_W, 28);
      this.plank = add(this.add.container(OB_X, GROUND_Y - 34, [boardSprite]).setDepth(19));

      // 即時平衡提示文字
      this.seesawStatusText = add(
        this.add
          .text(OB_X, 204, '✨ 平衡中！保持在綠區', {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#7bed9f',
            stroke: '#1b1d2e',
            strokeThickness: 3
          })
          .setOrigin(0.5)
          .setDepth(32)
      );

      // 平衡計：中間寬鬆綠色區 + 指標 + 黃色進度條
      add(this.add.rectangle(OB_X, 224, 168, 16, 0x1b1d2e, 0.88).setStrokeStyle(1.5, 0x5c688a).setDepth(30));
      add(this.add.rectangle(OB_X, 224, 160 * SEESAW_ZONE, 11, 0x2e7d4f).setDepth(31));
      this.meterMarker = add(this.add.rectangle(OB_X, 224, 7, 20, 0x7bed9f).setDepth(32));
      add(this.add.rectangle(OB_X - 80, 240, 160, 7, 0x1b1d2e, 0.88).setOrigin(0, 0.5).setDepth(30));
      this.progressFill = add(this.add.rectangle(OB_X - 80, 240, 0, 7, 0xffe680).setOrigin(0, 0.5).setDepth(31));

      // iOS 傾斜權限按鈕 或 感應狀態徽章
      if (this.tiltPermissionState === 'needed') {
        const permBtn = add(
          this.add
            .text(OB_X, 180, '📱 點此開啟手機左右傾斜感應', {
              fontFamily: 'system-ui, sans-serif',
              fontSize: '11px',
              fontStyle: 'bold',
              color: '#fff7cc',
              backgroundColor: '#2e7d4f',
              padding: { x: 10, y: 4 }
            })
            .setOrigin(0.5)
            .setDepth(35)
            .setInteractive({ useHandCursor: true })
        );
        permBtn.on('pointerdown', () => {
          void this.requestTiltPermission().then(() => {
            if (this.tiltPermissionState === 'granted' && permBtn.active) {
              permBtn.setText('📱 手機傾斜感應已開啟');
            }
          });
        });
      } else {
        this.seesawTiltBadge = add(
          this.add
            .text(OB_X, 180, this.tiltDetected ? '📱 手機傾斜感應中' : '💡 可左右傾斜手機或按下方左右鍵', {
              fontFamily: 'system-ui, sans-serif',
              fontSize: '11px',
              color: this.tiltDetected ? '#7bed9f' : '#e6eefc',
              stroke: '#1b1d2e',
              strokeThickness: 3
            })
            .setOrigin(0.5)
            .setDepth(32)
        );
      }

      // 畫面下方觸控左右平衡按鈕（視覺明確，手機與電腦皆好按）
      const leftBg = this.add.rectangle(0, 0, 136, 38, 0x24304a, 0.92).setStrokeStyle(2, 0x8fa3c7);
      const leftTxt = this.add
        .text(0, 0, '◀ 按住往左', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#ffffff' })
        .setOrigin(0.5);
      this.seesawLeftBtn = add(this.add.container(94, 404, [leftBg, leftTxt]).setDepth(35));

      const rightBg = this.add.rectangle(0, 0, 136, 38, 0x24304a, 0.92).setStrokeStyle(2, 0x8fa3c7);
      const rightTxt = this.add
        .text(0, 0, '按住往右 ▶', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#ffffff' })
        .setOrigin(0.5);
      this.seesawRightBtn = add(this.add.container(GAME_WIDTH - 94, 404, [rightBg, rightTxt]).setDepth(35));
    } else if (kind === 'hoop') {
      // 像素風紅白跳彩圈
      add(
        this.add
          .image(OB_X + 26, GROUND_Y + 6, 'agility_hoop')
          .setOrigin(0.5, 1)
          .setDisplaySize(90, 110)
          .setDepth(16)
      );
      // 時機條
      add(this.add.rectangle(OB_X, 224, HOOP_BAR_W, 16, 0x1b1d2e, 0.88).setStrokeStyle(1.5, 0x5c688a).setDepth(30));
      add(this.add.rectangle(OB_X, 224, HOOP_BAR_W * HOOP_ZONE, 11, 0x2e7d4f).setDepth(31));
      this.hoopCursor = add(this.add.rectangle(OB_X, 224, 6, 22, 0xffe680).setDepth(32));
    } else if (kind === 'hurdle') {
      // 兩道像素風紅白跨欄 + 地面發光起跳區
      this.hurdleZones = [];
      for (const hx of HURDLE_XS) {
        const zone = add(
          this.add
            .ellipse(hx - 34, GROUND_Y + 1, 44, 14, 0xffe680, 0.35)
            .setStrokeStyle(2, 0xffe680, 0.85)
            .setDepth(5)
        );
        this.hurdleZones.push(zone as unknown as Phaser.GameObjects.Arc);
        this.tweens.add({
          targets: zone,
          alpha: 0.75,
          duration: 420,
          yoyo: true,
          repeat: -1
        });
        add(
          this.add
            .image(hx, GROUND_Y + 4, 'agility_hurdle')
            .setOrigin(0.5, 1)
            .setDisplaySize(68, 48)
            .setDepth(22)
        );
      }
      // 底部起跳提示按鈕（點擊畫面任意處皆可跳）
      const jumpBg = this.add.rectangle(0, 0, 190, 38, 0xd96b27, 0.94).setStrokeStyle(2, 0xffe680);
      const jumpTxt = this.add
        .text(0, 0, '🐾 點擊起跳！', { fontFamily: 'system-ui, sans-serif', fontSize: '15px', fontStyle: 'bold', color: '#fff7cc' })
        .setOrigin(0.5);
      add(this.add.container(OB_X, 404, [jumpBg, jumpTxt]).setDepth(35));
    } else {
      // 4 根像素風藍黃繞桿（前後交錯層次）
      WEAVE_POLE_XS.forEach((px, idx) => {
        add(
          this.add
            .image(px, GROUND_Y + 4, 'agility_weave_pole')
            .setOrigin(0.5, 1)
            .setDisplaySize(22, 92)
            .setDepth(idx % 2 === 0 ? 19 : 23)
        );
      });

      // 進度條
      add(this.add.rectangle(OB_X - 80, 224, 160, 7, 0x1b1d2e, 0.88).setOrigin(0, 0.5).setDepth(30));
      this.weaveProgressFill = add(this.add.rectangle(OB_X - 80, 224, 0, 7, 0x7bed9f).setOrigin(0, 0.5).setDepth(31));

      // 左右交替點擊按鈕
      const leftBg = add(
        this.add
          .rectangle(94, 404, 136, 42, 0x2e7d4f, 0.95)
          .setStrokeStyle(2.5, 0xffe680)
          .setDepth(35)
          .setInteractive({ useHandCursor: true })
      );
      const leftLabel = add(
        this.add
          .text(94, 404, '◀ 左', { fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#fff7cc' })
          .setOrigin(0.5)
          .setDepth(36)
      );
      leftBg.on('pointerdown', () => this.tryWeave('left'));

      const rightBg = add(
        this.add
          .rectangle(GAME_WIDTH - 94, 404, 136, 42, 0x1e2538, 0.95)
          .setStrokeStyle(2.5, 0x4b5775)
          .setDepth(35)
          .setInteractive({ useHandCursor: true })
      );
      const rightLabel = add(
        this.add
          .text(GAME_WIDTH - 94, 404, '右 ▶', { fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#8a95b2' })
          .setOrigin(0.5)
          .setDepth(36)
      );
      rightBg.on('pointerdown', () => this.tryWeave('right'));

      this.weaveLeftBg = leftBg;
      this.weaveRightBg = rightBg;
      this.weaveLeftLabel = leftLabel;
      this.weaveRightLabel = rightLabel;
    }
  }

  private destroyStation(): void {
    this.stationObjects.forEach((o) => o.destroy());
    this.stationObjects = [];
    this.plank = undefined;
    this.meterMarker = undefined;
    this.progressFill = undefined;
    this.seesawStatusText = undefined;
    this.seesawTiltBadge = undefined;
    this.seesawLeftBtn = undefined;
    this.seesawRightBtn = undefined;
    this.hoopCursor = undefined;
    this.hurdleZones = [];
    this.weaveLeftBg = undefined;
    this.weaveRightBg = undefined;
    this.weaveLeftLabel = undefined;
    this.weaveRightLabel = undefined;
    this.weaveProgressFill = undefined;
  }

  private createBanner(): void {
    this.bannerBg = this.add.graphics().setDepth(29);
    this.bannerBg.fillStyle(0x141928, 0.78);
    this.bannerBg.fillRoundedRect(18, 132, GAME_WIDTH - 36, 30, 12);
    this.bannerBg.lineStyle(1.5, 0xffe680, 0.65);
    this.bannerBg.strokeRoundedRect(18, 132, GAME_WIDTH - 36, 30, 12);

    this.bannerText = this.add
      .text(OB_X, 147, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fff7cc'
      })
      .setOrigin(0.5)
      .setDepth(30);
  }

  private setBanner(text: string): void {
    this.bannerText?.setText(text);
  }

  private drawCourseDecor(): void {
    const g = this.add.graphics().setDepth(1);
    // 賽道白線與遠方圍欄
    g.fillStyle(0xffffff, 0.78);
    g.fillRect(-240, GROUND_Y + 4, GAME_WIDTH + 480, 3);
    g.fillStyle(0xfdf6e3, 1);
    for (let x = -240; x < GAME_WIDTH + 240; x += 30) {
      g.fillRect(x, GRASS_TOP + 6, 4, 22);
    }
    g.fillRect(-240, GRASS_TOP + 10, GAME_WIDTH + 480, 3);
    g.fillRect(-240, GRASS_TOP + 20, GAME_WIDTH + 480, 3);
  }

  // ==================== HUD / 結算 ====================

  private elapsedMs(): number {
    if (!this.startedAt) return 0;
    const end = this.finishedMs || this.time.now;
    return end - this.startedAt + this.penaltyMs;
  }

  private emitHud(): void {
    const sec = (this.elapsedMs() / 1000).toFixed(1);
    const station = Math.min(this.stationIndex + 1, STATIONS);
    this.game.events.emit('minigame-hud-update', {
      score: this.calcScore(),
      extra: `⏱ ${sec}s　🚩 ${station}/${STATIONS}`
    });
  }

  private calcScore(): number {
    const timeScore = Math.max(MIN_SCORE, Math.round(BASE_SCORE - (this.elapsedMs() / 1000) * SCORE_PER_SEC));
    return timeScore + this.cleanStations * CLEAN_BONUS;
  }

  private popup(x: number, y: number, text: string, tone: FloatingTextTone): void {
    showSceneFloatingText(this, x, y, text, tone);
  }

  private finishGame(): void {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.finishedMs = this.time.now;
    this.hudTimer?.remove();
    this.emitHud();
    const score = this.calcScore();
    this.setBanner(`🏆 全部 5 關完賽！總成績 ${(this.elapsedMs() / 1000).toFixed(1)} 秒`);
    this.popup(OB_X, 185, `🏁 完賽！${(this.elapsedMs() / 1000).toFixed(1)} 秒`, 'coin');
    this.soundManager?.playHappyBark();
    this.time.delayedCall(700, () => {
      const summary = this.petManager.applyMiniGameReward(GAME_ID, score);
      this.game.events.emit('minigame-result', summary);
    });
  }

  private handleReplay(): void {
    if (!this.petManager.canPlayMiniGame(GAME_ID).success) {
      this.handleExit();
      return;
    }
    this.scene.restart();
  }

  private handleExit(): void {
    this.game.events.emit('minigame-state', false);
    this.scene.start('RoomScene');
  }
}
