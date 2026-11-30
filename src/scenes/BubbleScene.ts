import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, GAME_HEIGHT, GAME_WIDTH } from '../game/config';
import type { SoundManager } from '../managers/SoundManager';
import { getMiniGameConfig } from '../data/miniGames';

interface Bubble {
  obj: Phaser.GameObjects.Container;
  radius: number;
  speed: number;
  golden: boolean;
  baseX: number;
  swayPhase: number;
  swayAmp: number;
}

interface Flea {
  obj: Phaser.GameObjects.Container;
  speed: number;
  hopPhase: number;
  dragging: boolean;
  grabX: number;
  grabY: number;
}

const GAME_ID = 'bubble' as const;
const BUBBLE_POINTS = 5;
const GOLDEN_POINTS = 20;
const FLEA_POINTS = 15;
const FLEA_BITE_PENALTY = 10;
/** 連續點破的間隔上限 (ms) */
const COMBO_WINDOW_MS = 600;
/** 拖動多遠放手就算把跳蚤甩出去 */
const FLEA_FLICK_DISTANCE = 70;

/**
 * 泡泡戳戳樂（限時 20 秒）
 * - 泡泡從浴缸往上飄：一般 +5、金色 +20，0.6 秒內連續點破可提高倍率
 * - 跳蚤從畫面邊緣爬向狗狗，按住拖走甩出去 +15；被牠爬到身上 -10
 * - HUD 與結算沿用接骨頭的原生 DOM 介面（minigame-* 事件）
 */
export class BubbleScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private pet!: Phaser.GameObjects.Sprite;
  private bubbles: Bubble[] = [];
  private fleas: Flea[] = [];
  private draggingFlea: Flea | null = null;

  private score = 0;
  private timeLeft = 20;
  private isGameOver = false;
  private combo = 0;
  private lastPopAt = -Infinity;

  private countdownEvent?: Phaser.Time.TimerEvent;
  private bubbleSpawnEvent?: Phaser.Time.TimerEvent;
  private fleaSpawnEvent?: Phaser.Time.TimerEvent;

  private readonly petX = GAME_WIDTH / 2;
  private readonly petY = 404;
  private readonly petScale = 0.43;
  /** 跳蚤的目標點（狗狗身體中央） */
  private readonly biteX = GAME_WIDTH / 2;
  private readonly biteY = 330;
  private readonly tubTopY = 352;

  constructor() {
    super({ key: 'BubbleScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.score = 0;
    this.timeLeft = getMiniGameConfig(GAME_ID).durationSec;
    this.isGameOver = false;
    this.combo = 0;
    this.lastPopAt = -Infinity;
    this.bubbles = [];
    this.fleas = [];
    this.draggingFlea = null;

    this.game.events.emit('minigame-state', true, GAME_ID);
    this.emitHud();

    this.buildBathroom();

    this.pet = this.add
      .sprite(this.petX, this.petY, 'pet', 0)
      .setOrigin(0.5, 1)
      .setScale(this.petScale)
      .setDepth(20)
      .play('pet-idle');
    attachOutfitLayer(this, this.pet);

    this.buildTubFront();
    this.setupControls();

    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);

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

    this.scheduleBubbleSpawn();
    this.fleaSpawnEvent = this.time.addEvent({
      delay: 2300,
      startAt: 900,
      loop: true,
      callback: () => {
        if (!this.isGameOver && this.fleas.length < 3) this.spawnFlea();
      }
    });

    // 開場先冒一串泡泡，馬上有東西可戳
    for (let i = 0; i < 4; i++) {
      this.time.delayedCall(i * 120, () => !this.isGameOver && this.spawnBubble());
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.countdownEvent?.remove();
      this.bubbleSpawnEvent?.remove();
      this.fleaSpawnEvent?.remove();
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });
  }

  update(time: number, delta: number): void {
    if (this.isGameOver) return;
    const dt = delta / 1000;

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.obj.y -= b.speed * dt;
      b.obj.x = b.baseX + Math.sin(time * 0.003 + b.swayPhase) * b.swayAmp;
      if (b.obj.y < -b.radius - 10) {
        b.obj.destroy();
        this.bubbles.splice(i, 1);
      }
    }

    for (let i = this.fleas.length - 1; i >= 0; i--) {
      const f = this.fleas[i];
      if (f.dragging) continue;
      const dx = this.biteX - f.obj.x;
      const dy = this.biteY - f.obj.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 30) {
        this.fleaBites(f);
        this.fleas.splice(i, 1);
        continue;
      }
      f.hopPhase += dt * 12;
      f.obj.x += (dx / dist) * f.speed * dt;
      f.obj.y += (dy / dist) * f.speed * dt;
      // 一跳一跳地前進
      const body = f.obj.list[0] as Phaser.GameObjects.Graphics | undefined;
      if (body) body.y = -Math.abs(Math.sin(f.hopPhase)) * 5;
      f.obj.setScale(dx < 0 ? -1 : 1, 1);
    }

    // 連擊逾時歸零
    if (this.combo > 0 && this.time.now - this.lastPopAt > COMBO_WINDOW_MS) {
      this.combo = 0;
      this.emitHud();
    }
  }

  // ==================== 場景繪製 ====================

  private buildBathroom(): void {
    const g = this.add.graphics().setDepth(0);
    const pad = 240;
    const fullW = GAME_WIDTH + pad * 2;

    // 淺藍磁磚牆
    g.fillStyle(0xa8dcf0, 1);
    g.fillRect(-pad, -pad, fullW, this.tubTopY + pad);
    g.fillStyle(0x93cfe6, 1);
    for (let y = -pad + 30; y < this.tubTopY; y += 30) {
      g.fillRect(-pad, y, fullW, 2);
    }
    for (let y = -pad; y < this.tubTopY; y += 30) {
      const offset = (Math.floor((y + pad) / 30) % 2) * 15;
      for (let x = -pad + offset; x < GAME_WIDTH + pad; x += 30) {
        g.fillRect(x, y, 2, 30);
      }
    }

    // 小窗戶與毛巾架
    g.fillStyle(0x3e2723, 1);
    g.fillRect(36, 60, 68, 56);
    g.fillStyle(0xdff6ff, 1);
    g.fillRect(40, 64, 60, 48);
    g.fillStyle(0x3e2723, 1);
    g.fillRect(68, 64, 4, 48);
    g.fillRect(40, 86, 60, 4);
    g.fillStyle(0x8d6e63, 1);
    g.fillRect(246, 96, 80, 5);
    g.fillStyle(0xff8fab, 1);
    g.fillRect(258, 101, 26, 40);
    g.fillStyle(0xffd166, 1);
    g.fillRect(290, 101, 24, 34);

    // 地板
    g.fillStyle(0xe8d5b5, 1);
    g.fillRect(-pad, this.tubTopY, fullW, GAME_HEIGHT - this.tubTopY + pad);
  }

  /** 浴缸前緣蓋住狗狗下半身，看起來像坐在浴缸裡 */
  private buildTubFront(): void {
    const g = this.add.graphics().setDepth(30);
    const x = 70;
    const w = GAME_WIDTH - 140;
    const top = this.tubTopY + 14;
    // 浴缸裡的泡泡堆
    g.fillStyle(0xffffff, 0.95);
    for (let i = 0; i < 9; i++) {
      g.fillCircle(x + 14 + i * (w - 28) / 8, top - 2, 13 + (i % 3) * 3);
    }
    g.fillStyle(0x1b1d2e, 1);
    g.fillRect(x - 4, top, w + 8, 66);
    g.fillStyle(0xfdfdfd, 1);
    g.fillRect(x, top + 4, w, 58);
    g.fillStyle(0xd7e3ea, 1);
    g.fillRect(x, top + 48, w, 14);
    // 浴缸腳
    g.fillStyle(0xc9a227, 1);
    g.fillRect(x + 8, top + 62, 14, 10);
    g.fillRect(x + w - 22, top + 62, 14, 10);
  }

  // ==================== 泡泡 ====================

  /** 遊戲進度 0（開始）→ 1（結束），用來逐步加快節奏 */
  private getProgress(): number {
    const total = getMiniGameConfig(GAME_ID).durationSec;
    return Phaser.Math.Clamp(1 - this.timeLeft / total, 0, 1);
  }

  private scheduleBubbleSpawn(): void {
    // 越接近結束泡泡冒得越快：420ms → 260ms
    const delay = 420 - this.getProgress() * 160;
    this.bubbleSpawnEvent = this.time.delayedCall(delay, () => {
      if (this.isGameOver) return;
      this.spawnBubble();
      this.scheduleBubbleSpawn();
    });
  }

  private spawnBubble(): void {
    const golden = Math.random() < 0.12;
    const radius = golden ? 14 : Phaser.Math.Between(10, 22);
    const x = Phaser.Math.Between(40, GAME_WIDTH - 40);
    const y = this.tubTopY + 10;

    const obj = this.add.container(x, y).setDepth(40);
    const body = this.add
      .circle(0, 0, radius, golden ? 0xffd84d : 0xd8f3ff, golden ? 0.95 : 0.7)
      .setStrokeStyle(2, golden ? 0xfff3b0 : 0xffffff);
    const shine = this.add.rectangle(-radius * 0.4, -radius * 0.4, Math.max(3, radius * 0.3), Math.max(3, radius * 0.3), 0xffffff, 0.9);
    obj.add([body, shine]);

    if (golden) {
      this.tweens.add({ targets: body, alpha: 0.7, duration: 220, yoyo: true, repeat: -1 });
    }

    // 小泡泡飄比較快
    const speed = (golden ? 95 : 55 + (22 - radius) * 4) * (1 + this.getProgress() * 0.5);
    this.bubbles.push({
      obj,
      radius,
      speed,
      golden,
      baseX: x,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 6 + Math.random() * 10
    });
  }

  private popBubble(index: number): void {
    const b = this.bubbles[index];
    this.bubbles.splice(index, 1);

    const now = this.time.now;
    this.combo = now - this.lastPopAt <= COMBO_WINDOW_MS ? this.combo + 1 : 1;
    this.lastPopAt = now;
    const multiplier = this.getComboMultiplier();
    const points = Math.round((b.golden ? GOLDEN_POINTS : BUBBLE_POINTS) * multiplier);
    this.score += points;

    this.soundManager?.playPop(b.golden);
    if (b.golden) this.soundManager?.playHappyBark();
    this.spawnPopBurst(b.obj.x, b.obj.y, b.radius, b.golden);
    this.spawnScorePopup(b.obj.x, b.obj.y, `+${points}`, b.golden ? '#ffe680' : '#ffffff');
    b.obj.destroy();
    this.emitHud();
  }

  private getComboMultiplier(): number {
    if (this.combo >= 10) return 2;
    if (this.combo >= 6) return 1.5;
    if (this.combo >= 3) return 1.2;
    return 1;
  }

  private spawnPopBurst(x: number, y: number, radius: number, golden: boolean): void {
    const color = golden ? 0xffe680 : 0xffffff;
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI * 2 * i) / 6;
      const dot = this.add.rectangle(x, y, 4, 4, color).setDepth(45);
      this.tweens.add({
        targets: dot,
        x: x + Math.cos(angle) * (radius + 12),
        y: y + Math.sin(angle) * (radius + 12),
        alpha: 0,
        duration: 260,
        ease: 'Cubic.easeOut',
        onComplete: () => dot.destroy()
      });
    }
  }

  // ==================== 跳蚤 ====================

  private spawnFlea(): void {
    // 從左右邊緣或上方隨機位置出現
    const side = Phaser.Math.Between(0, 2);
    const x = side === 0 ? 12 : side === 1 ? GAME_WIDTH - 12 : Phaser.Math.Between(30, GAME_WIDTH - 30);
    const y = side === 2 ? 60 : Phaser.Math.Between(120, 300);

    const obj = this.add.container(x, y).setDepth(42);
    const g = this.add.graphics();
    // 4×4 像素跳蚤身體 + 腳
    g.fillStyle(0x3b2416, 1);
    g.fillRect(-4, -4, 8, 6);
    g.fillRect(-6, -2, 2, 2);
    g.fillStyle(0x1b1d2e, 1);
    g.fillRect(-5, 2, 2, 3);
    g.fillRect(-1, 2, 2, 3);
    g.fillRect(3, 2, 2, 3);
    g.fillStyle(0xff6b81, 1);
    g.fillRect(-6, -4, 2, 2);
    obj.add(g);
    obj.setSize(32, 32);

    this.fleas.push({
      obj,
      speed: 26 + Math.random() * 10 + this.getProgress() * 16,
      hopPhase: Math.random() * Math.PI,
      dragging: false,
      grabX: x,
      grabY: y
    });
  }

  private fleaBites(f: Flea): void {
    f.obj.destroy();
    this.score = Math.max(0, this.score - FLEA_BITE_PENALTY);
    this.combo = 0;
    this.soundManager?.playWhine();
    this.cameras.main.shake(180, 0.01);
    this.spawnScorePopup(this.biteX, this.biteY - 20, `-${FLEA_BITE_PENALTY}`, '#ff6b81');
    this.tweens.add({
      targets: this.pet,
      angle: { from: -6, to: 6 },
      duration: 70,
      yoyo: true,
      repeat: 3,
      onComplete: () => this.pet.setAngle(0)
    });
    this.emitHud();
  }

  private flickFlea(f: Flea, dirX: number, dirY: number): void {
    const idx = this.fleas.indexOf(f);
    if (idx >= 0) this.fleas.splice(idx, 1);
    this.score += FLEA_POINTS;
    this.soundManager?.playSqueak();
    this.spawnScorePopup(f.obj.x, f.obj.y, `+${FLEA_POINTS}`, '#7bed9f');
    const len = Math.hypot(dirX, dirY) || 1;
    this.tweens.add({
      targets: f.obj,
      x: f.obj.x + (dirX / len) * 260,
      y: f.obj.y + (dirY / len) * 260,
      angle: 540,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => f.obj.destroy()
    });
    this.emitHud();
  }

  // ==================== 觸控 ====================

  private setupControls(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isGameOver) return;
      const px = pointer.worldX;
      const py = pointer.worldY;

      // 跳蚤優先：觸控判定放寬到 22px，手指比較好抓
      const flea = this.findNearest(this.fleas, px, py, 22);
      if (flea) {
        flea.dragging = true;
        flea.grabX = flea.obj.x;
        flea.grabY = flea.obj.y;
        this.draggingFlea = flea;
        this.soundManager?.playClick();
        return;
      }

      // 由最上層（最新）的泡泡往下找第一個點中的
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        if (Phaser.Math.Distance.Between(px, py, b.obj.x, b.obj.y) <= b.radius + 8) {
          this.popBubble(i);
          return;
        }
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isGameOver || !this.draggingFlea || !pointer.isDown) return;
      this.draggingFlea.obj.setPosition(pointer.worldX, pointer.worldY);
    });

    const release = (): void => {
      const f = this.draggingFlea;
      this.draggingFlea = null;
      if (!f || this.isGameOver) return;
      f.dragging = false;
      const dx = f.obj.x - f.grabX;
      const dy = f.obj.y - f.grabY;
      if (Math.hypot(dx, dy) >= FLEA_FLICK_DISTANCE) {
        this.flickFlea(f, dx, dy);
      }
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
  }

  private findNearest<T extends { obj: Phaser.GameObjects.Container }>(
    list: T[],
    px: number,
    py: number,
    maxDist: number
  ): T | null {
    let best: T | null = null;
    let bestDist = maxDist;
    for (const item of list) {
      const d = Phaser.Math.Distance.Between(px, py, item.obj.x, item.obj.y);
      if (d <= bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  // ==================== HUD / 結算 ====================

  private emitHud(): void {
    const multiplier = this.getComboMultiplier();
    this.game.events.emit('minigame-hud-update', {
      timeLeft: this.timeLeft,
      score: this.score,
      extra: multiplier > 1 ? `🔥 ×${multiplier}` : ''
    });
  }

  private spawnScorePopup(x: number, y: number, label: string, color: string): void {
    const txt = this.add
      .text(x, y, label, {
        fontFamily: '"Courier New", monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#0b0d17',
        strokeThickness: 4,
        resolution: 2
      })
      .setOrigin(0.5)
      .setDepth(60);
    this.tweens.add({
      targets: txt,
      y: y - 34,
      alpha: 0,
      duration: 600,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy()
    });
  }

  private finishGame(): void {
    this.isGameOver = true;
    this.draggingFlea = null;
    this.countdownEvent?.remove();
    this.bubbleSpawnEvent?.remove();
    this.fleaSpawnEvent?.remove();

    this.bubbles.forEach((b) => b.obj.destroy());
    this.fleas.forEach((f) => f.obj.destroy());
    this.bubbles = [];
    this.fleas = [];

    const summary = this.petManager.applyMiniGameReward(GAME_ID, this.score);
    if (this.score > 0) this.soundManager?.playHappyBark();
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
