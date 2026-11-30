import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import {
  bindResponsiveCamera,
  GAME_HEIGHT,
  GAME_WIDTH,
  showSceneFloatingText,
  type FloatingTextTone
} from '../game/config';
import type { SoundManager } from '../managers/SoundManager';

interface RoundConfig {
  boxes: number;
  swaps: number;
  /** 每次交換的時間 (ms) */
  swapMs: number;
}

interface Box {
  container: Phaser.GameObjects.Container;
  lid: Phaser.GameObjects.Graphics;
  /** 點擊範圍：比箱子稍寬，並涵蓋上方一點空間，手指比較好點 */
  hitZone: Phaser.GameObjects.Zone;
  hasDog: boolean;
}

const GAME_ID = 'shell' as const;
const ROUNDS: readonly RoundConfig[] = [
  { boxes: 3, swaps: 4, swapMs: 450 },
  { boxes: 3, swaps: 6, swapMs: 380 },
  { boxes: 4, swaps: 7, swapMs: 340 },
  { boxes: 4, swaps: 9, swapMs: 300 },
  { boxes: 5, swaps: 10, swapMs: 260 }
];
const CORRECT_POINTS = 20;
const STREAK_BONUS = 10;
const PERFECT_BONUS = 50;

const BOX_W = 62;
const BOX_H = 50;
/** 箱子底部基準線 */
const BOX_BOTTOM = 300;
/** 交換時弧線的高度 */
const SWAP_ARC = 28;
const PET_SCALE = 0.24;

/**
 * 找找小狗（5 回合）
 * - 小狗先從其中一個紙箱跳出來，再躲回去；接著紙箱兩兩以弧線互換位置
 * - 交換結束後點選紙箱：猜對 +20，連續猜對每次再 +10，5 回合全對額外 +50
 * - 猜錯時箱子裡是一顆網球，並打開正確的箱子讓玩家看
 */
export class ShellGameScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private pet!: Phaser.GameObjects.Sprite;
  private boxes: Box[] = [];
  private roundIndex = 0;
  private score = 0;
  private streak = 0;
  private correctCount = 0;
  private canPick = false;
  private isGameOver = false;
  private ball?: Phaser.GameObjects.Sprite;

  constructor() {
    super({ key: 'ShellGameScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.boxes = [];
    this.roundIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.correctCount = 0;
    this.canPick = false;
    this.isGameOver = false;
    this.ball = undefined;

    this.game.events.emit('minigame-state', true, GAME_ID);
    this.emitHud();

    this.buildRoom();

    // 躲在箱子裡的就是自己的狗狗（穿著目前的服裝）；深度低於紙箱，升起時下半身會被箱子擋住
    this.pet = this.add
      .sprite(GAME_WIDTH / 2, BOX_BOTTOM, 'pet', 0)
      .setOrigin(0.5, 1)
      .setScale(PET_SCALE)
      .setDepth(20)
      .setVisible(false);
    attachOutfitLayer(this, this.pet);

    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });

    this.time.delayedCall(500, () => this.startRound());
  }

  // ==================== 回合流程 ====================

  private startRound(): void {
    if (this.isGameOver) return;
    const round = ROUNDS[this.roundIndex];
    this.emitHud();
    this.layoutBoxes(round.boxes);

    const dogBox = Phaser.Utils.Array.GetRandom(this.boxes);
    dogBox.hasDog = true;

    // 第一回合多給一點時間看清楚
    const peekHold = this.roundIndex === 0 ? 1000 : 750;
    this.time.delayedCall(450, () => {
      this.peekDog(dogBox, peekHold, () => {
        this.time.delayedCall(250, () => this.runSwaps(round, round.swaps, () => this.enablePicking()));
      });
    });
  }

  private layoutBoxes(count: number): void {
    this.boxes.forEach((b) => b.container.destroy());
    this.boxes = [];
    const xs = this.getSlotXs(count);
    xs.forEach((x, i) => {
      const box = this.createBox(x);
      this.boxes.push(box);
      box.container.setScale(0);
      this.tweens.add({ targets: box.container, scale: 1, duration: 200, delay: i * 60, ease: 'Back.easeOut' });
    });
  }

  private getSlotXs(count: number): number[] {
    const spacing = count <= 3 ? 100 : count === 4 ? 82 : 68;
    const start = GAME_WIDTH / 2 - ((count - 1) * spacing) / 2;
    return Array.from({ length: count }, (_, i) => start + i * spacing);
  }

  /** 打開箱子讓小狗跳出來，停留 holdMs 後躲回去並關上 */
  private peekDog(box: Box, holdMs: number, onDone: () => void): void {
    this.openLid(box);
    this.soundManager?.playBark();
    this.pet.setPosition(box.container.x, BOX_BOTTOM).setFlipX(Math.random() < 0.5).setVisible(true);
    this.tweens.add({
      targets: this.pet,
      y: BOX_BOTTOM - BOX_H + 6,
      duration: 220,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(holdMs, () => {
          this.tweens.add({
            targets: this.pet,
            y: BOX_BOTTOM,
            duration: 200,
            ease: 'Quad.easeIn',
            onComplete: () => {
              this.pet.setVisible(false);
              this.closeLid(box);
              onDone();
            }
          });
        });
      }
    });
  }

  private runSwaps(round: RoundConfig, remaining: number, onDone: () => void): void {
    if (this.isGameOver) return;
    if (remaining <= 0) {
      onDone();
      return;
    }
    const [a, b] = Phaser.Utils.Array.Shuffle([...this.boxes]).slice(0, 2);
    this.swapBoxes(a, b, round.swapMs, () => this.runSwaps(round, remaining - 1, onDone));
  }

  /** 兩個箱子沿上下兩條弧線交換位置，避免看起來像穿過彼此 */
  private swapBoxes(a: Box, b: Box, duration: number, onDone: () => void): void {
    const ax = a.container.x;
    const bx = b.container.x;
    const tween = { t: 0 };
    this.soundManager?.playClick();
    this.tweens.add({
      targets: tween,
      t: 1,
      duration,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        const arc = Math.sin(Math.PI * tween.t) * SWAP_ARC;
        a.container.setPosition(Phaser.Math.Linear(ax, bx, tween.t), BOX_BOTTOM - arc);
        b.container.setPosition(Phaser.Math.Linear(bx, ax, tween.t), BOX_BOTTOM + arc * 0.5);
        // 往後走的箱子畫在下層
        a.container.setDepth(31);
        b.container.setDepth(30);
      },
      onComplete: () => {
        a.container.setPosition(bx, BOX_BOTTOM).setDepth(30);
        b.container.setPosition(ax, BOX_BOTTOM).setDepth(30);
        onDone();
      }
    });
  }

  private enablePicking(): void {
    if (this.isGameOver) return;
    this.canPick = true;
    this.boxes.forEach((box) => {
      box.hitZone.setInteractive({ useHandCursor: true });
      box.hitZone.once('pointerdown', () => this.handlePick(box));
      // 輕輕晃動提示可以點了
      this.tweens.add({ targets: box.container, angle: { from: -3, to: 3 }, duration: 90, yoyo: true, repeat: 1 });
    });
    showSceneFloatingText(this, GAME_WIDTH / 2, BOX_BOTTOM - BOX_H - 40, '👆 小狗在哪個箱子？', 'coin');
  }

  private handlePick(box: Box): void {
    if (!this.canPick || this.isGameOver) return;
    this.canPick = false;
    this.boxes.forEach((b) => {
      b.hitZone.removeAllListeners('pointerdown');
      b.hitZone.disableInteractive();
    });

    if (box.hasDog) {
      this.streak += 1;
      this.correctCount += 1;
      const points = CORRECT_POINTS + (this.streak - 1) * STREAK_BONUS;
      this.score += points;
      this.emitHud();
      this.soundManager?.playHappyBark();
      this.popup(box.container.x, BOX_BOTTOM - BOX_H - 26, `+${points}`, 'good');
      this.peekDog(box, 700, () => this.nextRound());
      return;
    }

    // 猜錯：打開選的箱子（裡面是網球），再打開正確的箱子
    this.streak = 0;
    this.emitHud();
    this.soundManager?.playWhine();
    this.openLid(box);
    this.ball?.destroy();
    this.ball = this.add
      .sprite(box.container.x, BOX_BOTTOM - BOX_H / 2, 'items', 2)
      .setScale(0.07)
      .setDepth(25);
    this.tweens.add({ targets: this.ball, y: BOX_BOTTOM - BOX_H - 14, duration: 220, ease: 'Back.easeOut' });
    this.popup(box.container.x, BOX_BOTTOM - BOX_H - 30, '是網球…', 'warn');

    const dogBox = this.boxes.find((b) => b.hasDog)!;
    this.time.delayedCall(500, () => {
      this.peekDog(dogBox, 700, () => {
        this.closeLid(box);
        this.ball?.destroy();
        this.ball = undefined;
        this.nextRound();
      });
    });
  }

  private nextRound(): void {
    if (this.isGameOver) return;
    this.roundIndex += 1;
    if (this.roundIndex >= ROUNDS.length) {
      this.time.delayedCall(350, () => this.finishGame());
      return;
    }
    this.time.delayedCall(450, () => this.startRound());
  }

  // ==================== 紙箱繪製 ====================

  private createBox(x: number): Box {
    const body = this.add.graphics();
    const w = BOX_W;
    const h = BOX_H;
    // 外框
    body.fillStyle(0x3e2723, 1);
    body.fillRect(-w / 2 - 2, -h - 2, w + 4, h + 4);
    // 箱身
    body.fillStyle(0xc8955c, 1);
    body.fillRect(-w / 2, -h, w, h);
    body.fillStyle(0xb07d47, 1);
    body.fillRect(-w / 2, -h, w, 6);
    body.fillRect(-w / 2, -8, w, 8);
    // 膠帶與標籤
    body.fillStyle(0xe8d3a8, 1);
    body.fillRect(-5, -h, 10, h);
    body.fillStyle(0xfdf6e3, 1);
    body.fillRect(w / 2 - 20, -h + 14, 14, 10);
    body.fillStyle(0x8d6e63, 1);
    body.fillRect(w / 2 - 18, -h + 17, 10, 2);
    body.fillRect(w / 2 - 18, -h + 20, 7, 2);

    // 蓋子（兩片紙板蓋，以左下角為軸打開）
    const lid = this.add.graphics();
    lid.fillStyle(0x3e2723, 1);
    lid.fillRect(-2, -4, w + 4, 6);
    lid.fillStyle(0xd9a86c, 1);
    lid.fillRect(0, -3, w, 4);
    lid.setPosition(-w / 2, -h);

    const shadow = this.add.ellipse(0, 2, w + 10, 10, 0x000000, 0.22);
    // 寬度不超過 5 個箱子時的間距 (68)，避免相鄰箱子的點擊範圍重疊
    const hitZone = this.add.zone(0, -(h + 24) / 2 + 3, w + 6, h + 30);
    const container = this.add.container(x, BOX_BOTTOM, [shadow, body, lid, hitZone]).setDepth(30);
    return { container, lid, hitZone, hasDog: false };
  }

  private openLid(box: Box): void {
    this.tweens.add({ targets: box.lid, angle: -120, duration: 160, ease: 'Quad.easeOut' });
  }

  private closeLid(box: Box): void {
    this.tweens.add({ targets: box.lid, angle: 0, duration: 140, ease: 'Quad.easeIn' });
  }

  private buildRoom(): void {
    const g = this.add.graphics().setDepth(0);
    const pad = 240;
    const fullW = GAME_WIDTH + pad * 2;
    const floorY = 230;
    // 暖色壁紙與直條紋
    g.fillStyle(0xf3d9b1, 1);
    g.fillRect(-pad, -pad, fullW, floorY + pad);
    g.fillStyle(0xeacb9c, 1);
    for (let x = -pad; x < GAME_WIDTH + pad; x += 24) {
      g.fillRect(x, -pad, 8, floorY + pad);
    }
    // 踢腳板
    g.fillStyle(0x8d6e63, 1);
    g.fillRect(-pad, floorY - 8, fullW, 8);
    // 木地板
    g.fillStyle(0xa47148, 1);
    g.fillRect(-pad, floorY, fullW, GAME_HEIGHT - floorY + pad);
    g.fillStyle(0x8d5d38, 1);
    for (let y = floorY + 18; y < GAME_HEIGHT + pad; y += 18) {
      g.fillRect(-pad, y, fullW, 2);
    }
    // 圓形地毯
    g.fillStyle(0x5c6bc0, 1);
    g.fillEllipse(GAME_WIDTH / 2, BOX_BOTTOM + 4, 380, 70);
    g.fillStyle(0x7986cb, 1);
    g.fillEllipse(GAME_WIDTH / 2, BOX_BOTTOM + 4, 340, 52);
    // 牆上相框
    g.fillStyle(0x5d4037, 1);
    g.fillRect(140, 70, 80, 60);
    g.fillStyle(0xbfe3f5, 1);
    g.fillRect(146, 76, 68, 48);
    g.fillStyle(0x6fbf73, 1);
    g.fillRect(146, 106, 68, 18);
    g.fillStyle(0xffe680, 1);
    g.fillRect(196, 82, 10, 10);
  }

  // ==================== HUD / 結算 ====================

  private emitHud(): void {
    const round = Math.min(this.roundIndex + 1, ROUNDS.length);
    this.game.events.emit('minigame-hud-update', {
      score: this.score,
      extra: `📦 第 ${round}/${ROUNDS.length} 回合${this.streak >= 2 ? `　🔥${this.streak} 連對` : ''}`
    });
  }

  private popup(x: number, y: number, text: string, tone: FloatingTextTone): void {
    showSceneFloatingText(this, x, y, text, tone);
  }

  private finishGame(): void {
    if (this.isGameOver) return;
    this.isGameOver = true;

    if (this.correctCount === ROUNDS.length) {
      this.score += PERFECT_BONUS;
      this.emitHud();
      this.soundManager?.playHappy();
      this.popup(GAME_WIDTH / 2, BOX_BOTTOM - BOX_H - 60, `🏆 全部找到！+${PERFECT_BONUS}`, 'coin');
    }

    this.time.delayedCall(this.correctCount === ROUNDS.length ? 900 : 300, () => {
      const summary = this.petManager.applyMiniGameReward(GAME_ID, this.score);
      if (this.score > 0) this.soundManager?.playHappyBark();
      else this.soundManager?.playWhine();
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
