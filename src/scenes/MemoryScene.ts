import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, GAME_HEIGHT, GAME_WIDTH } from '../game/config';
import type { SoundManager } from '../managers/SoundManager';
import { getMiniGameConfig } from '../data/miniGames';
import { ENCOUNTER_CONFIGS, getEncounterTextureKey } from '../data/encounters';

/** 一組配對牌的牌面 */
interface CardFace {
  faceId: string;
  textureKey: string;
  frame?: number;
  name: string;
  quote: string;
  rare: boolean;
}

interface Card {
  face: CardFace;
  container: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Container;
  front: Phaser.GameObjects.Container;
  faceUp: boolean;
  matched: boolean;
}

const GAME_ID = 'memory' as const;
/** 4×3 共 12 張牌 */
const PAIR_COUNT = 6;
const COLS = 4;
const CARD_W = 74;
const CARD_H = 86;
const GAP = 6;
const GRID_TOP = 48;
const MATCH_POINTS = 15;
const COMBO_BONUS = 5;
const TIME_BONUS_PER_SEC = 2;
const PREVIEW_MS = 1500;
const MISMATCH_MS = 700;
const FLIP_HALF_MS = 110;

/** 圖鑑角色不足 6 個時，用道具圖補滿（items 圖集影格） */
const FILLER_FACES: readonly CardFace[] = [
  { faceId: 'item_bone', textureKey: 'items', frame: 0, name: '骨頭', quote: '「最愛的骨頭！」', rare: false },
  { faceId: 'item_ball', textureKey: 'items', frame: 2, name: '網球', quote: '「丟球！丟球！」', rare: false },
  { faceId: 'item_4', textureKey: 'items', frame: 4, name: '好東西', quote: '「這個我喜歡！」', rare: false },
  { faceId: 'item_3', textureKey: 'items', frame: 3, name: '好東西', quote: '「這個也不錯！」', rare: false },
  { faceId: 'item_5', textureKey: 'items', frame: 5, name: '亮晶晶', quote: '「閃閃發亮～」', rare: false }
];

/**
 * 圖鑑翻牌配對（限時 60 秒）
 * - 4×3 共 12 張牌，牌面優先使用公園圖鑑中已遇過的角色，不足時以道具補滿
 * - 開局先亮牌 1.5 秒，之後翻兩張相同即配對：+15，連續配對每次再 +5，稀有角色 ×2
 * - 全部配完提早結束，剩餘秒數每秒 +2
 */
export class MemoryScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private pet!: Phaser.GameObjects.Sprite;
  private cards: Card[] = [];
  private firstPick: Card | null = null;
  private inputLocked = true;
  private isGameOver = false;

  private score = 0;
  private timeLeft = 60;
  private matchedPairs = 0;
  private combo = 0;

  private countdownEvent?: Phaser.Time.TimerEvent;
  private quoteBubble?: Phaser.GameObjects.Container;

  private readonly petX = 52;
  private readonly petY = GAME_HEIGHT - 4;
  private readonly petScale = 0.3;

  constructor() {
    super({ key: 'MemoryScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.cards = [];
    this.firstPick = null;
    this.inputLocked = true;
    this.isGameOver = false;
    this.score = 0;
    this.timeLeft = getMiniGameConfig(GAME_ID).durationSec;
    this.matchedPairs = 0;
    this.combo = 0;
    this.quoteBubble = undefined;

    this.game.events.emit('minigame-state', true, GAME_ID);
    this.emitHud();

    this.buildBackground();

    this.pet = this.add
      .sprite(this.petX, this.petY, 'pet', 0)
      .setOrigin(0.5, 1)
      .setScale(this.petScale)
      .setDepth(20)
      .play('pet-idle');
    attachOutfitLayer(this, this.pet);

    this.dealCards(this.buildDeck());

    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);

    // 開局亮牌讓玩家記位置，之後全部蓋回去才開始計時
    this.time.delayedCall(350, () => {
      this.cards.forEach((c) => this.flipCard(c, true));
      this.time.delayedCall(PREVIEW_MS, () => {
        this.cards.forEach((c) => this.flipCard(c, false));
        this.time.delayedCall(FLIP_HALF_MS * 2, () => {
          this.inputLocked = false;
          this.startCountdown();
        });
      });
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.countdownEvent?.remove();
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });
  }

  // ==================== 牌組 ====================

  private buildDeck(): CardFace[] {
    const seen = new Set(this.petManager.getSeenEncounters());
    const encounterFaces: CardFace[] = ENCOUNTER_CONFIGS.filter(
      (e) => seen.has(e.id) && this.textures.exists(getEncounterTextureKey(e.id))
    ).map((e) => ({
      faceId: e.id,
      textureKey: getEncounterTextureKey(e.id),
      name: e.name,
      quote: e.successBubble,
      rare: e.category === 'rare'
    }));

    const faces = Phaser.Utils.Array.Shuffle(encounterFaces).slice(0, PAIR_COUNT);
    const fillers = Phaser.Utils.Array.Shuffle([...FILLER_FACES]);
    while (faces.length < PAIR_COUNT && fillers.length > 0) {
      faces.push(fillers.pop()!);
    }

    return Phaser.Utils.Array.Shuffle([...faces, ...faces]);
  }

  private dealCards(deck: CardFace[]): void {
    const gridW = COLS * CARD_W + (COLS - 1) * GAP;
    const left = (GAME_WIDTH - gridW) / 2 + CARD_W / 2;

    deck.forEach((face, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = left + col * (CARD_W + GAP);
      const y = GRID_TOP + CARD_H / 2 + row * (CARD_H + GAP);

      const back = this.createCardBack();
      const front = this.createCardFront(face).setVisible(false);
      const container = this.add.container(x, y, [back, front]).setDepth(10);
      container.setSize(CARD_W, CARD_H);
      container.setInteractive({ useHandCursor: true });

      const card: Card = { face, container, back, front, faceUp: false, matched: false };
      container.on('pointerdown', () => this.handleCardTap(card));
      this.cards.push(card);

      // 發牌動畫
      container.setScale(0);
      this.tweens.add({ targets: container, scale: 1, duration: 180, delay: i * 25, ease: 'Back.easeOut' });
    });
  }

  private createCardBack(): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    const w = CARD_W;
    const h = CARD_H;
    g.fillStyle(0x3e2723, 1);
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle(0xc0753a, 1);
    g.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
    g.fillStyle(0xd98c4a, 1);
    g.fillRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14);
    // 像素腳印
    g.fillStyle(0xfff2d6, 1);
    g.fillRect(-10, 2, 20, 14);
    g.fillRect(-8, 16, 16, 4);
    g.fillRect(-16, -10, 8, 8);
    g.fillRect(-5, -16, 8, 8);
    g.fillRect(6, -16, 8, 8);
    g.fillRect(14, -6, 6, 8);
    return this.add.container(0, 0, [g]);
  }

  private createCardFront(face: CardFace): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    const w = CARD_W;
    const h = CARD_H;
    g.fillStyle(0x3e2723, 1);
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle(face.rare ? 0xffe680 : 0xfdf6e3, 1);
    g.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
    if (face.rare) {
      g.fillStyle(0xffffff, 1);
      g.fillRect(-w / 2 + 6, -h / 2 + 6, 4, 4);
      g.fillRect(w / 2 - 10, h / 2 - 10, 4, 4);
    }

    const img = this.add.image(0, 0, face.textureKey, face.frame);
    const maxW = w - 12;
    const maxH = h - 14;
    img.setScale(Math.min(maxW / img.width, maxH / img.height));
    return this.add.container(0, 0, [g, img]);
  }

  // ==================== 翻牌 ====================

  /** 以 scaleX 縮到 0 再展開模擬翻牌 */
  private flipCard(card: Card, toFaceUp: boolean, onDone?: () => void): void {
    if (card.faceUp === toFaceUp) {
      onDone?.();
      return;
    }
    card.faceUp = toFaceUp;
    this.tweens.add({
      targets: card.container,
      scaleX: 0,
      duration: FLIP_HALF_MS,
      ease: 'Sine.easeIn',
      onComplete: () => {
        card.front.setVisible(toFaceUp);
        card.back.setVisible(!toFaceUp);
        this.tweens.add({
          targets: card.container,
          scaleX: 1,
          duration: FLIP_HALF_MS,
          ease: 'Sine.easeOut',
          onComplete: () => onDone?.()
        });
      }
    });
  }

  private handleCardTap(card: Card): void {
    if (this.inputLocked || this.isGameOver || card.faceUp || card.matched) return;
    this.soundManager?.playClick();

    if (!this.firstPick) {
      this.firstPick = card;
      this.flipCard(card, true);
      return;
    }

    const first = this.firstPick;
    this.firstPick = null;
    this.inputLocked = true;
    this.flipCard(card, true, () => {
      if (first.face.faceId === card.face.faceId) {
        this.handleMatch(first, card);
      } else {
        this.handleMismatch(first, card);
      }
    });
  }

  private handleMatch(a: Card, b: Card): void {
    a.matched = true;
    b.matched = true;
    this.matchedPairs += 1;
    this.combo += 1;

    let points = MATCH_POINTS + (this.combo - 1) * COMBO_BONUS;
    if (a.face.rare) points *= 2;
    this.score += points;

    this.soundManager?.playHappy();
    [a, b].forEach((c) => {
      this.tweens.add({ targets: c.container, scale: 1.12, duration: 120, yoyo: true });
      c.container.disableInteractive();
    });
    const midX = (a.container.x + b.container.x) / 2;
    const midY = (a.container.y + b.container.y) / 2;
    this.spawnScorePopup(midX, midY, `+${points}`, a.face.rare ? '#ffe680' : '#7bed9f');
    this.cheerPet(a.face);
    this.emitHud();

    // 配對成功的牌稍微淡出，畫面比較好辨識剩下的牌
    this.time.delayedCall(300, () => {
      this.tweens.add({ targets: [a.container, b.container], alpha: 0.45, duration: 200 });
    });

    if (this.matchedPairs >= PAIR_COUNT) {
      this.time.delayedCall(500, () => this.finishGame(true));
      return;
    }
    this.inputLocked = false;
  }

  private handleMismatch(a: Card, b: Card): void {
    this.combo = 0;
    this.emitHud();
    this.tweens.add({
      targets: [a.container, b.container],
      angle: { from: -4, to: 4 },
      duration: 60,
      yoyo: true,
      repeat: 1,
      onComplete: () => {
        a.container.setAngle(0);
        b.container.setAngle(0);
      }
    });
    this.time.delayedCall(MISMATCH_MS, () => {
      if (this.isGameOver) return;
      this.flipCard(a, false);
      this.flipCard(b, false, () => {
        this.inputLocked = false;
      });
    });
  }

  /** 狗狗跳一下，並顯示配對角色的台詞 */
  private cheerPet(face: CardFace): void {
    this.tweens.add({
      targets: this.pet,
      y: this.petY - 16,
      duration: 140,
      yoyo: true,
      ease: 'Quad.easeOut'
    });

    this.quoteBubble?.destroy();
    const text = this.add.text(0, 0, `${face.name}\n${face.quote}`, {
      fontFamily: '"Cubic 11", "Courier New", monospace',
      fontSize: '12px',
      color: '#3e2723',
      align: 'left',
      lineSpacing: 2,
      resolution: 2,
      wordWrap: { width: 220, useAdvancedWrap: true }
    });
    const padX = 8;
    const padY = 6;
    const bw = text.width + padX * 2;
    const bh = text.height + padY * 2;
    const bg = this.add.graphics();
    bg.fillStyle(0x3e2723, 1);
    bg.fillRect(-2, -2, bw + 4, bh + 4);
    bg.fillStyle(0xfdf6e3, 1);
    bg.fillRect(0, 0, bw, bh);
    // 指向狗狗的小尾巴
    bg.fillStyle(0x3e2723, 1);
    bg.fillRect(-8, bh / 2 - 3, 8, 6);
    text.setPosition(padX, padY);

    const bubble = this.add.container(this.petX + 40, GAME_HEIGHT - 8 - bh, [bg, text]).setDepth(40);
    this.quoteBubble = bubble;
    this.tweens.add({
      targets: bubble,
      alpha: 0,
      delay: 1600,
      duration: 300,
      onComplete: () => {
        if (this.quoteBubble === bubble) this.quoteBubble = undefined;
        bubble.destroy();
      }
    });
  }

  // ==================== 背景 / HUD / 結算 ====================

  private buildBackground(): void {
    const g = this.add.graphics().setDepth(0);
    const pad = 240;
    const fullW = GAME_WIDTH + pad * 2;
    // 木頭桌面
    g.fillStyle(0x6d4c41, 1);
    g.fillRect(-pad, -pad, fullW, GAME_HEIGHT + pad * 2);
    g.fillStyle(0x5d4037, 1);
    for (let y = -pad; y < GAME_HEIGHT + pad; y += 22) {
      g.fillRect(-pad, y, fullW, 2);
    }
    g.fillStyle(0x795548, 1);
    for (let y = -pad + 11; y < GAME_HEIGHT + pad; y += 44) {
      for (let x = -pad + ((y / 11) % 3) * 30; x < GAME_WIDTH + pad; x += 120) {
        g.fillRect(x, y, 40, 2);
      }
    }
  }

  private startCountdown(): void {
    this.countdownEvent = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.isGameOver) return;
        this.timeLeft = Math.max(0, this.timeLeft - 1);
        this.emitHud();
        if (this.timeLeft <= 5 && this.timeLeft > 0) this.soundManager?.playClick();
        if (this.timeLeft <= 0) this.finishGame(false);
      }
    });
  }

  private emitHud(): void {
    this.game.events.emit('minigame-hud-update', {
      timeLeft: this.timeLeft,
      score: this.score,
      extra: `🃏 ${this.matchedPairs}/${PAIR_COUNT}`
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
      duration: 650,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy()
    });
  }

  private finishGame(allMatched: boolean): void {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.inputLocked = true;
    this.countdownEvent?.remove();

    if (allMatched && this.timeLeft > 0) {
      const bonus = this.timeLeft * TIME_BONUS_PER_SEC;
      this.score += bonus;
      this.spawnScorePopup(GAME_WIDTH / 2, GAME_HEIGHT / 2, `⏱ +${bonus}`, '#ffe680');
      this.emitHud();
    }

    // 時間到時把沒翻到的牌全部翻開給玩家看
    if (!allMatched) {
      this.cards.filter((c) => !c.matched).forEach((c) => this.flipCard(c, true));
    }

    this.time.delayedCall(allMatched ? 700 : 900, () => {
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
