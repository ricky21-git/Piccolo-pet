import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, showSceneFloatingText } from '../game/config';
import { GAME_WIDTH } from '../game/constants';
import type { SoundManager } from '../managers/SoundManager';
import {
  ENGLISH_CATEGORIES,
  ENGLISH_PHRASES,
  getEnglishPhrase,
  type EnglishCategory,
  type EnglishCategoryConfig,
  type EnglishPhrase
} from '../data/englishPhrases';
import { isSpeechAvailable, stopSpeaking } from '../utils/speech';

const GAME_ID = 'english' as const;
const QUESTIONS_PER_ROUND = 10;
/** 綜合模式最多混入幾題錯題本的題目 */
const MIX_REVIEW_MAX = 3;
const CORRECT_POINTS = 10;
const LISTEN_BONUS = 2;
const STREAK_STEP = 2;
const STREAK_MAX_BONUS = 10;
const PERFECT_BONUS = 20;
/** 跟讀達標（每題一次）加分 */
const SHADOW_BONUS = 3;

const PET_X = GAME_WIDTH - 62;
const PET_Y = 430;
const PET_SCALE = 0.3;

/** 題型：reply 聽對方說選回答、say 看情境選說法、listen 純聽力選中文意思 */
export type EnglishQuestionMode = 'reply' | 'say' | 'listen';

/** 開局選主題：某個分類、綜合（mix）或只練錯題（review） */
export type EnglishTopic = EnglishCategory | 'mix' | 'review' | 'book';
/** 片語收藏本至少要有幾句才開放「收藏本」主題 */
export const BOOK_TOPIC_MIN = 3;

export interface EnglishStartPayload {
  type: 'start';
  categories: readonly EnglishCategoryConfig[];
  reviewCount: number;
  bookCount: number;
  speech: boolean;
  /** 各主題作答統計 */
  progress: Record<string, { answered: number; correct: number }>;
  streak: { count: number; best: number; studiedToday: boolean };
}

export interface EnglishQuestionPayload {
  type: 'question';
  index: number;
  total: number;
  topicLabel: string;
  mode: EnglishQuestionMode;
  /** reply：對方說的話；listen：要聽的句子（作答前不顯示文字） */
  speakText?: string;
  /** say：情境中文 */
  situation?: string;
  options: string[];
}

export interface EnglishFeedbackPayload {
  type: 'feedback';
  correct: boolean;
  chosenIndex: number;
  correctIndex: number;
  points: number;
  streak: number;
  en: string;
  zh: string;
  tip: string;
  ask?: string;
  isLast: boolean;
}

export type EnglishUiPayload = EnglishStartPayload | EnglishQuestionPayload | EnglishFeedbackPayload | { type: 'hide' };

interface Question {
  phrase: EnglishPhrase;
  mode: EnglishQuestionMode;
  options: string[];
  correctIndex: number;
}

/**
 * 🗣️ 英文會話練習（成人生活會話）
 * - 開局選主題（各情境 / 綜合 / 錯題複習），一局 10 題
 * - 題型：聽對方說 → 選最自然的回答；看情境 → 選英文說法；純聽力 → 選中文意思
 * - 作答後顯示正解、中文、小技巧並唸出正確句子，答錯的題目進錯題本
 * - 題目與選項的 DOM 介面在 EnglishQuizOverlay，透過 english-ui / english-* 事件溝通
 */
export class EnglishScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;
  private pet!: Phaser.GameObjects.Sprite;

  private questions: Question[] = [];
  private index = 0;
  private score = 0;
  private correctCount = 0;
  private streak = 0;
  private answered = false;
  /** 這一題是否已經拿過跟讀加分 */
  private shadowRewarded = false;
  private topicLabel = '';
  private over = false;

  constructor() {
    super({ key: 'EnglishScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.questions = [];
    this.index = 0;
    this.score = 0;
    this.correctCount = 0;
    this.streak = 0;
    this.answered = false;
    this.over = false;

    this.game.events.emit('minigame-state', true, GAME_ID);
    this.emitHud();
    this.buildStage();

    this.pet = this.add
      .sprite(PET_X, PET_Y, 'pet', 2)
      .setOrigin(0.5, 1)
      .setScale(PET_SCALE)
      .setFlipX(true)
      .setDepth(20);
    attachOutfitLayer(this, this.pet);
    this.setPetIdle();

    this.game.events.on('english-start', this.handleStart, this);
    this.game.events.on('english-answer', this.handleAnswer, this);
    this.game.events.on('english-next', this.handleNext, this);
    this.game.events.on('english-shadow', this.handleShadow, this);
    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopSpeaking();
      this.emitUi({ type: 'hide' });
      this.game.events.off('english-start', this.handleStart, this);
      this.game.events.off('english-answer', this.handleAnswer, this);
      this.game.events.off('english-next', this.handleNext, this);
      this.game.events.off('english-shadow', this.handleShadow, this);
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });

    this.emitUi({
      type: 'start',
      categories: ENGLISH_CATEGORIES,
      reviewCount: this.petManager.getEnglishReview().length,
      bookCount: this.petManager.getPhraseBook().length,
      progress: this.petManager.getEnglishProgress(),
      streak: this.petManager.getEnglishStreak(),
      speech: isSpeechAvailable()
    });
  }

  // ==================== 出題 ====================

  private handleStart(topic: EnglishTopic): void {
    if (this.questions.length > 0 || this.over) return;
    const review = this.petManager
      .getEnglishReview()
      .map((id) => getEnglishPhrase(id))
      .filter((p): p is EnglishPhrase => !!p);

    let picked: EnglishPhrase[];
    if (topic === 'book') {
      const book = this.petManager
        .getPhraseBook()
        .map((id) => getEnglishPhrase(id))
        .filter((p): p is EnglishPhrase => !!p);
      picked = Phaser.Utils.Array.Shuffle(book).slice(0, QUESTIONS_PER_ROUND);
      this.topicLabel = '📒 片語收藏本';
    } else if (topic === 'review') {
      picked = Phaser.Utils.Array.Shuffle([...review]).slice(0, QUESTIONS_PER_ROUND);
      this.topicLabel = '📕 錯題複習';
    } else if (topic === 'mix') {
      const fromReview = Phaser.Utils.Array.Shuffle([...review]).slice(0, MIX_REVIEW_MAX);
      const rest = Phaser.Utils.Array.Shuffle(ENGLISH_PHRASES.filter((p) => !fromReview.includes(p)));
      picked = Phaser.Utils.Array.Shuffle([...fromReview, ...rest.slice(0, QUESTIONS_PER_ROUND - fromReview.length)]);
      this.topicLabel = '🎲 綜合';
    } else {
      const cat = ENGLISH_CATEGORIES.find((c) => c.id === topic);
      picked = Phaser.Utils.Array.Shuffle(ENGLISH_PHRASES.filter((p) => p.cat === topic)).slice(
        0,
        QUESTIONS_PER_ROUND
      );
      this.topicLabel = cat ? `${cat.emoji} ${cat.name}` : '🎲 綜合';
    }
    if (picked.length === 0) {
      picked = Phaser.Utils.Array.Shuffle([...ENGLISH_PHRASES]).slice(0, QUESTIONS_PER_ROUND);
      this.topicLabel = '🎲 綜合';
    }

    const speech = isSpeechAvailable();
    this.questions = picked.map((phrase) => this.buildQuestion(phrase, speech));
    this.soundManager?.playClick();
    this.showQuestion();
  }

  private buildQuestion(phrase: EnglishPhrase, speech: boolean): Question {
    const modes: EnglishQuestionMode[] = ['say'];
    if (phrase.ask) modes.push('reply', 'reply');
    if (speech) modes.push('listen');
    const mode = Phaser.Utils.Array.GetRandom(modes);

    let correct: string;
    let others: string[];
    if (mode === 'listen') {
      correct = phrase.zh;
      const sameCat = ENGLISH_PHRASES.filter((p) => p.cat === phrase.cat && p.id !== phrase.id);
      others = Phaser.Utils.Array.Shuffle(sameCat)
        .slice(0, 2)
        .map((p) => p.zh);
    } else {
      correct = phrase.en;
      others = [...phrase.wrong];
    }
    const options = Phaser.Utils.Array.Shuffle([correct, ...others]);
    return { phrase, mode, options, correctIndex: options.indexOf(correct) };
  }

  private showQuestion(): void {
    const q = this.questions[this.index];
    if (!q) return;
    this.answered = false;
    this.shadowRewarded = false;
    this.setPetIdle();
    this.emitHud();
    this.emitUi({
      type: 'question',
      index: this.index,
      total: this.questions.length,
      topicLabel: this.topicLabel,
      mode: q.mode,
      speakText: q.mode === 'reply' ? q.phrase.ask : q.mode === 'listen' ? q.phrase.en : undefined,
      situation: q.mode === 'say' ? q.phrase.zh : undefined,
      options: q.options
    });
  }

  // ==================== 作答 ====================

  private handleAnswer(chosenIndex: number): void {
    const q = this.questions[this.index];
    if (!q || this.answered || this.over) return;
    this.answered = true;
    const correct = chosenIndex === q.correctIndex;
    let points = 0;
    if (correct) {
      this.streak += 1;
      this.correctCount += 1;
      points =
        CORRECT_POINTS +
        (q.mode === 'listen' ? LISTEN_BONUS : 0) +
        Math.min(STREAK_MAX_BONUS, (this.streak - 1) * STREAK_STEP);
      this.score += points;
      this.soundManager?.playHappy();
      this.cheer();
      showSceneFloatingText(this, PET_X - 10, PET_Y - 120, `+${points}`, 'coin');
    } else {
      this.streak = 0;
      this.soundManager?.playAlert();
      this.mope();
    }
    this.petManager.recordEnglishAnswer(q.phrase.id, correct);
    this.emitHud();
    this.emitUi({
      type: 'feedback',
      correct,
      chosenIndex,
      correctIndex: q.correctIndex,
      points,
      streak: this.streak,
      en: q.phrase.en,
      zh: q.phrase.zh,
      tip: q.phrase.tip,
      ask: q.phrase.ask,
      isLast: this.index >= this.questions.length - 1
    });
  }

  /** 作答後跟讀達標：每題加分一次，狗狗開心跳 */
  private handleShadow(): void {
    if (!this.answered || this.over || this.shadowRewarded) return;
    this.shadowRewarded = true;
    this.score += SHADOW_BONUS;
    this.soundManager?.playHappy();
    this.cheer();
    showSceneFloatingText(this, PET_X - 10, PET_Y - 120, `🎤 +${SHADOW_BONUS}`, 'coin');
    this.emitHud();
  }

  private handleNext(): void {
    if (!this.answered || this.over) return;
    stopSpeaking();
    this.index += 1;
    if (this.index >= this.questions.length) {
      this.finishGame();
      return;
    }
    this.showQuestion();
  }

  // ==================== 狗狗反應 ====================

  private cheer(): void {
    this.tweens.killTweensOf(this.pet);
    this.pet.setY(PET_Y);
    this.pet.anims.stop();
    this.pet.setTexture('pet', 1);
    this.tweens.add({ targets: this.pet, y: PET_Y - 16, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
  }

  private mope(): void {
    this.tweens.killTweensOf(this.pet);
    this.pet.setY(PET_Y);
    this.pet.anims.stop();
    this.pet.setTexture('pet', 6);
  }

  private setPetIdle(): void {
    if (!this.pet) return;
    this.tweens.killTweensOf(this.pet);
    this.pet.setY(PET_Y);
    this.pet.anims.stop();
    this.pet.setTexture('pet', 2);
  }

  // ==================== 場景 / HUD / 結算 ====================

  private buildStage(): void {
    const g = this.add.graphics().setDepth(0);
    const pad = 240;
    const fullW = GAME_WIDTH + pad * 2;
    const floorY = 360;
    // 安靜的書房：暖色牆面 + 黑板 + 木地板
    g.fillStyle(0xf3e3c3, 1);
    g.fillRect(-pad, -pad, fullW, floorY + pad);
    g.fillStyle(0xead5ad, 1);
    for (let x = -pad; x < GAME_WIDTH + pad; x += 28) g.fillRect(x, -pad, 10, floorY + pad);
    g.fillStyle(0x6d4c41, 1);
    g.fillRect(-pad, floorY - 8, fullW, 8);
    g.fillStyle(0xb3804f, 1);
    g.fillRect(-pad, floorY, fullW, 300 + pad);
    g.fillStyle(0x9a6a3e, 1);
    for (let y = floorY + 14; y < 700; y += 14) g.fillRect(-pad, y, fullW, 2);
    g.fillStyle(0xfff4c2, 0.25);
    g.fillEllipse(PET_X, PET_Y + 2, 110, 18);
  }

  private emitHud(): void {
    const total = this.questions.length || QUESTIONS_PER_ROUND;
    const shown = this.questions.length === 0 ? '選主題' : `第 ${Math.min(this.index + 1, total)} / ${total} 題`;
    const streak = this.streak >= 2 ? `　🔥${this.streak}` : '';
    this.game.events.emit('minigame-hud-update', { score: this.score, extra: `${shown}${streak}` });
  }

  private emitUi(payload: EnglishUiPayload): void {
    this.game.events.emit('english-ui', payload);
  }

  private finishGame(): void {
    if (this.over) return;
    this.over = true;
    const total = this.questions.length;
    if (total > 0 && this.correctCount === total) this.score += PERFECT_BONUS;
    this.emitUi({ type: 'hide' });
    this.petManager.recordEnglishSession(this.topicLabel, this.correctCount, total);
    const summary = this.petManager.applyMiniGameReward(GAME_ID, this.score);
    if (this.correctCount >= Math.ceil(total * 0.6)) this.soundManager?.playHappyBark();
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
