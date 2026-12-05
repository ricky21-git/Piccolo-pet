import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, showSceneFloatingText } from '../game/config';
import { GAME_HEIGHT, GAME_WIDTH } from '../game/constants';
import type { SoundManager } from '../managers/SoundManager';
import {
  ENGLISH_CATEGORIES,
  ENGLISH_PHRASES,
  getEnglishPhrase,
  type EnglishCategory,
  type EnglishCategoryConfig,
  type EnglishPhrase
} from '../data/englishPhrases';
import { ENGLISH_DIALOGUES, type EnglishDialogue } from '../data/englishDialogues';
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
/** 排句子答對額外加分 */
const ORDER_BONUS = 2;
/** 連續對話一局挑幾組（每組 4 回合） */
const DIALOGUES_PER_ROUND = 2;
/** 排句子題的單字數範圍 */
const ORDER_MIN_WORDS = 3;
const ORDER_MAX_WORDS = 14;
/** 聽音填空不挖這些太簡單的字 */
const CLOZE_STOPWORDS = new Set([
  'this', 'that', 'with', 'have', 'your', 'could', 'would', 'should', 'there', 'their', 'what', 'when', 'where',
  'please', 'about', 'from', 'them', 'they', 'will', 'just', 'been', 'were', 'does', 'into', 'than', 'then',
  'some', 'here', 'very', 'much', 'thanks', 'thank', 'okay', 'sure', 'yeah', "it's", "i'm", "that's", "don't"
]);

const PET_X = GAME_WIDTH - 62;
/** 狗狗預設站的高度；實際會依畫面高度移到可見區域最下方（題目卡在上方，狗狗才不會被蓋住） */
const PET_Y = 430;
/** 狗狗腳底距離畫面底部的留白（世界座標） */
const PET_BOTTOM_MARGIN = 16;
const PET_SCALE = 0.3;

/**
 * 題型：reply 聽對方說選回答、say 看情境選說法、listen 純聽力選中文意思、
 * order 排句子、cloze 聽音填空、dialogue 連續對話
 */
export type EnglishQuestionMode = 'reply' | 'say' | 'listen' | 'order' | 'cloze' | 'dialogue';

/** 開局選主題：某個分類、綜合（mix）、錯題本（review）、今日待複習（due）、收藏本（book）、連續對話（dialogue） */
export type EnglishTopic = EnglishCategory | 'mix' | 'review' | 'due' | 'book' | 'dialogue';
/** 片語收藏本至少要有幾句才開放「收藏本」主題 */
export const BOOK_TOPIC_MIN = 3;

export interface EnglishStartPayload {
  type: 'start';
  categories: readonly EnglishCategoryConfig[];
  reviewCount: number;
  /** 今天到期該複習的錯題數 */
  dueCount: number;
  bookCount: number;
  /** 連續對話的情境數 */
  dialogueCount: number;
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
  /** say / order：情境中文 */
  situation?: string;
  options: string[];
  /** order：打散的單字方塊 */
  tokens?: string[];
  /** cloze：挖空後的句子（空格以 ____ 表示） */
  clozeText?: string;
  /** dialogue：情境與前面幾回合 */
  dialogue?: DialogueInfo;
}

export interface DialogueInfo {
  emoji: string;
  title: string;
  scene: string;
  /** 第幾回合（從 1 開始） */
  turn: number;
  turns: number;
  history: { they: string; you: string }[];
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
  /** order：玩家排出的句子 */
  orderAnswer?: string;
}

export type EnglishUiPayload = EnglishStartPayload | EnglishQuestionPayload | EnglishFeedbackPayload | { type: 'hide' };

interface Question {
  /** 來自題庫的題目（連續對話沒有） */
  phrase?: EnglishPhrase;
  mode: EnglishQuestionMode;
  options: string[];
  correctIndex: number;
  en: string;
  zh: string;
  tip: string;
  ask?: string;
  speakText?: string;
  situation?: string;
  tokens?: string[];
  clozeText?: string;
  dialogue?: DialogueInfo;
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
  private petShadow!: Phaser.GameObjects.Ellipse;
  /** 狗狗目前站的高度（依畫面調整） */
  private petY = PET_Y;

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
    this.placePet();
    this.setPetIdle();
    // 畫面尺寸改變（轉向、網址列收合）時重新把狗狗放到最下方；等相機重新置中後再算
    const onResize = () => this.time.delayedCall(0, () => this.placePet());
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off('resize', onResize));

    this.game.events.on('english-start', this.handleStart, this);
    this.game.events.on('english-answer', this.handleAnswer, this);
    this.game.events.on('english-answer-order', this.handleOrderAnswer, this);
    this.game.events.on('english-next', this.handleNext, this);
    this.game.events.on('english-shadow', this.handleShadow, this);
    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopSpeaking();
      this.emitUi({ type: 'hide' });
      this.game.events.off('english-start', this.handleStart, this);
      this.game.events.off('english-answer', this.handleAnswer, this);
      this.game.events.off('english-answer-order', this.handleOrderAnswer, this);
      this.game.events.off('english-next', this.handleNext, this);
      this.game.events.off('english-shadow', this.handleShadow, this);
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });

    this.emitUi({
      type: 'start',
      categories: ENGLISH_CATEGORIES,
      reviewCount: this.petManager.getEnglishReview().length,
      dueCount: this.petManager.getEnglishDueReview().length,
      bookCount: this.petManager.getPhraseBook().length,
      dialogueCount: ENGLISH_DIALOGUES.length,
      progress: this.petManager.getEnglishProgress(),
      streak: this.petManager.getEnglishStreak(),
      speech: isSpeechAvailable()
    });
  }

  // ==================== 出題 ====================

  private handleStart(topic: EnglishTopic): void {
    if (this.questions.length > 0 || this.over) return;
    const toPhrases = (ids: string[]): EnglishPhrase[] =>
      ids.map((id) => getEnglishPhrase(id)).filter((p): p is EnglishPhrase => !!p);
    const shuffle = <T>(list: T[]): T[] => Phaser.Utils.Array.Shuffle([...list]);
    const speech = isSpeechAvailable();

    if (topic === 'dialogue') {
      this.topicLabel = '💬 連續對話';
      this.questions = shuffle([...ENGLISH_DIALOGUES])
        .slice(0, DIALOGUES_PER_ROUND)
        .flatMap((d) => this.buildDialogueQuestions(d));
      if (this.questions.length > 0) {
        this.soundManager?.playClick();
        this.showQuestion();
        return;
      }
    }

    let picked: EnglishPhrase[];
    if (topic === 'book') {
      picked = shuffle(toPhrases(this.petManager.getPhraseBook())).slice(0, QUESTIONS_PER_ROUND);
      this.topicLabel = '📒 片語收藏本';
    } else if (topic === 'review') {
      picked = shuffle(toPhrases(this.petManager.getEnglishReview())).slice(0, QUESTIONS_PER_ROUND);
      this.topicLabel = '📕 錯題本';
    } else if (topic === 'due') {
      picked = shuffle(toPhrases(this.petManager.getEnglishDueReview())).slice(0, QUESTIONS_PER_ROUND);
      this.topicLabel = '📅 今日複習';
    } else if (topic === 'mix') {
      // 綜合：優先混入今天到期的複習題
      const fromDue = shuffle(toPhrases(this.petManager.getEnglishDueReview())).slice(0, MIX_REVIEW_MAX);
      const rest = shuffle(ENGLISH_PHRASES.filter((p) => !fromDue.includes(p)));
      picked = shuffle([...fromDue, ...rest.slice(0, QUESTIONS_PER_ROUND - fromDue.length)]);
      this.topicLabel = '🎲 綜合';
    } else {
      const cat = ENGLISH_CATEGORIES.find((c) => c.id === topic);
      picked = shuffle(ENGLISH_PHRASES.filter((p) => p.cat === topic)).slice(0, QUESTIONS_PER_ROUND);
      this.topicLabel = cat ? `${cat.emoji} ${cat.name}` : '🎲 綜合';
    }
    if (picked.length === 0) {
      picked = shuffle([...ENGLISH_PHRASES]).slice(0, QUESTIONS_PER_ROUND);
      this.topicLabel = '🎲 綜合';
    }

    this.questions = picked.map((phrase) => this.buildQuestion(phrase, speech));
    this.soundManager?.playClick();
    this.showQuestion();
  }

  /** 依題目內容挑題型（權重：情境 2、對方說 2、聽力 1、排句子 1、聽音填空 1） */
  private buildQuestion(phrase: EnglishPhrase, speech: boolean): Question {
    const words = phrase.en.split(/\s+/).filter(Boolean);
    const cloze = speech ? this.pickClozeWord(phrase, words) : null;
    const modes: EnglishQuestionMode[] = ['say', 'say'];
    if (phrase.ask) modes.push('reply', 'reply');
    if (speech) modes.push('listen');
    if (words.length >= ORDER_MIN_WORDS && words.length <= ORDER_MAX_WORDS) modes.push('order');
    if (cloze) modes.push('cloze');
    const mode = Phaser.Utils.Array.GetRandom(modes);

    const base = { phrase, mode, en: phrase.en, zh: phrase.zh, tip: phrase.tip, ask: phrase.ask };
    if (mode === 'order') {
      return { ...base, options: [], correctIndex: -1, situation: phrase.zh, tokens: this.shuffleTokens(words) };
    }
    if (mode === 'cloze' && cloze) {
      const options = Phaser.Utils.Array.Shuffle([cloze.word, ...cloze.distractors]);
      return {
        ...base,
        options,
        correctIndex: options.indexOf(cloze.word),
        speakText: phrase.en,
        clozeText: cloze.text
      };
    }

    let correct: string;
    let others: string[];
    if (mode === 'listen') {
      correct = phrase.zh;
      const sameCat = ENGLISH_PHRASES.filter((p) => p.cat === phrase.cat && p.id !== phrase.id);
      others = Phaser.Utils.Array.Shuffle([...sameCat])
        .slice(0, 2)
        .map((p) => p.zh);
    } else {
      correct = phrase.en;
      others = [...phrase.wrong];
    }
    const options = Phaser.Utils.Array.Shuffle([correct, ...others]);
    return {
      ...base,
      options,
      correctIndex: options.indexOf(correct),
      speakText: mode === 'reply' ? phrase.ask : mode === 'listen' ? phrase.en : undefined,
      situation: mode === 'say' ? phrase.zh : undefined
    };
  }

  /** 把單字打散（確保不會剛好是原本的順序） */
  private shuffleTokens(words: string[]): string[] {
    let tokens = [...words];
    for (let i = 0; i < 6; i++) {
      tokens = Phaser.Utils.Array.Shuffle([...words]);
      if (tokens.join(' ') !== words.join(' ')) break;
    }
    return tokens;
  }

  /** 聽音填空：挑句子裡最長的實義字挖空，干擾選項取其他句子裡長度相近的字 */
  private pickClozeWord(
    phrase: EnglishPhrase,
    words: string[]
  ): { word: string; text: string; distractors: string[] } | null {
    const core = (w: string) => w.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '');
    const candidates = words
      .map((w, i) => ({ i, word: core(w) }))
      .filter(({ word }) => word.length >= 4 && /^[A-Za-z']+$/.test(word) && !CLOZE_STOPWORDS.has(word.toLowerCase()));
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.word.length - a.word.length);
    const target = Phaser.Utils.Array.GetRandom(candidates.slice(0, 3));
    const lower = target.word.toLowerCase();
    const inSentence = new Set(words.map((w) => core(w).toLowerCase()));
    const pool = new Set<string>();
    const addFrom = (list: readonly EnglishPhrase[]) => {
      for (const p of list) {
        for (const w of p.en.split(/\s+/)) {
          const c = core(w);
          const l = c.toLowerCase();
          if (
            c.length >= 4 &&
            /^[A-Za-z']+$/.test(c) &&
            Math.abs(c.length - target.word.length) <= 3 &&
            !inSentence.has(l) &&
            !CLOZE_STOPWORDS.has(l)
          ) {
            pool.add(l);
          }
        }
      }
    };
    addFrom(ENGLISH_PHRASES.filter((p) => p.cat === phrase.cat && p.id !== phrase.id));
    if (pool.size < 2) addFrom(ENGLISH_PHRASES);
    pool.delete(lower);
    if (pool.size < 2) return null;
    const capital = target.word[0] === target.word[0].toUpperCase();
    const fmt = (w: string) => (capital ? w[0].toUpperCase() + w.slice(1) : w);
    const distractors = Phaser.Utils.Array.Shuffle([...pool]).slice(0, 2).map(fmt);
    const text = words.map((w, i) => (i === target.i ? w.replace(target.word, '____') : w)).join(' ');
    return { word: target.word, text, distractors };
  }

  /** 一組連續對話拆成 4 題，每題帶著前面回合的對話紀錄 */
  private buildDialogueQuestions(d: EnglishDialogue): Question[] {
    return d.turns.map((turn, i) => {
      const options = Phaser.Utils.Array.Shuffle([turn.you, ...turn.wrong]);
      return {
        mode: 'dialogue' as const,
        options,
        correctIndex: options.indexOf(turn.you),
        en: turn.you,
        zh: turn.zh,
        tip: turn.tip,
        ask: turn.they,
        speakText: turn.they,
        dialogue: {
          emoji: d.emoji,
          title: d.title,
          scene: d.scene,
          turn: i + 1,
          turns: d.turns.length,
          history: d.turns.slice(0, i).map((t) => ({ they: t.they, you: t.you }))
        }
      };
    });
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
      speakText: q.speakText,
      situation: q.situation,
      options: q.options,
      tokens: q.tokens,
      clozeText: q.clozeText,
      dialogue: q.dialogue
    });
  }

  // ==================== 作答 ====================

  private handleAnswer(chosenIndex: number): void {
    const q = this.questions[this.index];
    if (!q || this.answered || this.over || q.mode === 'order') return;
    this.resolveAnswer(q, chosenIndex === q.correctIndex, chosenIndex);
  }

  /** 排句子：比對玩家排出的單字順序 */
  private handleOrderAnswer(tokens: string[]): void {
    const q = this.questions[this.index];
    if (!q || this.answered || this.over || q.mode !== 'order' || !Array.isArray(tokens)) return;
    const answer = tokens.join(' ');
    this.resolveAnswer(q, answer === q.en.split(/\s+/).filter(Boolean).join(' '), -1, answer);
  }

  private resolveAnswer(q: Question, correct: boolean, chosenIndex: number, orderAnswer?: string): void {
    this.answered = true;
    let points = 0;
    if (correct) {
      this.streak += 1;
      this.correctCount += 1;
      const bonus = q.mode === 'listen' || q.mode === 'cloze' ? LISTEN_BONUS : q.mode === 'order' ? ORDER_BONUS : 0;
      points = CORRECT_POINTS + bonus + Math.min(STREAK_MAX_BONUS, (this.streak - 1) * STREAK_STEP);
      this.score += points;
      this.soundManager?.playHappy();
      this.cheer();
      showSceneFloatingText(this, PET_X - 95, this.petY - 45, `+${points}`, 'coin');
    } else {
      this.streak = 0;
      this.soundManager?.playAlert();
      this.mope();
    }
    if (q.phrase) this.petManager.recordEnglishAnswer(q.phrase.id, correct);
    else this.petManager.recordEnglishPractice('dialogue', correct);
    this.emitHud();
    this.emitUi({
      type: 'feedback',
      correct,
      chosenIndex,
      correctIndex: q.correctIndex,
      points,
      streak: this.streak,
      en: q.en,
      zh: q.zh,
      tip: q.tip,
      ask: q.ask,
      isLast: this.index >= this.questions.length - 1,
      orderAnswer
    });
  }

  /** 作答後跟讀達標：每題加分一次，狗狗開心跳 */
  private handleShadow(): void {
    if (!this.answered || this.over || this.shadowRewarded) return;
    this.shadowRewarded = true;
    this.score += SHADOW_BONUS;
    this.soundManager?.playHappy();
    this.cheer();
    showSceneFloatingText(this, PET_X - 95, this.petY - 45, `🎤 +${SHADOW_BONUS}`, 'coin');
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

  /** 把狗狗放到畫面可見區域的最下方（相機是以遊戲世界中心置中縮放） */
  private placePet(): void {
    const cam = this.cameras.main;
    const visibleBottom = GAME_HEIGHT / 2 + this.scale.height / cam.zoom / 2;
    this.petY = Math.max(PET_Y, Math.round(visibleBottom - PET_BOTTOM_MARGIN));
    this.tweens.killTweensOf(this.pet);
    this.pet.setY(this.petY);
    this.petShadow.setY(this.petY + 2);
  }

  private cheer(): void {
    this.tweens.killTweensOf(this.pet);
    this.pet.setY(this.petY);
    this.pet.anims.stop();
    this.pet.setTexture('pet', 1);
    this.tweens.add({ targets: this.pet, y: this.petY - 16, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
  }

  private mope(): void {
    this.tweens.killTweensOf(this.pet);
    this.pet.setY(this.petY);
    this.pet.anims.stop();
    this.pet.setTexture('pet', 6);
  }

  private setPetIdle(): void {
    if (!this.pet) return;
    this.tweens.killTweensOf(this.pet);
    this.pet.setY(this.petY);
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
    // 地板一路畫到很下面：全螢幕時畫面比遊戲世界高，狗狗會站在比較低的地方
    g.fillStyle(0xb3804f, 1);
    g.fillRect(-pad, floorY, fullW, 2000);
    g.fillStyle(0x9a6a3e, 1);
    for (let y = floorY + 14; y < floorY + 2000; y += 14) g.fillRect(-pad, y, fullW, 2);
    this.petShadow = this.add.ellipse(PET_X, PET_Y + 2, 110, 18, 0xfff4c2, 0.25).setDepth(1);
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
