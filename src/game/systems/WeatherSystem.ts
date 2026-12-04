import Phaser from 'phaser';
import { getSnowWindows, isSnowDay } from '../../data/weather';
import type { DayNightSystem } from './DayNightSystem';

/** 房間背景容器在 depth 0～1，雪要在背景之上、聖誕樹（7）與家具之下 */
const SNOW_DEPTH = 1.5;
/** 每多少平方像素（邏輯座標）的窗戶面積放一片雪 */
const AREA_PER_FLAKE = 150;
const MAX_FLAKES = 140;

interface Flake {
  obj: Phaser.GameObjects.Rectangle;
  /** 下落速度（邏輯像素／秒） */
  vy: number;
  /** 左右飄的幅度與相位 */
  swayAmp: number;
  swayPhase: number;
  swaySpeed: number;
  baseX: number;
}

/**
 * 窗外天氣：下雪天在每間房間的窗戶範圍內飄雪（只畫在窗戶玻璃裡，不會落到窗簾或家具上）。
 * 換房間、背景縮放或螢幕尺寸改變、日期跨到不同天氣時自動重新佈置。
 */
export class WeatherSystem {
  private scene: Phaser.Scene;
  private dayNight: DayNightSystem;
  private mountedKey = '';
  private container?: Phaser.GameObjects.Container;
  private maskGraphics?: Phaser.GameObjects.Graphics;
  private flakes: Flake[] = [];
  private bounds = new Phaser.Geom.Rectangle();
  private scale = 1;
  private snowing = false;
  private lastCheckAt = 0;

  constructor(scene: Phaser.Scene, dayNight: DayNightSystem) {
    this.scene = scene;
    this.dayNight = dayNight;
  }

  /** 現在這間房間的窗外是否正在下雪 */
  isSnowingHere(): boolean {
    return this.snowing && this.flakes.length > 0;
  }

  update(delta: number): void {
    // 每秒重新判斷一次天氣（跨日時會停雪或開始下雪）
    const now = this.scene.time.now;
    if (now - this.lastCheckAt > 1000 || this.lastCheckAt === 0) {
      this.lastCheckAt = now;
      this.snowing = isSnowDay();
    }
    const theme = this.dayNight.getCurrentTheme();
    const scale = this.dayNight.getRoomScale();
    const cam = this.scene.cameras.main;
    const key = `${this.snowing}|${theme}|${scale.toFixed(4)}|${this.scene.scale.width}x${this.scene.scale.height}|${cam.zoom.toFixed(4)}`;
    if (key !== this.mountedKey) {
      this.mountedKey = key;
      this.clear();
      if (this.snowing) this.mount();
    }
    this.step(delta);
  }

  destroy(): void {
    this.clear();
    this.mountedKey = '';
  }

  private clear(): void {
    this.container?.clearMask(true);
    this.container?.destroy();
    this.container = undefined;
    this.maskGraphics?.destroy();
    this.maskGraphics = undefined;
    this.flakes = [];
  }

  private mount(): void {
    const polys = getSnowWindows(this.dayNight.getCurrentTheme());
    if (!polys?.length) return;
    this.scale = this.dayNight.getRoomScale();

    const worldPolys = polys.map((poly) => poly.map(([x, y]) => this.dayNight.roomToWorld(x, y)));
    const all = worldPolys.flat();
    const minX = Math.min(...all.map((p) => p.x));
    const maxX = Math.max(...all.map((p) => p.x));
    const minY = Math.min(...all.map((p) => p.y));
    const maxY = Math.max(...all.map((p) => p.y));
    this.bounds.setTo(minX, minY, maxX - minX, maxY - minY);

    // 遮罩：只在窗戶玻璃範圍內顯示
    const mask = this.scene.make.graphics({}, false);
    mask.fillStyle(0xffffff, 1);
    worldPolys.forEach((poly) => mask.fillPoints(poly, true));
    this.maskGraphics = mask;

    const container = this.scene.add.container(0, 0).setDepth(SNOW_DEPTH);
    container.setMask(mask.createGeometryMask());
    this.container = container;

    // 陰天的灰白霧感
    const haze = this.scene.add.graphics();
    haze.fillStyle(0xdfe5ee, 0.34);
    worldPolys.forEach((poly) => haze.fillPoints(poly, true));
    container.add(haze);

    const logicalArea = polys.reduce((sum, poly) => sum + polygonArea(poly), 0);
    const count = Phaser.Math.Clamp(Math.round(logicalArea / AREA_PER_FLAKE), 12, MAX_FLAKES);
    for (let i = 0; i < count; i++) {
      const flake = this.createFlake();
      // 一開始就散佈在整個窗戶範圍，不要等雪從上面慢慢飄下來
      flake.obj.y = Phaser.Math.FloatBetween(this.bounds.top, this.bounds.bottom);
      this.flakes.push(flake);
    }
  }

  private createFlake(): Flake {
    const near = Math.random() < 0.35;
    // 像素風：近處雪片 3px、遠處 2px（依背景縮放）
    const size = Math.max(2, Math.round((near ? 3 : 2) * this.scale));
    const x = Phaser.Math.FloatBetween(this.bounds.left, this.bounds.right);
    const obj = this.scene.add
      .rectangle(x, this.bounds.top - Math.random() * 20, size, size, 0xffffff, near ? 0.95 : 0.75)
      .setOrigin(0.5);
    this.container!.add(obj);
    return {
      obj,
      vy: near ? Phaser.Math.FloatBetween(22, 32) : Phaser.Math.FloatBetween(11, 18),
      swayAmp: Phaser.Math.FloatBetween(2, near ? 6 : 3.5),
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: Phaser.Math.FloatBetween(1.2, 2.2),
      baseX: x
    };
  }

  private step(delta: number): void {
    if (!this.flakes.length) return;
    const dt = Math.min(delta, 100) / 1000;
    const t = this.scene.time.now / 1000;
    for (const f of this.flakes) {
      f.obj.y += f.vy * this.scale * dt;
      f.obj.x = f.baseX + Math.sin(t * f.swaySpeed + f.swayPhase) * f.swayAmp * this.scale;
      if (f.obj.y > this.bounds.bottom + 4) {
        f.baseX = Phaser.Math.FloatBetween(this.bounds.left, this.bounds.right);
        f.obj.y = this.bounds.top - Math.random() * 12 * this.scale;
      }
    }
  }
}

function polygonArea(poly: readonly (readonly [number, number])[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}
