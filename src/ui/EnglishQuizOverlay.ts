import type Phaser from 'phaser';
import type { PetManager } from '../core/PetManager';
import type { SoundManager } from '../managers/SoundManager';
import { BOOK_TOPIC_MIN } from '../scenes/EnglishScene';
import type { EnglishFeedbackPayload, EnglishQuestionPayload, EnglishStartPayload, EnglishUiPayload } from '../scenes/EnglishScene';
import { speakEnglish, stopSpeaking } from '../utils/speech';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const MODE_TITLES: Record<EnglishQuestionPayload['mode'], string> = {
  reply: '💬 對方說',
  say: '🎯 情境',
  listen: '🎧 聽力'
};

const MODE_ASKS: Record<EnglishQuestionPayload['mode'], string> = {
  reply: '怎麼回比較自然？',
  say: '英文該怎麼說？',
  listen: '這句是什麼意思？'
};

/**
 * 🗣️ 英文會話練習的原生 DOM 介面（文字清晰、可換行）
 * 場景送 english-ui（start / question / feedback / hide），玩家操作回送
 * english-start(topic)、english-answer(index)、english-next、minigame-exit。
 */
export class EnglishQuizOverlay {
  private readonly root = document.getElementById('eng-quiz')!;
  private current: EnglishQuestionPayload | null = null;
  /** 這一題要唸的句子（🔊 按鈕用） */
  private speakText = '';

  constructor(
    private readonly petManager: PetManager,
    private readonly soundManager: SoundManager,
    private readonly game: Phaser.Game
  ) {
    this.game.events.on('english-ui', (payload: EnglishUiPayload) => {
      if (payload.type === 'start') this.renderStart(payload);
      else if (payload.type === 'question') this.renderQuestion(payload);
      else if (payload.type === 'feedback') this.renderFeedback(payload);
      else this.hide();
    });
    this.game.events.on('minigame-state', (inMiniGame: boolean) => {
      if (!inMiniGame) this.hide();
    });

    this.root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-eng]');
      if (!el) return;
      const action = el.dataset.eng;
      if (action === 'topic') {
        this.game.events.emit('english-start', el.dataset.topic);
      } else if (action === 'exit') {
        this.soundManager.playClick();
        this.game.events.emit('minigame-exit');
      } else if (action === 'speak' || action === 'slow') {
        speakEnglish(el.dataset.text || this.speakText, action === 'slow');
      } else if (action === 'option') {
        if (this.root.classList.contains('is-answered')) return;
        this.game.events.emit('english-answer', Number(el.dataset.index));
      } else if (action === 'next') {
        this.soundManager.playClick();
        this.game.events.emit('english-next');
      }
    });
  }

  private get muted(): boolean {
    return this.petManager.getState().isMuted;
  }

  private show(): void {
    this.root.classList.remove('hidden');
    this.root.scrollTop = 0;
  }

  private hide(): void {
    stopSpeaking();
    this.current = null;
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
  }

  private renderStart(p: EnglishStartPayload): void {
    this.root.classList.remove('is-answered');
    const chips = p.categories
      .map(
        (c) =>
          `<button type="button" class="eng-topic" data-eng="topic" data-topic="${c.id}">${c.emoji} ${escapeHtml(c.name)}</button>`
      )
      .join('');
    const review =
      p.reviewCount > 0
        ? `<button type="button" class="eng-topic eng-topic-review" data-eng="topic" data-topic="review">📕 錯題複習（${p.reviewCount} 題）</button>`
        : '';
    const book =
      p.bookCount >= BOOK_TOPIC_MIN
        ? `<button type="button" class="eng-topic eng-topic-book" data-eng="topic" data-topic="book">📒 片語收藏本（${p.bookCount} 句）</button>`
        : '';
    const speechNote = p.speech
      ? '🔊 會自動唸出英文（遊戲靜音時請按喇叭播放）'
      : '⚠️ 這個瀏覽器不支援發音，將不會出聽力題';
    this.root.innerHTML = `
      <div class="eng-card">
        <div class="eng-title">🗣️ 選一個情境開始練習</div>
        <div class="eng-sub">一局 10 題・答對 +10、連續答對加分、聽力題 +2</div>
        <button type="button" class="eng-topic eng-topic-mix" data-eng="topic" data-topic="mix">🎲 綜合（含錯題複習）</button>
        ${review}
        ${book}
        <div class="eng-topic-grid">${chips}</div>
        <div class="eng-note">${speechNote}</div>
        <button type="button" class="eng-exit" data-eng="exit">↩ 回房間</button>
      </div>`;
    this.show();
  }

  private renderQuestion(p: EnglishQuestionPayload): void {
    this.current = p;
    this.speakText = p.speakText ?? '';
    this.root.classList.remove('is-answered');

    let prompt = '';
    if (p.mode === 'reply') {
      prompt = `<div class="eng-prompt-en">“${escapeHtml(p.speakText ?? '')}”</div>${this.speakButtons()}`;
    } else if (p.mode === 'listen') {
      prompt = `<div class="eng-prompt-listen">${this.speakButtons(true)}</div>`;
    } else {
      prompt = `<div class="eng-prompt-zh">${escapeHtml(p.situation ?? '')}</div>`;
    }
    const options = p.options
      .map(
        (o, i) =>
          `<button type="button" class="eng-option ${p.mode === 'listen' ? 'is-zh' : ''}" data-eng="option" data-index="${i}">
            <span class="eng-option-key">${'ABC'[i]}</span><span>${escapeHtml(o)}</span>
          </button>`
      )
      .join('');
    this.root.innerHTML = `
      <div class="eng-card">
        <div class="eng-meta"><span>${escapeHtml(p.topicLabel)}</span><span>${p.index + 1} / ${p.total}</span></div>
        <div class="eng-mode">${MODE_TITLES[p.mode]}</div>
        ${prompt}
        <div class="eng-ask">${MODE_ASKS[p.mode]}</div>
        <div class="eng-options">${options}</div>
        <div class="eng-feedback hidden"></div>
      </div>`;
    this.show();
    if (this.speakText && !this.muted) {
      window.setTimeout(() => {
        if (this.current === p) speakEnglish(this.speakText);
      }, 250);
    }
  }

  private speakButtons(big = false): string {
    return `
      <div class="eng-speak-row ${big ? 'is-big' : ''}">
        <button type="button" class="eng-speak" data-eng="speak" aria-label="播放發音">🔊${big ? ' 再聽一次' : ''}</button>
        <button type="button" class="eng-speak" data-eng="slow" aria-label="慢速播放">🐢 慢速</button>
      </div>`;
  }

  private renderFeedback(p: EnglishFeedbackPayload): void {
    this.root.classList.add('is-answered');
    const buttons = this.root.querySelectorAll<HTMLElement>('.eng-option');
    buttons.forEach((btn, i) => {
      btn.classList.toggle('is-correct', i === p.correctIndex);
      btn.classList.toggle('is-wrong', i === p.chosenIndex && !p.correct);
    });

    // 聽力題作答後才揭曉英文原句
    const listenReveal =
      this.current?.mode === 'listen'
        ? `<div class="eng-reveal-label">你聽到的是：</div>`
        : this.current?.mode === 'reply' && p.ask
          ? `<div class="eng-reveal-label">對方：${escapeHtml(p.ask)}<br />你可以說：</div>`
          : '';
    const verdict = p.correct
      ? `✅ 答對了！+${p.points}${p.streak >= 2 ? `（連續 ${p.streak} 題 🔥）` : ''}`
      : '❌ 差一點！正確說法是：';
    const fb = this.root.querySelector<HTMLElement>('.eng-feedback');
    if (!fb) return;
    fb.innerHTML = `
      <div class="eng-verdict ${p.correct ? 'is-good' : 'is-bad'}">${verdict}</div>
      ${listenReveal}
      <div class="eng-answer">
        <span>${escapeHtml(p.en)}</span>
        <button type="button" class="eng-speak eng-speak-mini" data-eng="speak" data-text="${escapeHtml(p.en)}" aria-label="播放正確句子">🔊</button>
      </div>
      <div class="eng-answer-zh">${escapeHtml(p.zh)}</div>
      <div class="eng-tip">💡 ${escapeHtml(p.tip)}</div>
      <button type="button" class="eng-next" data-eng="next">${p.isLast ? '看結果 🏁' : '下一題 ▶'}</button>`;
    fb.classList.remove('hidden');
    fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (!this.muted) speakEnglish(p.en);
  }
}
