import Phaser from 'phaser';
import { getTodayWeather, getWeatherWindows, type WeatherKind } from '../../data/weather';
import type { DayNightSystem } from './DayNightSystem';

/** 房間背景容器在 depth 0～1，天氣要在背景之上、聖誕樹（7）與家具之下 */
const WEATHER_DEPTH = 1.5;

interface ParticleStyle {
  /** 每多少平方像素（邏輯座標）的窗戶面積放一顆粒子 */
  areaPerParticle: number;
  maxParticles: number;
  /** 窗戶蒙上的天色（陰天的霧、雨天的灰） */
  haze?: { color: number; alpha: number };
}

const STYLES: Record<WeatherKind, ParticleStyle> = {
  snow: { areaPerParticle: 150, maxParticles: 140, haze: { color: 0xdfe5ee, alpha: 0.34 } },
  rain: { areaPerParticle: 110, maxParticles: 180, haze: { color: 0x6f7f95, alpha: 0.38 } },
  sakura: { areaPerParticle: 240, maxParticles: 80 }
};

const SAKURA_COLORS = [0xffc4dd, 0xffb0cf, 0xffd9e8, 0xf79ac0];

interface Particle {
  obj: Phaser.GameObjects.Rectangle;
  /** 下落速度（邏輯像素／秒） */
  vy: number;
  /** 水平速度（雨絲斜飄） */
  vx: number;
  /** 左右飄的幅度、相位與速度（雪、櫻花） */
  swayAmp: number;
  swayPhase: number;
  swaySpeed: number;
  baseX: number;
  /** 櫻花花瓣翻轉速度（度／秒） */
  spin: number;
}

/**
 * 窗外天氣：在每間房間的窗戶範圍內下雪、下雨或飄櫻花（只畫在窗戶玻璃裡，不會落到窗簾或家具上）。
 * 換房間、背景縮放或螢幕尺寸改變、日期跨到不同天氣時自動重新佈置。
 */
export class WeatherSystem {
  private scene: Phaser.Scene;
  private dayNight: DayNightSystem;
  private mountedKey = '';
  private container?: Phaser.GameObjects.Container;
  private maskGraphics?: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private bounds = new Phaser.Geom.Rectangle();
  private scale = 1;
  private weather: WeatherKind | null = null;
  private lastCheckAt = 0;

  constructor(scene: Phaser.Scene, dayNight: DayNightSystem) {
    this.scene = scene;
    this.dayNight = dayNight;
  }

  /** 現在這間房間窗外看得到的天氣（晴天或這間房間看不到時回傳 null） */
  getVisibleWeather(): WeatherKind | null {
    return this.particles.length > 0 ? this.weather : null;
  }

  update(delta: number): void {
    // 每秒重新判斷一次天氣（跨日時會換天氣）
    const now = this.scene.time.now;
    if (now - this.lastCheckAt > 1000 || this.lastCheckAt === 0) {
      this.lastCheckAt = now;
      this.weather = getTodayWeather();
    }
    const theme = this.dayNight.getCurrentTheme();
    const scale = this.dayNight.getRoomScale();
    const cam = this.scene.cameras.main;
    const key = `${this.weather}|${theme}|${scale.toFixed(4)}|${this.scene.scale.width}x${this.scene.scale.height}|${cam.zoom.toFixed(4)}`;
    if (key !== this.mountedKey) {
      this.mountedKey = key;
      this.clear();
      if (this.weather) this.mount(this.weather);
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
    this.particles = [];
  }

  private mount(kind: WeatherKind): void {
    const polys = getWeatherWindows(kind, this.dayNight.getCurrentTheme());
    if (!polys.length) return;
    this.scale = this.dayNight.getRoomScale();
    const style = STYLES[kind];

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

    const container = this.scene.add.container(0, 0).setDepth(WEATHER_DEPTH);
    container.setMask(mask.createGeometryMask());
    this.container = container;

    if (style.haze) {
      const haze = this.scene.add.graphics();
      haze.fillStyle(style.haze.color, style.haze.alpha);
      worldPolys.forEach((poly) => haze.fillPoints(poly, true));
      container.add(haze);
    }

    const logicalArea = polys.reduce((sum, poly) => sum + polygonArea(poly), 0);
    const count = Phaser.Math.Clamp(Math.round(logicalArea / style.areaPerParticle), 10, style.maxParticles);
    for (let i = 0; i < count; i++) {
      const p = this.createParticle(kind);
      // 一開始就散佈在整個窗戶範圍，不要等粒子從上面慢慢落下
      p.obj.y = Phaser.Math.FloatBetween(this.bounds.top, this.bounds.bottom);
      this.particles.push(p);
    }
  }

  private createParticle(kind: WeatherKind): Particle {
    const x = Phaser.Math.FloatBetween(this.bounds.left, this.bounds.right);
    const y = this.bounds.top - Math.random() * 20;
    const s = this.scale;
    let obj: Phaser.GameObjects.Rectangle;
    const p: Omit<Particle, 'obj'> = { vy: 0, vx: 0, swayAmp: 0, swayPhase: Math.random() * Math.PI * 2, swaySpeed: 0, baseX: x, spin: 0 };

    if (kind === 'rain') {
      // 細長雨絲，稍微往左斜
      const near = Math.random() < 0.4;
      const w = Math.max(1, Math.round(s));
      const h = Math.max(4, Math.round((near ? 9 : 6) * s));
      obj = this.scene.add.rectangle(x, y, w, h, 0xdfeaff, near ? 0.75 : 0.5).setAngle(12);
      p.vy = near ? Phaser.Math.FloatBetween(210, 250) : Phaser.Math.FloatBetween(160, 190);
      p.vx = -p.vy * 0.2;
    } else if (kind === 'sakura') {
      // 粉紅花瓣：小橢圓感的長方形，慢慢飄落、左右搖、翻轉
      const w = Math.max(3, Math.round(Phaser.Math.Between(4, 5) * s));
      const h = Math.max(2, Math.round(3 * s));
      obj = this.scene.add
        .rectangle(x, y, w, h, Phaser.Utils.Array.GetRandom(SAKURA_COLORS), 0.95)
        .setAngle(Math.random() * 360);
      p.vy = Phaser.Math.FloatBetween(14, 24);
      p.vx = Phaser.Math.FloatBetween(4, 10);
      p.swayAmp = Phaser.Math.FloatBetween(5, 10);
      p.swaySpeed = Phaser.Math.FloatBetween(1, 1.8);
      p.spin = Phaser.Math.FloatBetween(-140, 140);
    } else {
      // 像素風雪片：近處 3px、遠處 2px（依背景縮放）
      const near = Math.random() < 0.35;
      const size = Math.max(2, Math.round((near ? 3 : 2) * s));
      obj = this.scene.add.rectangle(x, y, size, size, 0xffffff, near ? 0.95 : 0.75);
      p.vy = near ? Phaser.Math.FloatBetween(22, 32) : Phaser.Math.FloatBetween(11, 18);
      p.swayAmp = Phaser.Math.FloatBetween(2, near ? 6 : 3.5);
      p.swaySpeed = Phaser.Math.FloatBetween(1.2, 2.2);
    }
    obj.setOrigin(0.5);
    this.container!.add(obj);
    return { obj, ...p };
  }

  private step(delta: number): void {
    if (!this.particles.length) return;
    const dt = Math.min(delta, 100) / 1000;
    const t = this.scene.time.now / 1000;
    const b = this.bounds;
    for (const p of this.particles) {
      p.obj.y += p.vy * this.scale * dt;
      p.baseX += p.vx * this.scale * dt;
      p.obj.x = p.baseX + (p.swayAmp ? Math.sin(t * p.swaySpeed + p.swayPhase) * p.swayAmp * this.scale : 0);
      if (p.spin) {
        p.obj.angle += p.spin * dt;
        // 翻轉時寬度變窄，看起來像花瓣在空中翻面
        p.obj.scaleY = 0.45 + 0.55 * Math.abs(Math.sin(t * p.swaySpeed * 1.7 + p.swayPhase));
      }
      if (p.obj.y > b.bottom + 6 || p.baseX < b.left - 20 || p.baseX > b.right + 20) {
        // 斜飄的雨絲與花瓣從上緣重新出現時，起點往逆風側多放一點，整個窗戶才會均勻
        const drift = (p.vx / Math.max(1, p.vy)) * b.height;
        p.baseX = Phaser.Math.FloatBetween(b.left - Math.max(0, drift), b.right - Math.min(0, drift));
        p.obj.y = b.top - Math.random() * 12 * this.scale;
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
