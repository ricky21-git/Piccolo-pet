import Phaser from 'phaser';
import {
  getRoomHotspots,
  XMAS_TREE_HOTSPOT_ID,
  type HotspotEffect,
  type HotspotPeriod,
  type HotspotPixelId,
  type RoomHotspotConfig
} from '../../data/roomHotspots';
import type { RoomThemeId } from '../../data/rooms';
import type { DayNightSystem } from './DayNightSystem';
import { isPointerOnCanvas } from '../config';

/** 熱點在目前螢幕上的世界座標範圍 */
export interface HotspotBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 一次熱點點擊播放特效後的結果 */
export interface HotspotEffectResult {
  /** drop 特效掉落物落地的位置（狗狗會走過去聞） */
  landing?: { x: number; y: number };
  /** glow 特效切換後是否亮著 */
  glowOn?: boolean;
}

interface HotspotSystemOptions {
  /** 目前存檔所在房間（預覽其他房間時不開放互動） */
  getCurrentRoom: () => RoomThemeId;
  /** 該熱點今天是否還有獎勵可領（決定閃爍提示） */
  isRewardAvailable: (hotspotId: string) => boolean;
  /** 狗狗可走的地板高度範圍（掉落物會落在這個範圍內） */
  getFloorRange: () => { minY: number; maxY: number };
  onTap: (hotspot: RoomHotspotConfig, bounds: HotspotBounds) => void;
}

interface MountedHotspot {
  config: RoomHotspotConfig;
  bounds: HotspotBounds;
  zone: Phaser.GameObjects.Zone;
  hint: Phaser.GameObjects.Image;
  hintTween: Phaser.Tweens.Tween;
}

const ZONE_DEPTH = 5;
const HINT_DEPTH = 8;
const GLOW_DEPTH = 6;
const FX_DEPTH = 34;
const TAP_COOLDOWN_MS = 1400;
/** 左側地板放著小窩，掉落物落在小窩右邊 */
const DROP_MIN_X = 196;
const DROP_MAX_X = 294;

const PIXEL_PALETTE: Record<string, string> = {
  g: '#6cbf45',
  G: '#3f8a2c',
  p: '#ffc4d4',
  P: '#f27a9e',
  b: '#9fdcff',
  B: '#3c9ee8',
  w: '#ffffff',
  y: '#ffe57a',
  Y: '#ffb52e',
  k: '#3b302b',
  s: '#e9eef4',
  S: '#9aa8b8',
  r: '#e25450',
  R: '#a8302f',
  o: '#f59a3a',
  O: '#c8691f',
  n: '#9a6a3e',
  N: '#5e3b22',
  t: '#ff9ec0',
  v: '#a77bff'
};

/** 16-bit 小像素圖示（每格 2×2 世界單位） */
const PIXEL_ART: Record<HotspotPixelId, string[]> = {
  leaf: ['..gG.', '.gggG', 'gggG.', 'gGG..', 'G....'],
  petal: ['.pp.', 'pPPp', '.pp.'],
  drop: ['.b.', 'bbb', 'bBb', '.B.'],
  star: ['..y..', '.yYy.', 'yYYYy', '.yYy.', '..y..'],
  sparkle: ['..w..', '..y..', 'wyYyw', '..y..', '..w..'],
  bird: ['kk...kk', '..kkk..', '...k...'],
  seagull: ['ss...ss', 'S.sss.S', '...S...'],
  butterfly: ['t.k.t', 'ttktt', '.tkt.', 't.k.t'],
  shootingStar: ['......wy.', 'ssssswyYy', '......wy.'],
  book: ['rrrrrN', 'rwwwrN', 'rrrrrN', 'RRRRRN', 'NNNNNN'],
  coconut: ['.nNn.', 'nNnNn', 'NnNnN', 'nNnNn', '.nNn.'],
  fish: ['.ooo..O', 'okoooOO', 'oooooO.', '.OOO..O'],
  confetti: ['ww', 'ww'],
  steam: ['.w..', 'w...', '.w..', '..w.', '.w..', 'w...'],
  gift: ['.g..g.', '..gg..', 'rrgGrr', 'rrgGrr', 'RRgGRR', 'RRgGRR']
};

const CONFETTI_TINTS = [0xe25450, 0x3c9ee8, 0xffb52e, 0x6cbf45, 0xff9ec0];

const textureKey = (id: HotspotPixelId): string => `hotspot_px_${id}`;

/**
 * 房間互動熱點系統：
 * - 依房間背景的 Cover 縮放把熱點貼齊家具（螢幕尺寸改變時自動重新定位）
 * - 今天還沒領獎的熱點會閃爍小星星提示
 * - 播放落葉、蝴蝶、流星、掉書、開關燈等 16-bit 像素小特效
 */
export class RoomHotspotSystem {
  private scene: Phaser.Scene;
  private dayNight: DayNightSystem;
  private opts: HotspotSystemOptions;

  private mounted: MountedHotspot[] = [];
  private mountedTheme: RoomThemeId | null = null;
  private mountedScale = 0;
  private interactive = true;
  private lastTapAt = new Map<string, number>();
  private glows = new Map<string, { circle: Phaser.GameObjects.Arc; tween: Phaser.Tweens.Tween }>();

  constructor(scene: Phaser.Scene, dayNight: DayNightSystem, opts: HotspotSystemOptions) {
    this.scene = scene;
    this.dayNight = dayNight;
    this.opts = opts;
    this.ensureTextures();
  }

  /**
   * 每幀呼叫：房間切換或背景縮放改變時重新掛載熱點
   * @param enabled 是否開放互動（睡覺、洗澡時關閉並隱藏提示）
   */
  update(enabled: boolean): void {
    const theme = this.dayNight.getCurrentTheme();
    const scale = this.dayNight.getRoomScale();
    if (theme !== this.mountedTheme || Math.abs(scale - this.mountedScale) > 0.001) {
      this.mount(theme, scale);
    }
    const nextInteractive = enabled && theme === this.opts.getCurrentRoom();
    if (nextInteractive !== this.interactive) {
      this.interactive = nextInteractive;
      this.refreshHints();
    }
  }

  /** 依今日領獎狀態更新閃爍提示 */
  refreshHints(): void {
    for (const m of this.mounted) {
      const show = this.interactive && this.opts.isRewardAvailable(m.config.id);
      m.hint.setVisible(show);
      if (show) m.hintTween.resume();
      else m.hintTween.pause();
    }
  }

  /** 播放熱點特效（依現實時段挑選），回傳掉落位置等資訊 */
  playEffects(hotspot: RoomHotspotConfig, bounds: HotspotBounds, period: HotspotPeriod): HotspotEffectResult {
    const effects: HotspotEffect[] = hotspot.periodEffects?.[period] ?? hotspot.effects;
    const result: HotspotEffectResult = {};
    this.flashBounds(bounds);
    for (const fx of effects) {
      switch (fx.type) {
        case 'particles':
          this.spawnParticles(bounds, fx.pixel, fx.count, fx.motion);
          break;
        case 'flyby':
          this.spawnFlyby(bounds, fx.pixel);
          break;
        case 'drop':
          result.landing = this.spawnDrop(bounds, fx.pixel);
          break;
        case 'jump':
          this.spawnJump(bounds, fx.pixel);
          break;
        case 'glow':
          result.glowOn = this.toggleGlow(hotspot.id, bounds, fx.color, fx.radius);
          break;
      }
    }
    return result;
  }

  destroy(): void {
    this.unmount();
    this.lastTapAt.clear();
  }

  // ==================== 熱點掛載 ====================

  private mount(theme: RoomThemeId, scale: number): void {
    const themeChanged = theme !== this.mountedTheme;
    this.unmount(themeChanged);
    this.mountedTheme = theme;
    this.mountedScale = scale;

    for (const config of getRoomHotspots(theme)) {
      const center = this.dayNight.roomToWorld(config.x, config.y);
      const bounds: HotspotBounds = { x: center.x, y: center.y, w: config.w * scale, h: config.h * scale };

      // 節日熱點（聖誕樹）疊在一般家具前面，重疊時優先點到
      const zone = this.scene.add
        .zone(bounds.x, bounds.y, bounds.w, bounds.h)
        .setDepth(config.id === XMAS_TREE_HOTSPOT_ID ? ZONE_DEPTH + 1 : ZONE_DEPTH)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (isPointerOnCanvas(this.scene, pointer)) this.handleZoneTap(config, bounds);
      });

      const hint = this.scene.add
        .image(
          bounds.x + Math.min(bounds.w * 0.32, 26),
          bounds.y - Math.min(bounds.h * 0.32, 26),
          textureKey('sparkle')
        )
        .setDepth(HINT_DEPTH)
        .setAlpha(0.2);
      const hintTween = this.scene.tweens.add({
        targets: hint,
        alpha: { from: 0.15, to: 0.95 },
        scale: { from: 1.1, to: 1.6 },
        duration: 900 + Math.random() * 400,
        delay: Math.random() * 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });

      this.mounted.push({ config, bounds, zone, hint, hintTween });

      // 縮放改變時把亮著的燈移到新位置
      const glow = this.glows.get(config.id);
      if (glow) glow.circle.setPosition(bounds.x, bounds.y);
    }
    this.refreshHints();
  }

  private unmount(clearGlows = true): void {
    for (const m of this.mounted) {
      m.hintTween.stop();
      m.hint.destroy();
      m.zone.destroy();
    }
    this.mounted = [];
    if (clearGlows) {
      this.glows.forEach((g) => {
        g.tween.stop();
        g.circle.destroy();
      });
      this.glows.clear();
    }
  }

  private handleZoneTap(config: RoomHotspotConfig, bounds: HotspotBounds): void {
    // 商店預覽其他房間時不開放互動（睡覺、洗澡交給場景提示）
    if (this.dayNight.getCurrentTheme() !== this.opts.getCurrentRoom()) return;
    const now = Date.now();
    if (now - (this.lastTapAt.get(config.id) ?? 0) < TAP_COOLDOWN_MS) return;
    this.lastTapAt.set(config.id, now);
    this.opts.onTap(config, bounds);
  }

  // ==================== 像素特效 ====================

  private ensureTextures(): void {
    (Object.keys(PIXEL_ART) as HotspotPixelId[]).forEach((id) => {
      const key = textureKey(id);
      if (this.scene.textures.exists(key)) return;
      this.scene.textures.generate(key, { data: PIXEL_ART[id], pixelWidth: 2, palette: PIXEL_PALETTE as unknown as Phaser.Types.Create.Palette });
    });
  }

  private addPixel(id: HotspotPixelId, x: number, y: number): Phaser.GameObjects.Image {
    const img = this.scene.add.image(x, y, textureKey(id)).setDepth(FX_DEPTH);
    if (id === 'confetti') {
      img.setTint(CONFETTI_TINTS[Math.floor(Math.random() * CONFETTI_TINTS.length)]);
    }
    if (id === 'steam') img.setAlpha(0.75);
    return img;
  }

  private flashBounds(b: HotspotBounds): void {
    const flash = this.scene.add
      .rectangle(b.x, b.y, b.w, b.h, 0xffffff, 0.22)
      .setDepth(HINT_DEPTH)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 360,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy()
    });
  }

  private spawnParticles(
    b: HotspotBounds,
    pixel: HotspotPixelId,
    count: number,
    motion: 'fall' | 'rise' | 'burst'
  ): void {
    for (let i = 0; i < count; i++) {
      const delay = i * 110;
      if (motion === 'burst') {
        const p = this.addPixel(pixel, b.x, b.y).setScale(0.6);
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.6;
        const dist = 22 + Math.random() * 26;
        this.scene.tweens.add({
          targets: p,
          x: b.x + Math.cos(angle) * dist,
          y: b.y + Math.sin(angle) * dist - 8,
          scale: 1.1,
          alpha: 0,
          angle: Phaser.Math.Between(-90, 90),
          duration: 700 + Math.random() * 300,
          delay: delay * 0.3,
          ease: 'Cubic.easeOut',
          onComplete: () => p.destroy()
        });
        continue;
      }

      const sx = b.x + (Math.random() - 0.5) * b.w * 0.8;
      if (motion === 'fall') {
        const sy = b.y - b.h * 0.25 + (Math.random() - 0.5) * b.h * 0.4;
        const p = this.addPixel(pixel, sx, sy).setAlpha(0);
        const fallDist = 60 + Math.random() * 60;
        const sway = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 16);
        this.scene.tweens.add({ targets: p, alpha: 1, duration: 160, delay });
        this.scene.tweens.add({
          targets: p,
          y: sy + fallDist,
          angle: pixel === 'drop' ? 0 : Phaser.Math.Between(-160, 160),
          duration: pixel === 'drop' ? 700 + Math.random() * 200 : 1500 + Math.random() * 700,
          delay,
          ease: pixel === 'drop' ? 'Quad.easeIn' : 'Sine.easeIn',
          onComplete: () => p.destroy()
        });
        if (pixel !== 'drop') {
          this.scene.tweens.add({
            targets: p,
            x: sx + sway,
            duration: 520,
            delay,
            yoyo: true,
            repeat: 1,
            ease: 'Sine.easeInOut'
          });
        }
        this.scene.tweens.add({
          targets: p,
          alpha: 0,
          duration: 380,
          delay: delay + (pixel === 'drop' ? 500 : 1300),
          ease: 'Linear'
        });
      } else {
        const sy = b.y + b.h * 0.15 + (Math.random() - 0.5) * b.h * 0.3;
        const p = this.addPixel(pixel, sx, sy).setAlpha(0);
        const baseAlpha = pixel === 'steam' ? 0.75 : 1;
        this.scene.tweens.add({ targets: p, alpha: baseAlpha, duration: 200, delay });
        this.scene.tweens.add({
          targets: p,
          y: sy - 40 - Math.random() * 34,
          x: sx + (Math.random() - 0.5) * 18,
          duration: 1100 + Math.random() * 400,
          delay,
          ease: 'Sine.easeOut',
          onComplete: () => p.destroy()
        });
        this.scene.tweens.add({
          targets: p,
          alpha: 0,
          duration: 420,
          delay: delay + 800,
          ease: 'Linear'
        });
      }
    }
  }

  private spawnFlyby(b: HotspotBounds, pixel: HotspotPixelId): void {
    const fromLeft = Math.random() < 0.5;
    const halfW = b.w / 2;
    const halfH = b.h / 2;

    if (pixel === 'shootingStar') {
      // 流星由上往斜下劃過，沿路留下小星點
      const sx = b.x - halfW * 0.8;
      const sy = b.y - halfH * 0.7;
      const ex = b.x + halfW * 0.8;
      const ey = b.y + halfH * 0.3;
      const star = this.addPixel('shootingStar', sx, sy).setScale(1.2);
      star.setRotation(Math.atan2(ey - sy, ex - sx));
      let trailTick = 0;
      this.scene.tweens.add({
        targets: star,
        x: ex,
        y: ey,
        duration: 650,
        ease: 'Quad.easeIn',
        onUpdate: () => {
          trailTick += 1;
          if (trailTick % 4 !== 0) return;
          const dot = this.addPixel('sparkle', star.x, star.y).setScale(0.45);
          this.scene.tweens.add({
            targets: dot,
            alpha: 0,
            scale: 0.1,
            duration: 500,
            onComplete: () => dot.destroy()
          });
        },
        onComplete: () => {
          this.scene.tweens.add({ targets: star, alpha: 0, duration: 200, onComplete: () => star.destroy() });
        }
      });
      return;
    }

    const sx = fromLeft ? b.x - halfW * 0.9 : b.x + halfW * 0.9;
    const ex = fromLeft ? b.x + halfW * 0.9 : b.x - halfW * 0.9;
    const baseY = b.y - halfH * 0.2 + (Math.random() - 0.5) * halfH * 0.5;
    const critter = this.addPixel(pixel, sx, baseY).setAlpha(0).setScale(1.1);
    // 圖示預設面朝右（蝴蝶左右對稱）
    critter.setFlipX(!fromLeft && pixel !== 'butterfly');

    const flap = this.scene.tweens.add({
      targets: critter,
      scaleY: 0.55,
      duration: pixel === 'butterfly' ? 120 : 160,
      yoyo: true,
      repeat: -1
    });
    const bob = { t: 0 };
    const duration = pixel === 'butterfly' ? 2200 : 1700;
    this.scene.tweens.add({ targets: critter, alpha: 1, duration: 200 });
    this.scene.tweens.add({
      targets: bob,
      t: 1,
      duration,
      ease: 'Linear',
      onUpdate: () => {
        critter.x = Phaser.Math.Linear(sx, ex, bob.t);
        const amp = pixel === 'butterfly' ? 12 : 6;
        critter.y = baseY + Math.sin(bob.t * Math.PI * (pixel === 'butterfly' ? 5 : 2)) * amp - bob.t * 14;
      },
      onComplete: () => {
        flap.stop();
        this.scene.tweens.add({ targets: critter, alpha: 0, duration: 200, onComplete: () => critter.destroy() });
      }
    });
  }

  private spawnDrop(b: HotspotBounds, pixel: HotspotPixelId): { x: number; y: number } {
    const startX = b.x + (Math.random() - 0.5) * b.w * 0.4;
    const startY = b.y;
    const landX = Phaser.Math.Clamp(startX + (Math.random() - 0.5) * 50, DROP_MIN_X, DROP_MAX_X);
    // 落在地板靠牆的那一段（與狗狗可走範圍一致，避免掉在牆上）
    const floor = this.opts.getFloorRange();
    const landY = Phaser.Math.Between(floor.minY + 4, Math.min(floor.maxY, floor.minY + 40));

    const item = this.addPixel(pixel, startX, startY).setScale(1.8);
    const shadow = this.scene.add.ellipse(landX, landY + 5, 20, 6, 0x000000, 0).setDepth(FX_DEPTH - 1);
    this.scene.tweens.add({ targets: shadow, fillAlpha: 0.22, duration: 500 });
    this.scene.tweens.add({ targets: item, x: landX, duration: 620, ease: 'Linear' });
    this.scene.tweens.add({
      targets: item,
      y: landY,
      angle: Phaser.Math.Between(-200, 200),
      duration: 620,
      ease: 'Bounce.easeOut'
    });
    // 落地停留一會兒後淡出（狗狗會走過去聞聞）
    this.scene.tweens.add({
      targets: [item, shadow],
      alpha: 0,
      delay: 2800,
      duration: 400,
      onComplete: () => {
        item.destroy();
        shadow.destroy();
      }
    });
    return { x: landX, y: landY };
  }

  private spawnJump(b: HotspotBounds, pixel: HotspotPixelId): void {
    const dir = Math.random() < 0.5 ? -1 : 1;
    const sx = b.x + (Math.random() - 0.5) * b.w * 0.5;
    const sy = b.y + b.h * 0.2;
    const ex = sx + dir * 34;
    const fish = this.addPixel(pixel, sx, sy).setScale(1.2).setFlipX(dir < 0);
    const arc = { t: 0 };
    this.scene.tweens.add({
      targets: arc,
      t: 1,
      duration: 820,
      ease: 'Linear',
      onUpdate: () => {
        fish.x = Phaser.Math.Linear(sx, ex, arc.t);
        fish.y = sy - Math.sin(arc.t * Math.PI) * 42;
        fish.setAngle(dir * (-50 + arc.t * 100));
      },
      onComplete: () => {
        fish.destroy();
        this.spawnSplash(ex, sy);
      }
    });
    this.spawnSplash(sx, sy);
  }

  private spawnSplash(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      const d = this.addPixel('drop', x, y).setScale(0.7);
      this.scene.tweens.add({
        targets: d,
        x: x + (i - 1.5) * 9,
        y: y - 10 - Math.random() * 8,
        alpha: 0,
        duration: 420,
        ease: 'Quad.easeOut',
        onComplete: () => d.destroy()
      });
    }
  }

  private toggleGlow(id: string, b: HotspotBounds, color: number, radius: number): boolean {
    const existing = this.glows.get(id);
    if (existing) {
      existing.tween.stop();
      this.scene.tweens.add({
        targets: existing.circle,
        alpha: 0,
        duration: 220,
        onComplete: () => existing.circle.destroy()
      });
      this.glows.delete(id);
      return false;
    }

    const circle = this.scene.add
      .circle(b.x, b.y, radius, color, 1)
      .setDepth(GLOW_DEPTH)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    const tween = this.scene.tweens.add({
      targets: circle,
      alpha: { from: 0.22, to: 0.32 },
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    this.glows.set(id, { circle, tween });
    return true;
  }
}
