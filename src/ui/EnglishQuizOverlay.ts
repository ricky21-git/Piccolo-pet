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
  listen: '🎧 聽力',
  order: '🧩 排句子',
  cloze: '✍️ 聽音填空',
  dialogue: '🗨️ 回應對方'
};

const MODE_ASKS: Record<EnglishQuestionPayload['mode'], string> = {
  reply: '怎麼回比較自然？',
  say: '英文該怎麼說？',
  listen: '這句是什麼意思？',
  order: '依序點選單字，排出正確的英文句子',
  cloze: '聽聽看，空格裡是哪個字？',
  dialogue: '怎麼回比較自然？'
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
      } else if (action === 'token') {
        this.moveToken(el);
      } else if (action === 'order-clear') {
        this.clearOrder();
      } else if (action === 'order-submit') {
        if (this.root.classList.contains('is-answered')) return;
        const tokens = [...this.root.querySelectorAll<HTMLElement>('.eng-order-answer .eng-token')].map(
          (t) => t.dataset.word ?? ''
        );
        if (tokens.length === 0) return;
        this.game.events.emit('english-answer-order', tokens);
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
    const due =
      p.dueCount > 0
        ? `<button type="button" class="eng-topic eng-topic-due" data-eng="topic" data-topic="due">📅 今日待複習（${p.dueCount} 題）<span class="eng-topic-note">答錯的句子隔 1、3、7、14 天再出現，記得更牢</span></button>`
        : '';
    const review =
      p.reviewCount > 0
        ? `<button type="button" class="eng-topic eng-topic-review" data-eng="topic" data-topic="review">📕 錯題本（${p.reviewCount} 題）</button>`
        : '';
    const dialogue =
      p.dialogueCount > 0
        ? `<button type="button" class="eng-topic eng-topic-dialogue" data-eng="topic" data-topic="dialogue">🗨️ 連續對話<span class="eng-topic-note">同一個情境連續 4 回合，像真的在聊天（${p.dialogueCount} 個情境）</span></button>`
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
          <span>📅 待複習 ${p.dueCount}・📕 錯題 ${p.reviewCount}・📒 收藏 ${p.bookCount}</span>
        </div>
        <div class="eng-sub">一局 10 題・答對 +10、連續答對加分、聽力／填空 +2、排句子 +2、跟讀達標 +3</div>
        ${due}
        <button type="button" class="eng-topic eng-topic-mix" data-eng="topic" data-topic="mix">🎲 綜合（含今日複習）</button>
        ${dialogue}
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
    } else if (p.mode === 'dialogue' && p.dialogue) {
      const d = p.dialogue;
      const history = d.history
        .map(
          (h) => `<div class="eng-bubble is-they">${escapeHtml(h.they)}</div><div class="eng-bubble is-you">${escapeHtml(h.you)}</div>`
        )
        .join('');
      prompt = `
        <div class="eng-dialogue-head">${d.emoji} ${escapeHtml(d.title)}<span>第 ${d.turn} / ${d.turns} 回合</span></div>
        <div class="eng-dialogue-scene">${escapeHtml(d.scene)}</div>
        <div class="eng-chat">${history}<div class="eng-bubble is-they is-current">${escapeHtml(p.speakText ?? '')}</div></div>
        ${this.speakButtons()}`;
    } else if (p.mode === 'listen') {
      prompt = `<div class="eng-prompt-listen">${this.speakButtons(true)}</div>`;
    } else if (p.mode === 'cloze') {
      prompt = `<div class="eng-prompt-listen">${this.speakButtons(true)}</div>
        <div class="eng-cloze">${escapeHtml(p.clozeText ?? '').replace('____', '<span class="eng-cloze-blank">？</span>')}</div>`;
    } else {
      prompt = `<div class="eng-prompt-zh">${escapeHtml(p.situation ?? '')}</div>`;
    }
    const tokens = (p.tokens ?? [])
      .map(
        (t, i) =>
          `<button type="button" class="eng-token" data-eng="token" data-word="${escapeHtml(t)}" data-i="${i}">${escapeHtml(t)}</button>`
      )
      .join('');
    const orderArea =
      p.mode === 'order'
        ? `<div class="eng-order-answer" aria-label="你排的句子"><span class="eng-order-placeholder">點下面的單字放到這裡</span></div>
          <div class="eng-order-pool">${tokens}</div>
          <div class="eng-order-actions">
            <button type="button" class="eng-order-btn" data-eng="order-clear">↩ 重排</button>
            <button type="button" class="eng-order-btn is-primary" data-eng="order-submit" disabled>✔ 確定</button>
          </div>`
        : '';
    const options = p.options
      .map(
        (o, i) =>
          `<button type="button" class="eng-option ${p.mode === 'listen' ? 'is-zh' : ''} ${p.mode === 'cloze' ? 'is-word' : ''}" data-eng="option" data-index="${i}">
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
        ${orderArea}
        <div class="eng-options">${options}</div>
        <div class="eng-feedback hidden"></div>
      </div>`;
    this.show();
    // 連續對話：捲到最新一句，讓對方現在說的話一定看得到
    const chat = this.root.querySelector<HTMLElement>('.eng-chat');
    if (chat) chat.scrollTop = chat.scrollHeight;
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

  /** 排句子：單字在「答案列」和「單字池」之間移動 */
  private moveToken(el: HTMLElement): void {
    if (this.root.classList.contains('is-answered')) return;
    const answer = this.root.querySelector<HTMLElement>('.eng-order-answer');
    const pool = this.root.querySelector<HTMLElement>('.eng-order-pool');
    if (!answer || !pool) return;
    if (el.parentElement === pool) answer.appendChild(el);
    else pool.appendChild(el);
    this.soundManager.playClick();
    this.updateOrderState();
  }

  private clearOrder(): void {
    if (this.root.classList.contains('is-answered')) return;
    const pool = this.root.querySelector<HTMLElement>('.eng-order-pool');
    if (!pool) return;
    [...this.root.querySelectorAll<HTMLElement>('.eng-order-answer .eng-token')]
      .sort((a, b) => Number(a.dataset.i) - Number(b.dataset.i))
      .forEach((t) => pool.appendChild(t));
    this.updateOrderState();
  }

  private updateOrderState(): void {
    const answer = this.root.querySelector<HTMLElement>('.eng-order-answer');
    const pool = this.root.querySelector<HTMLElement>('.eng-order-pool');
    const submit = this.root.querySelector<HTMLButtonElement>('[data-eng="order-submit"]');
    if (!answer || !pool || !submit) return;
    const placed = answer.querySelectorAll('.eng-token').length;
    answer.querySelector('.eng-order-placeholder')?.classList.toggle('hidden', placed > 0);
    // 全部單字都放上去才能送出
    submit.disabled = pool.querySelectorAll('.eng-token').length > 0;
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
    const mode = this.current?.mode;
    this.root.querySelector('.eng-order-answer')?.classList.add(p.correct ? 'is-correct' : 'is-wrong');
    const listenReveal =
      mode === 'listen' || mode === 'cloze'
        ? `<div class="eng-reveal-label">${mode === 'cloze' ? '完整句子：' : '你聽到的是：'}</div>`
        : (mode === 'reply' || mode === 'dialogue') && p.ask
          ? `<div class="eng-reveal-label">對方：${escapeHtml(p.ask)}<br />你可以說：</div>`
          : mode === 'order' && !p.correct && p.orderAnswer
            ? `<div class="eng-reveal-label">你排的是：${escapeHtml(p.orderAnswer)}<br />正確順序：</div>`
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
