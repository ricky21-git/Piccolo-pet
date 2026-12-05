import type Phaser from 'phaser';
import type { PetManager } from '../core/PetManager';
import type { SoundManager } from '../managers/SoundManager';
import { BOOK_TOPIC_MIN } from '../scenes/EnglishScene';
import type { EnglishFeedbackPayload, EnglishQuestionPayload, EnglishStartPayload, EnglishUiPayload } from '../scenes/EnglishScene';
import { speakEnglish, stopSpeaking } from '../utils/speech';
import { bindShadowing, SHADOW_PASS_SCORE } from './shadowing';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** 音效播完再發音的等待時間 */
const SPEAK_AFTER_SFX_MS = 750;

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
  /** 停止目前題目的跟讀收音 */
  private stopShadow: (() => void) | null = null;
  private score = 0;
  private progressText = '';
  /** 排隊中的自動發音（玩家先按 🔊 就取消，避免同一句唸兩次） */
  private autoSpeakTimer = 0;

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
    // 全畫面時遊戲上方的分數列被蓋住，改在題目上方顯示
    this.game.events.on('minigame-hud-update', (hud: { score?: number; extra?: string }) => {
      if (typeof hud.score === 'number') this.score = hud.score;
      if (hud.extra) this.progressText = hud.extra;
      this.updateTopbar();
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
      } else if (action === 'quit') {
        this.soundManager.playClick();
        if (window.confirm('要結束這一局回房間嗎？（這局分數不會保留）')) this.game.events.emit('minigame-exit');
      } else if (action === 'speak' || action === 'slow') {
        this.cancelAutoSpeak();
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

  private clearShadow(): void {
    this.stopShadow?.();
    this.stopShadow = null;
  }

  /** 安排自動發音：等音效播完再唸；新的安排會取代舊的 */
  private scheduleAutoSpeak(run: () => void): void {
    this.cancelAutoSpeak();
    this.autoSpeakTimer = window.setTimeout(() => {
      this.autoSpeakTimer = 0;
      run();
    }, SPEAK_AFTER_SFX_MS);
  }

  private cancelAutoSpeak(): void {
    if (this.autoSpeakTimer) window.clearTimeout(this.autoSpeakTimer);
    this.autoSpeakTimer = 0;
  }

  private hide(): void {
    this.cancelAutoSpeak();
    this.clearShadow();
    stopSpeaking();
    this.current = null;
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
  }

  private renderStart(p: EnglishStartPayload): void {
    this.root.classList.remove('is-answered');
    const chip = (c: EnglishStartPayload['categories'][number]): string => {
      const prog = p.progress[c.id];
      let stat = '<span class="eng-topic-stat">還沒練過</span>';
      let level = '';
      if (prog && prog.answered > 0) {
        const pct = Math.round((prog.correct / prog.answered) * 100);
        level = pct >= 80 ? 'is-good' : pct >= 50 ? 'is-mid' : 'is-weak';
        stat = `<span class="eng-topic-stat">答對 ${pct}%・${prog.answered} 題</span>
          <span class="eng-topic-bar"><span style="width:${pct}%"></span></span>`;
      }
      return `<button type="button" class="eng-topic ${level}" data-eng="topic" data-topic="${c.id}">
          <span>${c.emoji} ${escapeHtml(c.name)}</span>${stat}
        </button>`;
    };
    const basic = p.categories.filter((c) => !c.advanced).map(chip).join('');
    const advanced = p.categories.filter((c) => c.advanced).map(chip).join('');
    const totals = Object.values(p.progress).reduce(
      (acc, v) => ({ answered: acc.answered + v.answered, correct: acc.correct + v.correct }),
      { answered: 0, correct: 0 }
    );
    const overall = totals.answered > 0 ? `${Math.round((totals.correct / totals.answered) * 100)}%` : '—';
    const streakText =
      p.streak.count > 0
        ? `🔥 連續 ${p.streak.count} 天${p.streak.studiedToday ? '' : '（今天還沒學）'}`
        : '🔥 今天開始連續學習吧';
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
        <div class="eng-stats">
          <span>${streakText}</span>
          <span>🏅 最佳 ${p.streak.best} 天</span>
          <span>✅ 總答對率 ${overall}（${totals.answered} 題）</span>
          <span>📕 錯題 ${p.reviewCount}・📒 收藏 ${p.bookCount}</span>
        </div>
        <div class="eng-sub">一局 10 題・答對 +10、連續答對加分、聽力題 +2、跟讀達標 +3</div>
        <button type="button" class="eng-topic eng-topic-mix" data-eng="topic" data-topic="mix">🎲 綜合（含錯題複習）</button>
        ${review}
        ${book}
        <div class="eng-group-title">🌱 基礎情境</div>
        <div class="eng-topic-grid">${basic}</div>
        <div class="eng-group-title">🚀 進階會話</div>
        <div class="eng-topic-grid">${advanced}</div>
        <div class="eng-note">${speechNote}</div>
        <button type="button" class="eng-exit" data-eng="exit">↩ 回房間</button>
      </div>`;
    this.show();
  }

  private renderQuestion(p: EnglishQuestionPayload): void {
    this.clearShadow();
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
      ${this.topbarHtml()}
      <div class="eng-card">
        <div class="eng-meta"><span>${escapeHtml(p.topicLabel)}</span><span>${p.index + 1} / ${p.total}</span></div>
        <div class="eng-mode">${MODE_TITLES[p.mode]}</div>
        ${prompt}
        <div class="eng-ask">${MODE_ASKS[p.mode]}</div>
        <div class="eng-options">${options}</div>
        <div class="eng-feedback hidden"></div>
      </div>`;
    this.show();
    // 稍等翻題的點擊音效結束再唸（iOS 上音效和發音同時開始，發音會被切斷）
    if (this.speakText && !this.muted) {
      this.scheduleAutoSpeak(() => {
        if (this.current === p) speakEnglish(this.speakText);
      });
    }
  }

  private topbarHtml(): string {
    return `
      <div class="eng-topbar">
        <span class="eng-topbar-score">⭐ ${this.score}</span>
        <span class="eng-topbar-progress">${escapeHtml(this.progressText)}</span>
        <button type="button" class="eng-topbar-exit" data-eng="quit" aria-label="結束這一局">✕ 離開</button>
      </div>`;
  }

  private updateTopbar(): void {
    const score = this.root.querySelector('.eng-topbar-score');
    const progress = this.root.querySelector('.eng-topbar-progress');
    if (score) score.textContent = `⭐ ${this.score}`;
    if (progress) progress.textContent = this.progressText;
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
      <div class="eng-shadow"></div>
      <button type="button" class="eng-next" data-eng="next">${p.isLast ? '看結果 🏁' : '下一題 ▶'}</button>`;
    fb.classList.remove('hidden');
    const shadowEl = fb.querySelector<HTMLElement>('.eng-shadow');
    if (shadowEl) {
      this.clearShadow();
      this.stopShadow = bindShadowing(shadowEl, p.en, (r) => {
        if (r.score >= SHADOW_PASS_SCORE) this.game.events.emit('english-shadow', r.score);
      });
    }
    fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    // 等答對／答錯音效播完再唸正確句子
    if (!this.muted) {
      const question = this.current;
      this.scheduleAutoSpeak(() => {
        if (this.current === question && this.root.classList.contains('is-answered')) speakEnglish(p.en);
      });
    }
  }
}
