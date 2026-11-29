import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';

/** 現實時間時段：白天 / 黃昏 / 夜晚 */
export type TimePeriod = 'day' | 'dusk' | 'night';

/**
 * 同步手機現實時間的日夜光影背景系統：
 * - 白天（06:00 ~ 16:59）：溫暖米黃色客廳牆壁 + 藍天白雲窗景
 * - 黃昏（17:00 ~ 18:59）：浪漫橘紅色夕陽色調 + 漸層晚霞窗景
 * - 夜晚（19:00 ~ 05:59）：深藍靜謐夜色 + 黃色彎月與閃爍像素星星
 * - 每分鐘自動檢查本地系統時間並平滑過渡
 * - 當玩家點擊「關燈睡覺」時，額外疊加半透明深黑遮罩表示完全熄燈
 */
export class DayNightSystem {
  private scene: Phaser.Scene;
  private containers: Record<TimePeriod, Phaser.GameObjects.Container>;
  private starObjects: Phaser.GameObjects.Rectangle[] = [];
  private lightsOffOverlay!: Phaser.GameObjects.Rectangle;
  private checkTimer?: Phaser.Time.TimerEvent;
  private currentPeriod: TimePeriod;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.currentPeriod = this.resolveTimePeriod(new Date().getHours());

    this.containers = {
      day: this.buildDayRoom(),
      dusk: this.buildDuskRoom(),
      night: this.buildNightRoom()
    };

    // 依目前系統時間顯示對應圖層
    (['day', 'dusk', 'night'] as TimePeriod[]).forEach((period) => {
      this.containers[period].setAlpha(period === this.currentPeriod ? 1 : 0);
    });

    // 完全熄燈遮罩（置於寵物之上，覆蓋延伸後的完整可視範圍，僅在玩家點擊關燈睡覺時啟用）
    this.lightsOffOverlay = this.scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH + 640, GAME_HEIGHT + 640, 0x050712, 0)
      .setDepth(45);

    // 啟動星星閃爍動畫
    this.startStarTwinkle();

    // 每分鐘自動檢查一次本地時間並平滑切換背景
    this.checkTimer = this.scene.time.addEvent({
      delay: 60000,
      loop: true,
      callback: () => this.refreshBySystemTime(true)
    });
  }

  /** 根據小時數判斷所屬時段 */
  resolveTimePeriod(hour: number): TimePeriod {
    if (hour >= 6 && hour < 17) return 'day';
    if (hour >= 17 && hour < 19) return 'dusk';
    return 'night';
  }

  /** 取得目前時段 */
  getCurrentPeriod(): TimePeriod {
    return this.currentPeriod;
  }

  /** 依手機系統時間刷新背景（平滑切換） */
  refreshBySystemTime(animate = true): TimePeriod {
    const nextPeriod = this.resolveTimePeriod(new Date().getHours());
    if (nextPeriod === this.currentPeriod) {
      return this.currentPeriod;
    }

    this.currentPeriod = nextPeriod;

    (['day', 'dusk', 'night'] as TimePeriod[]).forEach((period) => {
      const targetAlpha = period === nextPeriod ? 1 : 0;
      if (animate) {
        this.scene.tweens.add({
          targets: this.containers[period],
          alpha: targetAlpha,
          duration: 900,
          ease: 'Sine.easeInOut'
        });
      } else {
        this.containers[period].setAlpha(targetAlpha);
      }
    });

    return this.currentPeriod;
  }

  /** 控制「關燈睡覺」的完全熄燈遮罩 */
  setLightsOff(isSleeping: boolean): void {
    // 夜晚本身已較暗，再疊加一層較深半透明黑幕；白天/黃昏拉上窗簾熄燈感更明顯
    const targetAlpha = isSleeping ? (this.currentPeriod === 'night' ? 0.45 : 0.58) : 0;
    this.scene.tweens.add({
      targets: this.lightsOffOverlay,
      alpha: targetAlpha,
      duration: 420,
      ease: 'Sine.easeInOut'
    });
  }

  /** 銷毀計時器 */
  destroy(): void {
    this.checkTimer?.remove();
    this.checkTimer = undefined;
  }

  // ==================== 三時段像素房間繪製 ====================

  /** 白天（06:00 ~ 16:59）：溫暖明亮米黃色客廳 + 藍天白雲 */
  private buildDayRoom(): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0).setDepth(0);
    const g = this.scene.add.graphics();
    // 左右與上下延伸背景，確保各種螢幕比例下自然延展壁紙與木地板、絕不出現黑邊
    const padX = 240;
    const padY = 240;
    const fullW = GAME_WIDTH + padX * 2;

    // 米黃色溫暖牆壁 + 條紋壁紙
    g.fillStyle(0xf8ecd4, 1);
    g.fillRect(-padX, -padY, fullW, 286 + padY);
    g.fillStyle(0xf0e0c0, 1);
    for (let x = -padX; x < GAME_WIDTH + padX; x += 24) {
      g.fillRect(x, -padY, 12, 286 + padY);
    }

    // 窗戶：藍天白雲
    g.fillStyle(0x7c5338, 1);
    g.fillRect(42, 42, 114, 102);
    g.fillStyle(0x7cc8ff, 1);
    g.fillRect(48, 48, 102, 52);
    g.fillStyle(0xa6dcff, 1);
    g.fillRect(48, 100, 102, 38);
    // 像素白雲
    g.fillStyle(0xffffff, 1);
    g.fillRect(60, 66, 32, 10);
    g.fillRect(66, 60, 18, 6);
    g.fillRect(104, 86, 30, 8);
    g.fillRect(110, 80, 16, 6);
    // 窗櫺與窗台
    g.fillStyle(0x7c5338, 1);
    g.fillRect(96, 48, 6, 90);
    g.fillRect(48, 90, 102, 6);
    g.fillStyle(0x9b6b49, 1);
    g.fillRect(36, 142, 126, 10);

    // 牆上小掛畫
    this.drawWallFrame(g, 0x7c5338, 0xfff7e6, 0xe57373);

    // 踢腳板與溫暖木頭地板
    g.fillStyle(0x9b6b49, 1);
    g.fillRect(-padX, 274, fullW, 14);
    g.fillStyle(0x6d472e, 1);
    g.fillRect(-padX, 286, fullW, 4);

    g.fillStyle(0xd8a46c, 1);
    g.fillRect(-padX, 290, fullW, GAME_HEIGHT - 290 + padY);
    g.fillStyle(0xc08952, 1);
    for (let y = 314; y < GAME_HEIGHT + padY; y += 26) {
      g.fillRect(-padX, y, fullW, 3);
    }

    // 中央暖橘地毯
    g.fillStyle(0xe07a5f, 1);
    g.fillRoundedRect(56, 314, 248, 84, 18);
    g.fillStyle(0xf2cc8f, 1);
    g.fillRoundedRect(66, 322, 228, 68, 14);
    g.fillStyle(0xe07a5f, 1);
    g.fillRoundedRect(76, 330, 208, 52, 10);

    container.add(g);
    return container;
  }

  /** 黃昏（17:00 ~ 18:59）：浪漫橘紅夕陽色調 + 漸層晚霞窗景 */
  private buildDuskRoom(): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0).setDepth(1);
    const g = this.scene.add.graphics();
    const padX = 240;
    const padY = 240;
    const fullW = GAME_WIDTH + padX * 2;

    // 橘暖色夕陽牆面 + 條紋
    g.fillStyle(0xe8a87c, 1);
    g.fillRect(-padX, -padY, fullW, 286 + padY);
    g.fillStyle(0xdd976c, 1);
    for (let x = -padX; x < GAME_WIDTH + padX; x += 24) {
      g.fillRect(x, -padY, 12, 286 + padY);
    }

    // 窗戶：多層像素漸層晚霞 + 落日
    g.fillStyle(0x5e3a2c, 1);
    g.fillRect(42, 42, 114, 102);
    // 漸層晚霞（紫紅 -> 橘紅 -> 暖橘 -> 金黃）
    g.fillStyle(0x5d417a, 1);
    g.fillRect(48, 48, 102, 22);
    g.fillStyle(0xb84a62, 1);
    g.fillRect(48, 70, 102, 22);
    g.fillStyle(0xee6c4d, 1);
    g.fillRect(48, 92, 102, 24);
    g.fillStyle(0xffb75e, 1);
    g.fillRect(48, 116, 102, 22);

    // 夕陽像素太陽
    g.fillStyle(0xffe699, 1);
    g.fillRect(108, 104, 24, 24);
    g.fillStyle(0xfff5cc, 1);
    g.fillRect(112, 108, 16, 16);

    // 夕陽彩雲
    g.fillStyle(0xff9e7d, 1);
    g.fillRect(54, 78, 34, 8);
    g.fillRect(60, 72, 18, 6);

    // 窗櫺與窗台
    g.fillStyle(0x5e3a2c, 1);
    g.fillRect(96, 48, 6, 90);
    g.fillRect(48, 90, 102, 6);
    g.fillStyle(0x7a4c38, 1);
    g.fillRect(36, 142, 126, 10);

    // 牆上小掛畫
    this.drawWallFrame(g, 0x5e3a2c, 0xfae1c8, 0xd65a5a);

    // 踢腳板與琥珀暖木地板
    g.fillStyle(0x7a4c38, 1);
    g.fillRect(-padX, 274, fullW, 14);
    g.fillStyle(0x4f2e22, 1);
    g.fillRect(-padX, 286, fullW, 4);

    g.fillStyle(0xb8764c, 1);
    g.fillRect(-padX, 290, fullW, GAME_HEIGHT - 290 + padY);
    g.fillStyle(0x9c5f3a, 1);
    for (let y = 314; y < GAME_HEIGHT + padY; y += 26) {
      g.fillRect(-padX, y, fullW, 3);
    }

    // 黃昏暖紅地毯
    g.fillStyle(0xb5534c, 1);
    g.fillRoundedRect(56, 314, 248, 84, 18);
    g.fillStyle(0xe6a16c, 1);
    g.fillRoundedRect(66, 322, 228, 68, 14);
    g.fillStyle(0xb5534c, 1);
    g.fillRoundedRect(76, 330, 208, 52, 10);

    container.add(g);
    return container;
  }

  /** 夜晚（19:00 ~ 05:59）：深藍靜謐夜色 + 黃色彎月與閃爍小星星 */
  private buildNightRoom(): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0).setDepth(2);
    const g = this.scene.add.graphics();
    const padX = 240;
    const padY = 240;
    const fullW = GAME_WIDTH + padX * 2;

    // 深藍靜謐夜晚牆壁 + 條紋
    g.fillStyle(0x232a47, 1);
    g.fillRect(-padX, -padY, fullW, 286 + padY);
    g.fillStyle(0x1c223c, 1);
    for (let x = -padX; x < GAME_WIDTH + padX; x += 24) {
      g.fillRect(x, -padY, 12, 286 + padY);
    }

    // 窗戶：深藍夜空 + 黃色彎月
    g.fillStyle(0x3a2e42, 1);
    g.fillRect(42, 42, 114, 102);
    g.fillStyle(0x0d1229, 1);
    g.fillRect(48, 48, 102, 90);

    // 黃色彎月
    g.fillStyle(0xffe670, 1);
    g.fillRect(60, 58, 20, 20);
    g.fillStyle(0x0d1229, 1);
    g.fillRect(68, 56, 14, 14);

    // 窗櫺與窗台
    g.fillStyle(0x3a2e42, 1);
    g.fillRect(96, 48, 6, 90);
    g.fillRect(48, 90, 102, 6);
    g.fillStyle(0x4b3c54, 1);
    g.fillRect(36, 142, 126, 10);

    // 牆上小掛畫（夜色版）
    this.drawWallFrame(g, 0x3a2e42, 0x313859, 0x8f5669);

    // 踢腳板與深木地板
    g.fillStyle(0x392d3b, 1);
    g.fillRect(-padX, 274, fullW, 14);
    g.fillStyle(0x211924, 1);
    g.fillRect(-padX, 286, fullW, 4);

    g.fillStyle(0x37314a, 1);
    g.fillRect(-padX, 290, fullW, GAME_HEIGHT - 290 + padY);
    g.fillStyle(0x2a243a, 1);
    for (let y = 314; y < GAME_HEIGHT + padY; y += 26) {
      g.fillRect(-padX, y, fullW, 3);
    }

    // 夜晚紫灰地毯
    g.fillStyle(0x4e3c5e, 1);
    g.fillRoundedRect(56, 314, 248, 84, 18);
    g.fillStyle(0x69517a, 1);
    g.fillRoundedRect(66, 322, 228, 68, 14);
    g.fillStyle(0x4e3c5e, 1);
    g.fillRoundedRect(76, 330, 208, 52, 10);

    container.add(g);

    // 在夜晚窗戶中加入獨立的像素星星物件，方便做閃爍動畫
    const starCoords = [
      { x: 116, y: 60, size: 4 },
      { x: 134, y: 76, size: 3 },
      { x: 64, y: 114, size: 4 },
      { x: 122, y: 112, size: 4 },
      { x: 138, y: 124, size: 3 },
      { x: 82, y: 124, size: 3 }
    ];

    for (const s of starCoords) {
      const star = this.scene.add.rectangle(s.x, s.y, s.size, s.size, 0xfff4b8, 1);
      container.add(star);
      this.starObjects.push(star);
    }

    return container;
  }

  private drawWallFrame(
    g: Phaser.GameObjects.Graphics,
    frameColor: number,
    canvasColor: number,
    heartColor: number
  ): void {
    g.fillStyle(frameColor, 1);
    g.fillRect(236, 62, 74, 58);
    g.fillStyle(canvasColor, 1);
    g.fillRect(242, 68, 62, 46);
    g.fillStyle(heartColor, 1);
    g.fillRect(267, 83, 12, 12);
    g.fillRect(263, 87, 20, 4);
  }

  /** 讓夜晚窗外的像素小星星交錯閃爍 */
  private startStarTwinkle(): void {
    this.starObjects.forEach((star, idx) => {
      this.scene.tweens.add({
        targets: star,
        alpha: 0.2,
        duration: 650 + idx * 210,
        delay: idx * 180,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    });
  }
}
