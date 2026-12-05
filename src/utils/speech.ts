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
  // 先載入語音清單：iPhone Safari 沒呼叫過 getVoices() 時發音可能不會開始
  // （?speechdebug 面板會一直呼叫 getVoices()，所以開診斷時正常、沒開時沒聲音）
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    cachedVoice = undefined;
  });
  // iOS 規定第一次發音必須在使用者點擊當下，之後延遲的自動發音才會有聲音。
  // 空白 ' ' 會被 Safari 直接略過、等於沒解鎖，所以唸一個音量 0 的短字；
  // 每次點擊都試，直到真的收到 start（解鎖成功）為止。
  let speechUnlocked = false;
  const unlock = () => {
    if (speechUnlocked) {
      window.removeEventListener('pointerdown', unlock, true);
      return;
    }
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return;
    try {
      const u = new SpeechSynthesisUtterance('a');
      u.lang = 'en-US';
      u.volume = 0;
      u.rate = 2;
      u.onstart = () => {
        speechUnlocked = true;
        logSpeech('🔓 語音已解鎖');
      };
      window.speechSynthesis.speak(u);
    } catch {
      /* 忽略 */
    }
  };
  if (!SPEECH_LEGACY) window.addEventListener('pointerdown', unlock, true);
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
/** 依句子長度估計唸完的時間（iOS 的 onend 不一定會觸發，作為保險） */
function estimateSpeakMs(text: string, slow: boolean): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(2500, (words * 420) / (slow ? 0.65 : 0.95)) + 1500;
}

/**
 * 英文發音中（依預估時間；onend 會提早清除）。
 * 這段期間 SoundManager 不播遊戲音效：iPhone Safari 一有 Web Audio 音效（例如背景狗狗叫）就會把發音打斷。
 */
let speechActiveUntil = 0;
let releaseTimer = 0;

export function isSpeechActive(): boolean {
  return Date.now() < speechActiveUntil;
}

function releaseAudio(): void {
  window.clearTimeout(releaseTimer);
  releaseTimer = 0;
  speechActiveUntil = 0;
}

let restoreTimers: number[] = [];

/** 開始收音前：讓 Safari 進入錄音＋播放模式 */
export function beginMicSession(): void {
  micActive = true;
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
  // iOS 雖然不指定語音，也要先讀一次語音清單（見上方說明）
  if (isSpeechAvailable()) window.speechSynthesis.getVoices();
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
      releaseAudio();
    }
  };
  utter.onerror = (e) => {
    logSpeech(`✖ error: ${(e as SpeechSynthesisErrorEvent).error}`);
    if (currentUtterance === utter) releaseAudio();
  };
  const ms = estimateSpeakMs(text, slow);
  speechActiveUntil = Date.now() + ms;
  window.clearTimeout(releaseTimer);
  releaseTimer = window.setTimeout(releaseAudio, ms);
  currentUtterance = utter;
  synth.speak(utter);
  logSpeech(
    `speak() voice=${voice?.name ?? '(系統預設)'} paused=${synth.paused} session=${getAudioSession()?.type ?? '-'} mic=${micActive}`
  );
}

/** 唸出英文句子；slow = 🐢 慢速 */
export function speakEnglish(text: string, slow = false): void {
  if (!isSpeechAvailable() || !text) return;
  if (SPEECH_LEGACY) {
    speakLegacy(text, slow);
    return;
  }
  const synth = window.speechSynthesis;
  // 發音前只處理「卡在錄音模式」與「語音合成暫停」，不碰遊戲音效（避免把發音打斷）
  fixStuckSession();
  if (synth.paused) synth.resume();
  const voice = getSpeakVoice();
  // 直接唸，不要先等任何東西：按 🔊 時才算在「使用者點擊當下」，iPhone Safari 才肯出聲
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
  if (SPEECH_LEGACY) {
    if (isSpeechAvailable()) window.speechSynthesis.cancel();
    return;
  }
  releaseAudio();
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
