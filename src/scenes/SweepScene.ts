import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, showSceneFloatingText, type FloatingTextTone } from '../game/config';
import { GAME_WIDTH } from '../game/constants';
import type { SoundManager } from '../managers/SoundManager';
import { getMiniGameConfig } from '../data/miniGames';

interface Poop {
  sprite: Phaser.GameObjects.Sprite;
  bornAt: number;
  stinkTimer?: Phaser.Time.TimerEvent;
  /** 掃地機器人正在前往清理，玩家仍可搶先鏟掉 */
  claimedByRobot: boolean;
}

const GAME_ID = 'sweep' as const;
const MAX_POOPS = 10;
const WARN_POOPS = 7;
const SCOOP_POINTS = 5;
const FRESH_POINTS = 8;
const ROBOT_POINTS = 3;
/** 拉出來多久內鏟掉算「快手」 */
const FRESH_MS = 1500;
/** 放多久開始冒臭氣 */
const STINK_MS = 5000;
const TAP_RADIUS = 28;

const FLOOR_LEFT = 36;
const FLOOR_RIGHT = GAME_WIDTH - 36;
const FLOOR_TOP = 250;
const FLOOR_BOTTOM = 400;

const PET_SCALE = 0.3;
const PET_EXTRA_SCALE = 0.23;
const ROBOT_INTERVAL_MS = 2800;

/**
 * 掃大便大作戰（限時 30 秒）
 * - 狗狗在房間裡暴衝亂跑，每停下來就拉一坨；越到後面跑越快
 * - 點大便鏟掉：+5，剛拉 1.5 秒內鏟掉 +8；放超過 5 秒會冒臭氣
 * - 地上累積到 10 坨就臭到受不了，提早結束
 * - 有買掃地機器人時，它會每 2.8 秒自動去清最舊的一坨（+3，不消耗房間的電量）
 */
export class SweepScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private pet!: Phaser.GameObjects.Sprite;
  private poops: Poop[] = [];
  private robot?: Phaser.GameObjects.Container;
  private robotBusy = false;

  private score = 0;
  private scooped = 0;
  private timeLeft = 30;
  private isGameOver = false;
  private overflowed = false;

  private countdownEvent?: Phaser.Time.TimerEvent;
  private robotEvent?: Phaser.Time.TimerEvent;

  constructor() {
    super({ key: 'SweepScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.poops = [];
    this.robot = undefined;
    this.robotBusy = false;
    this.score = 0;
    this.scooped = 0;
    this.timeLeft = getMiniGameConfig(GAME_ID).durationSec;
    this.isGameOver = false;
    this.overflowed = false;

    this.game.events.emit('minigame-state', true, GAME_ID);
    this.emitHud();

    this.buildRoom();

    this.pet = this.add
      .sprite(GAME_WIDTH / 2, 330, 'pet', 0)
      .setOrigin(0.5, 1)
      .setScale(PET_SCALE)
      .setDepth(this.depthFor(330, 20));
    attachOutfitLayer(this, this.pet);

    if (this.petManager.getState().unlockedItems.robotVacuum) {
      this.createRobot();
    }

    this.input.on('pointerdown', this.handleTap, this);
    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.countdownEvent?.remove();
      this.robotEvent?.remove();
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

    this.time.delayedCall(500, () => this.runToNextSpot());
  }

  // ==================== 狗狗暴衝與拉大便 ====================

  /** 遊戲進度 0 → 1 */
  private getProgress(): number {
    const total = getMiniGameConfig(GAME_ID).durationSec;
    return Phaser.Math.Clamp(1 - this.timeLeft / total, 0, 1);
  }

  private runToNextSpot(): void {
    if (this.isGameOver || this.overflowed) return;
    // 目標點至少離目前位置 70px，避免原地拉一整排
    let tx = 0;
    let ty = 0;
    for (let i = 0; i < 6; i++) {
      tx = Phaser.Math.Between(FLOOR_LEFT + 20, FLOOR_RIGHT - 20);
      ty = Phaser.Math.Between(FLOOR_TOP + 30, FLOOR_BOTTOM);
      if (Phaser.Math.Distance.Between(tx, ty, this.pet.x, this.pet.y) > 70) break;
    }

    const speed = 230 + this.getProgress() * 140;
    const dist = Phaser.Math.Distance.Between(tx, ty, this.pet.x, this.pet.y);
    this.setPetFrame('pet', 3);
    this.pet.setFlipX(tx < this.pet.x);

    this.tweens.add({
      targets: this.pet,
      x: tx,
      y: ty,
      duration: Math.max(180, (dist / speed) * 1000),
      ease: 'Sine.easeInOut',
      onUpdate: () => this.pet.setDepth(this.depthFor(this.pet.y, 20)),
      onComplete: () => this.squatAndPoop()
    });
  }

  private squatAndPoop(): void {
    if (this.isGameOver) return;
    // 轉身背對鏡頭（和房間裡上廁所同一個姿勢）
    this.setPetFrame('pet_extra', 2);
    const squatMs = Math.round(260 - this.getProgress() * 120);
    this.time.delayedCall(squatMs, () => {
      if (this.isGameOver || this.overflowed) return;
      this.dropPoop(this.pet.x + (this.pet.flipX ? 14 : -14), this.pet.y - 2);
      this.runToNextSpot();
    });
  }

  private dropPoop(x: number, y: number): void {
    const sprite = this.add.sprite(x, y, 'items', 1).setOrigin(0.5, 1).setScale(0).setDepth(this.depthFor(y, 10));
    this.tweens.add({ targets: sprite, scale: 0.1, duration: 160, ease: 'Back.easeOut' });
    this.soundManager?.playPoop();

    const poop: Poop = { sprite, bornAt: this.time.now, claimedByRobot: false };
    poop.stinkTimer = this.time.delayedCall(STINK_MS, () => this.startStink(poop));
    this.poops.push(poop);
    this.emitHud();

    if (this.poops.length >= MAX_POOPS) {
      this.overflowed = true;
      this.cameras.main.shake(260, 0.012);
      this.popup(GAME_WIDTH / 2, 200, '🤢 臭到受不了了！', 'warn');
      this.time.delayedCall(700, () => this.finishGame());
    } else if (this.poops.length === WARN_POOPS) {
      this.soundManager?.playAlert();
      this.popup(GAME_WIDTH / 2, 200, '⚠️ 地上快堆滿了！', 'warn');
    }
  }

  /** 放太久的大便會一直冒綠色臭氣 */
  private startStink(poop: Poop): void {
    if (!poop.sprite.active) return;
    poop.sprite.setTint(0xd9f2a0);
    poop.stinkTimer = this.time.addEvent({
      delay: 420,
      loop: true,
      callback: () => {
        if (!poop.sprite.active) return;
        const fume = this.add
          .rectangle(poop.sprite.x + Phaser.Math.Between(-6, 6), poop.sprite.y - 16, 4, 4, 0x8bc34a, 0.85)
          .setDepth(poop.sprite.depth + 0.5);
        this.tweens.add({
          targets: fume,
          y: fume.y - 22,
          x: fume.x + Phaser.Math.Between(-6, 6),
          alpha: 0,
          duration: 700,
          onComplete: () => fume.destroy()
        });
      }
    });
  }

  // ==================== 鏟大便 ====================

  private handleTap(pointer: Phaser.Input.Pointer): void {
    if (this.isGameOver) return;
    const px = pointer.worldX;
    const py = pointer.worldY;

    // 大便的視覺中心在底部往上約 10px
    let best: Poop | null = null;
    let bestDist = TAP_RADIUS;
    for (const poop of this.poops) {
      const d = Phaser.Math.Distance.Between(px, py, poop.sprite.x, poop.sprite.y - 10);
      if (d <= bestDist) {
        best = poop;
        bestDist = d;
      }
    }
    if (!best) return;

    const fresh = this.time.now - best.bornAt <= FRESH_MS;
    const points = fresh ? FRESH_POINTS : SCOOP_POINTS;
    this.removePoop(best);
    this.score += points;
    this.scooped += 1;
    this.soundManager?.playScoop();
    this.popup(best.sprite.x, best.sprite.y - 24, fresh ? `⚡+${points}` : `+${points}`, fresh ? 'coin' : 'good');
    this.emitHud();
  }

  private removePoop(poop: Poop): void {
    const idx = this.poops.indexOf(poop);
    if (idx >= 0) this.poops.splice(idx, 1);
    poop.stinkTimer?.remove();
    // 鏟子一挖、往上消失
    this.tweens.add({
      targets: poop.sprite,
      y: poop.sprite.y - 18,
      scale: 0,
      duration: 150,
      ease: 'Quad.easeIn',
      onComplete: () => poop.sprite.destroy()
    });
  }

  // ==================== 掃地機器人 ====================

  private createRobot(): void {
    const container = this.add.container(FLOOR_RIGHT - 10, FLOOR_BOTTOM + 14).setDepth(this.depthFor(FLOOR_BOTTOM + 14, 15));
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
    this.tweens.add({ targets: led, alpha: 0.3, duration: 400, yoyo: true, repeat: -1 });
    this.robot = container;

    this.robotEvent = this.time.addEvent({
      delay: ROBOT_INTERVAL_MS,
      loop: true,
      callback: () => this.robotCleanOldest()
    });
  }

  private robotCleanOldest(): void {
    if (this.isGameOver || !this.robot || this.robotBusy) return;
    const target = this.poops.find((p) => !p.claimedByRobot);
    if (!target) return;
    target.claimedByRobot = true;
    this.robotBusy = true;

    const robot = this.robot;
    const tx = target.sprite.x;
    const ty = target.sprite.y + 4;
    const dist = Phaser.Math.Distance.Between(robot.x, robot.y, tx, ty);
    this.tweens.add({
      targets: robot,
      x: tx,
      y: ty,
      duration: Math.max(250, dist * 3.2),
      ease: 'Sine.easeInOut',
      onUpdate: () => robot.setDepth(this.depthFor(robot.y, 15)),
      onComplete: () => {
        this.robotBusy = false;
        // 玩家可能先鏟掉了
        if (this.isGameOver || !this.poops.includes(target)) return;
        this.removePoop(target);
        this.score += ROBOT_POINTS;
        this.scooped += 1;
        this.soundManager?.playClick();
        this.popup(tx, ty - 30, `🤖+${ROBOT_POINTS}`, 'good');
        this.emitHud();
      }
    });
  }

  // ==================== 場景 / HUD / 結算 ====================

  /** 越下方（越靠近鏡頭）畫在越上層 */
  private depthFor(y: number, base: number): number {
    return base + y / 1000;
  }

  private setPetFrame(key: 'pet' | 'pet_extra', frame: number): void {
    this.pet.anims.stop();
    this.pet.setTexture(key, frame).setScale(key === 'pet_extra' ? PET_EXTRA_SCALE : PET_SCALE);
  }

  private buildRoom(): void {
    const g = this.add.graphics().setDepth(0);
    const pad = 240;
    const fullW = GAME_WIDTH + pad * 2;
    const wallBottom = FLOOR_TOP - 10;
    // 壁紙
    g.fillStyle(0xcfe8d5, 1);
    g.fillRect(-pad, -pad, fullW, wallBottom + pad);
    g.fillStyle(0xbadcc3, 1);
    for (let y = -pad + 12; y < wallBottom; y += 28) {
      for (let x = -pad + ((y / 28) % 2) * 14; x < GAME_WIDTH + pad; x += 28) {
        g.fillRect(x, y, 6, 6);
      }
    }
    // 踢腳板
    g.fillStyle(0x6d4c41, 1);
    g.fillRect(-pad, wallBottom - 8, fullW, 8);
    // 地板磁磚
    g.fillStyle(0xf1e3c6, 1);
    g.fillRect(-pad, wallBottom, fullW, 600 + pad);
    g.fillStyle(0xe2cfa9, 1);
    for (let y = wallBottom; y < 600 + pad; y += 40) {
      for (let x = -pad + ((y / 40) % 2) * 40; x < GAME_WIDTH + pad; x += 80) {
        g.fillRect(x, y, 40, 40);
      }
    }
    // 窗戶與時鐘
    g.fillStyle(0x5d4037, 1);
    g.fillRect(40, 80, 90, 70);
    g.fillStyle(0xbfe3f5, 1);
    g.fillRect(46, 86, 78, 58);
    g.fillStyle(0x5d4037, 1);
    g.fillRect(83, 86, 4, 58);
    g.fillStyle(0x5d4037, 1);
    g.fillCircle(270, 110, 26);
    g.fillStyle(0xfdf6e3, 1);
    g.fillCircle(270, 110, 21);
    g.fillStyle(0x3e2723, 1);
    g.fillRect(269, 94, 3, 17);
    g.fillRect(269, 109, 12, 3);
  }

  private emitHud(): void {
    const n = this.poops.length;
    this.game.events.emit('minigame-hud-update', {
      timeLeft: this.timeLeft,
      score: this.score,
      extra: `${n >= WARN_POOPS ? '⚠️' : '💩'} ${n}/${MAX_POOPS}`
    });
  }

  private popup(x: number, y: number, text: string, tone: FloatingTextTone): void {
    showSceneFloatingText(this, x, y, text, tone);
  }

  private finishGame(): void {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.countdownEvent?.remove();
    this.robotEvent?.remove();
    this.tweens.killTweensOf(this.pet);
    this.setPetFrame('pet', this.overflowed ? 6 : 1);
    this.poops.forEach((p) => p.stinkTimer?.remove());

    const summary = this.petManager.applyMiniGameReward(GAME_ID, this.score);
    if (this.overflowed || this.scooped === 0) this.soundManager?.playWhine();
    else this.soundManager?.playHappyBark();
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
