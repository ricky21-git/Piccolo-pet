import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, showSceneFloatingText, type FloatingTextTone } from '../game/config';
import { GAME_WIDTH } from '../game/constants';
import type { SoundManager } from '../managers/SoundManager';
import type { SkillId } from '../types/pet';
import type { MiniGamePadButton } from '../ui/UIController';

interface TrickCommand {
  id: SkillId;
  emoji: string;
  label: string;
  color: string;
}

const GAME_ID = 'trick' as const;
const COMMANDS: readonly TrickCommand[] = [
  { id: 'shake', emoji: '🤝', label: '握手', color: '#e07b12' },
  { id: 'sit', emoji: '🪑', label: '坐下', color: '#269454' },
  { id: 'spin', emoji: '🌀', label: '轉圈', color: '#3f6fd8' },
  { id: 'playDead', emoji: '💤', label: '裝死', color: '#9c4dcc' }
];
const START_LENGTH = 2;
const MAX_LENGTH = 10;
const START_LIVES = 2;
const INPUT_POINTS = 3;
const ROUND_POINTS_PER_CMD = 5;
const PERFECT_BONUS = 50;
/** 每個口令的基本作答時間；該才藝熟練度 100% 時再加 MAX_SKILL_BONUS_MS */
const BASE_INPUT_MS = 2500;
const MAX_SKILL_BONUS_MS = 1500;

const PET_X = GAME_WIDTH / 2;
const PET_Y = 300;
const PET_SCALE = 0.43;
const PET_EXTRA_SCALE = 0.33;
const BAR_Y = 330;
const BAR_W = 200;

type Phase = 'idle' | 'showing' | 'input' | 'over';

/**
 * 才藝口令考驗
 * - 每關先依序閃出口令（按鈕亮起 + 提示音 + 飄字），再由玩家照順序按下
 * - 口令從 2 個開始，每過一關多 1 個，做到 10 個即通關（+50）
 * - 按錯或超時扣 1 條命（共 2 條），還有命時重新示範同一組口令
 * - 該口令的才藝熟練度越高，作答時間越長（最多 +1.5 秒）
 */
export class TrickScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private pet!: Phaser.GameObjects.Sprite;
  private timeBar!: Phaser.GameObjects.Rectangle;
  private timeBarBg!: Phaser.GameObjects.Rectangle;

  private phase: Phase = 'idle';
  private sequence: SkillId[] = [];
  private inputIndex = 0;
  private lives = START_LIVES;
  private score = 0;
  private clearedLength = 0;
  private skills: Record<SkillId, number> = { sit: 0, spin: 0, playDead: 0, shake: 0 };

  private inputTimer?: Phaser.Time.TimerEvent;
  private inputDeadline = 0;
  private inputWindowMs = 0;
  private trickTimers: Phaser.Time.TimerEvent[] = [];

  constructor() {
    super({ key: 'TrickScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.phase = 'idle';
    this.sequence = [];
    this.inputIndex = 0;
    this.lives = START_LIVES;
    this.score = 0;
    this.clearedLength = 0;
    this.trickTimers = [];
    this.skills = { ...this.petManager.getState().skills };

    this.game.events.emit('minigame-state', true, GAME_ID);
    const buttons: MiniGamePadButton[] = COMMANDS.map(({ id, emoji, label, color }) => ({ id, emoji, label, color }));
    this.game.events.emit('minigame-pad', buttons);
    this.emitHud();

    this.buildStage();

    this.pet = this.add
      .sprite(PET_X, PET_Y, 'pet', 0)
      .setOrigin(0.5, 1)
      .setScale(PET_SCALE)
      .setDepth(20)
      .play('pet-idle');
    attachOutfitLayer(this, this.pet);

    this.timeBarBg = this.add.rectangle(PET_X, BAR_Y, BAR_W, 8, 0x1b1d2e, 0.85).setDepth(25).setVisible(false);
    this.timeBar = this.add
      .rectangle(PET_X - BAR_W / 2 + 1, BAR_Y, BAR_W - 2, 6, 0x7bed9f)
      .setOrigin(0, 0.5)
      .setDepth(26)
      .setVisible(false);

    this.game.events.on('minigame-pad-press', this.handlePress, this);
    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.emit('minigame-pad', null);
      this.game.events.off('minigame-pad-press', this.handlePress, this);
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });

    // 開局先產生 2 個口令（randomCommand 依目前序列判斷重複，所以逐一加入）
    for (let i = 0; i < START_LENGTH; i++) this.sequence.push(this.randomCommand());
    this.time.delayedCall(900, () => this.showSequence());
  }

  update(): void {
    if (this.phase !== 'input' || this.inputWindowMs <= 0) return;
    const left = Math.max(0, this.inputDeadline - this.time.now);
    const ratio = left / this.inputWindowMs;
    this.timeBar.setSize(Math.max(0, (BAR_W - 2) * ratio), 6);
    this.timeBar.setFillStyle(ratio > 0.5 ? 0x7bed9f : ratio > 0.25 ? 0xffe680 : 0xff6b81);
  }

  // ==================== 示範口令 ====================

  /** 隨機口令；同一個口令最多連續 2 次，避免序列太單調 */
  private randomCommand(): SkillId {
    const n = this.sequence.length;
    const lastTwoSame = n >= 2 && this.sequence[n - 1] === this.sequence[n - 2];
    const pool = lastTwoSame ? COMMANDS.filter((c) => c.id !== this.sequence[n - 1]) : [...COMMANDS];
    return Phaser.Utils.Array.GetRandom(pool).id;
  }

  private showSequence(): void {
    if (this.phase === 'over') return;
    this.phase = 'showing';
    this.setTimeBarVisible(false);
    this.game.events.emit('minigame-pad-enabled', false);
    this.emitHud();
    this.setPetIdle();
    this.popup(PET_X, PET_Y - 150, `👀 記住 ${this.sequence.length} 個口令！`, 'coin');

    // 序列越長示範越快：650ms → 430ms
    const step = Math.max(430, 650 - (this.sequence.length - START_LENGTH) * 30);
    this.sequence.forEach((cmdId, i) => {
      this.time.delayedCall(700 + i * step, () => {
        if (this.phase !== 'showing') return;
        const idx = COMMANDS.findIndex((c) => c.id === cmdId);
        const cmd = COMMANDS[idx];
        this.game.events.emit('minigame-pad-flash', cmdId);
        this.soundManager?.playCommandTone(idx);
        this.popup(PET_X, PET_Y - 120, `${cmd.emoji} ${cmd.label}！`, 'good');
      });
    });
    this.time.delayedCall(700 + this.sequence.length * step + 200, () => this.beginInput());
  }

  private beginInput(): void {
    if (this.phase === 'over') return;
    this.phase = 'input';
    this.inputIndex = 0;
    this.game.events.emit('minigame-pad-enabled', true);
    this.popup(PET_X, PET_Y - 150, '👆 換你下口令！', 'coin');
    this.startInputTimer();
  }

  /** 依「下一個口令」的熟練度決定作答時間 */
  private startInputTimer(): void {
    this.inputTimer?.remove();
    const expected = this.sequence[this.inputIndex];
    this.inputWindowMs = BASE_INPUT_MS + (MAX_SKILL_BONUS_MS * (this.skills[expected] ?? 0)) / 100;
    this.inputDeadline = this.time.now + this.inputWindowMs;
    this.setTimeBarVisible(true);
    this.inputTimer = this.time.delayedCall(this.inputWindowMs, () => {
      if (this.phase === 'input') this.handleMistake('⏰ 太慢了！');
    });
  }

  // ==================== 玩家作答 ====================

  private handlePress(id: string): void {
    if (this.phase !== 'input') return;
    const idx = COMMANDS.findIndex((c) => c.id === id);
    if (idx < 0) return;

    this.game.events.emit('minigame-pad-flash', id);
    this.soundManager?.playCommandTone(idx);

    if (id !== this.sequence[this.inputIndex]) {
      this.handleMistake('❌ 順序錯了！');
      return;
    }

    this.score += INPUT_POINTS;
    this.performTrick(id as SkillId);
    this.inputIndex += 1;
    this.emitHud();

    if (this.inputIndex >= this.sequence.length) {
      this.handleRoundClear();
    } else {
      this.startInputTimer();
    }
  }

  private handleRoundClear(): void {
    this.inputTimer?.remove();
    this.phase = 'idle';
    this.setTimeBarVisible(false);
    this.game.events.emit('minigame-pad-enabled', false);

    const len = this.sequence.length;
    const bonus = len * ROUND_POINTS_PER_CMD;
    this.score += bonus;
    this.clearedLength = len;
    this.emitHud();
    this.soundManager?.playHappy();
    this.popup(PET_X, PET_Y - 150, `✨ 全對！+${bonus}`, 'coin');

    if (len >= MAX_LENGTH) {
      this.score += PERFECT_BONUS;
      this.emitHud();
      this.popup(PET_X, PET_Y - 180, `🏆 通關！+${PERFECT_BONUS}`, 'coin');
      this.time.delayedCall(1200, () => this.finishGame());
      return;
    }

    this.sequence.push(this.randomCommand());
    this.time.delayedCall(1300, () => this.showSequence());
  }

  private handleMistake(reason: string): void {
    this.inputTimer?.remove();
    this.phase = 'idle';
    this.setTimeBarVisible(false);
    this.game.events.emit('minigame-pad-enabled', false);
    this.lives -= 1;
    this.emitHud();

    this.soundManager?.playWhine();
    this.cameras.main.shake(160, 0.008);
    this.clearTrickTimers();
    this.setPetFrame('pet', 6);
    this.popup(PET_X, PET_Y - 150, reason, 'warn');

    if (this.lives <= 0) {
      this.time.delayedCall(1100, () => this.finishGame());
      return;
    }
    this.time.delayedCall(1100, () => {
      this.popup(PET_X, PET_Y - 180, '🔁 再示範一次', 'coin');
      this.showSequence();
    });
  }

  // ==================== 狗狗動作 ====================

  /** 每個口令的簡短演出（0.6 秒內），連按時會直接切換到下一個動作 */
  private performTrick(id: SkillId): void {
    this.clearTrickTimers();
    this.tweens.killTweensOf(this.pet);
    this.pet.setY(PET_Y).setAngle(0);

    if (id === 'shake') {
      this.setPetFrame('pet_extra', 0);
      this.tweens.add({ targets: this.pet, y: PET_Y - 6, duration: 120, yoyo: true });
    } else if (id === 'sit') {
      this.setPetFrame('pet', 2);
    } else if (id === 'spin') {
      this.setPetFrame('pet', 1);
      this.trickTimers.push(
        this.time.addEvent({
          delay: 110,
          repeat: 3,
          callback: () => this.pet.setFlipX(!this.pet.flipX)
        })
      );
      this.tweens.add({ targets: this.pet, y: PET_Y - 14, duration: 110, yoyo: true, repeat: 1 });
    } else {
      this.setPetFrame('pet', 7);
    }
    this.soundManager?.playBark();
    this.trickTimers.push(this.time.delayedCall(650, () => this.setPetIdle()));
  }

  private clearTrickTimers(): void {
    this.trickTimers.forEach((t) => t.remove());
    this.trickTimers = [];
  }

  private setPetFrame(key: 'pet' | 'pet_extra', frame: number): void {
    this.pet.anims.stop();
    this.pet.setTexture(key, frame).setScale(key === 'pet_extra' ? PET_EXTRA_SCALE : PET_SCALE);
  }

  private setPetIdle(): void {
    this.pet.setFlipX(false);
    this.pet.setTexture('pet', 0).setScale(PET_SCALE).play('pet-idle', true);
  }

  // ==================== 場景 / HUD / 結算 ====================

  private buildStage(): void {
    const g = this.add.graphics().setDepth(0);
    const pad = 240;
    const fullW = GAME_WIDTH + pad * 2;
    const floorY = 250;
    // 訓練場：深藍布幕 + 聚光燈 + 木頭舞台
    g.fillStyle(0x2c2f5b, 1);
    g.fillRect(-pad, -pad, fullW, floorY + pad);
    g.fillStyle(0x363a6e, 1);
    for (let x = -pad; x < GAME_WIDTH + pad; x += 36) {
      g.fillRect(x, -pad, 14, floorY + pad);
    }
    g.fillStyle(0xfff4c2, 0.16);
    g.fillTriangle(PET_X, -20, PET_X - 120, PET_Y + 10, PET_X + 120, PET_Y + 10);
    g.fillStyle(0xb3804f, 1);
    g.fillRect(-pad, floorY, fullW, 500 + pad);
    g.fillStyle(0x9a6a3e, 1);
    for (let y = floorY + 16; y < 500 + pad; y += 16) {
      g.fillRect(-pad, y, fullW, 2);
    }
    g.fillStyle(0xfff4c2, 0.22);
    g.fillEllipse(PET_X, PET_Y + 2, 170, 30);
    // 舞台旗幟
    const flagColors = [0xff6b81, 0xffe680, 0x7bed9f, 0x74b9ff];
    for (let i = 0; i < 9; i++) {
      g.fillStyle(flagColors[i % flagColors.length], 1);
      const x = 20 + i * 40;
      g.fillTriangle(x, 62, x + 24, 62, x + 12, 80);
    }
    g.fillStyle(0xfdf6e3, 1);
    g.fillRect(10, 60, GAME_WIDTH - 20, 2);
  }

  private setTimeBarVisible(visible: boolean): void {
    this.timeBarBg.setVisible(visible);
    this.timeBar.setVisible(visible);
    if (visible) this.timeBar.setSize(BAR_W - 2, 6).setFillStyle(0x7bed9f);
  }

  private emitHud(): void {
    const hearts = '❤️'.repeat(Math.max(0, this.lives)) + '🖤'.repeat(Math.max(0, START_LIVES - this.lives));
    const level = this.sequence.length - START_LENGTH + 1;
    this.game.events.emit('minigame-hud-update', {
      score: this.score,
      extra: `第 ${Math.max(1, level)} 關 ${hearts}`
    });
  }

  private popup(x: number, y: number, text: string, tone: FloatingTextTone): void {
    showSceneFloatingText(this, x, y, text, tone);
  }

  private finishGame(): void {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.inputTimer?.remove();
    this.clearTrickTimers();
    this.setTimeBarVisible(false);
    this.game.events.emit('minigame-pad-enabled', false);

    const summary = this.petManager.applyMiniGameReward(GAME_ID, this.score);
    if (this.clearedLength > 0) this.soundManager?.playHappyBark();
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
