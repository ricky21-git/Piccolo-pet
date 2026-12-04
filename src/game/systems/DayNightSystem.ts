import Phaser from 'phaser';
import { getRoomThemeConfig, type RoomThemeId } from '../../data/rooms';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';

/** 現實時間時段：白天 / 黃昏 / 夜晚 */
export type TimePeriod = 'day' | 'dusk' | 'night';

const PAD_X = 240;
const PAD_Y = 240;
const FULL_W = GAME_WIDTH + PAD_X * 2;
const FLOOR_Y = 290;
/** 房間背景圖上牆地交界線所在高度比例（背景以此為錨點縮放） */
const BG_HORIZON_RATIO = 0.66;

/**
 * 同步手機現實時間的多房間日夜光影背景系統（共 9 種房間）：
 * - 圖片型房間（tatami / sunroom / beach）：Gemini 生成 16-bit 像素背景 + 日夜暖橘/深藍光影與閃爍星星
 * - 精裝像素房間（living 溫馨北歐客廳 / cafe 復古咖啡館 / camp 森林露營帳篷 / bakery 法式烘焙坊 / loft 星空閣樓書房 / space 宇宙觀星艙）：
 *   具備獨立的白天／黃昏／夜晚三時段細節與暖光氛圍
 * - 當玩家點擊「關燈睡覺」時，額外疊加半透明深黑遮罩表示完全熄燈
 */
export class DayNightSystem {
  private scene: Phaser.Scene;
  private currentTheme: RoomThemeId;
  private currentPeriod: TimePeriod;

  private activeRoomRoot?: Phaser.GameObjects.Container;
  private periodLayers?: Record<TimePeriod, Phaser.GameObjects.Container>;
  private roomBgImage?: Phaser.GameObjects.Image;
  private tintOverlay?: Phaser.GameObjects.Rectangle;
  private warmGlow?: Phaser.GameObjects.Arc;
  private nightStarsContainer?: Phaser.GameObjects.Container;
  private starObjects: Phaser.GameObjects.Rectangle[] = [];
  private starTweens: Phaser.Tweens.Tween[] = [];

  private lightsOffOverlay!: Phaser.GameObjects.Rectangle;
  private checkTimer?: Phaser.Time.TimerEvent;
  private forcedPeriod: TimePeriod | null = null;
  private onResizeBound: () => void;

  constructor(scene: Phaser.Scene, initialTheme: RoomThemeId = 'living') {
    this.scene = scene;
    this.currentTheme = initialTheme;
    this.currentPeriod = this.resolveTimePeriod(new Date().getHours());

    this.lightsOffOverlay = this.scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH + 640, GAME_HEIGHT + 640, 0x050712, 0)
      .setDepth(45);

    this.mountRoom(initialTheme, false);

    this.onResizeBound = () => this.fitRoomBgToViewport();
    this.scene.scale.on(Phaser.Scale.Events.RESIZE, this.onResizeBound);

    this.checkTimer = this.scene.time.addEvent({
      delay: 60000,
      loop: true,
      callback: () => this.refreshBySystemTime(true)
    });
  }

  resolveTimePeriod(hour: number): TimePeriod {
    if (hour >= 6 && hour < 17) return 'day';
    if (hour >= 17 && hour < 19) return 'dusk';
    return 'night';
  }

  getCurrentPeriod(): TimePeriod {
    return this.currentPeriod;
  }

  getCurrentTheme(): RoomThemeId {
    return this.currentTheme;
  }

  /** 房間背景目前的 Cover 縮放倍率（背景圖以牆地交界線為錨點等比放大） */
  getRoomScale(): number {
    const bg = this.roomBgImage;
    if (!bg || !bg.active) return 1;
    return bg.displayHeight / GAME_HEIGHT;
  }

  /** 把房間背景圖邏輯座標（360×440）換算成目前螢幕上的世界座標，讓熱點永遠貼齊家具 */
  roomToWorld(x: number, y: number): { x: number; y: number } {
    const s = this.getRoomScale();
    return {
      x: GAME_WIDTH / 2 + (x - GAME_WIDTH / 2) * s,
      y: FLOOR_Y + (y - GAME_HEIGHT * BG_HORIZON_RATIO) * s
    };
  }

  setRoomTheme(themeId: RoomThemeId, animate = true): void {
    if (themeId === this.currentTheme && this.activeRoomRoot) return;
    this.currentTheme = themeId;
    this.mountRoom(themeId, animate);
  }

  /** 預覽模式：強制顯示指定時段（傳入 null 恢復依現實時間） */
  setPreviewPeriod(period: TimePeriod | null, animate = true): void {
    this.forcedPeriod = period;
    const nextPeriod = period ?? this.resolveTimePeriod(new Date().getHours());
    if (nextPeriod === this.currentPeriod) return;
    this.currentPeriod = nextPeriod;
    this.applyPeriodVisuals(animate);
  }

  refreshBySystemTime(animate = true): TimePeriod {
    if (this.forcedPeriod) return this.currentPeriod;
    const nextPeriod = this.resolveTimePeriod(new Date().getHours());
    if (nextPeriod === this.currentPeriod) {
      return this.currentPeriod;
    }
    this.currentPeriod = nextPeriod;
    this.applyPeriodVisuals(animate);
    return this.currentPeriod;
  }

  setLightsOff(isSleeping: boolean): void {
    const targetAlpha = isSleeping ? (this.currentPeriod === 'night' ? 0.45 : 0.58) : 0;
    this.scene.tweens.add({
      targets: this.lightsOffOverlay,
      alpha: targetAlpha,
      duration: 420,
      ease: 'Sine.easeInOut'
    });
  }

  destroy(): void {
    this.checkTimer?.remove();
    this.checkTimer = undefined;
    this.scene.scale.off(Phaser.Scale.Events.RESIZE, this.onResizeBound);
    this.clearCurrentRoom();
  }

  // ==================== 房間掛載與日夜過渡 ====================

  private clearCurrentRoom(): void {
    this.starTweens.forEach((t) => t.stop());
    this.starTweens = [];
    this.starObjects = [];
    this.activeRoomRoot?.destroy(true);
    this.activeRoomRoot = undefined;
    this.periodLayers = undefined;
    this.roomBgImage = undefined;
    this.tintOverlay = undefined;
    this.warmGlow = undefined;
    this.nightStarsContainer = undefined;
  }

  private mountRoom(themeId: RoomThemeId, animate: boolean): void {
    const prevRoot = this.activeRoomRoot;
    this.starTweens.forEach((t) => t.stop());
    this.starTweens = [];
    this.starObjects = [];
    this.periodLayers = undefined;
    this.roomBgImage = undefined;
    this.tintOverlay = undefined;
    this.warmGlow = undefined;
    this.nightStarsContainer = undefined;

    const cfg = getRoomThemeConfig(themeId);
    const root = this.scene.add.container(0, 0).setDepth(0);

    if (cfg.textureKey && this.scene.textures.exists(cfg.textureKey)) {
      this.buildImageRoom(root, cfg.textureKey, cfg.edgeWallColor, cfg.edgeFloorColor, cfg.nightWarmGlow);
    } else {
      const builder = (p: TimePeriod): Phaser.GameObjects.Container => {
        switch (themeId) {
          case 'cafe':
            return this.buildCafeRoom(p);
          case 'camp':
            return this.buildCampRoom(p);
          case 'bakery':
            return this.buildBakeryRoom(p);
          case 'loft':
            return this.buildLoftRoom(p);
          case 'space':
            return this.buildSpaceRoom(p);
          case 'living':
          default:
            return this.buildLivingRoom(p);
        }
      };
      this.periodLayers = {
        day: builder('day'),
        dusk: builder('dusk'),
        night: builder('night')
      };
      root.add([this.periodLayers.day, this.periodLayers.dusk, this.periodLayers.night]);
    }

    this.activeRoomRoot = root;
    this.applyPeriodVisuals(false);
    this.startStarTwinkle();

    if (animate && prevRoot) {
      root.setDepth(1).setAlpha(0);
      this.scene.tweens.add({
        targets: root,
        alpha: 1,
        duration: 360,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          prevRoot.destroy(true);
          root.setDepth(0);
        }
      });
    } else {
      prevRoot?.destroy(true);
    }
  }

  private applyPeriodVisuals(animate: boolean): void {
    const period = this.currentPeriod;
    if (this.periodLayers) {
      (['day', 'dusk', 'night'] as TimePeriod[]).forEach((p) => {
        const targetAlpha = p === period ? 1 : 0;
        if (animate) {
          this.scene.tweens.add({
            targets: this.periodLayers![p],
            alpha: targetAlpha,
            duration: 900,
            ease: 'Sine.easeInOut'
          });
        } else {
          this.periodLayers![p].setAlpha(targetAlpha);
        }
      });
      return;
    }

    if (this.tintOverlay) {
      const targetColor = period === 'dusk' ? 0xff7b3a : 0x0c1438;
      const targetAlpha = period === 'day' ? 0 : period === 'dusk' ? 0.24 : 0.44;
      this.tintOverlay.setFillStyle(targetColor, 1);
      if (animate) {
        this.scene.tweens.add({
          targets: this.tintOverlay,
          alpha: targetAlpha,
          duration: 900,
          ease: 'Sine.easeInOut'
        });
      } else {
        this.tintOverlay.setAlpha(targetAlpha);
      }
    }

    if (this.warmGlow) {
      const glowAlpha = period === 'night' ? 0.24 : period === 'dusk' ? 0.14 : 0;
      if (animate) {
        this.scene.tweens.add({ targets: this.warmGlow, alpha: glowAlpha, duration: 900 });
      } else {
        this.warmGlow.setAlpha(glowAlpha);
      }
    }

    if (this.nightStarsContainer) {
      const starAlpha = period === 'night' ? 0.85 : 0;
      if (animate) {
        this.scene.tweens.add({ targets: this.nightStarsContainer, alpha: starAlpha, duration: 900 });
      } else {
        this.nightStarsContainer.setAlpha(starAlpha);
      }
    }
  }

  private buildImageRoom(
    root: Phaser.GameObjects.Container,
    textureKey: string,
    edgeWallColor: number,
    edgeFloorColor: number,
    nightWarmGlow?: { x: number; y: number; r: number }
  ): void {
    const bleed = this.scene.add.graphics();
    bleed.fillStyle(edgeWallColor, 1);
    bleed.fillRect(-PAD_X, -PAD_Y, FULL_W, FLOOR_Y + PAD_Y);
    bleed.fillStyle(edgeFloorColor, 1);
    bleed.fillRect(-PAD_X, FLOOR_Y, FULL_W, GAME_HEIGHT - FLOOR_Y + PAD_Y);
    root.add(bleed);

    // 以牆地交界線（originY = 0.66, y = FLOOR_Y）為錨點等比 Cover 撐滿整個螢幕，
    // 確保 iOS 長螢幕或寬螢幕全螢幕滿版不縮小留邊，且地板線永遠對齊狗狗腳底
    const bgImg = this.scene.add
      .image(GAME_WIDTH / 2, FLOOR_Y, textureKey)
      .setOrigin(0.5, BG_HORIZON_RATIO);
    this.roomBgImage = bgImg;
    this.fitRoomBgToViewport();
    root.add(bgImg);

    this.tintOverlay = this.scene.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      FULL_W,
      GAME_HEIGHT + PAD_Y * 2,
      0x0c1438,
      0
    );
    root.add(this.tintOverlay);

    if (nightWarmGlow) {
      this.warmGlow = this.scene.add.circle(
        nightWarmGlow.x,
        nightWarmGlow.y,
        nightWarmGlow.r,
        0xffd27d,
        0
      );
      root.add(this.warmGlow);
    }

    const stars = this.scene.add.container(0, 0).setAlpha(0);
    for (const c of [
      { x: 90, y: 74, s: 3 },
      { x: 148, y: 60, s: 3 },
      { x: 215, y: 78, s: 3 },
      { x: 266, y: 66, s: 3 }
    ]) {
      const star = this.scene.add.rectangle(c.x, c.y, c.s, c.s, 0xfff5c0, 0.9);
      stars.add(star);
      this.starObjects.push(star);
    }
    root.add(stars);
    this.nightStarsContainer = stars;
  }

  /** 依目前相機可視世界範圍，以地平線為中心等比 Cover 撐滿整張房間背景（修正 iOS 長螢幕縮小留邊問題） */
  private fitRoomBgToViewport(): void {
    const bg = this.roomBgImage;
    const cam = this.scene.cameras?.main;
    if (!bg || !bg.active || !cam) return;

    const zoom = cam.zoom > 0 ? cam.zoom : 1;
    const viewW = this.scene.scale.width / zoom;
    const viewH = this.scene.scale.height / zoom;
    const viewTop = GAME_HEIGHT / 2 - viewH / 2;
    const viewBottom = GAME_HEIGHT / 2 + viewH / 2;

    const horizonRatio = BG_HORIZON_RATIO;
    const scaleW = viewW / GAME_WIDTH;
    const scaleTop = (FLOOR_Y - viewTop) / (GAME_HEIGHT * horizonRatio);
    const scaleBottom = (viewBottom - FLOOR_Y) / (GAME_HEIGHT * (1 - horizonRatio));
    const coverScale = Math.max(1, scaleW, scaleTop, scaleBottom);

    bg.setPosition(GAME_WIDTH / 2, FLOOR_Y);
    bg.setDisplaySize(GAME_WIDTH * coverScale, GAME_HEIGHT * coverScale);
  }

  // ==================== 共用像素窗景與星空小工具 ====================

  private drawWindowSky(
    g: Phaser.GameObjects.Graphics,
    container: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    period: TimePeriod
  ): void {
    if (period === 'day') {
      g.fillStyle(0x74c6ff, 1);
      g.fillRect(x, y, w, Math.round(h * 0.56));
      g.fillStyle(0xb0e2ff, 1);
      g.fillRect(x, y + Math.round(h * 0.56), w, h - Math.round(h * 0.56));
      g.fillStyle(0xffffff, 0.95);
      g.fillRect(x + 12, y + 18, 30, 8);
      g.fillRect(x + 18, y + 12, 16, 6);
      g.fillRect(x + w - 42, y + Math.round(h * 0.45), 28, 7);
      g.fillRect(x + w - 36, y + Math.round(h * 0.45) - 5, 14, 5);
    } else if (period === 'dusk') {
      const band = Math.ceil(h / 4);
      g.fillStyle(0x5b427a, 1);
      g.fillRect(x, y, w, band);
      g.fillStyle(0xb84a62, 1);
      g.fillRect(x, y + band, w, band);
      g.fillStyle(0xee6c4d, 1);
      g.fillRect(x, y + band * 2, w, band);
      g.fillStyle(0xffbd66, 1);
      g.fillRect(x, y + band * 3, w, h - band * 3);
      g.fillStyle(0xffe999, 1);
      g.fillRect(x + w - 34, y + h - 34, 20, 20);
      g.fillStyle(0xfff7d6, 1);
      g.fillRect(x + w - 30, y + h - 30, 12, 12);
    } else {
      g.fillStyle(0x0c132e, 1);
      g.fillRect(x, y, w, h);
      g.fillStyle(0x162047, 1);
      g.fillRect(x, y + Math.round(h * 0.6), w, h - Math.round(h * 0.6));
      // 彎月
      g.fillStyle(0xffe670, 1);
      g.fillRect(x + 14, y + 14, 18, 18);
      g.fillStyle(0x0c132e, 1);
      g.fillRect(x + 20, y + 12, 13, 13);
      // 閃爍小星星
      const coords = [
        { sx: x + w - 24, sy: y + 18, sz: 3 },
        { sx: x + w - 42, sy: y + 36, sz: 3 },
        { sx: x + 22, sy: y + h - 22, sz: 3 },
        { sx: x + w - 20, sy: y + h - 24, sz: 4 }
      ];
      for (const c of coords) {
        const star = this.scene.add.rectangle(c.sx, c.sy, c.sz, c.sz, 0xfff4b8, 1);
        container.add(star);
        this.starObjects.push(star);
      }
    }
  }

  private drawWoodFloor(
    g: Phaser.GameObjects.Graphics,
    baseColor: number,
    lineColor: number,
    highlightColor: number
  ): void {
    g.fillStyle(baseColor, 1);
    g.fillRect(-PAD_X, FLOOR_Y, FULL_W, GAME_HEIGHT - FLOOR_Y + PAD_Y);
    g.fillStyle(lineColor, 1);
    for (let y = FLOOR_Y + 22; y < GAME_HEIGHT + PAD_Y; y += 24) {
      g.fillRect(-PAD_X, y, FULL_W, 2);
      const offset = ((y / 24) % 2) * 38;
      for (let x = -PAD_X + offset; x < GAME_WIDTH + PAD_X; x += 76) {
        g.fillRect(x, y - 22, 2, 22);
      }
    }
    g.fillStyle(highlightColor, 0.22);
    g.fillRect(-PAD_X, FLOOR_Y, FULL_W, 5);
  }

  // ==================== 1. 重新設計：溫馨北歐客廳（預設房間） ====================

  private buildLivingRoom(period: TimePeriod): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();

    const p =
      period === 'day'
        ? {
            wall: 0xf9efe0,
            wallAlt: 0xf3e5ce,
            wainscot: 0xe3cba8,
            wainscotLine: 0xcfb087,
            trim: 0x8a5d3b,
            trimDark: 0x5c3c24,
            curtain: 0xe08d6b,
            curtainShade: 0xc26e4e,
            floor: 0xd8a670,
            floorLine: 0xb8824e,
            floorHi: 0xfff3d9,
            rugA: 0xd97652,
            rugB: 0xf4d29c,
            fringe: 0xfff4de
          }
        : period === 'dusk'
          ? {
              wall: 0xe8ae84,
              wallAlt: 0xde9e73,
              wainscot: 0xc2835b,
              wainscotLine: 0xa66944,
              trim: 0x6b3f2b,
              trimDark: 0x47281b,
              curtain: 0xb8564c,
              curtainShade: 0x913d36,
              floor: 0xb5774b,
              floorLine: 0x915935,
              floorHi: 0xffcfa3,
              rugA: 0xa64642,
              rugB: 0xe39e68,
              fringe: 0xf5d6b8
            }
          : {
              wall: 0x262d4a,
              wallAlt: 0x202640,
              wainscot: 0x1e2238,
              wainscotLine: 0x15182b,
              trim: 0x3f3247,
              trimDark: 0x241c2b,
              curtain: 0x593d5c,
              curtainShade: 0x412b45,
              floor: 0x3b334d,
              floorLine: 0x292338,
              floorHi: 0x6c628a,
              rugA: 0x543c61,
              rugB: 0x765a87,
              fringe: 0x9d84ab
            };

    // 上半牆面（柔和壁紙條紋）
    g.fillStyle(p.wall, 1);
    g.fillRect(-PAD_X, -PAD_Y, FULL_W, FLOOR_Y + PAD_Y);
    g.fillStyle(p.wallAlt, 1);
    for (let x = -PAD_X; x < GAME_WIDTH + PAD_X; x += 26) {
      g.fillRect(x, -PAD_Y, 10, 206 + PAD_Y);
    }

    // 頂部原木天花橫樑
    g.fillStyle(p.trim, 1);
    g.fillRect(-PAD_X, 0, FULL_W, 14);
    g.fillStyle(p.trimDark, 1);
    g.fillRect(-PAD_X, 14, FULL_W, 4);
    for (let x = 26; x < GAME_WIDTH; x += 84) {
      g.fillStyle(p.trim, 1);
      g.fillRect(x, 0, 14, 22);
      g.fillStyle(p.trimDark, 1);
      g.fillRect(x, 22, 14, 3);
    }

    // 半腰木護牆板（北歐溫馨感）
    g.fillStyle(p.wainscot, 1);
    g.fillRect(-PAD_X, 204, FULL_W, 84);
    g.fillStyle(p.wainscotLine, 1);
    for (let x = -PAD_X; x < GAME_WIDTH + PAD_X; x += 18) {
      g.fillRect(x, 208, 2, 74);
    }
    g.fillStyle(p.trim, 1);
    g.fillRect(-PAD_X, 200, FULL_W, 6);
    g.fillRect(-PAD_X, 278, FULL_W, 10);
    g.fillStyle(p.trimDark, 1);
    g.fillRect(-PAD_X, 286, FULL_W, 4);

    // 左側大面窗戶 + 窗景 + 窗簾 + 窗台小盆栽
    g.fillStyle(p.trimDark, 1);
    g.fillRect(36, 40, 126, 118);
    g.fillStyle(p.trim, 1);
    g.fillRect(39, 43, 120, 112);
    this.drawWindowSky(g, container, 45, 49, 108, 100, period);

    // 窗櫺
    g.fillStyle(p.trim, 1);
    g.fillRect(96, 49, 6, 100);
    g.fillRect(45, 96, 108, 6);

    // 兩側束起布窗簾
    g.fillStyle(p.curtain, 1);
    g.fillRect(32, 40, 20, 122);
    g.fillRect(146, 40, 20, 122);
    g.fillStyle(p.curtainShade, 1);
    g.fillRect(38, 40, 5, 122);
    g.fillRect(154, 40, 5, 122);
    g.fillStyle(p.trimDark, 1);
    g.fillRect(26, 36, 146, 5);
    // 窗台與迷你盆栽
    g.fillStyle(p.trim, 1);
    g.fillRect(30, 156, 138, 9);
    g.fillStyle(0xc96c45, 1);
    g.fillRect(126, 144, 16, 12);
    g.fillStyle(period === 'night' ? 0x2c5e42 : 0x4ca662, 1);
    g.fillRect(124, 134, 20, 10);
    g.fillRect(128, 128, 12, 6);

    // 右側畫廊牆：兩幅像素小畫 + 層板書本與小植栽
    // 畫框 1（小愛心腳印）
    g.fillStyle(p.trimDark, 1);
    g.fillRect(202, 54, 56, 48);
    g.fillStyle(period === 'night' ? 0x343c5e : 0xfff8eb, 1);
    g.fillRect(206, 58, 48, 40);
    g.fillStyle(period === 'night' ? 0xa36478 : 0xe0706b, 1);
    g.fillRect(224, 72, 12, 10);
    g.fillRect(221, 75, 18, 4);
    // 畫框 2（小山風景）
    g.fillStyle(p.trimDark, 1);
    g.fillRect(270, 62, 54, 44);
    g.fillStyle(period === 'night' ? 0x2b3352 : 0xd6f0ff, 1);
    g.fillRect(274, 66, 46, 36);
    g.fillStyle(period === 'night' ? 0x3b5949 : 0x6abf7b, 1);
    g.fillTriangle(274, 102, 294, 76, 314, 102);
    g.fillTriangle(290, 102, 306, 82, 320, 102);

    // 右側木層板 + 迷你書本 + 吊盆
    g.fillStyle(p.trim, 1);
    g.fillRect(204, 142, 122, 8);
    g.fillStyle(p.trimDark, 1);
    g.fillRect(216, 150, 6, 8);
    g.fillRect(306, 150, 6, 8);
    g.fillStyle(0xd96459, period === 'night' ? 0.7 : 1);
    g.fillRect(216, 122, 9, 20);
    g.fillStyle(0x5b8fd9, period === 'night' ? 0.7 : 1);
    g.fillRect(227, 125, 8, 17);
    g.fillStyle(0xf2b950, period === 'night' ? 0.7 : 1);
    g.fillRect(237, 120, 10, 22);
    // 層板小植物
    g.fillStyle(0xc96c45, 1);
    g.fillRect(292, 130, 16, 12);
    g.fillStyle(period === 'night' ? 0x2f6948 : 0x54b56a, 1);
    g.fillRect(290, 122, 20, 8);
    g.fillRect(304, 130, 6, 18);

    // 木頭地板
    this.drawWoodFloor(g, p.floor, p.floorLine, p.floorHi);

    // 編織地毯（含左右像素流蘇）
    g.fillStyle(p.fringe, 0.9);
    for (let y = 322; y <= 388; y += 8) {
      g.fillRect(48, y, 8, 4);
      g.fillRect(304, y, 8, 4);
    }
    g.fillStyle(p.rugA, 1);
    g.fillRoundedRect(54, 316, 252, 80, 12);
    g.fillStyle(p.rugB, 1);
    g.fillRoundedRect(64, 324, 232, 64, 9);
    g.fillStyle(p.rugA, 1);
    g.fillRoundedRect(76, 334, 208, 44, 6);

    // 白天／黃昏斜灑日光光束
    if (period !== 'night') {
      g.fillStyle(period === 'day' ? 0xfff8d6 : 0xffb36b, period === 'day' ? 0.14 : 0.18);
      g.fillPoints(
        [
          new Phaser.Geom.Point(48, 158),
          new Phaser.Geom.Point(150, 158),
          new Phaser.Geom.Point(224, 386),
          new Phaser.Geom.Point(96, 386)
        ],
        true
      );
    }

    container.add(g);

    if (period === 'night') {
      container.add(this.scene.add.circle(298, 126, 78, 0xffd27d, 0.14));
    }

    return container;
  }

  // ==================== 2. 新增：復古咖啡館（cafe） ====================

  private buildCafeRoom(period: TimePeriod): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();
    const isNight = period === 'night';
    const isDusk = period === 'dusk';

    const brickBg = isNight ? 0x3b2323 : isDusk ? 0x8c4738 : 0x9e5442;
    const brickAlt = isNight ? 0x2e1a1a : isDusk ? 0x783a2d : 0x874333;
    const woodDark = isNight ? 0x1d1414 : 0x4a2c1d;
    const woodMid = isNight ? 0x2b1e1d : 0x6b412c;

    // 紅磚牆面
    g.fillStyle(brickBg, 1);
    g.fillRect(-PAD_X, -PAD_Y, FULL_W, FLOOR_Y + PAD_Y);
    g.fillStyle(brickAlt, 1);
    for (let y = -PAD_Y; y < 206; y += 14) {
      const off = ((y / 14) % 2) * 16;
      g.fillRect(-PAD_X, y, FULL_W, 2);
      for (let x = -PAD_X + off; x < GAME_WIDTH + PAD_X; x += 32) {
        g.fillRect(x, y, 2, 14);
      }
    }

    // 下半部深色咖啡木護牆板
    g.fillStyle(woodMid, 1);
    g.fillRect(-PAD_X, 200, FULL_W, 88);
    g.fillStyle(woodDark, 1);
    g.fillRect(-PAD_X, 196, FULL_W, 6);
    g.fillRect(-PAD_X, 282, FULL_W, 8);
    for (let x = -PAD_X; x < GAME_WIDTH + PAD_X; x += 28) {
      g.fillRect(x, 204, 3, 78);
    }

    // 左側咖啡館拱窗 + 條紋遮陽棚
    g.fillStyle(woodDark, 1);
    g.fillRect(28, 52, 134, 126);
    this.drawWindowSky(g, container, 34, 58, 122, 114, period);
    g.fillStyle(woodDark, 1);
    g.fillRect(92, 58, 6, 114);
    g.fillRect(34, 112, 122, 6);
    // 紅白條紋遮陽棚
    for (let i = 0; i < 7; i++) {
      g.fillStyle(i % 2 === 0 ? (isNight ? 0x7a2b2b : 0xd64545) : isNight ? 0xb5a68e : 0xfdf3dc, 1);
      g.fillRect(24 + i * 20, 40, 20, 20);
    }

    // 右側手寫咖啡黑板菜單
    g.fillStyle(woodDark, 1);
    g.fillRect(194, 54, 136, 114);
    g.fillStyle(0x1e2624, 1);
    g.fillRect(200, 60, 124, 102);
    // 粉筆字線條與咖啡杯像素圖
    g.fillStyle(0xffe699, 0.9);
    g.fillRect(212, 72, 66, 6);
    g.fillStyle(0xf5f5f5, 0.8);
    g.fillRect(212, 88, 48, 4);
    g.fillRect(212, 100, 56, 4);
    g.fillRect(212, 112, 42, 4);
    g.fillRect(212, 124, 52, 4);
    // 小咖啡杯
    g.fillStyle(0xfff1d6, 0.9);
    g.fillRect(286, 106, 20, 16);
    g.fillRect(306, 110, 5, 8);
    g.fillStyle(0xffe699, 0.7);
    g.fillRect(291, 96, 3, 7);
    g.fillRect(299, 94, 3, 9);

    // 頂部兩盞愛迪生暖光吊燈
    for (const lx of [106, 256]) {
      g.fillStyle(0x1f1918, 1);
      g.fillRect(lx - 1, 0, 2, 34);
      g.fillRect(lx - 10, 32, 20, 8);
      g.fillStyle(0xffe494, 1);
      g.fillRect(lx - 5, 40, 10, 8);
    }

    // 雙色復古拼磚地板
    const tileA = isNight ? 0x3b2f2d : 0xd6b892;
    const tileB = isNight ? 0x261d1c : 0x7d5137;
    const tileS = 26;
    for (let row = 0; row < 14; row++) {
      for (let col = -10; col < 26; col++) {
        g.fillStyle((row + col) % 2 === 0 ? tileA : tileB, 1);
        g.fillRect(col * tileS, FLOOR_Y + row * tileS, tileS, tileS);
      }
    }

    container.add(g);

    // 吊燈暖光暈
    const glowAlpha = isNight ? 0.28 : isDusk ? 0.2 : 0.12;
    container.add(this.scene.add.circle(106, 52, 66, 0xffd27d, glowAlpha));
    container.add(this.scene.add.circle(256, 52, 66, 0xffd27d, glowAlpha));

    return container;
  }

  // ==================== 3. 新增：森林露營帳篷（camp） ====================

  private buildCampRoom(period: TimePeriod): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();
    const isNight = period === 'night';
    const isDusk = period === 'dusk';

    // 帳篷開口外的全景森林與天空
    this.drawWindowSky(g, container, 0, 0, GAME_WIDTH, 240, period);

    // 遠山與湖面
    g.fillStyle(isNight ? 0x1a2d36 : isDusk ? 0x5c4a5c : 0x5e9c76, 1);
    g.fillTriangle(40, 236, 140, 130, 240, 236);
    g.fillTriangle(140, 236, 250, 118, 350, 236);
    // 湖水
    g.fillStyle(isNight ? 0x162945 : isDusk ? 0xc26e5c : 0x5bb5e0, 1);
    g.fillRect(0, 232, GAME_WIDTH, 60);

    // 森林像素松樹剪影
    const pineColor = isNight ? 0x122620 : isDusk ? 0x3b4738 : 0x2e7d4f;
    for (const [px, py, ph] of [
      [88, 252, 64],
      [126, 258, 52],
      [234, 256, 58],
      [270, 248, 68]
    ]) {
      g.fillStyle(pineColor, 1);
      g.fillTriangle(px, py - ph, px - 22, py, px + 22, py);
      g.fillTriangle(px, py - ph + 16, px - 26, py + 12, px + 26, py + 12);
    }

    // 兩側豪華三角帆布帳篷門簾
    const canvasLight = isNight ? 0x4f493e : isDusk ? 0xd9b38c : 0xf2e4c9;
    const canvasShade = isNight ? 0x3b352c : isDusk ? 0xb88f6a : 0xd9c5a0;
    g.fillStyle(canvasLight, 1);
    g.fillTriangle(-PAD_X, -PAD_Y, 175, -20, -PAD_X, FLOOR_Y + 20);
    g.fillTriangle(GAME_WIDTH + PAD_X, -PAD_Y, 185, -20, GAME_WIDTH + PAD_X, FLOOR_Y + 20);
    g.fillStyle(canvasShade, 1);
    g.fillTriangle(-PAD_X, FLOOR_Y + 20, 74, 150, 54, FLOOR_Y + 20);
    g.fillTriangle(GAME_WIDTH + PAD_X, FLOOR_Y + 20, 286, 150, 306, FLOOR_Y + 20);

    // 彩色露營三角旗串
    g.lineStyle(2, 0x4a3525, 1);
    g.beginPath();
    g.moveTo(46, 76);
    g.lineTo(180, 102);
    g.lineTo(314, 76);
    g.strokePath();
    const flagColors = [0xe05a47, 0xf2c14e, 0x5fad56, 0x4ea8de, 0xe07a5f];
    for (let i = 0; i < 7; i++) {
      const fx = 76 + i * 34;
      const fy = 82 + Math.sin((i / 6) * Math.PI) * 18;
      g.fillStyle(flagColors[i % flagColors.length], isNight ? 0.72 : 1);
      g.fillTriangle(fx - 9, fy, fx + 9, fy, fx, fy + 16);
    }

    // 露營原木棧板地板
    this.drawWoodFloor(
      g,
      isNight ? 0x3b2c22 : isDusk ? 0x8f5f3c : 0xb58353,
      isNight ? 0x261b14 : 0x6b4528,
      0xffe9c2
    );

    // 民族風露營地毯
    g.fillStyle(isNight ? 0x5c3630 : 0xc95a42, 1);
    g.fillRoundedRect(56, 318, 248, 76, 10);
    g.fillStyle(isNight ? 0x8c7149 : 0xf2d18c, 1);
    g.fillRect(68, 330, 224, 10);
    g.fillRect(68, 372, 224, 10);
    g.fillStyle(isNight ? 0x2f5e5c : 0x3b8c88, 1);
    g.fillRect(68, 346, 224, 20);

    // 右側暖光露營提燈
    g.fillStyle(0x4a3b2c, 1);
    g.fillRect(306, 258, 18, 30);
    g.fillStyle(0xffe680, 1);
    g.fillRect(310, 264, 10, 16);

    container.add(g);
    container.add(this.scene.add.circle(315, 272, 68, 0xffd27d, isNight ? 0.32 : 0.14));

    return container;
  }

  // ==================== 4. 新增：法式烘焙坊（bakery） ====================

  private buildBakeryRoom(period: TimePeriod): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();
    const isNight = period === 'night';
    const isDusk = period === 'dusk';

    const wall = isNight ? 0x2c2b3d : isDusk ? 0xe8bfa3 : 0xfaf2de;
    const mintTile = isNight ? 0x233838 : isDusk ? 0x87a89d : 0xbde3d6;
    const mintLine = isNight ? 0x1a2b2b : isDusk ? 0x6f8f84 : 0x99ccbb;
    const wood = isNight ? 0x3d2e29 : 0x9e6c47;
    const woodDark = isNight ? 0x241a17 : 0x6b452a;

    // 奶油牆 + 薄荷磚下牆
    g.fillStyle(wall, 1);
    g.fillRect(-PAD_X, -PAD_Y, FULL_W, FLOOR_Y + PAD_Y);
    g.fillStyle(mintTile, 1);
    g.fillRect(-PAD_X, 202, FULL_W, 88);
    g.fillStyle(mintLine, 1);
    for (let y = 216; y < 288; y += 16) {
      g.fillRect(-PAD_X, y, FULL_W, 2);
      for (let x = -PAD_X + ((y / 16) % 2) * 14; x < GAME_WIDTH + PAD_X; x += 28) {
        g.fillRect(x, y - 14, 2, 14);
      }
    }
    g.fillStyle(wood, 1);
    g.fillRect(-PAD_X, 198, FULL_W, 6);
    g.fillRect(-PAD_X, 284, FULL_W, 6);

    // 左側法式拱形窗 + 花箱
    g.fillStyle(0xffffff, isNight ? 0.55 : 0.95);
    g.fillRoundedRect(34, 42, 118, 126, { tl: 52, tr: 52, bl: 4, br: 4 });
    this.drawWindowSky(g, container, 42, 52, 102, 108, period);
    g.fillStyle(0xffffff, isNight ? 0.55 : 0.95);
    g.fillRect(90, 52, 6, 108);
    g.fillRect(42, 104, 102, 6);
    // 窗台花箱與粉紅小花
    g.fillStyle(wood, 1);
    g.fillRect(30, 160, 126, 14);
    g.fillStyle(isNight ? 0x2a573d : 0x4ea867, 1);
    g.fillRect(38, 152, 110, 10);
    for (const fx of [48, 72, 96, 120, 136]) {
      g.fillStyle(isNight ? 0x9e4b62 : 0xff7b9c, 1);
      g.fillRect(fx, 148, 8, 8);
    }

    // 右側三層法式麵包展示架（可頌、杯子蛋糕、法國長棍）
    g.fillStyle(woodDark, 1);
    g.fillRect(190, 56, 138, 224);
    g.fillStyle(isNight ? 0x2b2220 : 0xfff5e0, 1);
    for (let row = 0; row < 3; row++) {
      const sy = 66 + row * 68;
      g.fillRect(198, sy, 122, 56);
      if (row === 0) {
        // 可頌與圓麵包
        for (let i = 0; i < 4; i++) {
          g.fillStyle(isNight ? 0x8c5a2b : 0xe39b44, 1);
          g.fillRoundedRect(206 + i * 28, sy + 32, 22, 14, 6);
          g.fillStyle(0xffd280, 0.7);
          g.fillRect(211 + i * 28, sy + 35, 10, 4);
        }
      } else if (row === 1) {
        // 粉紅／奶油杯子蛋糕
        for (let i = 0; i < 4; i++) {
          g.fillStyle(0xc48b5c, 1);
          g.fillRect(208 + i * 28, sy + 36, 16, 12);
          g.fillStyle(i % 2 === 0 ? 0xff9eb5 : 0xfff0b8, isNight ? 0.7 : 1);
          g.fillRoundedRect(205 + i * 28, sy + 24, 22, 14, 6);
        }
      } else {
        // 烘焙吐司與長棍
        g.fillStyle(0xd98a3c, isNight ? 0.75 : 1);
        g.fillRoundedRect(206, sy + 24, 34, 24, 8);
        g.fillRoundedRect(248, sy + 28, 62, 18, 6);
      }
      g.fillStyle(isNight ? 0x2b2220 : 0xfff5e0, 1);
    }

    // 蜂蜜木地板 + 粉嫩圓角地毯
    this.drawWoodFloor(
      g,
      isNight ? 0x3b2f3d : isDusk ? 0xba8054 : 0xd9a673,
      isNight ? 0x28202b : 0xb57f4e,
      0xfff4d9
    );

    g.fillStyle(isNight ? 0x5c3e52 : 0xf2a7b8, 1);
    g.fillRoundedRect(58, 318, 244, 78, 20);
    g.fillStyle(isNight ? 0x735268 : 0xfff4e0, 1);
    g.fillRoundedRect(68, 326, 224, 62, 16);

    container.add(g);
    if (isNight) {
      container.add(this.scene.add.circle(258, 150, 95, 0xffdca0, 0.2));
    }
    return container;
  }

  // ==================== 5. 星空閣樓書房（loft） ====================

  private buildLoftRoom(period: TimePeriod): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();

    const palette =
      period === 'day'
        ? {
            wall: 0xb6845c,
            wallStripe: 0xa6744e,
            beam: 0x5c3822,
            floor: 0x7c4f33,
            floorLine: 0x613b24,
            rugOuter: 0xd9b98b,
            rugInner: 0xf4e7cc,
            lampGlow: 0xffe4a0,
            glowAlpha: 0.14
          }
        : period === 'dusk'
          ? {
              wall: 0x8f5b47,
              wallStripe: 0x7d4c3b,
              beam: 0x45261b,
              floor: 0x633b28,
              floorLine: 0x4a2a1c,
              rugOuter: 0xb88662,
              rugInner: 0xe6c19c,
              lampGlow: 0xffc870,
              glowAlpha: 0.24
            }
          : {
              wall: 0x2a243b,
              wallStripe: 0x221d31,
              beam: 0x181324,
              floor: 0x302333,
              floorLine: 0x211724,
              rugOuter: 0x4f415e,
              rugInner: 0x6f5d80,
              lampGlow: 0xffd778,
              glowAlpha: 0.34
            };

    g.fillStyle(palette.wall, 1);
    g.fillRect(-PAD_X, -PAD_Y, FULL_W, FLOOR_Y + PAD_Y);
    g.fillStyle(palette.wallStripe, 1);
    for (let x = -PAD_X; x < GAME_WIDTH + PAD_X; x += 28) {
      g.fillRect(x, -PAD_Y, 6, FLOOR_Y + PAD_Y);
    }

    g.fillStyle(palette.beam, 1);
    g.fillTriangle(-PAD_X, -PAD_Y, 150, -PAD_Y, -PAD_X, 118);
    g.fillTriangle(GAME_WIDTH + PAD_X, -PAD_Y, GAME_WIDTH - 150, -PAD_Y, GAME_WIDTH + PAD_X, 118);
    g.fillRect(-PAD_X, 0, FULL_W, 18);

    // 左上大天窗
    g.fillStyle(palette.beam, 1);
    g.fillRect(36, 36, 134, 108);
    this.drawWindowSky(g, container, 42, 42, 122, 96, period);
    g.fillStyle(palette.beam, 1);
    g.fillRect(100, 42, 6, 96);
    g.fillRect(42, 88, 122, 6);

    // 右側整面像素書櫃
    g.fillStyle(palette.beam, 1);
    g.fillRect(194, 48, 132, 232);
    g.fillStyle(period === 'night' ? 0x1e182b : 0x422616, 1);
    const bookColors = [0xd9534f, 0x4a90d9, 0x5cb85c, 0xf0ad4e, 0x9b6bcc, 0xe07a5f];
    for (let row = 0; row < 4; row++) {
      const sy = 56 + row * 54;
      g.fillRect(202, sy, 116, 44);
      let bx = 206;
      let bi = row * 3;
      while (bx < 306) {
        const bw = 9 + (bi % 3) * 3;
        const bh = 28 + (bi % 4) * 3;
        g.fillStyle(bookColors[bi % bookColors.length], period === 'night' ? 0.72 : 1);
        g.fillRect(bx, sy + 44 - bh, bw, bh);
        bx += bw + 2;
        bi += 1;
      }
      g.fillStyle(period === 'night' ? 0x1e182b : 0x422616, 1);
    }

    // 暖光小燈串與立燈
    g.lineStyle(2, 0x3b261a, 1);
    g.beginPath();
    g.moveTo(10, 22);
    g.lineTo(180, 36);
    g.lineTo(350, 22);
    g.strokePath();
    for (const [lx, ly] of [
      [42, 26],
      [92, 30],
      [142, 34],
      [194, 34],
      [246, 30],
      [298, 26]
    ]) {
      g.fillStyle(0xffe88c, 1);
      g.fillRect(lx - 3, ly, 6, 6);
    }
    g.fillStyle(0xd4a44a, 1);
    g.fillRect(334, 160, 4, 124);
    g.fillRect(326, 280, 20, 6);
    g.fillStyle(0xffe6a3, 1);
    g.fillTriangle(336, 134, 320, 164, 352, 164);

    g.fillStyle(palette.beam, 1);
    g.fillRect(-PAD_X, 276, FULL_W, 14);
    this.drawWoodFloor(g, palette.floor, palette.floorLine, 0xffe9c2);

    g.fillStyle(palette.rugOuter, 1);
    g.fillRoundedRect(58, 316, 244, 82, 16);
    g.fillStyle(palette.rugInner, 1);
    g.fillRoundedRect(68, 324, 224, 66, 12);

    container.add(g);
    container.add(this.scene.add.circle(336, 164, 72, palette.lampGlow, palette.glowAlpha));
    return container;
  }

  // ==================== 6. 新增：宇宙觀星艙（space） ====================

  private buildSpaceRoom(period: TimePeriod): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();
    const isDay = period === 'day';
    const isDusk = period === 'dusk';

    // 太空艙金屬牆面
    g.fillStyle(isDay ? 0x2c3859 : isDusk ? 0x26294a : 0x181d33, 1);
    g.fillRect(-PAD_X, -PAD_Y, FULL_W, FLOOR_Y + PAD_Y);
    g.fillStyle(isDay ? 0x222c47 : 0x131729, 1);
    for (let x = -PAD_X; x < GAME_WIDTH + PAD_X; x += 64) {
      g.fillRect(x, -PAD_Y, 4, FLOOR_Y + PAD_Y);
    }

    // 中央巨型圓形全景舷窗
    const cx = GAME_WIDTH / 2;
    const cy = 148;
    g.fillStyle(0x6376a3, 1);
    g.fillCircle(cx, cy, 98);
    g.fillStyle(0x3a486e, 1);
    g.fillCircle(cx, cy, 90);
    // 宇宙深空與星雲色
    g.fillStyle(0x090d21, 1);
    g.fillCircle(cx, cy, 82);
    g.fillStyle(isDusk ? 0x6b326e : 0x243b7a, 0.42);
    g.fillCircle(cx - 24, cy + 12, 46);
    g.fillStyle(0x3b8ea5, 0.25);
    g.fillCircle(cx + 28, cy - 16, 38);

    // 土星與行星光環
    g.fillStyle(0xf5b971, 1);
    g.fillCircle(cx + 22, cy - 10, 22);
    g.fillStyle(0xe09145, 1);
    g.fillRect(cx + 2, cy - 14, 40, 5);
    g.lineStyle(4, 0xffe9a3, 0.92);
    g.strokeEllipse(cx + 22, cy - 8, 72, 18);

    // 遠方小藍星球
    g.fillStyle(0x6ed4ff, 1);
    g.fillCircle(cx - 42, cy + 24, 10);

    // 左右兩側科技儀表板
    for (const bx of [16, 294]) {
      g.fillStyle(0x141a2e, 1);
      g.fillRoundedRect(bx, 186, 50, 88, 6);
      g.lineStyle(2, 0x4fd1ff, 0.7);
      g.strokeRoundedRect(bx, 186, 50, 88, 6);
      g.fillStyle(0x4fd1ff, 0.85);
      g.fillRect(bx + 8, 198, 34, 16);
      g.fillStyle(0xffe66d, 0.9);
      g.fillRect(bx + 8, 224, 12, 8);
      g.fillStyle(0x7bed9f, 0.9);
      g.fillRect(bx + 26, 224, 16, 8);
      g.fillStyle(0xff6b81, 0.85);
      g.fillRect(bx + 8, 242, 34, 6);
    }

    // 觀星艙金屬甲板地板
    g.fillStyle(0x4a5980, 1);
    g.fillRect(-PAD_X, 282, FULL_W, 8);
    g.fillStyle(isDay ? 0x354266 : 0x242c47, 1);
    g.fillRect(-PAD_X, FLOOR_Y, FULL_W, GAME_HEIGHT - FLOOR_Y + PAD_Y);
    g.fillStyle(0x1a2138, 1);
    for (let y = FLOOR_Y + 26; y < GAME_HEIGHT + PAD_Y; y += 28) {
      g.fillRect(-PAD_X, y, FULL_W, 2);
    }

    // 中央發光星環地墊
    g.fillStyle(0x1b2542, 1);
    g.fillEllipse(cx, 356, 236, 72);
    g.lineStyle(3, 0x4fd1ff, 0.75);
    g.strokeEllipse(cx, 356, 232, 68);
    g.lineStyle(2, 0xffe680, 0.65);
    g.strokeEllipse(cx, 356, 184, 48);

    container.add(g);

    // 舷窗內閃爍星海（白天晚上都能看到宇宙星光）
    for (const [sx, sy, sz] of [
      [cx - 46, cy - 32, 3],
      [cx - 18, cy - 52, 4],
      [cx + 48, cy + 28, 3],
      [cx - 8, cy + 44, 3],
      [cx + 52, cy - 42, 3],
      [cx - 56, cy - 2, 3]
    ]) {
      const star = this.scene.add.rectangle(sx, sy, sz, sz, 0xfff7cc, 1);
      container.add(star);
      this.starObjects.push(star);
    }

    return container;
  }

  /** 讓夜晚窗外與宇宙的像素小星星交錯閃爍 */
  private startStarTwinkle(): void {
    this.starObjects.forEach((star, idx) => {
      const tw = this.scene.tweens.add({
        targets: star,
        alpha: 0.2,
        duration: 650 + idx * 190,
        delay: idx * 160,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      this.starTweens.push(tw);
    });
  }
}
