/**
 * 8-bit 復古音效合成管理器（純 Web Audio API，零外部音檔）
 * 支援 iOS Safari 首次觸控自動解鎖 AudioContext 與靜音切換。
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private isMuted = false;
  private unlockBound = false;
  private lastAlertTime = 0;

  constructor(initialMuted = false) {
    this.isMuted = initialMuted;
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
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // 尚未有使用者手勢時忽略錯誤
      });
    }

    return this.ctx;
  }

  /**
   * 綁定全局首次點擊事件以解鎖 iOS Safari AudioContext
   */
  bindAutoUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;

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

      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };

    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('touchstart', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  /** 設定是否靜音 */
  setMuted(muted: boolean): void {
    this.isMuted = muted;
  }

  /** 取得目前靜音狀態 */
  getMuted(): boolean {
    return this.isMuted;
  }

  /**
   * 底層單音合成輔助函式
   * @param type 波形 ('square' | 'triangle')
   * @param startFreq 起始頻率 (Hz)
   * @param endFreq 結束頻率 (Hz，若與起始不同會做滑音)
   * @param startOffset 延遲開始秒數
   * @param duration 持續秒數
   * @param volume 音量 (0 ~ 1)
   */
  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startOffset: number,
    duration: number,
    volume = 0.14
  ): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    // 快速起音 + 指數淡出，避免 8-bit 方波結尾產生爆音
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  /** 1. 清脆的按鈕「嗶」聲（高頻短促方波） */
  playClick(): void {
    this.playTone('square', 960, 1280, 0, 0.055, 0.09);
  }

  /** 2. 吃飯時的「咔滋、咔滋」連續兩聲咀嚼音效 */
  playFeed(): void {
    // 第一口「咔滋」
    this.playTone('square', 520, 240, 0, 0.065, 0.11);
    this.playTone('triangle', 320, 180, 0.04, 0.055, 0.12);
    // 第二口「咔滋」
    this.playTone('square', 580, 260, 0.18, 0.065, 0.11);
    this.playTone('triangle', 340, 190, 0.22, 0.06, 0.12);
    // 滿足吞嚥小尾音
    this.playTone('triangle', 440, 660, 0.36, 0.09, 0.1);
  }

  /** 3. 清理大便與洗澡的「咻～叮！」上升滑音音效 */
  playClean(): void {
    // 「咻～」上升滑音
    this.playTone('triangle', 340, 980, 0, 0.22, 0.14);
    this.playTone('square', 460, 1120, 0.03, 0.18, 0.07);
    // 「叮！」清亮高音
    this.playTone('square', 1318.5, 1318.5, 0.24, 0.16, 0.1);
    this.playTone('triangle', 1760, 1760, 0.28, 0.2, 0.11);
  }

  /** 4. 摸頭與玩耍時的開心三連音旋律（Do-Mi-Sol） */
  playHappy(): void {
    // C5 (523.25) -> E5 (659.25) -> G5 (783.99)
    this.playTone('square', 523.25, 523.25, 0, 0.09, 0.1);
    this.playTone('square', 659.25, 659.25, 0.095, 0.09, 0.1);
    this.playTone('square', 783.99, 783.99, 0.19, 0.17, 0.11);
    // 搭配柔和三角波高八度點綴
    this.playTone('triangle', 1046.5, 1046.5, 0.19, 0.18, 0.09);
  }

  /** 5. 打針治療的恢復音效（經典 RPG 治癒和弦） */
  playHeal(): void {
    // 先一聲小小的打針「啾」
    this.playTone('square', 720, 420, 0, 0.07, 0.08);
    // 緊接著治癒上升分解和弦：C5 -> F5 -> A5 -> C6
    this.playTone('triangle', 523.25, 523.25, 0.14, 0.1, 0.14);
    this.playTone('triangle', 698.46, 698.46, 0.23, 0.1, 0.14);
    this.playTone('triangle', 880.0, 880.0, 0.32, 0.1, 0.14);
    this.playTone('square', 1046.5, 1046.5, 0.41, 0.24, 0.1);
    this.playTone('triangle', 1046.5, 1046.5, 0.41, 0.26, 0.13);
  }

  /** 6. 寵物生病或肚子餓時的低頻提醒「嘟嘟」聲（含冷卻避免頻繁連響） */
  playAlert(): void {
    const now = Date.now();
    if (now - this.lastAlertTime < 1200) return;
    this.lastAlertTime = now;

    this.playTone('square', 277, 233, 0, 0.13, 0.1);
    this.playTone('square', 233, 196, 0.19, 0.16, 0.1);
  }

  /** 7. 啾啾骨頭玩具的可愛「啾啾」雙連音 */
  playSqueak(): void {
    this.playTone('triangle', 880, 1520, 0, 0.085, 0.14);
    this.playTone('square', 1046, 1680, 0.01, 0.06, 0.06);
    this.playTone('triangle', 980, 1760, 0.12, 0.095, 0.14);
    this.playTone('square', 1175, 1860, 0.13, 0.065, 0.06);
  }

  /** 8. 狗狗上廁所時的俏皮低音滑音「噗～」 */
  playPoop(): void {
    this.playTone('triangle', 220, 82, 0, 0.24, 0.16);
    this.playTone('square', 175, 68, 0.02, 0.2, 0.07);
  }
}
