import type { BedType } from '../types/pet';
import { logSpeech, SPEECH_HOLD_EVENT } from '../utils/speech';

/** 音效分音軌類型（各音軌獨立冷卻，避免連點洗版同時不互擋不同語意音效） */
type SoundChannel =
  | 'alert'
  | 'bark'
  | 'happyBark'
  | 'whine'
  | 'growl'
  | 'snore'
  | 'goodnight'
  | 'chew';

/** 四款小窩對應的睡覺呼嚕聲學參數 */
interface SnoreAcousticProfile {
  minIntervalMs: number;
  maxIntervalMs: number;
  exhaleStartHz: number;
  exhaleEndHz: number;
  lowpassHz: number;
  inhaleGainScale: number;
  woodResonance: boolean;
  castleSparkle: boolean;
}

const SNORE_PROFILES: Record<BedType, SnoreAcousticProfile> = {
  cardboard: {
    minIntervalMs: 2400,
    maxIntervalMs: 3000,
    exhaleStartHz: 68,
    exhaleEndHz: 50,
    lowpassHz: 320,
    inhaleGainScale: 1.0,
    woodResonance: false,
    castleSparkle: false
  },
  cushion: {
    minIntervalMs: 2600,
    maxIntervalMs: 3300,
    exhaleStartHz: 62,
    exhaleEndHz: 46,
    lowpassHz: 215,
    inhaleGainScale: 0.5,
    woodResonance: false,
    castleSparkle: false
  },
  woodhouse: {
    minIntervalMs: 2800,
    maxIntervalMs: 3600,
    exhaleStartHz: 58,
    exhaleEndHz: 44,
    lowpassHz: 255,
    inhaleGainScale: 0.85,
    woodResonance: true,
    castleSparkle: false
  },
  castle: {
    minIntervalMs: 3000,
    maxIntervalMs: 3800,
    exhaleStartHz: 54,
    exhaleEndHz: 42,
    lowpassHz: 255,
    inhaleGainScale: 0.85,
    woodResonance: true,
    castleSparkle: true
  }
};

/** 16-bit 真狗採樣音檔鍵值 */
type DogSampleKey = 'bark' | 'whine' | 'growl' | 'snore' | 'chew';

const DOG_SAMPLE_URLS: Record<DogSampleKey, string> = {
  bark: '/sounds/bark.mp3',
  whine: '/sounds/whine.mp3',
  growl: '/sounds/growl.mp3',
  snore: '/sounds/snore.mp3',
  chew: '/sounds/chew.mp3'
};

/**
 * 16-bit 復古音效與羅威拿叫聲管理器（Web Audio API + 16-bit 真狗採樣 MP3）
 * - 支援 iOS Safari 首次觸控自動解鎖 AudioContext 與靜音狀態持久化
 * - 背景預載並快取 5 種 16-bit 羅威拿音檔（未就緒時自動無縫退回合成備援）
 * - 支援四款小窩晚安音與空間共鳴呼嚕、分音軌防連點冷卻與 PWA 背景暫停
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sampleBuffers: Partial<Record<DogSampleKey, AudioBuffer>> = {};
  private rawSampleBytes: Partial<Record<DogSampleKey, ArrayBuffer>> = {};
  private sampleDecoding: Set<DogSampleKey> = new Set();
  private samplesPrefetched = false;
  private isMuted = false;
  private isPageVisible = typeof document === 'undefined' ? true : document.visibilityState === 'visible';
  private unlockBound = false;

  /** 分音軌最後播放時間（ms），用於防連點洗版 */
  private channelLastPlayed: Partial<Record<SoundChannel, number>> = {};

  /** 睡覺打呼週期排程狀態 */
  private snoreWanted = false;
  private snoreBedTier: BedType = 'cardboard';
  private snoreTimerId: number | null = null;

  constructor(initialMuted = false) {
    this.isMuted = initialMuted;
    this.prefetchDogSamples();
  }

  /** 背景預先下載 5 個輕量 16-bit 真狗採樣檔（總計約 46KB），等待 AudioContext 就緒即解碼 */
  private prefetchDogSamples(): void {
    if (this.samplesPrefetched || typeof window === 'undefined' || typeof fetch === 'undefined') return;
    this.samplesPrefetched = true;

    (Object.keys(DOG_SAMPLE_URLS) as DogSampleKey[]).forEach((key) => {
      void fetch(DOG_SAMPLE_URLS[key])
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => {
          if (!buf) return;
          this.rawSampleBytes[key] = buf;
          if (this.ctx) {
            void this.decodeSample(this.ctx, key);
          }
        })
        .catch(() => {
          // 網路離線且尚未快取時保持靜默，自動使用內建合成備援
        });
    });
  }

  /** 將已下載的 MP3 ArrayBuffer 解碼為 Web Audio AudioBuffer 並快取 */
  private async decodeSample(ctx: AudioContext, key: DogSampleKey): Promise<void> {
    if (this.sampleBuffers[key] || this.sampleDecoding.has(key)) return;
    const raw = this.rawSampleBytes[key];
    if (!raw) return;

    this.sampleDecoding.add(key);
    try {
      // slice(0) 避免 decodeAudioData 轉移原 ArrayBuffer 所有權導致重試失敗
      const decoded = await ctx.decodeAudioData(raw.slice(0));
      this.sampleBuffers[key] = decoded;
    } catch {
      // 解碼失敗時自動退回合成備援
    } finally {
      this.sampleDecoding.delete(key);
    }
  }

  /** 觸發所有已下載但尚未解碼的音檔進行解碼 */
  private decodePendingSamples(ctx: AudioContext): void {
    (Object.keys(DOG_SAMPLE_URLS) as DogSampleKey[]).forEach((key) => {
      if (!this.sampleBuffers[key] && this.rawSampleBytes[key]) {
        void this.decodeSample(ctx, key);
      }
    });
  }

  /**
   * 播放已快取的 16-bit 真狗採樣 AudioBuffer（尚未就緒時回傳 false 讓呼叫端退回合成備援）
   */
  private playSampleBuffer(
    key: DogSampleKey,
    options: {
      volume?: number;
      playbackRate?: number;
      startOffset?: number;
      lowpassHz?: number;
      destination?: AudioNode;
    } = {}
  ): boolean {
    if (!this.canPlay()) return true;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const buffer = this.sampleBuffers[key];
    if (!buffer) {
      if (this.rawSampleBytes[key]) {
        void this.decodeSample(ctx, key);
      }
      return false;
    }

    const now = ctx.currentTime + (options.startOffset ?? 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(options.playbackRate ?? 1.0, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(options.volume ?? 0.72, now);

    const dest = options.destination ?? ctx.destination;
    if (options.lowpassHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(options.lowpassHz, now);
      filter.Q.setValueAtTime(0.9, now);
      source.connect(filter);
      filter.connect(gain);
    } else {
      source.connect(gain);
    }

    gain.connect(dest);
    source.start(now);
    return true;
  }

  /** 取得或建立瀏覽器 AudioContext */
  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      const created = this.ctx;
      created.addEventListener?.('statechange', () => logSpeech(`🎵 遊戲音效 ${created.state as string}`));
      this.decodePendingSamples(this.ctx);
    }

    if (this.needsResume(this.ctx) && this.isPageVisible && !this.isMuted && !this.speechHold) {
      void this.ctx.resume().catch(() => {
        // 尚未有使用者手勢時忽略錯誤
      });
    }

    return this.ctx;
  }

  /**
   * 只有 suspended 才主動 resume。
   * 不要恢復 Safari 的 'interrupted'：iPhone 唸英文（語音合成）時 Safari 會中斷遊戲音效，
   * 這時 resume 會把英文發音擠掉（唸 1~2 秒就沒聲音）；中斷結束後 Safari 會自己恢復。
   */
  private needsResume(ctx: AudioContext): boolean {
    return ctx.state === 'suspended';
  }

  /** 取得共用白噪音緩衝區（預先建立一次，重複用於喉音、咀嚼酥脆感與打呼氣息） */
  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }

    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // 輕微 16-bit 量化階梯感，讓噪音帶有復古掌機顆粒感但不刺耳
    let held = 0;
    for (let i = 0; i < length; i++) {
      if (i % 3 === 0) {
        held = Math.round((Math.random() * 2 - 1) * 16) / 16;
      }
      data[i] = held;
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  /** 檢查目前是否允許發聲（未靜音且頁面在前景） */
  private canPlay(): boolean {
    return !this.isMuted && this.isPageVisible && !this.speechHold;
  }

  /** 英文發音中：遊戲音效暫停讓位（iPhone Safari 有 Web Audio 在播時語音合成不會出聲） */
  private speechHold = false;

  private onSpeechHold = (e: Event): void => {
    this.speechHold = Boolean((e as CustomEvent<boolean>).detail);
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.speechHold) {
      if (ctx.state === 'running') void ctx.suspend().catch(() => {});
    } else if (ctx.state === 'suspended' && !this.isMuted && this.isPageVisible) {
      void ctx.resume().catch(() => {});
    }
  };

  /** 分音軌防連點冷卻檢查，通過時自動記錄時間戳 */
  private acquireChannel(channel: SoundChannel, cooldownMs: number): boolean {
    const now = Date.now();
    const last = this.channelLastPlayed[channel] ?? 0;
    if (now - last < cooldownMs) return false;
    this.channelLastPlayed[channel] = now;
    return true;
  }

  /**
   * 綁定全局首次點擊事件以解鎖 iOS Safari AudioContext
   */
  bindAutoUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    window.addEventListener(SPEECH_HOLD_EVENT, this.onSpeechHold);

    const unlock = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;

      // 播放一個極短靜音 Buffer，確保 iOS Safari 完全解鎖音訊輸出
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch {
        // 忽略解鎖過程中偶發例外
      }

      if (ctx.state === 'suspended' && this.isPageVisible) {
        void ctx.resume();
      }

      // 預先建立共用噪音緩衝區並解碼所有已下載的真狗採樣檔
      this.ensureNoiseBuffer(ctx);
      this.decodePendingSamples(ctx);

      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };

    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('touchstart', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  /** 設定是否靜音（同步管理睡覺打呼排程與 AudioContext 休眠） */
  setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.clearSnoreTimer();
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else {
      if (this.ctx && this.needsResume(this.ctx) && this.isPageVisible && !this.speechHold) {
        void this.ctx.resume().catch(() => {});
      }
      if (this.snoreWanted && this.isPageVisible) {
        this.scheduleNextSnore(1200);
      }
    }
  }

  /** 取得目前靜音狀態 */
  getMuted(): boolean {
    return this.isMuted;
  }

  /**
   * 處理 PWA / 瀏覽器前景背景切換：
   * - 切到背景時暫停打呼計時器與 AudioContext
   * - 回到前景時若未靜音則恢復 AudioContext，並依睡眠狀態恢復打呼排程
   */
  setPageVisible(visible: boolean): void {
    this.isPageVisible = visible;
    if (!visible) {
      this.clearSnoreTimer();
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
      return;
    }

    if (!this.isMuted) {
      if (this.ctx && this.needsResume(this.ctx) && !this.speechHold) {
        void this.ctx.resume().catch(() => {});
      }
      if (this.snoreWanted) {
        this.scheduleNextSnore(1800);
      }
    }
  }

  // ==================== 底層合成工具 ====================

  /**
   * 底層單音合成輔助函式（支援可選低通濾波塑造 16-bit 胸腔共鳴）
   */
  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startOffset: number,
    duration: number,
    volume = 0.14,
    lowpassFreq?: number
  ): void {
    if (!this.canPlay()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    // 快速起音 + 指數淡出，避免方波／鋸齒波結尾爆音
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (lowpassFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lowpassFreq, now);
      filter.Q.setValueAtTime(1.4, now);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * 底層濾波噪音合成（共用預先建立的噪音緩衝區）
   */
  private playNoise(
    startOffset: number,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd = freqStart,
    q = 1.6
  ): void {
    if (!this.canPlay()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const source = ctx.createBufferSource();
    source.buffer = this.ensureNoiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start(now, Math.random() * 0.4);
    source.stop(now + duration + 0.02);
  }

  /**
   * 單聲羅威拿擬真犬吠核心合成：
   * - 雙共振峰並聯濾波（喉部／胸腔 450→660→330Hz + 口腔 1050→1600→820Hz）模擬張嘴閉嘴
   * - 「起音上衝 → 短暫撐住 → 向下收尾」音高曲線（125→230→215→82Hz）＋後半段 20~24Hz 聲帶微顫
   * - 最前 0.04s 混入共用 16-bit 噪音緩衝區的 1200Hz 帶通氣流爆破，消除純合成器電子味
   * @param pitchScale 音高倍率（1.0 為標準活力短吠，>1.0 更輕快）
   * @param startOffset 起始延遲（秒）
   * @param duration 單聲時長（秒，預設 0.185s）
   */
  private synthRottweilerBark(pitchScale = 1.0, startOffset = 0, duration = 0.185): void {
    if (!this.canPlay()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const dur = duration;
    const holdTime = now + dur * 0.45;
    const openMouthTime = now + 0.032;

    // 總線包絡：控制手機單聲道喇叭動態，雙共振峰並聯（0.65 + 0.35 = 1.0）後不破音
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.24, now + 0.015);
    masterGain.gain.setValueAtTime(0.21, holdTime);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    masterGain.connect(ctx.destination);

    // 1. 主聲帶鋸齒波：起音上衝 -> 短暫撐住 -> 向下收尾
    const mainOsc = ctx.createOscillator();
    mainOsc.type = 'sawtooth';
    mainOsc.frequency.setValueAtTime(125 * pitchScale, now);
    mainOsc.frequency.exponentialRampToValueAtTime(230 * pitchScale, now + 0.028);
    mainOsc.frequency.exponentialRampToValueAtTime(215 * pitchScale, holdTime);
    mainOsc.frequency.exponentialRampToValueAtTime(82 * pitchScale, now + dur);

    // 2. 後半段（45% 時間點後）加入 20~24Hz 微弱聲帶抖動（flutter）
    const flutterOsc = ctx.createOscillator();
    const flutterGain = ctx.createGain();
    flutterOsc.type = 'sine';
    flutterOsc.frequency.setValueAtTime(20 + Math.random() * 4, now);
    flutterGain.gain.setValueAtTime(0, now);
    flutterGain.gain.setValueAtTime(0, holdTime);
    flutterGain.gain.linearRampToValueAtTime(7.5 * pitchScale, now + dur * 0.62);
    flutterGain.gain.linearRampToValueAtTime(2.0 * pitchScale, now + dur);
    flutterOsc.connect(flutterGain);
    flutterGain.connect(mainOsc.frequency);

    // 3. 雙共振峰並聯濾波（Dual Formant）
    // 3a. 喉部／胸腔共振（Throat Formant）：450 -> 660 -> 330Hz, Q=2.2, 權重 0.65
    const throatFilter = ctx.createBiquadFilter();
    throatFilter.type = 'bandpass';
    throatFilter.Q.setValueAtTime(2.2, now);
    throatFilter.frequency.setValueAtTime(450 * pitchScale, now);
    throatFilter.frequency.exponentialRampToValueAtTime(660 * pitchScale, openMouthTime);
    throatFilter.frequency.exponentialRampToValueAtTime(330 * pitchScale, now + dur);

    const throatGain = ctx.createGain();
    throatGain.gain.setValueAtTime(0.65, now);

    // 3b. 口腔共鳴（Mouth Formant）：1050 -> 1600 -> 820Hz, Q=2.6, 權重 0.35
    const mouthFilter = ctx.createBiquadFilter();
    mouthFilter.type = 'bandpass';
    mouthFilter.Q.setValueAtTime(2.6, now);
    mouthFilter.frequency.setValueAtTime(1050 * pitchScale, now);
    mouthFilter.frequency.exponentialRampToValueAtTime(1600 * pitchScale, openMouthTime);
    mouthFilter.frequency.exponentialRampToValueAtTime(820 * pitchScale, now + dur);

    const mouthGain = ctx.createGain();
    mouthGain.gain.setValueAtTime(0.35, now);

    mainOsc.connect(throatFilter);
    throatFilter.connect(throatGain);
    throatGain.connect(masterGain);

    mainOsc.connect(mouthFilter);
    mouthFilter.connect(mouthGain);
    mouthGain.connect(masterGain);

    mainOsc.start(now);
    flutterOsc.start(now);
    mainOsc.stop(now + dur + 0.02);
    flutterOsc.stop(now + dur + 0.02);

    // 4. 輕量胸腔次低頻支撐（柔和三角波，補足手機喇叭下潛感且不搶主聲帶）
    this.playTone('triangle', 120 * pitchScale, 76 * pitchScale, startOffset, dur * 0.9, 0.065, 280);

    // 5. 起音氣流爆破（"W / B" 開口氣流衝擊，最前 0.04s、中心頻率 1200Hz、Q=1.5）
    this.playNoise(startOffset, 0.04, 0.12, 'bandpass', 1200 * pitchScale, 1200 * pitchScale, 1.5);
  }

  // ==================== 16-bit 羅威拿專屬叫聲 ====================

  /** 1. 活力短吠（討摸／主動跑到前方「汪！💖」／一般互動） */
  playBark(): void {
    if (!this.canPlay() || !this.acquireChannel('bark', 260)) return;
    const jitter = 0.97 + Math.random() * 0.06;
    if (this.playSampleBuffer('bark', { volume: 0.72, playbackRate: jitter })) return;
    // 備援合成（音檔尚未解碼完成時）
    const dur = 0.175 + Math.random() * 0.025;
    this.synthRottweilerBark(jitter, 0, dur);
  }

  /** 2. 開心兩連吠（升級／才藝表演成功／接住高分道具或完成小目標） */
  playHappyBark(): void {
    if (!this.canPlay() || !this.acquireChannel('happyBark', 460)) return;
    const jitter = 0.98 + Math.random() * 0.05;
    // 優先使用真狗短吠採樣連發兩聲（第二聲略高更有精神）
    if (this.playSampleBuffer('bark', { volume: 0.68, playbackRate: 1.0 * jitter, startOffset: 0 })) {
      this.playSampleBuffer('bark', { volume: 0.74, playbackRate: 1.13 * jitter, startOffset: 0.155 });
      return;
    }
    // 備援合成
    this.synthRottweilerBark(1.0 * jitter, 0, 0.16);
    this.synthRottweilerBark(1.15 * jitter, 0.135, 0.2);
  }

  /** 3. 撒嬌嗚咽（肚子餓、無聊想散步、孤單焦慮或按住翻肚肚撒嬌時） */
  playWhine(): void {
    if (!this.canPlay() || !this.acquireChannel('whine', 950)) return;
    const jitter = 0.97 + Math.random() * 0.06;
    if (this.playSampleBuffer('whine', { volume: 0.68, playbackRate: jitter })) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.42;

    // 主音：柔和三角波做「嗚～嗯…」起伏滑音
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(445, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(325, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(370, now + 0.31);
    osc.frequency.exponentialRampToValueAtTime(245, now + dur);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1050, now);
    filter.Q.setValueAtTime(1.5, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.045);
    gain.gain.setValueAtTime(0.12, now + 0.26);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // 細微 16-bit 方波泛音與鼻腔氣息
    this.playTone('square', 340, 250, 0.02, dur * 0.85, 0.028, 760);
    this.playNoise(0.03, 0.22, 0.025, 'bandpass', 620, 460, 2.2);
  }

  /** 4. 低沉低吼（生病／太髒／警戒／接到大便扣分或狀態不佳提醒） */
  playGrowl(): void {
    if (!this.canPlay() || !this.acquireChannel('growl', 780)) return;
    const jitter = 0.95 + Math.random() * 0.07;
    if (this.playSampleBuffer('growl', { volume: 0.72, playbackRate: jitter })) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.38;

    // 低頻喉音雙振盪器 + LFO 顆粒感震顫
    const oscLow = ctx.createOscillator();
    const oscSub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();

    oscLow.type = 'sawtooth';
    oscLow.frequency.setValueAtTime(92, now);
    oscLow.frequency.exponentialRampToValueAtTime(72, now + dur);

    oscSub.type = 'square';
    oscSub.frequency.setValueAtTime(64, now);
    oscSub.frequency.exponentialRampToValueAtTime(52, now + dur);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);
    filter.Q.setValueAtTime(3.2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
    gain.gain.setValueAtTime(0.13, now + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    // 26Hz 低吼顆粒感調變
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, now);
    lfoGain.gain.setValueAtTime(0.045, now);
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    oscLow.connect(filter);
    oscSub.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    oscLow.start(now);
    oscSub.start(now);
    lfo.start(now);
    oscLow.stop(now + dur + 0.02);
    oscSub.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);

    // 喉嚨共鳴低頻噪音
    this.playNoise(0.01, dur * 0.9, 0.075, 'bandpass', 240, 175, 2.4);
  }

  /**
   * 5a. 四款小窩專屬「入睡晚安音效」（長度約 0.25s ~ 0.65s，溫和不刺耳）
   * 在關燈走進小窩趴下瞬間播放
   */
  playGoodnight(bedTier: BedType = 'cardboard'): void {
    if (!this.canPlay() || !this.acquireChannel('goodnight', 500)) return;

    switch (bedTier) {
      case 'cardboard':
        // 瓦楞紙箱（1x）：短促紙箱摩擦噪音（0.22s 中頻帶通）+ 單音低沉晚安叮咚（G3）
        this.playNoise(0, 0.22, 0.06, 'bandpass', 980, 620, 1.6);
        this.playTone('triangle', 196.0, 196.0, 0.14, 0.24, 0.095, 620);
        break;

      case 'cushion':
        // 加厚絨毛骨頭軟墊（1.25x）：柔軟陷落低通氣流聲 + 溫暖雙音三角波和弦（C4 -> G3）
        this.playNoise(0, 0.26, 0.055, 'lowpass', 420, 180, 1.0);
        this.playTone('triangle', 261.63, 261.63, 0.08, 0.22, 0.09, 760);
        this.playTone('triangle', 196.0, 196.0, 0.22, 0.28, 0.09, 640);
        break;

      case 'woodhouse':
        // 經典紅頂木頭狗屋（1.5x）：輕微木頭敲擊短脈衝 + 三音八音盒搖籃曲（E4 - C4 - G3）
        this.playTone('triangle', 280, 120, 0, 0.045, 0.09, 480);
        this.playNoise(0, 0.032, 0.05, 'bandpass', 520, 380, 2.0);
        this.playTone('triangle', 329.63, 329.63, 0.09, 0.2, 0.09, 980);
        this.playTone('triangle', 261.63, 261.63, 0.23, 0.2, 0.09, 860);
        this.playTone('triangle', 196.0, 196.0, 0.37, 0.26, 0.095, 720);
        break;

      case 'castle':
        // 皇家黃金狗城堡（2x）：16-bit 皇家八音盒上行琶音（C4-E4-G4-B4-C5）+ 微閃爍高音尾韻
        this.playTone('triangle', 261.63, 261.63, 0.0, 0.16, 0.08, 1200);
        this.playTone('triangle', 329.63, 329.63, 0.085, 0.16, 0.08, 1300);
        this.playTone('triangle', 392.0, 392.0, 0.17, 0.16, 0.085, 1450);
        this.playTone('triangle', 493.88, 493.88, 0.255, 0.17, 0.085, 1600);
        this.playTone('triangle', 523.25, 523.25, 0.34, 0.24, 0.09, 1800);
        // 高音微光尾韻
        this.playTone('triangle', 783.99, 783.99, 0.4, 0.16, 0.042, 2200);
        this.playTone('triangle', 1046.5, 1318.51, 0.46, 0.18, 0.045, 2400);
        break;
    }
  }

  /**
   * 5b. 睡覺打呼單次播放（依四款小窩等級差異化基頻、低通吸音、木屋共鳴與城堡好夢微光）
   */
  playSnore(bedTier: BedType = this.snoreBedTier): void {
    if (!this.canPlay() || !this.acquireChannel('snore', 2100)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const profile = SNORE_PROFILES[bedTier] ?? SNORE_PROFILES.cardboard;
    const now = ctx.currentTime;

    // 建立單次打呼匯流排（木頭狗屋與黃金城堡並聯 42ms / 回饋 0.18 的箱體共鳴延遲）
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1.0, now);
    bus.connect(ctx.destination);

    if (profile.woodResonance) {
      const delay = ctx.createDelay(0.1);
      delay.delayTime.setValueAtTime(0.042, now);
      const feedback = ctx.createGain();
      feedback.gain.setValueAtTime(0.18, now);
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.setValueAtTime(340, now);
      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.38, now);

      bus.connect(delay);
      delay.connect(wetFilter);
      wetFilter.connect(feedback);
      feedback.connect(delay);
      wetFilter.connect(wetGain);
      wetGain.connect(ctx.destination);
    }

    // 優先播放 16-bit 真狗呼嚕採樣，並套用四款小窩專屬空間濾波與共鳴
    const snoreRateMap: Record<BedType, number> = {
      cardboard: 1.04,
      cushion: 0.98,
      woodhouse: 0.95,
      castle: 0.92
    };
    const snoreLowpassMap: Record<BedType, number> = {
      cardboard: 2600,
      cushion: 650,
      woodhouse: 1100,
      castle: 1100
    };
    const snoreVol = bedTier === 'cushion' ? 0.42 : 0.56;
    if (
      this.playSampleBuffer('snore', {
        volume: snoreVol,
        playbackRate: snoreRateMap[bedTier] ?? 1.0,
        lowpassHz: snoreLowpassMap[bedTier],
        destination: bus
      })
    ) {
      // 皇家黃金狗城堡彩蛋：約 28% 機率於呼氣尾端疊加極輕柔高音微光叮咚
      if (profile.castleSparkle && Math.random() < 0.28) {
        this.playTone('triangle', 1046.5, 1318.51, 1.05, 0.2, 0.05, 2400);
      }
      return;
    }

    // 1. 吸氣輕呼嚕（絨毛軟墊減半吸氣聲模擬悶暖吸音）
    const inhaleStart = now;
    const inhaleDur = 0.34;
    const inhaleOsc = ctx.createOscillator();
    const inhaleFilter = ctx.createBiquadFilter();
    const inhaleGain = ctx.createGain();
    inhaleOsc.type = 'triangle';
    inhaleOsc.frequency.setValueAtTime(profile.exhaleStartHz * 1.25, inhaleStart);
    inhaleOsc.frequency.exponentialRampToValueAtTime(profile.exhaleStartHz * 1.55, inhaleStart + inhaleDur);
    inhaleFilter.type = 'lowpass';
    inhaleFilter.frequency.setValueAtTime(profile.lowpassHz, inhaleStart);
    inhaleGain.gain.setValueAtTime(0.0001, inhaleStart);
    inhaleGain.gain.linearRampToValueAtTime(0.06 * profile.inhaleGainScale, inhaleStart + 0.05);
    inhaleGain.gain.exponentialRampToValueAtTime(0.0001, inhaleStart + inhaleDur);
    inhaleOsc.connect(inhaleFilter);
    inhaleFilter.connect(inhaleGain);
    inhaleGain.connect(bus);
    inhaleOsc.start(inhaleStart);
    inhaleOsc.stop(inhaleStart + inhaleDur + 0.02);

    // 吸氣細微鼻息噪音
    const inhaleNoise = ctx.createBufferSource();
    inhaleNoise.buffer = this.ensureNoiseBuffer(ctx);
    inhaleNoise.loop = true;
    const inhaleNoiseFilter = ctx.createBiquadFilter();
    inhaleNoiseFilter.type = 'bandpass';
    inhaleNoiseFilter.frequency.setValueAtTime(Math.min(360, profile.lowpassHz), inhaleStart);
    inhaleNoiseFilter.Q.setValueAtTime(1.8, inhaleStart);
    const inhaleNoiseGain = ctx.createGain();
    inhaleNoiseGain.gain.setValueAtTime(0.0001, inhaleStart + 0.02);
    inhaleNoiseGain.gain.linearRampToValueAtTime(0.028 * profile.inhaleGainScale, inhaleStart + 0.07);
    inhaleNoiseGain.gain.exponentialRampToValueAtTime(0.0001, inhaleStart + inhaleDur);
    inhaleNoise.connect(inhaleNoiseFilter);
    inhaleNoiseFilter.connect(inhaleNoiseGain);
    inhaleNoiseGain.connect(bus);
    inhaleNoise.start(inhaleStart + 0.02, Math.random() * 0.4);
    inhaleNoise.stop(inhaleStart + inhaleDur + 0.02);

    // 2. 呼氣低頻呼嚕（依小窩等級設定基頻與低通濾波）
    const exhaleStart = now + 0.4;
    const exhaleDur = 0.54;
    const exhaleOsc = ctx.createOscillator();
    const exhaleFilter = ctx.createBiquadFilter();
    const exhaleGain = ctx.createGain();
    exhaleOsc.type = 'sawtooth';
    exhaleOsc.frequency.setValueAtTime(profile.exhaleStartHz, exhaleStart);
    exhaleOsc.frequency.exponentialRampToValueAtTime(profile.exhaleEndHz, exhaleStart + exhaleDur);
    exhaleFilter.type = 'lowpass';
    exhaleFilter.frequency.setValueAtTime(profile.lowpassHz, exhaleStart);
    exhaleFilter.Q.setValueAtTime(1.5, exhaleStart);
    exhaleGain.gain.setValueAtTime(0.0001, exhaleStart);
    exhaleGain.gain.linearRampToValueAtTime(0.052, exhaleStart + 0.06);
    exhaleGain.gain.exponentialRampToValueAtTime(0.0001, exhaleStart + exhaleDur);
    exhaleOsc.connect(exhaleFilter);
    exhaleFilter.connect(exhaleGain);
    exhaleGain.connect(bus);
    exhaleOsc.start(exhaleStart);
    exhaleOsc.stop(exhaleStart + exhaleDur + 0.02);

    // 呼氣輕柔氣流噪音
    const exhaleNoise = ctx.createBufferSource();
    exhaleNoise.buffer = this.ensureNoiseBuffer(ctx);
    exhaleNoise.loop = true;
    const exhaleNoiseFilter = ctx.createBiquadFilter();
    exhaleNoiseFilter.type = 'lowpass';
    exhaleNoiseFilter.frequency.setValueAtTime(profile.lowpassHz, exhaleStart);
    const exhaleNoiseGain = ctx.createGain();
    exhaleNoiseGain.gain.setValueAtTime(0.0001, exhaleStart + 0.02);
    exhaleNoiseGain.gain.linearRampToValueAtTime(0.026, exhaleStart + 0.08);
    exhaleNoiseGain.gain.exponentialRampToValueAtTime(0.0001, exhaleStart + exhaleDur);
    exhaleNoise.connect(exhaleNoiseFilter);
    exhaleNoiseFilter.connect(exhaleNoiseGain);
    exhaleNoiseGain.connect(bus);
    exhaleNoise.start(exhaleStart + 0.02, Math.random() * 0.4);
    exhaleNoise.stop(exhaleStart + exhaleDur + 0.02);

    // 3. 皇家黃金狗城堡彩蛋：約 28% 機率於呼氣尾端疊加極輕柔高音微光叮咚（1046Hz -> 1318Hz）
    if (profile.castleSparkle && Math.random() < 0.28) {
      this.playTone('triangle', 1046.5, 1318.51, 0.82, 0.2, 0.05, 2400);
    }
  }

  /**
   * 啟動睡覺打呼週期排程（依目前裝備小窩調整呼嚕間隔與聲學參數，避免重複計時器）
   * 若睡眠中切換小窩款式，傳入新的 bedTier 會即時更新並重新排程
   */
  startSnoreLoop(bedTier?: BedType): void {
    const tierChanged = bedTier !== undefined && bedTier !== this.snoreBedTier;
    if (bedTier) {
      this.snoreBedTier = bedTier;
    }
    this.snoreWanted = true;
    if (!this.canPlay()) return;

    if (this.snoreTimerId !== null) {
      if (tierChanged) {
        this.scheduleNextSnore(1200);
      }
      return;
    }
    // 剛趴下時稍等 1.6 秒（讓晚安音自然收尾）再發出第一聲打呼
    this.scheduleNextSnore(1600);
  }

  /** 停止睡覺打呼週期排程（起床伸懶腰或離開房間時呼叫） */
  stopSnoreLoop(): void {
    this.snoreWanted = false;
    this.clearSnoreTimer();
  }

  private clearSnoreTimer(): void {
    if (this.snoreTimerId !== null) {
      window.clearTimeout(this.snoreTimerId);
      this.snoreTimerId = null;
    }
  }

  private scheduleNextSnore(delayMs?: number): void {
    this.clearSnoreTimer();
    if (!this.snoreWanted || !this.canPlay() || typeof window === 'undefined') return;

    const profile = SNORE_PROFILES[this.snoreBedTier] ?? SNORE_PROFILES.cardboard;
    const span = Math.max(200, profile.maxIntervalMs - profile.minIntervalMs);
    const wait = delayMs ?? profile.minIntervalMs + Math.floor(Math.random() * span);

    this.snoreTimerId = window.setTimeout(() => {
      this.snoreTimerId = null;
      if (!this.snoreWanted || !this.canPlay()) return;
      this.playSnore(this.snoreBedTier);
      this.scheduleNextSnore();
    }, wait);
  }

  /** 6. 吃飼料咀嚼聲（優先播放 16-bit 真狗咀嚼脆響兩口，未就緒時自動退回合成備援） */
  playChew(): void {
    if (!this.canPlay() || !this.acquireChannel('chew', 320)) return;
    if (this.playSampleBuffer('chew', { volume: 0.68, playbackRate: 1.0, startOffset: 0 })) {
      this.playSampleBuffer('chew', { volume: 0.64, playbackRate: 1.07, startOffset: 0.24 });
      return;
    }
    const bites = [
      { offset: 0, pitch: 1.0 },
      { offset: 0.16, pitch: 1.08 },
      { offset: 0.32, pitch: 0.94 }
    ];
    for (const b of bites) {
      // 飼料酥脆咬碎聲（共用噪音緩衝區帶通濾波）
      this.playNoise(b.offset, 0.075, 0.11, 'bandpass', 1750 * b.pitch, 980 * b.pitch, 1.5);
      // 16-bit 下顎咬合「咔滋」
      this.playTone('square', 360 * b.pitch, 160 * b.pitch, b.offset, 0.06, 0.08, 920);
      this.playTone('triangle', 210 * b.pitch, 115 * b.pitch, b.offset + 0.025, 0.055, 0.1, 460);
    }
    // 滿足吞嚥小尾音
    this.playTone('triangle', 320, 520, 0.46, 0.09, 0.09, 980);
  }

  // ==================== 既有 8-bit 系統與道具音效 ====================

  /** 清脆的按鈕「嗶」聲（高頻短促方波） */
  playClick(): void {
    this.playTone('square', 960, 1280, 0, 0.055, 0.09);
  }

  /** 吃飯咀嚼音效（整合新版 16-bit 羅威拿吃飼料咀嚼聲） */
  playFeed(): void {
    this.playChew();
  }

  /** 清理大便與洗澡的「咻～叮！」上升滑音音效 */
  playClean(): void {
    this.playTone('triangle', 340, 980, 0, 0.22, 0.14);
    this.playTone('square', 460, 1120, 0.03, 0.18, 0.07);
    this.playTone('square', 1318.5, 1318.5, 0.24, 0.16, 0.1);
    this.playTone('triangle', 1760, 1760, 0.28, 0.2, 0.11);
  }

  /** 摸頭與玩耍時的開心三連音旋律（Do-Mi-Sol） */
  playHappy(): void {
    this.playTone('square', 523.25, 523.25, 0, 0.09, 0.1);
    this.playTone('square', 659.25, 659.25, 0.095, 0.09, 0.1);
    this.playTone('square', 783.99, 783.99, 0.19, 0.17, 0.11);
    this.playTone('triangle', 1046.5, 1046.5, 0.19, 0.18, 0.09);
  }

  /** 打針治療的恢復音效（經典 RPG 治癒和弦） */
  playHeal(): void {
    this.playTone('square', 720, 420, 0, 0.07, 0.08);
    this.playTone('triangle', 523.25, 523.25, 0.14, 0.1, 0.14);
    this.playTone('triangle', 698.46, 698.46, 0.23, 0.1, 0.14);
    this.playTone('triangle', 880.0, 880.0, 0.32, 0.1, 0.14);
    this.playTone('square', 1046.5, 1046.5, 0.41, 0.24, 0.1);
    this.playTone('triangle', 1046.5, 1046.5, 0.41, 0.26, 0.13);
  }

  /** 寵物生病或操作受阻時的低頻提醒「嘟嘟」聲（含冷卻避免頻繁連響） */
  playAlert(): void {
    if (!this.canPlay() || !this.acquireChannel('alert', 1200)) return;
    this.playTone('square', 277, 233, 0, 0.13, 0.1);
    this.playTone('square', 233, 196, 0.19, 0.16, 0.1);
  }

  /** 啾啾骨頭玩具的可愛「啾啾」雙連音 */
  playSqueak(): void {
    this.playTone('triangle', 880, 1520, 0, 0.085, 0.14);
    this.playTone('square', 1046, 1680, 0.01, 0.06, 0.06);
    this.playTone('triangle', 980, 1760, 0.12, 0.095, 0.14);
    this.playTone('square', 1175, 1860, 0.13, 0.065, 0.06);
  }

  /** 泡泡戳破的「啵」聲；金色泡泡多一聲清脆的叮 */
  playPop(golden = false): void {
    this.playTone('square', 880, 320, 0, 0.06, 0.08);
    this.playTone('triangle', 1400, 700, 0, 0.05, 0.1);
    if (golden) {
      this.playTone('square', 1567.98, 1567.98, 0.06, 0.08, 0.07);
      this.playTone('triangle', 2093, 2093, 0.12, 0.14, 0.09);
    }
  }

  /** 才藝口令的提示音：每個口令一個音高（Do / Mi / Sol / 高 Do） */
  playCommandTone(index: number): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const f = notes[((index % notes.length) + notes.length) % notes.length];
    this.playTone('square', f, f, 0, 0.16, 0.09);
    this.playTone('triangle', f * 2, f * 2, 0, 0.12, 0.06);
  }

  /** 鏟大便的「咻」聲（短促上升滑音） */
  playScoop(): void {
    this.playTone('triangle', 420, 1180, 0, 0.09, 0.13);
    this.playTone('square', 880, 1320, 0.05, 0.05, 0.05);
  }

  /** 狗狗上廁所時的俏皮低音滑音「噗～」 */
  playPoop(): void {
    this.playTone('triangle', 220, 82, 0, 0.24, 0.16);
    this.playTone('square', 175, 68, 0.02, 0.2, 0.07);
  }
}
