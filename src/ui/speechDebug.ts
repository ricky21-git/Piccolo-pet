import { getSpeakVoice, isIOS, isSpeechAvailable, logSpeech, speechLog } from '../utils/speech';

/**
 * 🔧 發音診斷面板：網址加上 ?speechdebug 時顯示（正式版也可用，方便在手機上回報問題）
 * 顯示瀏覽器、語音清單、語音合成狀態與事件紀錄，並提供三種測試發音按鈕。
 */
export function maybeShowSpeechDebug(): void {
  if (!new URLSearchParams(window.location.search).has('speechdebug')) return;
  logSpeech('📄 頁面載入');

  const panel = document.createElement('div');
  const PANEL_STYLE = [
    'position:fixed',
    'left:8px',
    'right:8px',
    'bottom:8px',
    'z-index:99999',
    'max-height:60vh',
    'overflow:auto',
    'padding:10px',
    'background:rgba(15,15,25,0.94)',
    'color:#e5e7eb',
    'font:12px/1.45 ui-monospace,Menlo,monospace',
    'border:2px solid #facc15',
    'border-radius:8px'
  ].join(';');
  panel.style.cssText = PANEL_STYLE;
  document.body.appendChild(panel);

  // 縮小後只剩右上角一顆小按鈕，不擋遊戲；背景持續記錄，點開即可複製
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.style.cssText = [
    'position:fixed',
    'top:calc(env(safe-area-inset-top, 0px) + 6px)',
    'right:6px',
    'z-index:99999',
    'padding:5px 9px',
    'font:12px ui-monospace,Menlo,monospace',
    'color:#facc15',
    'background:rgba(15,15,25,0.9)',
    'border:2px solid #facc15',
    'border-radius:14px',
    'display:none'
  ].join(';');
  document.body.appendChild(pill);
  let minimized = false;
  const setMinimized = (value: boolean) => {
    minimized = value;
    panel.style.display = value ? 'none' : 'block';
    pill.style.display = value ? 'block' : 'none';
    if (!value) render();
    else updatePill();
  };
  const updatePill = () => {
    pill.textContent = `🔧 診斷（${speechLog.length + extraLog.length}）`;
  };
  pill.addEventListener('click', () => setMinimized(false));

  const synth = isSpeechAvailable() ? window.speechSynthesis : null;

  const test = (label: string, text: string, lang: string, voice: SpeechSynthesisVoice | null) => {
    if (!synth) return;
    if (synth.paused) synth.resume();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    if (voice) u.voice = voice;
    u.onstart = () => log(`${label} ▶ start`);
    u.onend = () => log(`${label} ■ end`);
    u.onerror = (e) => log(`${label} ✖ ${(e as SpeechSynthesisErrorEvent).error}`);
    (window as unknown as { __debugUtter?: SpeechSynthesisUtterance }).__debugUtter = u;
    synth.speak(u);
    log(`${label} speak() voice=${voice?.name ?? '(系統預設)'}`);
  };

  /** 實驗：用 <audio> 播一小段靜音，讓 Safari 重新啟用一般播放的音訊工作階段，再唸英文 */
  const primeThenSpeak = (label: string, setPlayback: boolean) => {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (setPlayback && session) {
      try {
        session.type = 'playback';
      } catch {
        /* 不支援就略過 */
      }
    }
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
    const audio = new Audio(silentWavUrl());
    audio.volume = 1;
    log(`${label} 靜音檔 play() session=${session?.type ?? '-'}`);
    audio.play().then(
      () => {
        log(`${label} 靜音檔播放中`);
        window.setTimeout(() => test(label, `Hello! This is test ${label}.`, 'en-US', null), 300);
      },
      (err) => log(`${label} 靜音檔失敗 ${(err as Error).name}`)
    );
  };

  const LONG_TEXT =
    'This is a long sentence for testing. One, two, three, four, five, six, seven, eight, nine, ten. If you hear the word finish, it worked. Finish.';
  let loopAudio: HTMLAudioElement | null = null;
  let beepCtx: AudioContext | null = null;

  const beepLater = (label: string) => {
    window.setTimeout(() => {
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        beepCtx ??= new Ctx();
        void beepCtx.resume();
        const osc = beepCtx.createOscillator();
        const gain = beepCtx.createGain();
        gain.gain.value = 0.15;
        osc.frequency.value = 880;
        osc.connect(gain).connect(beepCtx.destination);
        osc.start();
        osc.stop(beepCtx.currentTime + 0.15);
        log(`${label} 🔔 嗶 ctx=${beepCtx.state}`);
      } catch (err) {
        log(`${label} 嗶失敗 ${(err as Error).name}`);
      }
    }, 2000);
  };

  const speakLong = (label: string, beep: boolean) => {
    test(label, LONG_TEXT, 'en-US', null);
    if (beep) beepLater(label);
  };

  const longTest = (n: number) => {
    const label = `L${n}`;
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
    loopAudio?.pause();
    if (n === 1 || n === 5) {
      speakLong(label, n === 5);
      return;
    }
    const audio = new Audio(silentWavUrl());
    audio.loop = n === 4;
    if (n === 4) loopAudio = audio;
    audio.onended = () => {
      log(`${label} 靜音檔 ended`);
      if (n === 3) window.setTimeout(() => speakLong(label, false), 100);
    };
    audio.play().then(
      () => {
        log(`${label} 靜音檔播放中 loop=${audio.loop}`);
        if (n === 2 || n === 6) window.setTimeout(() => speakLong(label, n === 6), 300);
        if (n === 4) window.setTimeout(() => speakLong(label, false), 300);
      },
      (err) => log(`${label} 靜音檔失敗 ${(err as Error).name}`)
    );
  };

  const extraLog: string[] = [];
  const log = (line: string) => {
    extraLog.push(`${new Date().toLocaleTimeString()} ${line}`);
    if (extraLog.length > 60) extraLog.shift();
    render();
  };

  const info = (): string => {
    const voices = synth?.getVoices() ?? [];
    const en = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    const picked = getSpeakVoice();
    return [
      `UA: ${navigator.userAgent}`,
      `iOS: ${isIOS}  speechSynthesis: ${!!synth}`,
      `voices: ${voices.length}（英文 ${en.length}）`,
      `英文語音: ${en.slice(0, 8).map((v) => `${v.name}[${v.lang}]${v.localService ? '' : '(雲端)'}`).join(', ') || '—'}`,
      `遊戲使用: ${picked ? picked.name : '(系統預設 en-US)'}`,
      `synth: speaking=${synth?.speaking} pending=${synth?.pending} paused=${synth?.paused}`,
      `audioSession.type: ${session ? session.type : '(不支援)'}`
    ].join('\n');
  };

  const render = () => {
    if (minimized) {
      updatePill();
      return;
    }
    panel.innerHTML = `
      <div style="font-weight:700;color:#facc15;margin-bottom:6px">🔧 發音診斷（截圖或按「複製」回報）</div>
      <pre style="white-space:pre-wrap;margin:0 0 8px">${escapeHtml(info())}</pre>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
        <button data-t="a">A 英文・系統預設</button>
        <button data-t="b">B 英文・遊戲語音</button>
        <button data-t="c">C 中文</button>
        <button data-t="d">D 先播靜音檔再唸</button>
        <button data-t="e">E 切 playback＋靜音檔再唸</button>
      </div>
      <div style="color:#facc15;margin-bottom:4px">長句測試（約 8 秒，聽是否完整唸完）</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
        <button data-t="l1">1 直接唸</button>
        <button data-t="l2">2 靜音檔後唸</button>
        <button data-t="l3">3 靜音檔播完才唸</button>
        <button data-t="l4">4 循環靜音檔＋唸</button>
        <button data-t="l5">5 直接唸＋2秒後嗶</button>
        <button data-t="l6">6 靜音檔後唸＋2秒後嗶</button>
        <button data-t="stop">⏹ 停</button>
        <button data-t="copy">📋 複製</button>
        <button data-t="min">➖ 縮小去玩</button>
        <button data-t="close">✕</button>
      </div>
      <pre style="white-space:pre-wrap;margin:0;color:#a7f3d0">${escapeHtml([...speechLog, ...extraLog].join('\n') || '（還沒有發音紀錄）')}</pre>`;
    panel.querySelectorAll('button').forEach((b) => {
      b.style.cssText = 'padding:6px 9px;font:inherit;background:#374151;color:#fff;border:1px solid #9ca3af;border-radius:5px';
    });
  };

  panel.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-t]')?.dataset.t;
    if (t === 'a') test('A', 'Hello! This is test A.', 'en-US', null);
    else if (t === 'b') test('B', 'Hello! This is test B.', 'en-US', getSpeakVoice());
    else if (t === 'c') test('C', '你好，這是中文測試。', 'zh-TW', null);
    else if (t === 'd' || t === 'e') primeThenSpeak(t.toUpperCase(), t === 'e');
    else if (t && /^l[1-6]$/.test(t)) longTest(Number(t.slice(1)));
    else if (t === 'stop') {
      synth?.cancel();
      loopAudio?.pause();
      log('⏹ 停止');
    }
    else if (t === 'copy') {
      const text = `${info()}\n---\n${[...speechLog, ...extraLog].join('\n')}`;
      void navigator.clipboard?.writeText(text).then(
        () => log('📋 已複製'),
        () => log('📋 複製失敗，請截圖')
      );
    } else if (t === 'min') setMinimized(true);
    else if (t === 'close') {
      panel.remove();
      pill.remove();
    }
  });

  window.addEventListener('pet-speech-log', render);
  synth?.addEventListener?.('voiceschanged', render);
  render();
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

let silentUrl = '';
/** 產生 0.5 秒 8kHz 8-bit 單聲道的靜音 WAV（data URL） */
function silentWavUrl(): string {
  if (silentUrl) return silentUrl;
  const samples = 4000;
  const buf = new Uint8Array(44 + samples);
  const view = new DataView(buf.buffer);
  const str = (o: number, t: string) => [...t].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  str(36, 'data');
  view.setUint32(40, samples, true);
  buf.fill(128, 44);
  let bin = '';
  buf.forEach((b) => (bin += String.fromCharCode(b)));
  silentUrl = `data:audio/wav;base64,${btoa(bin)}`;
  return silentUrl;
}
