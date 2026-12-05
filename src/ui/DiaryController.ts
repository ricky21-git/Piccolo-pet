import type Phaser from 'phaser';
import type { PetManager } from '../core/PetManager';
import { ALBUM_MAX_PHOTOS, PhotoAlbumService } from '../core/PhotoAlbumService';
import { getRoomThemeConfig } from '../data/rooms';
import type { SoundManager } from '../managers/SoundManager';
import type { AlbumPhoto, DiaryEntry } from '../types/pet';
import { ENGLISH_CATEGORIES, ENGLISH_PHRASES, getEnglishPhrase, type EnglishPhrase } from '../data/englishPhrases';
import { speakEnglish, stopSpeaking } from '../utils/speech';
import { bindShadowing } from './shadowing';

/** 照片縮小後的寬度（遊戲原生解析度 360x440，2 倍保留像素細節） */
const PHOTO_WIDTH = 540;
const PHOTO_QUALITY = 0.85;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

type DiaryTab = 'diary' | 'album' | 'phrases';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * 📔 狗狗日記與 📸 相簿
 * - 回憶分頁：PetManager 自動記下的里程碑，依日期分組（新 → 舊）
 * - 相簿分頁：拍下目前遊戲畫面（Phaser renderer snapshot），縮小成 JPEG 存在獨立 IndexedDB
 */
export class DiaryController {
  private readonly album = new PhotoAlbumService();
  private photos: AlbumPhoto[] = [];
  private viewingPhotoId: string | null = null;
  private isCapturing = false;
  private tab: DiaryTab = 'diary';
  /** 片語卡片目前顯示的句子 */
  private cardPhrase: EnglishPhrase | null = null;
  private cardSpeakTimer = 0;
  private stopCardShadow: (() => void) | null = null;

  private readonly modal = document.getElementById('diary-modal')!;
  private readonly listEl = document.getElementById('diary-list')!;
  private readonly diaryView = document.getElementById('diary-view')!;
  private readonly albumView = document.getElementById('album-view')!;
  private readonly albumGrid = document.getElementById('album-grid')!;
  private readonly albumCountEl = document.getElementById('album-count')!;
  private readonly takePhotoBtn = document.getElementById('btn-take-photo') as HTMLButtonElement;
  private readonly phraseView = document.getElementById('phrase-view')!;
  private readonly phraseList = document.getElementById('phrase-list')!;
  private readonly phraseCountEl = document.getElementById('phrase-count')!;
  private readonly card = document.getElementById('phrase-card-modal')!;
  private readonly viewer = document.getElementById('photo-viewer')!;
  private readonly viewerImg = document.getElementById('photo-viewer-img') as HTMLImageElement;
  private readonly viewerCaption = document.getElementById('photo-viewer-caption')!;
  private readonly viewerDownload = document.getElementById('photo-viewer-download') as HTMLAnchorElement;

  constructor(
    private readonly petManager: PetManager,
    private readonly soundManager: SoundManager,
    private readonly game: Phaser.Game,
    private readonly showToast: (message: string) => void
  ) {
    document.getElementById('btn-diary')!.addEventListener('click', () => {
      this.soundManager.playClick();
      this.open();
    });
    document.getElementById('diary-backdrop')!.addEventListener('click', () => this.close());
    document.getElementById('btn-diary-close')!.addEventListener('click', () => {
      this.soundManager.playClick();
      this.close();
    });
    this.modal.querySelectorAll<HTMLButtonElement>('[data-diary-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.soundManager.playClick();
        const tab = btn.dataset.diaryTab;
        this.switchTab(tab === 'album' || tab === 'phrases' ? tab : 'diary');
      });
    });
    this.takePhotoBtn.addEventListener('click', () => void this.takePhoto());
    this.albumGrid.addEventListener('click', (e) => {
      const thumb = (e.target as HTMLElement).closest<HTMLElement>('[data-photo-id]');
      if (thumb) this.openViewer(thumb.dataset.photoId ?? '');
    });

    const closeViewer = () => this.viewer.classList.add('hidden');
    document.getElementById('photo-viewer-backdrop')!.addEventListener('click', closeViewer);
    document.getElementById('photo-viewer-close')!.addEventListener('click', () => {
      this.soundManager.playClick();
      closeViewer();
    });
    document.getElementById('photo-viewer-delete')!.addEventListener('click', () => void this.deleteViewingPhoto());

    // 📜 今日英文小卡與片語收藏本
    this.game.events.on('daily-phrase-show', () => {
      const id = this.petManager.getState().dailyPhrase.id;
      const phrase = getEnglishPhrase(id);
      if (phrase) this.showPhraseCard(phrase, true);
    });
    const closeCard = () => {
      this.stopCardShadow?.();
      this.stopCardShadow = null;
      stopSpeaking();
      this.card.classList.add('hidden');
    };
    document.getElementById('phrase-card-backdrop')!.addEventListener('click', closeCard);
    document.getElementById('phrase-card-close')!.addEventListener('click', () => {
      this.soundManager.playClick();
      closeCard();
    });
    document.getElementById('phrase-card-play')!.addEventListener('click', () => {
      window.clearTimeout(this.cardSpeakTimer);
      if (this.cardPhrase) speakEnglish(this.cardPhrase.en);
    });
    document.getElementById('phrase-card-slow')!.addEventListener('click', () => {
      window.clearTimeout(this.cardSpeakTimer);
      if (this.cardPhrase) speakEnglish(this.cardPhrase.en, true);
    });
    document.getElementById('phrase-card-book')!.addEventListener('click', () => {
      this.soundManager.playClick();
      closeCard();
      this.tab = 'phrases';
      this.open();
    });
    this.phraseList.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-phrase]');
      if (!el) return;
      const phrase = getEnglishPhrase(el.dataset.phrase ?? '');
      if (!phrase) return;
      if (el.dataset.action === 'speak') speakEnglish(phrase.en);
      else this.showPhraseCard(phrase, el.dataset.today === '1');
    });

    // 數值每 10 分鐘更新也會觸發，只有日記開著且在回憶分頁時才重繪
    this.petManager.subscribe(() => {
      if (!this.modal.classList.contains('hidden') && this.tab === 'diary') this.renderDiary();
    });
  }

  open(): void {
    this.switchTab(this.tab);
    this.modal.classList.remove('hidden');
    void this.refreshAlbum();
  }

  /** 進入散步／跑步等全螢幕場景時一併關閉 */
  close(): void {
    this.modal.classList.add('hidden');
    this.viewer.classList.add('hidden');
    this.card.classList.add('hidden');
    this.stopCardShadow?.();
    this.stopCardShadow = null;
    stopSpeaking();
  }

  private switchTab(tab: DiaryTab): void {
    this.tab = tab;
    this.modal.querySelectorAll<HTMLElement>('[data-diary-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.diaryTab === tab);
      btn.setAttribute('aria-selected', String(btn.dataset.diaryTab === tab));
    });
    this.diaryView.classList.toggle('hidden', tab !== 'diary');
    this.albumView.classList.toggle('hidden', tab !== 'album');
    this.phraseView.classList.toggle('hidden', tab !== 'phrases');
    this.phraseCountEl.textContent = String(this.petManager.getPhraseBook().length);
    if (tab === 'diary') this.renderDiary();
    else if (tab === 'album') this.renderAlbum();
    else this.renderPhrases();
  }

  // ==================== 📒 片語收藏本 ====================

  private renderPhrases(): void {
    const state = this.petManager.getState();
    const book = this.petManager.getPhraseBook();
    const today = state.dailyPhrase.claimed ? getEnglishPhrase(state.dailyPhrase.id) : undefined;
    const todayHtml = today
      ? `<button type="button" class="phrase-today" data-phrase="${today.id}" data-today="1">
           <span class="phrase-today-label">📜 今日一句（點開重聽）</span>
           <span class="phrase-row-en">${escapeHtml(today.en)}</span>
           <span class="phrase-row-zh">${escapeHtml(today.zh)}</span>
         </button>`
      : '<div class="diary-empty">狗狗今天還沒叼英文小卡過來，在房間多陪牠一下吧！</div>';

    const ids = new Set(book);
    const sections = ENGLISH_CATEGORIES.map((cat) => {
      const items = ENGLISH_PHRASES.filter((p) => p.cat === cat.id && ids.has(p.id));
      if (items.length === 0) return '';
      const total = ENGLISH_PHRASES.filter((p) => p.cat === cat.id).length;
      const rows = items
        .map(
          (p) => `
            <div class="phrase-row">
              <button type="button" class="phrase-row-text" data-phrase="${p.id}">
                <span class="phrase-row-en">${escapeHtml(p.en)}</span>
                <span class="phrase-row-zh">${escapeHtml(p.zh)}</span>
              </button>
              <button type="button" class="eng-speak eng-speak-mini" data-phrase="${p.id}" data-action="speak" aria-label="播放">🔊</button>
            </div>`
        )
        .join('');
      return `
        <section class="diary-day">
          <div class="diary-day-title"><span>${cat.emoji} ${cat.name}</span><span>${items.length} / ${total}</span></div>
          ${rows}
        </section>`;
    }).join('');

    const summary = `<div class="album-hint">已收藏 ${book.length} / ${ENGLISH_PHRASES.length} 句・每天狗狗會叼一張新的英文小卡來</div>`;
    this.phraseList.innerHTML = todayHtml + summary + (sections || '');
  }

  /** 顯示片語卡片；isToday = 今日英文小卡（標題不同） */
  private showPhraseCard(phrase: EnglishPhrase, isToday: boolean): void {
    this.cardPhrase = phrase;
    const cat = ENGLISH_CATEGORIES.find((c) => c.id === phrase.cat);
    const now = new Date();
    document.getElementById('phrase-card-head')!.textContent = isToday
      ? `📜 今日英文・${now.getMonth() + 1}/${now.getDate()}`
      : '📒 片語收藏';
    document.getElementById('phrase-card-cat')!.textContent = cat ? `${cat.emoji} ${cat.name}` : '';
    document.getElementById('phrase-card-situation')!.textContent = phrase.zh;
    const askEl = document.getElementById('phrase-card-ask')!;
    askEl.textContent = phrase.ask ? `對方：“${phrase.ask}”` : '';
    askEl.classList.toggle('hidden', !phrase.ask);
    document.getElementById('phrase-card-en')!.textContent = phrase.en;
    document.getElementById('phrase-card-tip')!.textContent = `💡 ${phrase.tip}`;
    this.stopCardShadow?.();
    this.stopCardShadow = bindShadowing(document.getElementById('phrase-card-shadow')!, phrase.en);
    this.card.classList.remove('hidden');
    if (!this.petManager.getState().isMuted) {
      // 玩家先按 🔊 就取消這次自動發音，避免同一句唸兩次
      window.clearTimeout(this.cardSpeakTimer);
      this.cardSpeakTimer = window.setTimeout(() => {
        if (this.cardPhrase === phrase && !this.card.classList.contains('hidden')) speakEnglish(phrase.en);
      }, 300);
    }
  }

  // ==================== 📔 回憶 ====================

  private renderDiary(): void {
    const entries = this.petManager.getDiary();
    if (entries.length === 0) {
      this.listEl.innerHTML = '<div class="diary-empty">還沒有回憶，多陪陪狗狗吧！</div>';
      return;
    }
    const createdAt = this.petManager.getState().createdAt;
    const byDate = new Map<string, DiaryEntry[]>();
    for (const e of entries) {
      const list = byDate.get(e.date);
      if (list) list.push(e);
      else byDate.set(e.date, [e]);
    }
    const days = [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
    this.listEl.innerHTML = days
      .map(([date, list]) => {
        const [y, m, d] = date.split('-').map(Number);
        const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()];
        const companionDay = Math.floor(Math.max(0, list[0].at - createdAt) / DAY_MS) + 1;
        const rows = [...list]
          .sort((a, b) => b.at - a.at)
          .map((e) => {
            const t = new Date(e.at);
            return `
              <div class="diary-entry">
                <span class="diary-entry-time">${pad2(t.getHours())}:${pad2(t.getMinutes())}</span>
                <span aria-hidden="true">${escapeHtml(e.icon)}</span>
                <span>${escapeHtml(e.text)}</span>
              </div>`;
          })
          .join('');
        return `
          <section class="diary-day">
            <div class="diary-day-title">
              <span>${y} 年 ${m} 月 ${d} 日（${weekday}）</span>
              <span>陪伴第 ${companionDay} 天</span>
            </div>
            ${rows}
          </section>`;
      })
      .join('');
  }

  // ==================== 📸 相簿 ====================

  private async refreshAlbum(): Promise<void> {
    this.photos = await this.album.list();
    this.renderAlbum();
  }

  private renderAlbum(): void {
    this.albumCountEl.textContent = `${this.photos.length}/${ALBUM_MAX_PHOTOS}`;
    const full = this.photos.length >= ALBUM_MAX_PHOTOS;
    this.takePhotoBtn.textContent = full ? '📸 相簿已滿（先刪幾張吧）' : '📸 幫狗狗拍一張';
    if (this.photos.length === 0) {
      this.albumGrid.innerHTML = '<div class="diary-empty" style="grid-column: 1 / -1">還沒有照片，幫狗狗拍第一張吧！</div>';
      return;
    }
    this.albumGrid.innerHTML = this.photos
      .map((p) => {
        const t = new Date(p.at);
        return `
          <button type="button" class="album-thumb" data-photo-id="${escapeHtml(p.id)}" aria-label="查看照片">
            <img src="${p.dataUrl}" alt="" loading="lazy" />
            <span>${t.getMonth() + 1}/${t.getDate()}</span>
          </button>`;
      })
      .join('');
  }

  private async takePhoto(): Promise<void> {
    if (this.isCapturing) return;
    if (this.photos.length >= ALBUM_MAX_PHOTOS) {
      this.soundManager.playAlert();
      this.showToast(`相簿最多 ${ALBUM_MAX_PHOTOS} 張，先刪掉幾張再拍吧！`);
      return;
    }
    this.isCapturing = true;
    try {
      const dataUrl = await this.captureGame();
      const state = this.petManager.getState();
      const room = getRoomThemeConfig(state.currentRoom);
      const caption = `${room.emoji} ${room.name}・陪伴第 ${this.petManager.getCompanionDays()} 天`;
      const photo: AlbumPhoto = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        at: Date.now(),
        dataUrl,
        caption
      };
      if (!(await this.album.add(photo))) {
        this.soundManager.playAlert();
        this.showToast('照片存不進去，可能是裝置空間不足');
        return;
      }
      this.flash();
      this.soundManager.playClick();
      this.petManager.recordPhotoTaken(`${room.emoji} ${room.name}`);
      this.showToast('📸 喀嚓！照片已放進相簿');
      await this.refreshAlbum();
    } catch (err) {
      console.warn('[DiaryController] 拍照失敗:', err);
      this.soundManager.playAlert();
      this.showToast('拍照失敗了，再試一次吧！');
    } finally {
      this.isCapturing = false;
    }
  }

  /** 擷取 Phaser 畫面並縮小成 JPEG data URL */
  private captureGame(): Promise<string> {
    return new Promise((resolve, reject) => {
      this.game.renderer.snapshot((snap) => {
        if (!(snap instanceof HTMLImageElement)) {
          reject(new Error('snapshot did not return an image'));
          return;
        }
        const draw = () => {
          const w = PHOTO_WIDTH;
          const h = Math.round((snap.naturalHeight / snap.naturalWidth) * w);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('no 2d context'));
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(snap, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', PHOTO_QUALITY));
        };
        if (snap.complete && snap.naturalWidth > 0) draw();
        else {
          snap.onload = draw;
          snap.onerror = () => reject(new Error('snapshot image failed to load'));
        }
      }, 'image/png');
    });
  }

  private flash(): void {
    const stage = document.querySelector('.stage-wrapper');
    if (!stage) return;
    const el = document.createElement('div');
    el.className = 'camera-flash';
    stage.appendChild(el);
    window.setTimeout(() => el.remove(), 500);
  }

  private openViewer(id: string): void {
    const photo = this.photos.find((p) => p.id === id);
    if (!photo) return;
    this.soundManager.playClick();
    this.viewingPhotoId = id;
    const t = new Date(photo.at);
    const stamp = `${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} ${pad2(t.getHours())}:${pad2(t.getMinutes())}`;
    this.viewerImg.src = photo.dataUrl;
    this.viewerCaption.textContent = `${stamp}・${photo.caption}`;
    this.viewerDownload.href = photo.dataUrl;
    this.viewerDownload.download = `piccolo-${t.getFullYear()}${pad2(t.getMonth() + 1)}${pad2(t.getDate())}-${pad2(t.getHours())}${pad2(t.getMinutes())}.jpg`;
    this.viewer.classList.remove('hidden');
  }

  private async deleteViewingPhoto(): Promise<void> {
    if (!this.viewingPhotoId) return;
    if (!window.confirm('確定要刪除這張照片嗎？')) return;
    await this.album.remove(this.viewingPhotoId);
    this.viewingPhotoId = null;
    this.viewer.classList.add('hidden');
    this.showToast('🗑️ 已刪除照片');
    await this.refreshAlbum();
  }
}
