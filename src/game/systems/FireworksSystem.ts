import Phaser from 'phaser';
import { isFireworksTime } from '../../data/newYear';
import { ROOM_WINDOWS } from '../../data/roomWindows';
import type { DayNightSystem } from './DayNightSystem';

/** 和下雪同一層：房間背景之上、聖誕樹與家具之下 */
const FIREWORKS_DEPTH = 1.6;
const COLORS = [0xff5a5a, 0xffd84d, 0x5ad1ff, 0x8dff7a, 0xff8de1, 0xffffff, 0xffa64d];

interface Spark {
  obj: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface Rocket {
  obj: Phaser.GameObjects.Rectangle;
  vy: number;
  burstY: number;
  color: number;
  trailTimer: number;
}

/**
 * 跨年煙火：12/31 晚上在房間窗戶範圍內放煙火（只畫在窗戶玻璃裡）。
 * 煙火火箭從窗戶下方升起，到窗戶上半部的天空炸開成彩色火花。
 */
export class FireworksSystem {
  private scene: Phaser.Scene;
  private dayNight: DayNightSystem;
  private mountedKey = '';
  private container?: Phaser.GameObjects.Container;
  private maskGraphics?: Phaser.GameObjects.Graphics;
  private bounds = new Phaser.Geom.Rectangle();
  private scale = 1;
  private active = false;
  private lastCheckAt = 0;
  private nextLaunchIn = 0;
  private rockets: Rocket[] = [];
  private sparks: Spark[] = [];
  /** 跨年那一刻的連發：剩幾發、下一發倒數 */
  private finaleLeft = 0;
  private finaleTimer = 0;

  constructor(scene: Phaser.Scene, dayNight: DayNightSystem) {
    this.scene = scene;
    this.dayNight = dayNight;
  }

  /** 現在這間房間的窗外是否正在放煙火 */
  isShowingHere(): boolean {
    return !!this.container;
  }

  /** 跨年倒數歸零：一口氣連放一大串 */
  celebrate(): void {
    this.finaleLeft = 14;
    this.finaleTimer = 0;
  }

  update(delta: number): void {
    const now = this.scene.time.now;
    if (now - this.lastCheckAt > 1000 || this.lastCheckAt === 0) {
      this.lastCheckAt = now;
      this.active = isFireworksTime() || this.finaleLeft > 0;
    }
    const theme = this.dayNight.getCurrentTheme();
    const scale = this.dayNight.getRoomScale();
    const cam = this.scene.cameras.main;
    const key = `${this.active}|${theme}|${scale.toFixed(4)}|${this.scene.scale.width}x${this.scene.scale.height}|${cam.zoom.toFixed(4)}`;
    if (key !== this.mountedKey) {
      this.mountedKey = key;
      this.clear();
      if (this.active) this.mount();
    }
    if (!this.container) return;

    const dt = Math.min(delta, 100) / 1000;
    if (this.finaleLeft > 0) {
      this.finaleTimer -= delta;
      if (this.finaleTimer <= 0) {
        this.launch();
        this.finaleLeft -= 1;
        this.finaleTimer = Phaser.Math.Between(140, 320);
      }
    } else {
      this.nextLaunchIn -= delta;
      if (this.nextLaunchIn <= 0) {
        this.launch();
        // 偶爾連發兩顆
        if (Math.random() < 0.25) this.scene.time.delayedCall(220, () => this.launch());
        this.nextLaunchIn = Phaser.Math.Between(900, 2000);
      }
    }
    this.stepRockets(dt);
    this.stepSparks(dt);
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
    this.rockets = [];
    this.sparks = [];
  }

  private mount(): void {
    const polys = ROOM_WINDOWS[this.dayNight.getCurrentTheme()];
    if (!polys?.length) return;
    this.scale = this.dayNight.getRoomScale();
    const worldPolys = polys.map((poly) => poly.map(([x, y]) => this.dayNight.roomToWorld(x, y)));
    const all = worldPolys.flat();
    const minX = Math.min(...all.map((p) => p.x));
    const maxX = Math.max(...all.map((p) => p.x));
    const minY = Math.min(...all.map((p) => p.y));
    const maxY = Math.max(...all.map((p) => p.y));
    this.bounds.setTo(minX, minY, maxX - minX, maxY - minY);

    const mask = this.scene.make.graphics({}, false);
    mask.fillStyle(0xffffff, 1);
    worldPolys.forEach((poly) => mask.fillPoints(poly, true));
    this.maskGraphics = mask;

    // 夜空稍微壓暗，讓煙火更亮眼
    const container = this.scene.add.container(0, 0).setDepth(FIREWORKS_DEPTH);
    container.setMask(mask.createGeometryMask());
    const dusk = this.scene.add.graphics();
    dusk.fillStyle(0x0b1030, 0.4);
    worldPolys.forEach((poly) => dusk.fillPoints(poly, true));
    container.add(dusk);
    this.container = container;
    this.nextLaunchIn = 300;
  }

  private launch(): void {
    if (!this.container) return;
    const b = this.bounds;
    const x = Phaser.Math.FloatBetween(b.left + b.width * 0.12, b.right - b.width * 0.12);
    // 在窗戶上半部的天空炸開（海景房下半部是海）
    const burstY = Phaser.Math.FloatBetween(b.top + b.height * 0.15, b.top + b.height * 0.45);
    const size = Math.max(2, Math.round(2 * this.scale));
    const color = Phaser.Utils.Array.GetRandom(COLORS);
    const obj = this.scene.add.rectangle(x, b.bottom + 4, size, size * 2, 0xfff3c4, 1);
    this.container.add(obj);
    this.rockets.push({ obj, vy: -Phaser.Math.FloatBetween(150, 190), burstY, color, trailTimer: 0 });
  }

  private stepRockets(dt: number): void {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.obj.y += r.vy * this.scale * dt;
      r.trailTimer -= dt;
      if (r.trailTimer <= 0) {
        r.trailTimer = 0.03;
        this.addSpark(r.obj.x, r.obj.y + 3, 0, 8, 0xffd9a0, 0.3, 1);
      }
      if (r.obj.y <= r.burstY) {
        this.burst(r.obj.x, r.obj.y, r.color);
        r.obj.destroy();
        this.rockets.splice(i, 1);
      }
    }
  }

  private burst(x: number, y: number, color: number): void {
    const count = Phaser.Math.Between(30, 38);
    const speed = Phaser.Math.FloatBetween(78, 100);
    // 有時候是雙色煙火
    const second = Math.random() < 0.35 ? Phaser.Utils.Array.GetRandom(COLORS) : color;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.15;
      const v = speed * Phaser.Math.FloatBetween(0.75, 1.05);
      this.addSpark(x, y, Math.cos(angle) * v, Math.sin(angle) * v, i % 2 ? color : second, 1.5, 3);
    }
    // 中心閃一下
    if (!this.container) return;
    const flash = this.scene.add.circle(x, y, 12 * this.scale, 0xffffff, 0.6);
    this.container.add(flash);
    this.scene.tweens.add({
      targets: flash,
      scale: 2.2,
      alpha: 0,
      duration: 260,
      onComplete: () => flash.destroy()
    });
  }

  private addSpark(x: number, y: number, vx: number, vy: number, color: number, life: number, px: number): void {
    if (!this.container) return;
    const size = Math.max(1, Math.round(px * this.scale));
    const obj = this.scene.add.rectangle(x, y, size, size, color, 1);
    this.container.add(obj);
    this.sparks.push({ obj, vx, vy, life, maxLife: life });
  }

  private stepSparks(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        s.obj.destroy();
        this.sparks.splice(i, 1);
        continue;
      }
      // 空氣阻力 + 重力，火花慢慢垂落
      s.vx *= 1 - 1.6 * dt;
      s.vy = s.vy * (1 - 1.6 * dt) + 34 * dt;
      s.obj.x += s.vx * this.scale * dt;
      s.obj.y += s.vy * this.scale * dt;
      const t = s.life / s.maxLife;
      s.obj.setAlpha(t < 0.5 ? t * 2 : 1);
    }
  }
}
