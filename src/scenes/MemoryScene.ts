import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import {
  bindResponsiveCamera,
  GAME_HEIGHT,
  GAME_WIDTH,
  showSceneFloatingText,
  worldToCanvasRatio,
  type FloatingTextTone
} from '../game/config';
import type { SoundManager } from '../managers/SoundManager';
import { ENCOUNTER_CONFIGS, getEncounterTextureKey } from '../data/encounters';

type MemoryDifficultyId = 'easy' | 'normal' | 'hard';

interface MemoryDifficultySpec {
  id: MemoryDifficultyId;
  emoji: string;
  label: string;
  badge: string;
  meta: string;
  cols: number;
  rows: number;
  pairCount: number;
  cardW: number;
  cardH: number;
  gap: number;
  gridTop: number;
  durationSec: number;
  previewMs: number;
  matchPoints: number;
  comboBonus: number;
  timeBonusPerSec: number;
}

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
const MISMATCH_MS = 680;
const FLIP_HALF_MS = 110;

const DIFFICULTIES: readonly MemoryDifficultySpec[] = [
  {
    id: 'easy',
    emoji: '🌱',
    label: '簡單',
    badge: '4×3・12 張',
    meta: '60 秒 ・ 開局亮牌 2 秒 ・ 輕鬆熱身',
    cols: 4,
    rows: 3,
    pairCount: 6,
    cardW: 74,
    cardH: 86,
    gap: 6,
    gridTop: 52,
    durationSec: 60,
    previewMs: 2000,
    matchPoints: 15,
    comboBonus: 5,
    timeBonusPerSec: 2
  },
  {
    id: 'normal',
    emoji: '🌟',
    label: '普通',
    badge: '4×4・16 張',
    meta: '55 秒 ・ 開局亮牌 1.5 秒 ・ 分數加成',
    cols: 4,
    rows: 4,
    pairCount: 8,
    cardW: 72,
    cardH: 68,
    gap: 6,
    gridTop: 48,
    durationSec: 55,
    previewMs: 1500,
    matchPoints: 20,
    comboBonus: 6,
    timeBonusPerSec: 3
  },
  {
    id: 'hard',
    emoji: '🔥',
    label: '困難',
    badge: '5×4・20 張',
    meta: '50 秒 ・ 開局亮牌 1.1 秒 ・ 高額獎勵',
    cols: 5,
    rows: 4,
    pairCount: 10,
    cardW: 60,
    cardH: 68,
    gap: 5,
    gridTop: 48,
    durationSec: 50,
    previewMs: 1100,
    matchPoints: 25,
    comboBonus: 8,
    timeBonusPerSec: 4
  }
];

/** 圖鑑角色數量不足時，用道具與小窩圖集補滿（確保困難模式 10 組也能不重複） */
const FILLER_FACES: readonly CardFace[] = [
  { faceId: 'item_bone', textureKey: 'items', frame: 0, name: '飼料碗', quote: '「開飯囉！」', rare: false },
  { faceId: 'item_poop', textureKey: 'items', frame: 1, name: '微笑便便', quote: '「這個先不要吃！」', rare: false },
  { faceId: 'item_ball', textureKey: 'items', frame: 2, name: '網球', quote: '「丟球！丟球！」', rare: false },
  { faceId: 'item_sponge', textureKey: 'items', frame: 3, name: '泡泡海綿', quote: '「洗香香時間～」', rare: false },
  { faceId: 'item_syringe', textureKey: 'items', frame: 4, name: '針筒', quote: '「勇敢打針不哭哭！」', rare: false },
  { faceId: 'item_star', textureKey: 'items', frame: 5, name: '星星愛心', quote: '「閃閃發亮～」', rare: false },
  { faceId: 'bed_0', textureKey: 'beds', frame: 0, name: '溫暖小窩', quote: '「好想睡午覺…」', rare: false },
  { faceId: 'bed_1', textureKey: 'beds', frame: 1, name: '軟綿床墊', quote: '「躺起來超舒服！」', rare: false },
  { faceId: 'bed_2', textureKey: 'beds', frame: 2, name: '豪華狗屋', quote: '「這是我的秘密基地！」', rare: false },
  { faceId: 'bed_3', textureKey: 'beds', frame: 3, name: '星空小床', quote: '「晚安好夢～」', rare: false }
];

/**
 * 圖鑑翻牌配對（支援簡單／普通／困難三種難度）
 * - 牌面優先使用公園圖鑑中已遇過的角色，不足時以道具與小窩補滿
 * - 開局先亮牌讓玩家記憶，之後翻兩張相同即配對（連續配對有連擊加成，稀有角色 ×2）
 * - 全部配完提早結束，剩餘秒數依難度給予額外加分
 */
export class MemoryScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private pet!: Phaser.GameObjects.Sprite;
  private difficulty: MemoryDifficultySpec = DIFFICULTIES[0];
  private diffOverlay?: HTMLDivElement;

  private cards: Card[] = [];
  private firstPick: Card | null = null;
  private inputLocked = true;
  private isGameOver = false;

  private score = 0;
  private timeLeft = 60;
  private matchedPairs = 0;
  private combo = 0;

  private countdownEvent?: Phaser.Time.TimerEvent;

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

    this.difficulty = DIFFICULTIES[0];
    this.cards = [];
    this.firstPick = null;
    this.inputLocked = true;
    this.isGameOver = false;
    this.score = 0;
    this.timeLeft = this.difficulty.durationSec;
    this.matchedPairs = 0;
    this.combo = 0;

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

    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);

    this.showDifficultyPicker();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.countdownEvent?.remove();
      this.destroyDifficultyPicker();
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });
  }

  // ==================== 難度選擇（原生高解析度 DOM） ====================

  private showDifficultyPicker(): void {
    this.destroyDifficultyPicker();
    const host = document.getElementById('game-container')?.parentElement;
    if (!host) {
      this.startRound(DIFFICULTIES[0]);
      return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'memory-diff-overlay';

    const card = document.createElement('div');
    card.className = 'memory-diff-card';

    const title = document.createElement('h3');
    title.className = 'memory-diff-title';
    title.textContent = '🧩 選擇翻牌難易度';

    const sub = document.createElement('p');
    sub.className = 'memory-diff-sub';
    sub.textContent = '難度越高牌數越多，配對與剩餘時間獎勵也越高！';

    card.append(title, sub);

    for (const spec of DIFFICULTIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `memory-diff-btn is-${spec.id}`;
      btn.innerHTML = `
        <div class="memory-diff-btn-head">
          <span>${spec.emoji} ${spec.label}</span>
          <span class="memory-diff-tag">${spec.badge}</span>
        </div>
        <div class="memory-diff-meta">${spec.meta}</div>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.soundManager?.playClick();
        this.destroyDifficultyPicker();
        this.startRound(spec);
      });
      card.appendChild(btn);
    }

    overlay.appendChild(card);
    host.appendChild(overlay);
    this.diffOverlay = overlay;
  }

  private destroyDifficultyPicker(): void {
    this.diffOverlay?.remove();
    this.diffOverlay = undefined;
  }

  private startRound(spec: MemoryDifficultySpec): void {
    this.difficulty = spec;
    this.timeLeft = spec.durationSec;
    this.matchedPairs = 0;
    this.combo = 0;
    this.score = 0;
    this.emitHud();

    this.dealCards(this.buildDeck(spec.pairCount));

    // 開局亮牌讓玩家記位置，之後全部蓋回去才開始計時
    const dealDelay = Math.min(420, spec.pairCount * 28 + 180);
    this.time.delayedCall(dealDelay, () => {
      if (this.isGameOver) return;
      this.cards.forEach((c) => this.flipCard(c, true));
      this.time.delayedCall(spec.previewMs, () => {
        if (this.isGameOver) return;
        this.cards.forEach((c) => this.flipCard(c, false));
        this.time.delayedCall(FLIP_HALF_MS * 2, () => {
          if (this.isGameOver) return;
          this.inputLocked = false;
          this.startCountdown();
        });
      });
    });
  }

  // ==================== 牌組 ====================

  private buildDeck(pairCount: number): CardFace[] {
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

    const faces = Phaser.Utils.Array.Shuffle(encounterFaces).slice(0, pairCount);
    const fillers = Phaser.Utils.Array.Shuffle([...FILLER_FACES]);
    while (faces.length < pairCount && fillers.length > 0) {
      faces.push(fillers.pop()!);
    }

    return Phaser.Utils.Array.Shuffle([...faces, ...faces]);
  }

  private dealCards(deck: CardFace[]): void {
    const { cols, cardW, cardH, gap, gridTop } = this.difficulty;
    const gridW = cols * cardW + (cols - 1) * gap;
    const left = (GAME_WIDTH - gridW) / 2 + cardW / 2;

    deck.forEach((face, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = left + col * (cardW + gap);
      const y = gridTop + cardH / 2 + row * (cardH + gap);

      const back = this.createCardBack(cardW, cardH);
      const front = this.createCardFront(face, cardW, cardH).setVisible(false);
      const container = this.add.container(x, y, [back, front]).setDepth(10);
      container.setSize(cardW, cardH);
      container.setInteractive({ useHandCursor: true });

      const card: Card = { face, container, back, front, faceUp: false, matched: false };
      container.on('pointerdown', () => this.handleCardTap(card));
      this.cards.push(card);

      // 發牌動畫
      container.setScale(0);
      this.tweens.add({ targets: container, scale: 1, duration: 170, delay: i * 18, ease: 'Back.easeOut' });
    });
  }

  private createCardBack(w: number, h: number): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    g.fillStyle(0x3e2723, 1);
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle(0xc0753a, 1);
    g.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
    g.fillStyle(0xd98c4a, 1);
    g.fillRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);

    // 依卡片尺寸等比縮放像素腳印
    const s = Math.min(w / 74, h / 86);
    g.fillStyle(0xfff2d6, 1);
    g.fillRect(-10 * s, 2 * s, 20 * s, 14 * s);
    g.fillRect(-8 * s, 16 * s, 16 * s, 4 * s);
    g.fillRect(-16 * s, -10 * s, 8 * s, 8 * s);
    g.fillRect(-5 * s, -16 * s, 8 * s, 8 * s);
    g.fillRect(6 * s, -16 * s, 8 * s, 8 * s);
    g.fillRect(14 * s, -6 * s, 6 * s, 8 * s);
    return this.add.container(0, 0, [g]);
  }

  private createCardFront(face: CardFace, w: number, h: number): Phaser.GameObjects.Container {
    const g = this.add.graphics();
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
    const maxW = w - 10;
    const maxH = h - 12;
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

    let points = this.difficulty.matchPoints + (this.combo - 1) * this.difficulty.comboBonus;
    if (a.face.rare) points *= 2;
    this.score += points;

    this.soundManager?.playHappy();
    [a, b].forEach((c) => {
      this.tweens.add({ targets: c.container, scale: 1.12, duration: 120, yoyo: true });
      c.container.disableInteractive();
    });
    const midX = (a.container.x + b.container.x) / 2;
    const midY = (a.container.y + b.container.y) / 2;
    this.spawnScorePopup(midX, midY, `+${points}`, a.face.rare ? 'coin' : 'good');
    this.cheerPet(a.face);
    this.emitHud();

    // 配對成功的牌稍微淡出，畫面比較好辨識剩下的牌
    this.time.delayedCall(300, () => {
      this.tweens.add({ targets: [a.container, b.container], alpha: 0.45, duration: 200 });
    });

    if (this.matchedPairs >= this.difficulty.pairCount) {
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

    const { rx, ry } = worldToCanvasRatio(this, this.petX + 40, this.petY - 12);
    this.game.events.emit('minigame-quote', { name: face.name, quote: face.quote, rare: face.rare, rx, ry });
  }

  // ==================== 背景 / HUD / 結算 ====================

  private buildBackground(): void {
    const g = this.add.graphics().setDepth(0);
    const pad = 240;
    const fullW = GAME_WIDTH + pad * 2;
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
      extra: `${this.difficulty.emoji} ${this.matchedPairs}/${this.difficulty.pairCount}`
    });
  }

  private spawnScorePopup(x: number, y: number, label: string, tone: FloatingTextTone): void {
    showSceneFloatingText(this, x, y, label, tone);
  }

  private finishGame(allMatched: boolean): void {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.inputLocked = true;
    this.countdownEvent?.remove();

    if (allMatched && this.timeLeft > 0) {
      const bonus = this.timeLeft * this.difficulty.timeBonusPerSec;
      this.score += bonus;
      this.spawnScorePopup(GAME_WIDTH / 2, GAME_HEIGHT / 2, `⏱ +${bonus}`, 'coin');
      this.emitHud();
    }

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
