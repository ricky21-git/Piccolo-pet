import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, showSceneFloatingText, type FloatingTextTone } from '../game/config';
import { GAME_WIDTH } from '../game/constants';
import { drawParkBackdrop } from '../game/parkBackdrop';
import { resolveOutdoorTimePeriod } from '../data/encounters';
import type { SoundManager } from '../managers/SoundManager';

type ObstacleKind = 'tunnel' | 'seesaw' | 'hoop';

const GAME_ID = 'agility' as const;
const STATIONS = 6;
const GRASS_TOP = 260;
const GROUND_Y = 372;
const OB_X = GAME_WIDTH / 2;
const WAIT_X = 92;
const PET_SCALE = 0.3;
const BASE_SCORE = 400;
const SCORE_PER_SEC = 8;
const MIN_SCORE = 30;
const CLEAN_BONUS = 15;

/** 隧道：多快內滑動算俐落 */
const TUNNEL_SWIPE_MIN = 50;
/** 蹺蹺板：需要在平衡區內累積的時間 */
const SEESAW_HOLD_MS = 2400;
const SEESAW_ZONE = 0.35;
const SEESAW_PLANK = 150;
/** 鑽圈：時機條 */
const HOOP_BAR_W = 180;
const HOOP_ZONE = 0.18;
const MISTAKE_PENALTY_MS = 1000;

/**
 * 狗狗障礙賽（6 關，計時）
 * - 隧道：往右快速滑動
 * - 蹺蹺板：按住畫面左半或右半，讓平衡指針停在綠色區，累積 2.4 秒走完
 * - 鑽圈：時機條的指針進入綠色區時點擊
 * - 分數 = 400 − 秒數 × 8（最少 30），每關零失誤再 +15；失誤會加 1 秒罰時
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

  // 隧道
  private swipeStart: { x: number; y: number } | null = null;
  // 蹺蹺板
  private balance = 0;
  private balanceVel = 0;
  private driftDir = 1;
  private driftTimer = 0;
  private holdProgressMs = 0;
  private plank?: Phaser.GameObjects.Container;
  private meterMarker?: Phaser.GameObjects.Rectangle;
  private progressFill?: Phaser.GameObjects.Rectangle;
  // 鑽圈
  private hoopCursor?: Phaser.GameObjects.Rectangle;
  private hoopPhase = 0;
  private hoopSpeed = 2.6;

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

    this.game.events.emit('minigame-state', true, GAME_ID);

    drawParkBackdrop(this, resolveOutdoorTimePeriod(), GRASS_TOP);
    this.drawCourseDecor();

    this.pet = this.add
      .sprite(-40, GROUND_Y, 'pet', 3)
      .setOrigin(0.5, 1)
      .setScale(PET_SCALE)
      .setDepth(20);
    attachOutfitLayer(this, this.pet);

    this.input.on('pointerdown', this.handleDown, this);
    this.input.on('pointerup', this.handleUp, this);
    this.input.on('pointerupoutside', this.handleUp, this);
    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.hudTimer?.remove();
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });

    this.emitHud();
    this.popup(OB_X, 160, '🏁 預備…開始！', 'coin');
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
  }

  /** 6 關：三種障礙各兩次，打亂順序且不連續重複 */
  private buildCourse(): ObstacleKind[] {
    for (let attempt = 0; attempt < 30; attempt++) {
      const list = Phaser.Utils.Array.Shuffle<ObstacleKind>(['tunnel', 'seesaw', 'hoop', 'tunnel', 'seesaw', 'hoop']);
      if (list.every((k, i) => i === 0 || k !== list[i - 1])) return list;
    }
    return ['tunnel', 'seesaw', 'hoop', 'tunnel', 'seesaw', 'hoop'];
  }

  // ==================== 關卡流程 ====================

  private enterStation(): void {
    if (this.isGameOver) return;
    const kind = this.course[this.stationIndex];
    this.stationMistakes = 0;
    this.buildStation(kind);
    this.emitHud();

    // 狗狗跑進場，在障礙前停下
    this.pet.setTexture('pet', 3).setFlipX(false).setX(-40).setY(GROUND_Y).setAngle(0).setVisible(true);
    this.tweens.add({
      targets: this.pet,
      x: WAIT_X,
      duration: 520,
      ease: 'Sine.easeOut',
      onComplete: () => this.startChallenge(kind)
    });
  }

  private startChallenge(kind: ObstacleKind): void {
    if (this.isGameOver) return;
    this.pet.setTexture('pet', 0);
    this.active = kind;
    if (kind === 'tunnel') {
      this.popup(OB_X, 190, '👉 往右快速滑動！', 'coin');
    } else if (kind === 'seesaw') {
      this.balance = 0;
      this.balanceVel = 0;
      this.holdProgressMs = 0;
      this.driftDir = Math.random() < 0.5 ? -1 : 1;
      this.driftTimer = 0;
      this.pet.setPosition(OB_X - SEESAW_PLANK / 2 + 10, GROUND_Y - 26);
      this.popup(OB_X, 150, '👈 按住左右兩邊保持平衡 👉', 'coin');
    } else {
      this.hoopPhase = 0;
      this.hoopSpeed = 2.4 + this.stationIndex * 0.25;
      this.popup(OB_X, 150, '👆 指針到綠色時點擊！', 'coin');
    }
  }

  private clearStation(): void {
    if (!this.active) return;
    const kind = this.active;
    this.active = null;
    if (this.stationMistakes === 0) {
      this.cleanStations += 1;
      this.popup(OB_X, 170, `✨ 漂亮！+${CLEAN_BONUS}`, 'coin');
    } else {
      this.popup(OB_X, 170, '👍 過關！', 'good');
    }
    this.soundManager?.playHappy();

    const exit = (): void => {
      this.pet.setTexture('pet', 3).setFlipX(false).setAngle(0);
      this.tweens.add({
        targets: this.pet,
        x: GAME_WIDTH + 50,
        y: GROUND_Y,
        duration: 450,
        ease: 'Sine.easeIn',
        onComplete: () => this.nextStation()
      });
    };

    if (kind === 'tunnel') {
      // 鑽進隧道 → 從另一頭冒出來
      this.pet.setTexture('pet', 3);
      this.tweens.add({
        targets: this.pet,
        x: OB_X - 40,
        duration: 160,
        onComplete: () => {
          this.pet.setVisible(false);
          this.time.delayedCall(260, () => {
            this.pet.setVisible(true).setX(OB_X + 46);
            exit();
          });
        }
      });
    } else if (kind === 'hoop') {
      // 跳躍穿過圈圈
      this.pet.setTexture('pet', 1);
      const sx = this.pet.x;
      const tween = { t: 0 };
      this.tweens.add({
        targets: tween,
        t: 1,
        duration: 420,
        onUpdate: () => {
          this.pet.setPosition(Phaser.Math.Linear(sx, OB_X + 60, tween.t), GROUND_Y - Math.sin(Math.PI * tween.t) * 70);
        },
        onComplete: exit
      });
    } else {
      // 從蹺蹺板跳下
      this.tweens.add({ targets: this.pet, y: GROUND_Y, x: this.pet.x + 30, duration: 200, onComplete: exit });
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

  // ==================== 隧道 ====================

  private handleDown(pointer: Phaser.Input.Pointer): void {
    if (this.active === 'tunnel') {
      this.swipeStart = { x: pointer.worldX, y: pointer.worldY };
    } else if (this.active === 'hoop') {
      this.tryHoop();
    }
  }

  private handleUp(pointer: Phaser.Input.Pointer): void {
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

  // ==================== 蹺蹺板 ====================

  private updateSeesaw(delta: number): void {
    const dt = delta / 1000;
    // 每 0.8～1.4 秒換一次漂移方向，越後面越不穩；不操作的話約 1 秒就會滑出平衡區
    this.driftTimer -= delta;
    if (this.driftTimer <= 0) {
      this.driftDir = Math.random() < 0.5 ? -1 : 1;
      this.driftTimer = Phaser.Math.Between(800, 1400);
    }
    const driftForce = 1.8 + this.stationIndex * 0.15;

    // 按住左半往左推、右半往右推（用來把指針拉回中間）
    let push = 0;
    const pointer = this.input.activePointer;
    if (pointer.isDown) push = pointer.worldX < GAME_WIDTH / 2 ? -1 : 1;

    this.balanceVel += (this.driftDir * driftForce + push * 4.2) * dt;
    // 以時間計算的阻力（不受幀率影響）
    this.balanceVel *= Math.max(0, 1 - 1.4 * dt);
    this.balance += this.balanceVel * dt;

    if (Math.abs(this.balance) >= 1) {
      this.addMistake('滑下來了！');
      this.balance = 0;
      this.balanceVel = 0;
      this.holdProgressMs = Math.max(0, this.holdProgressMs - 600);
    }

    if (Math.abs(this.balance) <= SEESAW_ZONE) {
      this.holdProgressMs += delta;
    }

    // 更新畫面：板子傾斜、指針、進度、狗狗沿著板子前進
    const progress = Math.min(1, this.holdProgressMs / SEESAW_HOLD_MS);
    const angle = this.balance * 18;
    this.plank?.setAngle(angle);
    this.meterMarker?.setX(OB_X + this.balance * 80);
    this.meterMarker?.setFillStyle(Math.abs(this.balance) <= SEESAW_ZONE ? 0x7bed9f : 0xff6b81);
    this.progressFill?.setSize(Math.max(0, 160 * progress), 6);

    const along = -SEESAW_PLANK / 2 + 10 + (SEESAW_PLANK - 20) * progress;
    const rad = Phaser.Math.DegToRad(angle);
    this.pet.setPosition(OB_X + along * Math.cos(rad), GROUND_Y - 26 + along * Math.sin(rad));
    this.pet.setAngle(angle).setTexture('pet', 3);

    if (progress >= 1) this.clearStation();
  }

  // ==================== 鑽圈 ====================

  private updateHoop(delta: number): void {
    this.hoopPhase += (delta / 1000) * this.hoopSpeed;
    // 指針在 -1～1 之間來回
    const pos = Math.sin(this.hoopPhase);
    this.hoopCursor?.setX(OB_X + pos * (HOOP_BAR_W / 2 - 4));
  }

  private tryHoop(): void {
    const pos = Math.sin(this.hoopPhase);
    if (Math.abs(pos) <= HOOP_ZONE) {
      this.soundManager?.playClick();
      this.clearStation();
    } else {
      this.addMistake('差一點！');
    }
  }

  // ==================== 繪製 ====================

  private buildStation(kind: ObstacleKind): void {
    this.destroyStation();
    const add = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      this.stationObjects.push(obj);
      return obj;
    };

    if (kind === 'tunnel') {
      const g = add(this.add.graphics().setDepth(25));
      g.fillStyle(0x1f1411, 1);
      g.fillRoundedRect(OB_X - 52, GROUND_Y - 50, 104, 52, { tl: 26, tr: 26, bl: 0, br: 0 });
      g.fillStyle(0x3f6fd8, 1);
      g.fillRoundedRect(OB_X - 49, GROUND_Y - 47, 98, 47, { tl: 23, tr: 23, bl: 0, br: 0 });
      g.fillStyle(0x5c8cf0, 1);
      for (let x = OB_X - 40; x < OB_X + 48; x += 16) g.fillRect(x, GROUND_Y - 44, 4, 44);
      g.fillStyle(0x0f1530, 1);
      g.fillEllipse(OB_X - 49, GROUND_Y - 20, 14, 38);
      g.fillEllipse(OB_X + 49, GROUND_Y - 20, 14, 38);
    } else if (kind === 'seesaw') {
      const base = add(this.add.graphics().setDepth(18));
      base.fillStyle(0x6b4226, 1);
      base.fillTriangle(OB_X, GROUND_Y - 26, OB_X - 16, GROUND_Y, OB_X + 16, GROUND_Y);
      const board = this.add.rectangle(0, 0, SEESAW_PLANK, 8, 0xffc36b).setStrokeStyle(2, 0x6b4226);
      this.plank = add(this.add.container(OB_X, GROUND_Y - 26, [board]).setDepth(19));
      // 平衡計：中間綠色區
      add(this.add.rectangle(OB_X, 236, 168, 14, 0x1b1d2e, 0.85).setDepth(30));
      add(this.add.rectangle(OB_X, 236, 160 * SEESAW_ZONE, 10, 0x2e7d4f).setDepth(31));
      this.meterMarker = add(this.add.rectangle(OB_X, 236, 6, 18, 0x7bed9f).setDepth(32));
      add(this.add.rectangle(OB_X - 80, 250, 160, 6, 0x1b1d2e, 0.85).setOrigin(0, 0.5).setDepth(30));
      this.progressFill = add(this.add.rectangle(OB_X - 80, 250, 0, 6, 0xffe680).setOrigin(0, 0.5).setDepth(31));
    } else {
      const g = add(this.add.graphics().setDepth(25));
      // 支架
      g.fillStyle(0x9aa6c9, 1);
      g.fillRect(OB_X + 26, GROUND_Y - 70, 4, 70);
      g.fillRect(OB_X + 18, GROUND_Y - 4, 20, 4);
      // 圈圈畫在狗狗後面，狗狗跳躍時從前方穿過
      add(this.add.ellipse(OB_X + 28, GROUND_Y - 72, 26, 62).setStrokeStyle(5, 0xff6b81).setDepth(15));
      // 時機條
      add(this.add.rectangle(OB_X, 236, HOOP_BAR_W, 14, 0x1b1d2e, 0.85).setDepth(30));
      add(this.add.rectangle(OB_X, 236, HOOP_BAR_W * HOOP_ZONE, 10, 0x2e7d4f).setDepth(31));
      this.hoopCursor = add(this.add.rectangle(OB_X, 236, 5, 20, 0xffe680).setDepth(32));
    }
  }

  private destroyStation(): void {
    this.stationObjects.forEach((o) => o.destroy());
    this.stationObjects = [];
    this.plank = undefined;
    this.meterMarker = undefined;
    this.progressFill = undefined;
    this.hoopCursor = undefined;
  }

  private drawCourseDecor(): void {
    const g = this.add.graphics().setDepth(1);
    // 賽道白線與遠方圍欄
    g.fillStyle(0xffffff, 0.75);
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
    this.popup(OB_X, 170, `🏁 完賽！${(this.elapsedMs() / 1000).toFixed(1)} 秒`, 'coin');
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
