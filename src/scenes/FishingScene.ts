import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, showSceneFloatingText, type FloatingTextTone } from '../game/config';
import { GAME_WIDTH } from '../game/constants';
import { drawParkBackdrop, PARK_PALETTES } from '../game/parkBackdrop';
import { resolveOutdoorTimePeriod } from '../data/encounters';
import { getMiniGameConfig } from '../data/miniGames';
import type { TimePeriod } from '../game/systems/DayNightSystem';
import type { SoundManager } from '../managers/SoundManager';

type CatchShape = 'fish' | 'boot' | 'can' | 'gem' | 'frog';

interface CatchKind {
  name: string;
  emoji: string;
  points: number;
  weight: number;
  /** 浮標下沉後可以點擊的時間 (ms)，越稀有越短 */
  windowMs: number;
  shape: CatchShape;
  color: number;
  rare?: boolean;
}

/** 依現實時段的漁獲表 */
const CATCH_TABLE: Record<TimePeriod, readonly CatchKind[]> = {
  day: [
    { name: '小魚', emoji: '🐟', points: 10, weight: 40, windowMs: 800, shape: 'fish', color: 0x7fb8e6 },
    { name: '鯽魚', emoji: '🐟', points: 15, weight: 25, windowMs: 700, shape: 'fish', color: 0xb0a070 },
    { name: '錦鯉', emoji: '🎏', points: 30, weight: 8, windowMs: 520, shape: 'fish', color: 0xff8a3d, rare: true },
    { name: '舊靴子', emoji: '👢', points: 2, weight: 15, windowMs: 900, shape: 'boot', color: 0x6d4c41 },
    { name: '空罐頭', emoji: '🥫', points: 2, weight: 12, windowMs: 900, shape: 'can', color: 0x9aa6c9 }
  ],
  dusk: [
    { name: '小魚', emoji: '🐟', points: 10, weight: 35, windowMs: 800, shape: 'fish', color: 0x7fb8e6 },
    { name: '鯽魚', emoji: '🐟', points: 15, weight: 25, windowMs: 700, shape: 'fish', color: 0xb0a070 },
    { name: '青蛙', emoji: '🐸', points: 12, weight: 12, windowMs: 650, shape: 'frog', color: 0x6fcf6f },
    { name: '錦鯉', emoji: '🎏', points: 30, weight: 14, windowMs: 520, shape: 'fish', color: 0xff8a3d, rare: true },
    { name: '舊靴子', emoji: '👢', points: 2, weight: 14, windowMs: 900, shape: 'boot', color: 0x6d4c41 }
  ],
  night: [
    { name: '小魚', emoji: '🐟', points: 10, weight: 30, windowMs: 800, shape: 'fish', color: 0x7fb8e6 },
    { name: '鯰魚', emoji: '🐟', points: 20, weight: 25, windowMs: 650, shape: 'fish', color: 0x5d6b7a },
    { name: '發光魚', emoji: '✨', points: 45, weight: 9, windowMs: 460, shape: 'fish', color: 0x7cf2e2, rare: true },
    { name: '月光寶石', emoji: '💎', points: 60, weight: 5, windowMs: 400, shape: 'gem', color: 0xb8a6ff, rare: true },
    { name: '舊靴子', emoji: '👢', points: 2, weight: 14, windowMs: 900, shape: 'boot', color: 0x6d4c41 },
    { name: '空罐頭', emoji: '🥫', points: 2, weight: 10, windowMs: 900, shape: 'can', color: 0x9aa6c9 }
  ]
};

type BobberState = 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling';

const GAME_ID = 'fishing' as const;
const GRASS_TOP = 250;
const WATER_TOP = 292;
const DOCK_RIGHT = 118;
const PET_X = 86;
const PET_Y = 300;
const ROD_TIP = { x: 168, y: 206 };
const BOBBER_Y = 336;
const BUCKET = { x: 34, y: 300 };

/**
 * 池塘釣魚（限時 45 秒）
 * - 拋竿後浮標會偶爾輕輕抖動（假動作），真正咬鉤時會整個沉下去並出現水花
 * - 沉下去的瞬間點畫面就能釣起來，太早點會把魚嚇跑，太晚魚會溜走
 * - 漁獲依現實時段不同：夜晚才有發光魚和月光寶石，越稀有可點擊的時間越短
 */
export class FishingScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private period: TimePeriod = 'day';
  private pet!: Phaser.GameObjects.Sprite;
  private bobber!: Phaser.GameObjects.Container;
  private line!: Phaser.GameObjects.Graphics;
  private bobberX = 240;
  private bobberBaseY = BOBBER_Y;

  private state: BobberState = 'idle';
  private currentCatch: CatchKind | null = null;
  private stateTimers: Phaser.Time.TimerEvent[] = [];
  private bobTween?: Phaser.Tweens.Tween;

  private score = 0;
  private catches = 0;
  private timeLeft = 45;
  private isGameOver = false;
  private countdownEvent?: Phaser.Time.TimerEvent;

  constructor() {
    super({ key: 'FishingScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.period = resolveOutdoorTimePeriod();
    this.state = 'idle';
    this.currentCatch = null;
    this.stateTimers = [];
    this.score = 0;
    this.catches = 0;
    this.timeLeft = getMiniGameConfig(GAME_ID).durationSec;
    this.isGameOver = false;

    this.game.events.emit('minigame-state', true, GAME_ID);
    this.emitHud();

    drawParkBackdrop(this, this.period, GRASS_TOP);
    this.drawPond();

    // 狗狗坐在碼頭上，面向池塘
    this.pet = this.add.sprite(PET_X, PET_Y, 'pet', 2).setOrigin(0.5, 1).setScale(0.3).setDepth(20);
    attachOutfitLayer(this, this.pet);
    this.drawRod();

    this.line = this.add.graphics().setDepth(19);
    this.bobber = this.createBobber();
    this.bobber.setVisible(false);

    this.input.on('pointerdown', this.handleTap, this);
    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.countdownEvent?.remove();
      this.clearStateTimers();
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });

    this.countdownEvent = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.isGameOver) return;
        this.timeLeft = Math.max(0, this.timeLeft - 1);
        this.emitHud();
        if (this.timeLeft <= 5 && this.timeLeft > 0) this.soundManager?.playClick();
        if (this.timeLeft <= 0) this.finishGame();
      }
    });

    this.time.delayedCall(500, () => this.cast());
  }

  update(): void {
    // 釣線：竿尖 → 浮標（自然下垂）
    this.line.clear();
    if (!this.bobber.visible) return;
    this.line.lineStyle(1, 0xfdf6e3, 0.85);
    const midX = (ROD_TIP.x + this.bobber.x) / 2;
    const midY = Math.max(ROD_TIP.y, this.bobber.y) + 18;
    const curve = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(ROD_TIP.x, ROD_TIP.y),
      new Phaser.Math.Vector2(midX, midY),
      new Phaser.Math.Vector2(this.bobber.x, this.bobber.y - 6)
    );
    curve.draw(this.line, 16);
  }

  // ==================== 拋竿 / 等待 / 咬鉤 ====================

  private cast(): void {
    if (this.isGameOver) return;
    this.clearStateTimers();
    this.state = 'casting';
    this.currentCatch = null;
    this.bobberX = Phaser.Math.Between(190, 320);
    this.bobberBaseY = BOBBER_Y + Phaser.Math.Between(-8, 22);

    this.bobber.setVisible(true).setPosition(ROD_TIP.x, ROD_TIP.y).setAlpha(1);
    this.soundManager?.playClick();
    this.tweens.add({
      targets: this.bobber,
      x: this.bobberX,
      duration: 420,
      ease: 'Linear'
    });
    this.tweens.add({
      targets: this.bobber,
      y: { from: ROD_TIP.y, to: this.bobberBaseY },
      duration: 420,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.splash(this.bobberX, this.bobberBaseY, 0.6);
        this.startWaiting();
      }
    });
  }

  private startWaiting(): void {
    if (this.isGameOver) return;
    this.state = 'waiting';
    this.startBobbing();

    // 等待期間偶爾假抖動，考驗耐心
    this.stateTimers.push(
      this.time.addEvent({
        delay: 650,
        loop: true,
        callback: () => {
          if (this.state === 'waiting' && Math.random() < 0.35) this.nibble();
        }
      })
    );
    this.stateTimers.push(this.time.delayedCall(Phaser.Math.Between(1300, 3800), () => this.bite()));
  }

  private startBobbing(): void {
    this.bobTween?.stop();
    this.bobber.setY(this.bobberBaseY);
    this.bobTween = this.tweens.add({
      targets: this.bobber,
      y: this.bobberBaseY + 2,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  private nibble(): void {
    this.bobTween?.pause();
    this.tweens.add({
      targets: this.bobber,
      y: this.bobberBaseY + 4,
      duration: 70,
      yoyo: true,
      onComplete: () => this.bobTween?.resume()
    });
  }

  private bite(): void {
    if (this.isGameOver || this.state !== 'waiting') return;
    this.clearStateTimers();
    const kind = this.pickCatch();
    this.currentCatch = kind;
    this.state = 'bite';

    this.bobTween?.stop();
    this.tweens.add({ targets: this.bobber, y: this.bobberBaseY + 12, duration: 90, ease: 'Quad.easeIn' });
    this.splash(this.bobberX, this.bobberBaseY, kind.rare ? 1.3 : 1);
    this.soundManager?.playAlert();
    this.popup(this.bobberX, this.bobberBaseY - 40, kind.rare ? '‼️' : '❗', kind.rare ? 'coin' : 'good');

    this.stateTimers.push(
      this.time.delayedCall(kind.windowMs, () => {
        if (this.state !== 'bite') return;
        this.popup(this.bobberX, this.bobberBaseY - 30, '溜走了…', 'warn');
        this.soundManager?.playWhine();
        this.retract(700);
      })
    );
  }

  private pickCatch(): CatchKind {
    const table = CATCH_TABLE[this.period];
    const total = table.reduce((sum, k) => sum + k.weight, 0);
    let roll = Math.random() * total;
    for (const k of table) {
      roll -= k.weight;
      if (roll <= 0) return k;
    }
    return table[0];
  }

  private handleTap(): void {
    if (this.isGameOver) return;
    if (this.state === 'waiting') {
      this.clearStateTimers();
      this.popup(this.bobberX, this.bobberBaseY - 30, '太早了！魚被嚇跑', 'warn');
      this.soundManager?.playGrowl();
      this.retract(900);
    } else if (this.state === 'bite' && this.currentCatch) {
      this.reelIn(this.currentCatch);
    }
  }

  /** 收線後隔一段時間再拋竿 */
  private retract(delayMs: number): void {
    this.clearStateTimers();
    this.state = 'idle';
    this.bobTween?.stop();
    this.tweens.add({
      targets: this.bobber,
      x: ROD_TIP.x,
      y: ROD_TIP.y,
      alpha: 0.4,
      duration: 260,
      onComplete: () => this.bobber.setVisible(false)
    });
    this.stateTimers.push(this.time.delayedCall(delayMs, () => this.cast()));
  }

  private reelIn(kind: CatchKind): void {
    this.clearStateTimers();
    this.state = 'reeling';
    this.bobTween?.stop();
    this.bobber.setVisible(false);
    this.splash(this.bobberX, this.bobberBaseY, 1.2);

    this.score += kind.points;
    this.catches += 1;
    this.emitHud();
    if (kind.points >= 20) this.soundManager?.playHappyBark();
    else if (kind.points <= 2) this.soundManager?.playWhine();
    else this.soundManager?.playBark();
    this.pet.setTexture('pet', 1);

    // 漁獲以拋物線飛進碼頭上的水桶
    const item = this.createCatchSprite(kind).setPosition(this.bobberX, this.bobberBaseY);
    const tween = { t: 0 };
    const sx = this.bobberX;
    const sy = this.bobberBaseY;
    this.tweens.add({
      targets: tween,
      t: 1,
      duration: 650,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        item.setPosition(
          Phaser.Math.Linear(sx, BUCKET.x, tween.t),
          Phaser.Math.Linear(sy, BUCKET.y - 14, tween.t) - Math.sin(Math.PI * tween.t) * 110
        );
        item.setAngle(tween.t * 360);
      },
      onComplete: () => item.destroy()
    });
    this.popup(this.bobberX, this.bobberBaseY - 60, `${kind.emoji} ${kind.name} +${kind.points}`, kind.rare ? 'coin' : 'good');

    this.stateTimers.push(
      this.time.delayedCall(800, () => {
        this.pet.setTexture('pet', 2);
        this.cast();
      })
    );
  }

  private clearStateTimers(): void {
    this.stateTimers.forEach((t) => t.remove());
    this.stateTimers = [];
  }

  // ==================== 繪製 ====================

  private drawPond(): void {
    const p = PARK_PALETTES[this.period];
    const g = this.add.graphics().setDepth(2);
    // 池塘（延伸到畫面外，任何比例都填滿）
    g.fillStyle(p.grassEdge, 1);
    g.fillRect(-240, WATER_TOP - 4, GAME_WIDTH + 480, 4);
    g.fillStyle(p.water, 1);
    g.fillRect(-240, WATER_TOP, GAME_WIDTH + 480, 500);
    g.fillStyle(p.waterLight, 0.55);
    for (let y = WATER_TOP + 14; y < WATER_TOP + 300; y += 26) {
      for (let x = -240 + ((y / 26) % 2) * 40; x < GAME_WIDTH + 240; x += 90) {
        g.fillRect(x, y, 26, 2);
      }
    }
    // 荷葉
    g.fillStyle(0x3f9b5a, 1);
    g.fillEllipse(300, 410, 46, 14);
    g.fillEllipse(170, 430, 34, 10);

    // 木頭碼頭
    const dock = this.add.graphics().setDepth(10);
    dock.fillStyle(0x5d3a1f, 1);
    dock.fillRect(-240, PET_Y - 4, DOCK_RIGHT + 240, 16);
    dock.fillStyle(0x8d5d38, 1);
    for (let x = -240; x < DOCK_RIGHT; x += 18) {
      dock.fillRect(x + 1, PET_Y - 2, 16, 10);
    }
    dock.fillStyle(0x4a2e18, 1);
    dock.fillRect(DOCK_RIGHT - 14, PET_Y + 12, 8, 40);
    dock.fillRect(30, PET_Y + 12, 8, 40);

    // 水桶
    const bucket = this.add.graphics().setDepth(21);
    bucket.fillStyle(0x1f1411, 1);
    bucket.fillRect(BUCKET.x - 14, BUCKET.y - 22, 28, 22);
    bucket.fillStyle(0x9aa6c9, 1);
    bucket.fillRect(BUCKET.x - 12, BUCKET.y - 20, 24, 18);
    bucket.fillStyle(0x6d7aa3, 1);
    bucket.fillRect(BUCKET.x - 12, BUCKET.y - 20, 24, 4);
  }

  private drawRod(): void {
    const g = this.add.graphics().setDepth(22);
    g.lineStyle(3, 0x8d5d38, 1);
    g.lineBetween(PET_X + 14, PET_Y - 30, ROD_TIP.x, ROD_TIP.y);
    g.fillStyle(0x3e2723, 1);
    g.fillRect(PET_X + 12, PET_Y - 32, 6, 6);
  }

  private createBobber(): Phaser.GameObjects.Container {
    const bottom = this.add.circle(0, 0, 6, 0xffffff).setStrokeStyle(1.5, 0x1f1411);
    const top = this.add.rectangle(0, -3, 12, 6, 0xff4d5a);
    const stick = this.add.rectangle(0, -8, 2, 5, 0x1f1411);
    return this.add.container(ROD_TIP.x, ROD_TIP.y, [bottom, top, stick]).setDepth(18);
  }

  private createCatchSprite(kind: CatchKind): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    const c = kind.color;
    if (kind.shape === 'fish') {
      g.fillStyle(c, 1);
      g.fillEllipse(0, 0, 26, 12);
      g.fillTriangle(10, 0, 20, -7, 20, 7);
      g.fillStyle(0x1f1411, 1);
      g.fillRect(-8, -2, 3, 3);
    } else if (kind.shape === 'boot') {
      g.fillStyle(c, 1);
      g.fillRect(-6, -12, 10, 18);
      g.fillRect(-6, 2, 18, 8);
    } else if (kind.shape === 'can') {
      g.fillStyle(c, 1);
      g.fillRect(-7, -10, 14, 20);
      g.fillStyle(0xff6b81, 1);
      g.fillRect(-7, -3, 14, 6);
    } else if (kind.shape === 'frog') {
      g.fillStyle(c, 1);
      g.fillEllipse(0, 2, 22, 14);
      g.fillCircle(-6, -6, 4);
      g.fillCircle(6, -6, 4);
      g.fillStyle(0x1f1411, 1);
      g.fillRect(-7, -7, 2, 2);
      g.fillRect(5, -7, 2, 2);
    } else {
      g.fillStyle(c, 1);
      g.fillTriangle(0, -12, 10, 0, -10, 0);
      g.fillTriangle(-10, 0, 10, 0, 0, 12);
      g.fillStyle(0xffffff, 0.8);
      g.fillRect(-3, -6, 3, 3);
    }
    return this.add.container(0, 0, [g]).setDepth(40);
  }

  private splash(x: number, y: number, size: number): void {
    const ring = this.add.ellipse(x, y + 4, 16 * size, 6 * size).setStrokeStyle(2, 0xffffff, 0.9).setDepth(17);
    this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
    for (let i = 0; i < 5; i++) {
      const drop = this.add.rectangle(x, y, 3, 3, 0xdff6ff).setDepth(17);
      this.tweens.add({
        targets: drop,
        x: x + Phaser.Math.Between(-16, 16) * size,
        y: y - Phaser.Math.Between(8, 20) * size,
        alpha: 0,
        duration: 320,
        ease: 'Quad.easeOut',
        onComplete: () => drop.destroy()
      });
    }
  }

  // ==================== HUD / 結算 ====================

  private emitHud(): void {
    this.game.events.emit('minigame-hud-update', {
      timeLeft: this.timeLeft,
      score: this.score,
      extra: `🪣 ${this.catches}`
    });
  }

  private popup(x: number, y: number, text: string, tone: FloatingTextTone): void {
    showSceneFloatingText(this, x, y, text, tone);
  }

  private finishGame(): void {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.clearStateTimers();
    this.countdownEvent?.remove();
    this.bobTween?.stop();
    const summary = this.petManager.applyMiniGameReward(GAME_ID, this.score);
    if (this.catches > 0) this.soundManager?.playHappyBark();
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
