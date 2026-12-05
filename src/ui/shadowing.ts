import {
  getOnDeviceStatus,
  installOnDevice,
  isRecognitionAvailable,
  listenEnglish,
  scoreShadowing,
  logSpeech,
  beginMicSession,
  endMicSession,
  speakEnglish,
  isIOS,
  stopSpeaking,
  type OnDeviceStatus,
  type ShadowScore
} from '../utils/speech';

/** 跟讀達標分數（英文會話裡達標可加分） */
export const SHADOW_PASS_SCORE = 80;
/** 錄音自己聽：最長錄幾秒 */
const RECORD_MAX_MS = 8000;

const isEdge = typeof navigator !== 'undefined' && /Edg\//.test(navigator.userAgent);

const ERROR_TEXT: Record<string, string> = {
  'not-allowed': '🎤 需要允許麥克風權限才能跟讀喔（瀏覽器網址列旁可以設定）',
  'service-not-allowed': '🎤 需要允許麥克風權限才能跟讀喔',
  'no-speech': '👂 沒聽到聲音，靠近麥克風再試一次',
  'audio-capture': '🎤 找不到麥克風，請確認裝置有接上',
  busy: '⏳ 麥克風忙碌中，稍等一下再試',
  'language-not-supported': '🌐 離線英文辨識還沒準備好，請先下載',
  unsupported: '🎤 這個瀏覽器不支援語音辨識，可以用下方「錄音自己聽」練習'
};

/** 線上辨識連不上（network）時的說明：Chrome 可改用離線辨識，Edge 建議換 Chrome */
function networkText(status: OnDeviceStatus): string {
  if (status === 'downloadable' || status === 'downloading') {
    return '🌐 線上語音辨識連不上（可能是網路或公司防火牆擋住）。下載離線英文辨識後，就能在電腦上直接辨識、不需要連線。';
  }
  if (isEdge) {
    return '🌐 Edge 的線上語音辨識連不上，而且 Edge 不支援離線辨識。建議改用 Chrome 開啟（可下載離線辨識），或先用下方「錄音自己聽」練習。';
  }
  return '🌐 線上語音辨識連不上，請確認網路（公司網路可能會擋語音服務），或先用下方「錄音自己聽」練習。';
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function verdict(score: number): string {
  if (score >= 90) return '🌟 太棒了！發音很清楚';
  if (score >= SHADOW_PASS_SCORE) return '👍 很好！幾乎都唸對了';
  if (score >= 50) return '💪 不錯，再試一次，注意灰色的字';
  return '🤔 好像沒聽清楚，先聽一次再跟著唸';
}

function isRecorderAvailable(): boolean {
  return typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/**
 * 在 container 裡放跟讀工具：
 * - 🎤 跟讀這句：語音辨識打分（已下載離線模型就在本機辨識；線上失敗時 Chrome 可一鍵下載離線辨識）
 * - 🎙️ 錄音自己聽：錄下自己的聲音，和原音輪流播放比較（不需要辨識服務，任何瀏覽器都能用）
 * 回傳清除函式（換題或關閉視窗時呼叫，會停止收音與錄音）。
 */
export function bindShadowing(
  container: HTMLElement,
  target: string,
  onScore?: (result: ShadowScore) => void
): () => void {
  const canRecognize = isRecognitionAvailable();
  const canRecord = isRecorderAvailable();
  container.innerHTML = `
    ${canRecognize ? '<button type="button" class="eng-shadow-btn" data-sh="listen">🎤 跟讀這句</button>' : ''}
    <div class="eng-shadow-result hidden"></div>
    ${
      canRecord
        ? `<div class="eng-record-row">
            <button type="button" class="eng-record-btn" data-sh="record">🎙️ 錄音自己聽</button>
            <button type="button" class="eng-record-btn hidden" data-sh="play-native">▶️ 原音</button>
            <button type="button" class="eng-record-btn hidden" data-sh="play-mine">▶️ 我的錄音</button>
          </div>`
        : ''
    }`;
  const listenBtn = container.querySelector<HTMLButtonElement>('[data-sh="listen"]');
  const resultEl = container.querySelector<HTMLElement>('.eng-shadow-result')!;
  const recordBtn = container.querySelector<HTMLButtonElement>('[data-sh="record"]');
  const playNativeBtn = container.querySelector<HTMLButtonElement>('[data-sh="play-native"]');
  const playMineBtn = container.querySelector<HTMLButtonElement>('[data-sh="play-mine"]');
  if (!canRecognize) {
    resultEl.innerHTML = `<div class="eng-shadow-hint">${ERROR_TEXT.unsupported}</div>`;
    resultEl.classList.remove('hidden');
  }

  let disposed = false;
  let stopListen: (() => void) | null = null;
  let best = 0;
  let onDevice: OnDeviceStatus = 'unavailable';
  const statusReady = canRecognize ? getOnDeviceStatus().then((s) => (onDevice = s)) : Promise.resolve(onDevice);

  const showMessage = (html: string) => {
    resultEl.innerHTML = html;
    resultEl.classList.remove('hidden');
  };

  // ==================== 🎤 語音辨識 ====================

  const setListenIdle = () => {
    stopListen = null;
    if (!listenBtn) return;
    listenBtn.classList.remove('is-listening');
    listenBtn.disabled = false;
    listenBtn.textContent = best > 0 ? `🎤 再唸一次（最佳 ${best} 分）` : '🎤 跟讀這句';
  };

  const startListening = (local: boolean) => {
    if (!listenBtn || disposed) return;
    listenBtn.classList.add('is-listening');
    listenBtn.textContent = '👂 請說…（點一下取消）';
    showMessage(`<div class="eng-shadow-hint">對著麥克風唸出上面的英文句子${local ? '（離線辨識）' : ''}</div>`);
    stopListen = listenEnglish(
      {
        onResult: (transcripts) => {
          const r = scoreShadowing(target, transcripts);
          best = Math.max(best, r.score);
          const words = r.words
            .map((w) => `<span class="${w.hit ? 'is-hit' : 'is-miss'}">${escapeHtml(w.text)}</span>`)
            .join(' ');
          showMessage(`
            <div class="eng-shadow-score ${r.score >= SHADOW_PASS_SCORE ? 'is-pass' : ''}">${r.score} 分・${verdict(r.score)}</div>
            <div class="eng-shadow-words">${words}</div>
            <div class="eng-shadow-heard">辨識到：${escapeHtml(r.heard || '（沒有聽到）')}</div>
            ${isIOS ? '<div class="eng-shadow-note">📱 如果跟讀後沒聲音、上方麥克風圖示一直亮著，請重新整理頁面</div>' : ''}`);
          onScore?.(r);
        },
        onError: (code) => {
          if (code === 'aborted' || disposed) return;
          if (code === 'network' || (code === 'language-not-supported' && onDevice !== 'unavailable')) {
            showNetworkHelp();
            return;
          }
          showMessage(
            `<div class="eng-shadow-hint">${ERROR_TEXT[code] ?? `😵 辨識失敗（${escapeHtml(code)}），再試一次`}</div>`
          );
        },
        onEnd: () => setListenIdle()
      },
      local
    );
  };

  /** 線上辨識失敗：可下載離線模型就顯示下載按鈕 */
  const showNetworkHelp = () => {
    const canInstall = onDevice === 'downloadable' || onDevice === 'downloading';
    showMessage(`
      <div class="eng-shadow-hint">${networkText(onDevice)}</div>
      ${canInstall ? '<button type="button" class="eng-record-btn eng-install-btn" data-sh="install">⬇️ 下載離線英文辨識（只需一次）</button>' : ''}`);
  };

  const installModel = async (btn: HTMLButtonElement) => {
    btn.disabled = true;
    btn.textContent = '⏳ 下載中…第一次需要一點時間';
    if (listenBtn) listenBtn.disabled = true;
    const ok = await installOnDevice();
    if (disposed) return;
    onDevice = await getOnDeviceStatus();
    if (listenBtn) listenBtn.disabled = false;
    if (ok && onDevice === 'available') {
      showMessage('<div class="eng-shadow-hint">✅ 離線英文辨識已就緒，之後跟讀都不需要網路！開始聽你說…</div>');
      startListening(true);
    } else {
      showMessage(
        '<div class="eng-shadow-hint">😵 離線辨識下載失敗（下載模型本身也需要網路）。可以稍後再試，或先用「錄音自己聽」練習。</div>'
      );
    }
  };

  // ==================== 🎙️ 錄音自己聽 ====================

  let recorder: MediaRecorder | null = null;
  let recordStream: MediaStream | null = null;
  let recordTimer = 0;
  let recordingUrl = '';
  let playback: HTMLAudioElement | null = null;

  const stopRecording = () => {
    window.clearTimeout(recordTimer);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };

  const releaseStream = () => {
    if (!recordStream) return;
    recordStream.getTracks().forEach((t) => t.stop());
    recordStream = null;
    endMicSession();
  };

  const startRecording = async () => {
    if (!recordBtn) return;
    stopSpeaking();
    beginMicSession();
    try {
      recordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      endMicSession();
      const name = err instanceof Error ? err.name : String(err);
      logSpeech(`🎙️ getUserMedia failed: ${name} ${err instanceof Error ? err.message : ''}`);
      // 只有真的被拒絕才是權限問題；麥克風被佔用（剛才的跟讀還沒放開）會是 NotReadableError / AbortError
      const text =
        name === 'NotAllowedError' || name === 'SecurityError'
          ? ERROR_TEXT['not-allowed']
          : `🎤 麥克風目前被佔用，無法錄音（${escapeHtml(name)}）。${
              isIOS ? 'iPhone 上剛用過跟讀時會這樣，請重新整理頁面。' : '請稍後再試。'
            }`;
      showMessage(`<div class="eng-shadow-hint">${text}</div>`);
      return;
    }
    if (disposed) {
      releaseStream();
      return;
    }
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(recordStream);
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      releaseStream();
      recorder = null;
      if (disposed) return;
      recordBtn.classList.remove('is-listening');
      recordBtn.textContent = '🎙️ 重錄';
      if (chunks.length === 0) return;
      if (recordingUrl) URL.revokeObjectURL(recordingUrl);
      recordingUrl = URL.createObjectURL(new Blob(chunks, { type: chunks[0].type || 'audio/webm' }));
      playNativeBtn?.classList.remove('hidden');
      playMineBtn?.classList.remove('hidden');
      playMine();
    };
    recorder.start();
    recordBtn.classList.add('is-listening');
    recordBtn.textContent = '⏹️ 錄音中…點一下停止';
    recordTimer = window.setTimeout(stopRecording, RECORD_MAX_MS);
  };

  const playMine = () => {
    if (!recordingUrl) return;
    stopSpeaking();
    playback?.pause();
    playback = new Audio(recordingUrl);
    void playback.play().catch(() => undefined);
  };

  container.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-sh]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.sh;
    if (action === 'listen') {
      if (stopListen) {
        stopListen();
        setListenIdle();
        return;
      }
      stopRecording();
      listenBtn!.disabled = true;
      void statusReady.then(() => {
        if (disposed) return;
        listenBtn!.disabled = false;
        startListening(onDevice === 'available');
      });
    } else if (action === 'install') {
      void installModel(btn);
    } else if (action === 'record') {
      if (recorder) stopRecording();
      else {
        stopListen?.();
        void startRecording();
      }
    } else if (action === 'play-native') {
      playback?.pause();
      speakEnglish(target);
    } else if (action === 'play-mine') {
      playMine();
    }
  });

  return () => {
    disposed = true;
    stopListen?.();
    stopListen = null;
    stopRecording();
    releaseStream();
    playback?.pause();
    if (recordingUrl) URL.revokeObjectURL(recordingUrl);
  };
}
