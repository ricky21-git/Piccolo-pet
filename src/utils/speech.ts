/**
 * 🔊 英文發音：使用瀏覽器內建的 Web Speech API（speechSynthesis），不需要音檔。
 * 各平台聲音不同；優先挑比較自然的美式英文語音。
 */

const PREFERRED_VOICE_HINTS = [
  'Google US English',
  'Samantha',
  'Microsoft Aria',
  'Microsoft Jenny',
  'Microsoft Guy',
  'Natural',
  'Alex'
];

let cachedVoice: SpeechSynthesisVoice | null | undefined;
/** 目前這句的 utterance：保留參照，避免被垃圾回收而唸到一半消失（Safari / Chrome 都有這個問題） */
let currentUtterance: SpeechSynthesisUtterance | null = null;

/** iPhone / iPad（iPadOS 13+ 會偽裝成 Mac，用觸控點判斷） */
export const isIOS =
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1));

export function isSpeechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function pickVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice !== undefined) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null; // 語音清單還沒載入，下次再挑
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const us = english.filter((v) => v.lang.toLowerCase().replace('_', '-') === 'en-us');
  const pool = us.length > 0 ? us : english;
  cachedVoice =
    PREFERRED_VOICE_HINTS.map((hint) => pool.find((v) => v.name.includes(hint))).find(Boolean) ?? pool[0] ?? null;
  return cachedVoice;
}

/**
 * 🧪 ?speechlegacy：改用加入跟讀之前的原始發音寫法（cancel→speak、指定 Samantha 等語音、
 * 不解鎖、不播靜音檔、不碰音訊模式），用來比對 iPhone Safari 的發音問題是不是後來的修改造成的。
 */
export const SPEECH_LEGACY =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('speechlegacy');

if (isSpeechAvailable()) {
  // Chrome 的語音清單是非同步載入
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    cachedVoice = undefined;
  });
  // iOS 規定第一次發音必須在使用者手勢當下：第一次點擊時先唸一個無聲的空白「解鎖」，之後延遲播放的句子才會有聲音
  const unlock = () => {
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    } catch {
      /* 忽略 */
    }
  };
  if (!SPEECH_LEGACY) window.addEventListener('pointerdown', unlock, { once: true, capture: true });
}

// ==================== Safari 麥克風後的音訊恢復 ====================

/** 用麥克風後通知遊戲音效恢復（SoundManager 監聽這個事件） */
export const AUDIO_RECOVER_EVENT = 'pet-audio-recover';

type AudioSessionType = 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';

/** Safari 16.4+ 的 navigator.audioSession：控制音訊要走「錄音＋播放」還是一般播放 */
function getAudioSession(): { type: AudioSessionType } | undefined {
  return (navigator as Navigator & { audioSession?: { type: AudioSessionType } }).audioSession;
}

function setAudioSessionType(type: AudioSessionType): void {
  const session = getAudioSession();
  if (!session) return;
  try {
    session.type = type;
  } catch {
    /* 舊版瀏覽器不支援 */
  }
}

/** 目前是否有在使用麥克風（跟讀辨識或錄音） */
let micActive = false;
/** iOS 這個頁面是否用過麥克風（用過之後 Safari 的語音合成需要先「喚醒」才有聲音） */
let iosMicUsed = false;

// ==================== Safari 用過麥克風後的喚醒 ====================
// Safari 用過麥克風後，沒有影音在播放時會停用音訊，語音合成只「有在唸」卻沒聲音。
// iPhone 實測：先用 <audio> 播一小段靜音檔讓 Safari 重新啟用播放，再發音就有聲音。

let primer: HTMLAudioElement | null = null;
let primerUrl = '';

/** 0.5 秒 8kHz 8-bit 單聲道的靜音 WAV（data URL） */
function silentWavUrl(): string {
  if (primerUrl) return primerUrl;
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
  primerUrl = `data:audio/wav;base64,${btoa(bin)}`;
  return primerUrl;
}

/**
 * 播放靜音檔讓 Safari 保持「有影音在播放」：loop = true 時持續循環到 releaseAudio()。
 * 同一個 <audio> 在點擊當下播過一次後，之後延遲播放也允許。
 */
function primeAudio(loop = false): Promise<boolean> {
  try {
    if (!primer) {
      primer = new Audio(silentWavUrl());
      primer.preload = 'auto';
    }
    primer.loop = loop;
    if (primer.paused) primer.currentTime = 0;
    return primer.play().then(
      () => true,
      (err) => {
        logSpeech(`🔈 喚醒失敗 ${(err as Error).name}`);
        return false;
      }
    );
  } catch {
    return Promise.resolve(false);
  }
}

let releaseTimer = 0;

/**
 * 發音期間讓遊戲音效讓位（SoundManager 監聽，detail = true 暫停、false 恢復）。
 * iPhone Safari：遊戲音效（Web Audio）正在播放時，語音合成根本不會開始或被擠掉。
 */
export const SPEECH_HOLD_EVENT = 'pet-speech-hold';
let speechHold = false;

function setSpeechHold(hold: boolean): void {
  if (speechHold === hold) return;
  speechHold = hold;
  logSpeech(hold ? '🤫 遊戲音效讓位' : '🔔 遊戲音效恢復');
  window.dispatchEvent(new CustomEvent(SPEECH_HOLD_EVENT, { detail: hold }));
}

/** 發音結束：停止循環的靜音檔、恢復遊戲音效 */
function releaseAudio(): void {
  window.clearTimeout(releaseTimer);
  releaseTimer = 0;
  setSpeechHold(false);
  if (primer && !primer.paused) {
    primer.loop = false;
    primer.pause();
  }
}

/** 依句子長度估計唸完的時間（iOS 的 onend 不一定會觸發，作為保險） */
function estimateSpeakMs(text: string, slow: boolean): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(2500, (words * 420) / (slow ? 0.65 : 0.95)) + 1500;
}

if (isIOS && !SPEECH_LEGACY) {
  // 第一次點擊當下播放一次靜音檔「解鎖」，之後自動發音時才能播放
  // 用過麥克風後，每次點擊當下都再喚醒一次
  // 按「跟讀／錄音」那一下不播：影音播放會干擾 Safari 收音
  let unlocked = false;
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (micActive) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-sh="listen"], [data-sh="record"]')) return;
      if (unlocked && !iosMicUsed) return;
      unlocked = true;
      if (primer && !primer.paused) return; // 正在發音中，不要打斷循環
      void primeAudio();
    },
    { capture: true }
  );
}
let restoreTimers: number[] = [];

/** 開始收音前：讓 Safari 進入錄音＋播放模式 */
export function beginMicSession(): void {
  micActive = true;
  if (isIOS) iosMicUsed = true;
  restoreTimers.forEach((id) => window.clearTimeout(id));
  restoreTimers = [];
  // 不主動切換音訊模式：iPhone 實測強制切成 play-and-record / playback 後，發音會「有在唸但沒聲音」
  logSpeech(`🎤 mic start session=${getAudioSession()?.type ?? '-'}`);
}

/** 沒在收音時，把卡在「錄音＋播放」的音訊模式切回一般播放（iPhone 才會從喇叭出聲） */
/**
 * 只有卡在「錄音＋播放」時才切回一般播放。
 * 注意：發音當下切換音訊模式或喚醒 Web Audio 會把 iOS 的語音合成打斷（唸一下就斷掉），所以平常不碰。
 */
function fixStuckSession(): void {
  if (micActive) return;
  const session = getAudioSession();
  // 用完麥克風後恢復 Safari 預設的 auto（跟讀前在 auto 下發音正常）
  if (session && session.type !== 'auto') {
    const before = session.type;
    setAudioSessionType('auto');
    logSpeech(`🔁 session ${before} → ${session.type}`);
  }
}

/** 麥克風結束後：切回一般播放、解除語音合成暫停，並通知遊戲音效恢復 */
function restoreOutputSession(): void {
  if (SPEECH_LEGACY) return;
  if (micActive) return;
  fixStuckSession();
  if (isSpeechAvailable() && window.speechSynthesis.paused) window.speechSynthesis.resume();
  window.dispatchEvent(new Event(AUDIO_RECOVER_EVENT));
}

/**
 * 收音結束後：Safari 用過麥克風會停在「錄音＋播放」模式（iPhone 聲音改走聽筒、幾乎聽不到），
 * Web Audio 也可能變成 interrupted。麥克風真正釋放前切換可能無效，所以當下與稍後各再切一次。
 */
export function endMicSession(): void {
  micActive = false;
  logSpeech('🎤 mic end');
  if (isSpeechAvailable()) stopSpeaking();
  restoreOutputSession();
  restoreTimers.forEach((id) => window.clearTimeout(id));
  restoreTimers = [250, 800, 1600].map((ms) => window.setTimeout(restoreOutputSession, ms));
}

/** 發音事件紀錄（?speechdebug 診斷頁顯示用） */
export const speechLog: string[] = [];
export function logSpeech(line: string): void {
  speechLog.push(`${new Date().toLocaleTimeString()} ${line}`);
  if (speechLog.length > 120) speechLog.shift();
  window.dispatchEvent(new Event('pet-speech-log'));
}

/** 實際要用的語音：iOS 不指定語音（指定未下載的語音會完全沒聲音），交給系統依 lang 選 */
export function getSpeakVoice(): SpeechSynthesisVoice | null {
  if (SPEECH_LEGACY) return pickVoice();
  return isIOS ? null : pickVoice();
}

function doSpeak(text: string, slow: boolean, voice: SpeechSynthesisVoice | null): void {
  const synth = window.speechSynthesis;
  const utter = new SpeechSynthesisUtterance(text);
  if (voice) utter.voice = voice;
  utter.lang = voice?.lang ?? 'en-US';
  utter.rate = slow ? 0.65 : 0.95;
  utter.pitch = 1;
  utter.volume = 1;
  utter.onstart = () => logSpeech(`▶ start「${text.slice(0, 24)}」`);
  utter.onend = () => {
    logSpeech('■ end');
    if (currentUtterance === utter) {
      currentUtterance = null;
      speakingUntil = 0;
      if (isIOS) releaseAudio();
    }
  };
  utter.onerror = (e) => {
    logSpeech(`✖ error: ${(e as SpeechSynthesisErrorEvent).error}`);
    if (currentUtterance === utter && isIOS) releaseAudio();
  };
  if (isIOS) {
    window.clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(releaseAudio, estimateSpeakMs(text, slow));
  }
  currentUtterance = utter;
  synth.speak(utter);
  logSpeech(
    `speak() voice=${voice?.name ?? '(系統預設)'} paused=${synth.paused} session=${getAudioSession()?.type ?? '-'} mic=${micActive}`
  );
}

/** 每次發音／停止都會遞增，等待喚醒期間被停止或換句時就不再唸舊句子 */
let speakSeq = 0;

/**
 * 預計唸完的時間（自動發音判斷「是不是已經在唸」用）。
 * 不看 speechSynthesis.speaking：iPhone Safari 唸完後常一直卡在 true，會讓自動發音永遠被跳過。
 */
let speakingUntil = 0;

/** 是否正在唸（依自己記錄的預估時間）：自動發音遇到這種情況就不要從頭重唸 */
export function isSpeakingNow(): boolean {
  return Date.now() < speakingUntil;
}

/** 唸出英文句子；slow = 🐢 慢速 */
export function speakEnglish(text: string, slow = false): void {
  if (!isSpeechAvailable() || !text) return;
  speakingUntil = Date.now() + 400 + estimateSpeakMs(text, slow);
  if (SPEECH_LEGACY) {
    speakLegacy(text, slow);
    return;
  }
  const synth = window.speechSynthesis;
  // 發音前只處理「卡在錄音模式」與「語音合成暫停」，不碰遊戲音效（避免把發音打斷）
  fixStuckSession();
  if (synth.paused) synth.resume();
  const voice = getSpeakVoice();
  // iPhone Safari：先用 <audio> 播一小段靜音檔喚醒播放，稍等再唸
  // （實測：循環播放靜音檔時語音合成完全不會開始，所以只播一次）
  const seq = ++speakSeq;
  if (isIOS && !micActive) {
    setSpeechHold(true);
    // 等唸完（或預估時間到）才恢復；先設一個保險時間，doSpeak 會依句子長度重設
    window.clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(releaseAudio, 2000 + estimateSpeakMs(text, slow));
    void primeAudio(false).then((ok) => {
      if (ok) logSpeech('🔈 已喚醒播放');
      window.setTimeout(() => {
        if (seq === speakSeq) speakNow(synth, text, slow, voice);
      }, 250);
    });
    return;
  }
  speakNow(synth, text, slow, voice);
}

function speakNow(synth: SpeechSynthesis, text: string, slow: boolean, voice: SpeechSynthesisVoice | null): void {
  // Safari 的 bug：cancel() 之後馬上 speak() 常會被吞掉，所以只有正在唸時才取消，並稍等一下再唸
  if (synth.speaking || synth.pending) {
    // 先放掉舊句子，避免它的 canceled 事件把剛開始循環的靜音檔停掉
    currentUtterance = null;
    synth.cancel();
    window.setTimeout(() => doSpeak(text, slow, voice), 80);
    return;
  }
  doSpeak(text, slow, voice);
}

/** 加入跟讀之前的原始寫法（只多了紀錄） */
function speakLegacy(text: string, slow: boolean): void {
  const synth = window.speechSynthesis;
  synth.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) utter.voice = voice;
  utter.lang = voice?.lang ?? 'en-US';
  utter.rate = slow ? 0.65 : 0.95;
  utter.pitch = 1;
  utter.onstart = () => logSpeech(`▶ start「${text.slice(0, 24)}」`);
  utter.onend = () => logSpeech('■ end');
  utter.onerror = (e) => logSpeech(`✖ error: ${(e as SpeechSynthesisErrorEvent).error}`);
  currentUtterance = utter;
  synth.speak(utter);
  logSpeech(`🧪 legacy speak() voice=${voice ? `${voice.name}[${voice.lang}]` : '(系統預設)'}`);
}

export function stopSpeaking(): void {
  speakingUntil = 0;
  if (SPEECH_LEGACY) {
    if (isSpeechAvailable()) window.speechSynthesis.cancel();
    return;
  }
  speakSeq++;
  if (isIOS) releaseAudio();
  if (!isSpeechAvailable()) return;
  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) synth.cancel();
}

// ==================== 🎤 跟讀：語音辨識與比對 ====================

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<RecognitionAlternative>>;
}
interface RecognitionErrorEvent {
  error: string;
}
interface Recognition {
  lang: string;
  /** Chrome 的本機（離線）辨識；不支援的瀏覽器沒有這個屬性 */
  processLocally?: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
interface OnDeviceOptions {
  langs: string[];
  processLocally: boolean;
}
type RecognitionCtor = (new () => Recognition) & {
  available?: (options: OnDeviceOptions) => Promise<string>;
  install?: (options: OnDeviceOptions) => Promise<boolean>;
};

/** 離線英文辨識狀態：available 已可用、downloadable 可下載、downloading 下載中、unavailable 不支援 */
export type OnDeviceStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable';

const ON_DEVICE_OPTIONS: OnDeviceOptions = { langs: ['en-US'], processLocally: true };

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isRecognitionAvailable(): boolean {
  return getRecognitionCtor() !== null;
}

/** 查詢本機（離線）英文辨識是否可用；只有新版 Chrome 支援 */
export async function getOnDeviceStatus(): Promise<OnDeviceStatus> {
  const Ctor = getRecognitionCtor();
  if (!Ctor?.available) return 'unavailable';
  try {
    const status = await Ctor.available(ON_DEVICE_OPTIONS);
    return status === 'available' || status === 'downloadable' || status === 'downloading' ? status : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** 下載離線英文辨識模型（需要在使用者點擊時呼叫）；成功回傳 true */
export async function installOnDevice(): Promise<boolean> {
  const Ctor = getRecognitionCtor();
  if (!Ctor?.install) return false;
  try {
    return await Ctor.install(ON_DEVICE_OPTIONS);
  } catch {
    return false;
  }
}

export interface ListenHandlers {
  /** 辨識結果（可能有多個候選） */
  onResult: (transcripts: string[]) => void;
  /** 錯誤代碼：not-allowed / no-speech / network / audio-capture / unsupported … */
  onError: (code: string) => void;
  onEnd: () => void;
}

/** 開始聽一句英文；local = 使用本機離線辨識。回傳停止函式 */
export function listenEnglish(handlers: ListenHandlers, local = false): () => void {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    handlers.onError('unsupported');
    handlers.onEnd();
    return () => {};
  }
  stopSpeaking();
  beginMicSession();
  const rec = new Ctor();
  rec.lang = 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 4;
  rec.continuous = false;
  if (local) rec.processLocally = true;

  let gotResult = false;
  let errored = false;
  let finished = false;
  let safetyTimer = 0;

  /**
   * 結束收音：Safari 不會自己放開麥克風（iPhone 上方麥克風圖示一直亮著，聲音就一直走錄音模式），
   * 必須明確 stop / abort 並解除事件，才會真正釋放。
   */
  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(safetyTimer);
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.abort();
    } catch {
      /* 已經結束 */
    }
    logSpeech(`🎤 recognition finished (result=${gotResult} error=${errored})`);
    endMicSession();
    if (!gotResult && !errored) handlers.onError('no-speech');
    handlers.onEnd();
  };

  rec.onresult = (e) => {
    gotResult = true;
    const first = e.results[0];
    const list: string[] = [];
    if (first) for (let i = 0; i < first.length; i++) list.push(first[i].transcript);
    handlers.onResult(list);
    // 拿到結果就主動停止，不等瀏覽器自己結束
    try {
      rec.stop();
    } catch {
      /* 已經結束 */
    }
    window.setTimeout(finish, 400);
  };
  rec.onerror = (e) => {
    errored = true;
    handlers.onError(e.error);
    finish();
  };
  rec.onend = () => finish();
  try {
    rec.start();
    // 安全網：10 秒內沒結束就強制中止，避免麥克風一直被佔用
    safetyTimer = window.setTimeout(finish, 10000);
  } catch {
    finished = true;
    endMicSession();
    handlers.onError('busy');
    handlers.onEnd();
  }
  return () => {
    errored = true; // 使用者主動取消，不顯示「沒聽到聲音」
    finish();
  };
}

const CONTRACTIONS: Record<string, string> = {
  "i'm": 'i am',
  "you're": 'you are',
  "we're": 'we are',
  "they're": 'they are',
  "he's": 'he is',
  "she's": 'she is',
  "it's": 'it is',
  "that's": 'that is',
  "there's": 'there is',
  "what's": 'what is',
  "how's": 'how is',
  "where's": 'where is',
  "here's": 'here is',
  "let's": 'let us',
  "i'll": 'i will',
  "you'll": 'you will',
  "we'll": 'we will',
  "it'll": 'it will',
  "i'd": 'i would',
  "you'd": 'you would',
  "we'd": 'we would',
  "i've": 'i have',
  "you've": 'you have',
  "we've": 'we have',
  "can't": 'can not',
  "cannot": 'can not',
  "won't": 'will not',
  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "haven't": 'have not',
  "hasn't": 'has not',
  "wouldn't": 'would not',
  "couldn't": 'could not',
  "shouldn't": 'should not',
  "everything's": 'everything is',
  // 辨識結果有時會省略撇號（只收不會和一般單字撞名的）
  im: 'i am',
  youre: 'you are',
  theyre: 'they are',
  thats: 'that is',
  theres: 'there is',
  whats: 'what is',
  ive: 'i have',
  dont: 'do not',
  doesnt: 'does not',
  didnt: 'did not',
  isnt: 'is not',
  arent: 'are not',
  wasnt: 'was not',
  havent: 'have not',
  cant: 'can not',
  couldnt: 'could not',
  wouldnt: 'would not',
  shouldnt: 'should not',
  'ok': 'okay',
  'wi-fi': 'wifi'
};

/** 拆成比對用的單字：小寫、去標點、展開縮寫 */
export function tokenizeEnglish(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\- ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (CONTRACTIONS[w] ?? w.replace(/^'+|'+$/g, '')).split(' '))
    .map((w) => w.replace(/-/g, ''))
    .filter(Boolean);
}

export interface ShadowScore {
  /** 0 ~ 100 */
  score: number;
  /** 原句的單字（顯示用，保留原本大小寫與標點） */
  words: Array<{ text: string; hit: boolean }>;
  heard: string;
}

/**
 * 以「最長共同子序列」比對單字：命中字數 ÷ 原句字數，多唸的字小幅扣分。
 * 多個辨識候選取分數最高的。
 */
export function scoreShadowing(target: string, transcripts: string[]): ShadowScore {
  const displayWords = target.split(/\s+/).filter(Boolean);
  // 每個顯示用單字對應到幾個比對 token（縮寫會展開成 2 個）
  const groups = displayWords.map((w) => tokenizeEnglish(w));
  const targetTokens = groups.flat();
  let best: ShadowScore = { score: 0, words: displayWords.map((text) => ({ text, hit: false })), heard: transcripts[0] ?? '' };
  for (const heard of transcripts) {
    const said = tokenizeEnglish(heard);
    const n = targetTokens.length;
    const m = said.length;
    if (n === 0) continue;
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = targetTokens[i] === said[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const hitToken = new Array<boolean>(n).fill(false);
    for (let i = 0, j = 0; i < n && j < m; ) {
      if (targetTokens[i] === said[j]) {
        hitToken[i] = true;
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    const hits = dp[0][0];
    const extra = Math.max(0, m - hits);
    const score = Math.max(0, Math.round((hits / n) * 100 - Math.min(15, extra * 3)));
    if (score >= best.score) {
      let k = 0;
      const words = displayWords.map((text, idx) => {
        const len = groups[idx].length;
        const hit = len === 0 ? true : hitToken.slice(k, k + len).every(Boolean);
        k += len;
        return { text, hit };
      });
      best = { score, words, heard };
    }
  }
  return best;
}
