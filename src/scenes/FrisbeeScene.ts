import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, showSceneFloatingText, type FloatingTextTone } from '../game/config';
import { GAME_WIDTH } from '../game/constants';
import { drawParkBackdrop } from '../game/parkBackdrop';
import { resolveOutdoorTimePeriod } from '../data/encounters';
import type { SoundManager } from '../managers/SoundManager';

const GAME_ID = 'frisbee' as const;
const THROWS = 10;
const GROUND_Y = 380;
const GRASS_TOP = 300;
const START_X = 30;
const START_Y = 330;
const DOG_HOME_X = 64;
const FIELD_RIGHT = 346;
const GRAVITY = 260;
const MIN_SPEED = 120;
const MAX_SPEED = 300;
/** 拖曳多長算全力 */
const FULL_POWER_DRAG = 160;
const PERFECT_RADIUS = 8;
const HIT_RADIUS = 22;
const PERFECT_POINTS = 50;
const HIT_POINTS = 30;
const PET_SCALE = 0.32;

interface Flight {
  vx: number;
  vy: number;
  wind: number;
  t: number;
  duration: number;
  landX: number;
}

/**
 * 飛盤接力（10 次）
 * - 往右上方滑動丟飛盤：方向決定角度（10°～75°），拖曳長度決定力道，拖曳時顯示預測拋物線（不含風）
 * - 每次隨機出現目標圈與風向；落點離圈心 8px 內 +50、22px 內 +30，其他落在場內依距離 +5～14，出界 0 分
 * - 狗狗會衝去落點跳起來接飛盤
 */
export class FrisbeeScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private pet!: Phaser.GameObjects.Sprite;
  private disc!: Phaser.GameObjects.Container;
  private discShadow!: Phaser.GameObjects.Ellipse;
  private target!: Phaser.GameObjects.Container;
  /** 場地右邊界（紅白界線 + 小旗子），飛出界時會閃爍 */
  private boundary!: Phaser.GameObjects.Container;
  private aimDots: Phaser.GameObjects.Rectangle[] = [];

  private throwIndex = 0;
  private score = 0;
  private hits = 0;
  private wind = 0;
  private targetX = 220;
  private canThrow = false;
  private dragStart: { x: number; y: number } | null = null;
  private flight: Flight | null = null;
  private isGameOver = false;

  constructor() {
    super({ key: 'FrisbeeScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.throwIndex = 0;
    this.score = 0;
    this.hits = 0;
    this.canThrow = false;
    this.dragStart = null;
    this.flight = null;
    this.isGameOver = false;
    this.aimDots = [];

    this.game.events.emit('minigame-state', true, GAME_ID);

    drawParkBackdrop(this, resolveOutdoorTimePeriod(), GRASS_TOP);
    this.drawField();

    this.target = this.createTarget();
    this.pet = this.add
      .sprite(DOG_HOME_X, GROUND_Y, 'pet', 0)
      .setOrigin(0.5, 1)
      .setScale(PET_SCALE)
      .setDepth(20)
      .play('pet-idle');
    attachOutfitLayer(this, this.pet);

    this.discShadow = this.add.ellipse(START_X, GROUND_Y, 18, 5, 0x000000, 0.25).setDepth(5).setVisible(false);
    this.disc = this.createDisc();
    for (let i = 0; i < 14; i++) {
      this.aimDots.push(this.add.rectangle(0, 0, 4, 4, 0xffffff, 0.85).setDepth(40).setVisible(false));
    }

    this.input.on('pointerdown', this.handleDown, this);
    this.input.on('pointermove', this.handleMove, this);
    this.input.on('pointerup', this.handleUp, this);
    this.input.on('pointerupoutside', this.handleUp, this);

    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });

    this.time.delayedCall(400, () => this.prepareThrow());
  }

  update(_time: number, delta: number): void {
    const f = this.flight;
    if (!f) return;
    f.t = Math.min(f.duration, f.t + delta / 1000);
    const { x, y } = this.positionAt(f, f.t);
    this.disc.setPosition(x, y);
    // 飛盤旋轉：壓扁程度來回變化
    this.disc.setScale(1, 0.55 + Math.abs(Math.sin(f.t * 18)) * 0.25);
    this.discShadow.setPosition(x, GROUND_Y).setScale(Phaser.Math.Clamp(1 - (GROUND_Y - y) / 300, 0.4, 1));
    if (f.t >= f.duration) {
      this.flight = null;
      this.resolveThrow(f);
    }
  }

  // ==================== 每一投 ====================

  private prepareThrow(): void {
    if (this.isGameOver) return;
    // 目標越後面越遠、風越強
    const progress = this.throwIndex / (THROWS - 1);
    this.targetX = Phaser.Math.Between(140, Math.round(230 + progress * 90));
    const maxWind = 20 + progress * 60;
    this.wind = Math.round(Phaser.Math.FloatBetween(-maxWind, maxWind));
    this.target.setX(this.targetX).setScale(0);
    this.tweens.add({ targets: this.target, scale: 1, duration: 220, ease: 'Back.easeOut' });

    this.disc.setPosition(START_X, START_Y).setScale(1, 0.7).setVisible(true);
    this.discShadow.setVisible(false);
    this.pet.setFlipX(false).setTexture('pet', 0).play('pet-idle', true);
    this.canThrow = true;
    this.emitHud();
  }

  private handleDown(pointer: Phaser.Input.Pointer): void {
    if (!this.canThrow) return;
    this.dragStart = { x: pointer.worldX, y: pointer.worldY };
  }

  private handleMove(pointer: Phaser.Input.Pointer): void {
    if (!this.canThrow || !this.dragStart || !pointer.isDown) return;
    const launch = this.computeLaunch(pointer.worldX - this.dragStart.x, pointer.worldY - this.dragStart.y);
    if (!launch) {
      this.aimDots.forEach((d) => d.setVisible(false));
      return;
    }
    // 預測線不含風，玩家要自己判斷風向修正
    const preview: Flight = { ...launch, wind: 0, t: 0, duration: 0, landX: 0 };
    this.aimDots.forEach((dot, i) => {
      const { x, y } = this.positionAt(preview, (i + 1) * 0.09);
      dot.setPosition(x, y).setVisible(y < GROUND_Y);
    });
  }

  private handleUp(pointer: Phaser.Input.Pointer): void {
    if (!this.canThrow || !this.dragStart) return;
    const launch = this.computeLaunch(pointer.worldX - this.dragStart.x, pointer.worldY - this.dragStart.y);
    this.dragStart = null;
    this.aimDots.forEach((d) => d.setVisible(false));
    if (!launch) {
      this.popup(GAME_WIDTH / 2, 200, '👉 往右上方滑長一點！', 'warn');
      return;
    }
    this.canThrow = false;
    this.launch(launch.vx, launch.vy);
  }

  /** 拖曳向量 → 初速；往左或太短回傳 null */
  private computeLaunch(dx: number, dy: number): { vx: number; vy: number } | null {
    const len = Math.hypot(dx, dy);
    if (len < 24 || dx <= 4) return null;
    const power = Phaser.Math.Clamp(len / FULL_POWER_DRAG, 0.2, 1);
    const speed = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * power;
    const angle = Phaser.Math.Clamp(Math.atan2(-dy, dx), Phaser.Math.DegToRad(10), Phaser.Math.DegToRad(75));
    return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
  }

  private positionAt(f: Pick<Flight, 'vx' | 'vy' | 'wind'>, t: number): { x: number; y: number } {
    return {
      x: START_X + f.vx * t + 0.5 * f.wind * t * t,
      y: START_Y - f.vy * t + 0.5 * GRAVITY * t * t
    };
  }

  private launch(vx: number, vy: number): void {
    // 解出落地時間：START_Y - vy t + g t²/2 = GROUND_Y - 10（狗狗在半空接住的高度）
    const catchY = GROUND_Y - 10;
    const a = 0.5 * GRAVITY;
    const b = -vy;
    const c = START_Y - catchY;
    const duration = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
    const flight: Flight = { vx, vy, wind: this.wind, t: 0, duration, landX: 0 };
    flight.landX = this.positionAt(flight, duration).x;
    this.flight = flight;

    this.soundManager?.playClick();
    this.discShadow.setVisible(true);
    this.throwIndex += 1;
    this.emitHud();

    // 狗狗衝向落點（最遠到場地邊緣）
    const runTo = Phaser.Math.Clamp(flight.landX, DOG_HOME_X, FIELD_RIGHT);
    this.pet.anims.stop();
    this.pet.setTexture('pet', 3).setFlipX(false);
    this.tweens.add({
      targets: this.pet,
      x: runTo,
      duration: Math.max(300, duration * 1000 - 120),
      ease: 'Sine.easeInOut'
    });
  }

  private resolveThrow(f: Flight): void {
    const out = f.landX > FIELD_RIGHT || f.landX < DOG_HOME_X - 10;
    let points = 0;
    let label = '';
    let tone: FloatingTextTone = 'good';

    if (out) {
      label = '💨 飛出界了…';
      this.flashBoundary();
      tone = 'warn';
      this.soundManager?.playWhine();
      this.pet.setTexture('pet', 6);
      this.tweens.add({ targets: this.disc, x: f.landX + 60, y: GROUND_Y - 4, alpha: 0, duration: 400 });
    } else {
      const dist = Math.abs(f.landX - this.targetX);
      if (dist <= PERFECT_RADIUS) {
        points = PERFECT_POINTS;
        label = `🎯 完美！+${points}`;
        tone = 'coin';
        this.hits += 1;
      } else if (dist <= HIT_RADIUS) {
        points = HIT_POINTS;
        label = `⭕ 命中！+${points}`;
        tone = 'coin';
        this.hits += 1;
      } else {
        points = 5 + Math.min(9, Math.floor(Math.max(0, f.landX - DOG_HOME_X) / 30));
        label = `+${points}`;
      }
      // 狗狗跳起來咬住飛盤
      this.disc.setVisible(false);
      this.pet.setTexture('pet', 1);
      this.tweens.add({ targets: this.pet, y: GROUND_Y - 26, duration: 150, yoyo: true, ease: 'Quad.easeOut' });
      if (points >= HIT_POINTS) this.soundManager?.playHappyBark();
      else this.soundManager?.playBark();
    }

    this.score += points;
    this.discShadow.setVisible(false);
    this.popup(Phaser.Math.Clamp(f.landX, 60, 300), GROUND_Y - 80, label, tone);
    this.emitHud();

    this.time.delayedCall(900, () => {
      if (this.throwIndex >= THROWS) {
        this.finishGame();
        return;
      }
      // 叼著飛盤跑回來
      this.pet.setTexture('pet', 3).setFlipX(true);
      this.disc.setAlpha(1);
      this.tweens.add({
        targets: this.pet,
        x: DOG_HOME_X,
        duration: Math.max(250, Math.abs(this.pet.x - DOG_HOME_X) * 2.2),
        ease: 'Sine.easeInOut',
        onComplete: () => this.prepareThrow()
      });
    });
  }

  // ==================== 繪製 ====================

  private drawField(): void {
    const g = this.add.graphics().setDepth(1);
    // 距離標記木樁（每 60px 一根）
    for (let x = 120; x <= 300; x += 60) {
      g.fillStyle(0x6b4226, 1);
      g.fillRect(x - 2, GROUND_Y - 18, 4, 20);
      g.fillStyle(0xfdf6e3, 1);
      g.fillRect(x - 5, GROUND_Y - 22, 10, 6);
    }
    this.boundary = this.createBoundary();
  }

  /** 紅白相間的界線，上方插一支紅旗，一看就知道超過這裡算出界 */
  private createBoundary(): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    const x = 4;
    const top = GRASS_TOP + 16;
    const bottom = GROUND_Y + 60;
    for (let y = top, i = 0; y < bottom; y += 10, i++) {
      g.fillStyle(i % 2 === 0 ? 0xff4d5a : 0xffffff, 1);
      g.fillRect(x, y, 4, 10);
    }
    // 旗桿與三角旗（旗子朝場內飄）
    g.fillStyle(0x3e2723, 1);
    g.fillRect(x + 1, top - 34, 2, 34);
    g.fillStyle(0xff4d5a, 1);
    g.fillTriangle(x + 1, top - 34, x + 1, top - 20, x - 15, top - 27);
    g.fillStyle(0xffffff, 1);
    g.fillRect(x - 7, top - 29, 4, 4);
    return this.add.container(FIELD_RIGHT, 0, [g]).setDepth(3);
  }

  /** 飛出界時讓界線閃三下 */
  private flashBoundary(): void {
    this.tweens.killTweensOf(this.boundary);
    this.boundary.setAlpha(1);
    this.tweens.add({
      targets: this.boundary,
      alpha: 0.15,
      duration: 110,
      yoyo: true,
      repeat: 2,
      onComplete: () => this.boundary.setAlpha(1)
    });
  }

  private createTarget(): Phaser.GameObjects.Container {
    const outer = this.add.ellipse(0, 0, HIT_RADIUS * 2, 14, 0xffe680, 0.35).setStrokeStyle(2, 0xffe680);
    const inner = this.add.ellipse(0, 0, PERFECT_RADIUS * 2 + 4, 7, 0xff6b81, 0.9);
    const flagPole = this.add.rectangle(HIT_RADIUS - 2, -18, 2, 32, 0xfdf6e3);
    const flag = this.add.triangle(HIT_RADIUS + 6, -30, 0, 0, 14, 5, 0, 10, 0xff6b81);
    return this.add.container(this.targetX, GROUND_Y, [outer, inner, flagPole, flag]).setDepth(4);
  }

  private createDisc(): Phaser.GameObjects.Container {
    const body = this.add.ellipse(0, 0, 22, 22, 0xff5a5f).setStrokeStyle(2, 0x7a1f22);
    const ring = this.add.ellipse(0, 0, 12, 12, 0xffd0d1);
    return this.add.container(START_X, START_Y, [body, ring]).setDepth(30);
  }

  // ==================== HUD / 結算 ====================

  private emitHud(): void {
    const arrows = Math.min(3, Math.ceil(Math.abs(this.wind) / 25));
    const windText = arrows === 0 ? '無風' : this.wind > 0 ? `💨${'→'.repeat(arrows)}` : `${'←'.repeat(arrows)}💨`;
    this.game.events.emit('minigame-hud-update', {
      score: this.score,
      extra: `🥏 ${Math.min(this.throwIndex + (this.canThrow ? 1 : 0), THROWS)}/${THROWS}　${windText}`
    });
  }

  private popup(x: number, y: number, text: string, tone: FloatingTextTone): void {
    showSceneFloatingText(this, x, y, text, tone);
  }

  private finishGame(): void {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.canThrow = false;
    const summary = this.petManager.applyMiniGameReward(GAME_ID, this.score);
    if (this.hits > 0) this.soundManager?.playHappyBark();
    else this.soundManager?.playWhine();
    this.game.events.emit('minigame-result', summary);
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
