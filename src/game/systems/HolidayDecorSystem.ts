import Phaser from 'phaser';
import { getActiveHoliday, type HolidayId } from '../../data/holidays';
import { XMAS_TREE_SIZE } from '../../data/roomHotspots';
import { getRoomThemeConfig } from '../../data/rooms';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import type { DayNightSystem } from './DayNightSystem';

const TREE_DEPTH = 7;
const LIGHTS_DEPTH = 7;
const BULB_COLORS = [0xff4d4d, 0x4ddc6a, 0xffd84d, 0x4db8ff, 0xff8de1];
const BULB_SPACING = 20;
const LIGHTS_SAG = 16;

/**
 * 節日房間裝飾（目前只有聖誕節）：
 * - 每間房間依設定位置擺一棵聖誕樹（隨背景縮放貼齊地板，點擊交給 RoomHotspotSystem 的聖誕樹熱點）
 * - 天花板掛兩段會交錯閃爍的彩色燈串
 * 房間切換、背景縮放或螢幕尺寸改變時自動重新擺放
 */
export class HolidayDecorSystem {
  private scene: Phaser.Scene;
  private dayNight: DayNightSystem;

  private mountedKey = '';
  private objects: Phaser.GameObjects.GameObject[] = [];
  private bulbGroups: Phaser.GameObjects.Rectangle[][] = [[], []];
  private blinkTimer?: Phaser.Time.TimerEvent;
  private treeSparkleTimer?: Phaser.Time.TimerEvent;
  private tree?: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, dayNight: DayNightSystem) {
    this.scene = scene;
    this.dayNight = dayNight;
  }

  /** 每幀呼叫：節日開始／結束、換房間或畫面尺寸改變時重新佈置 */
  update(): void {
    const holiday = getActiveHoliday();
    const theme = this.dayNight.getCurrentTheme();
    const scale = this.dayNight.getRoomScale();
    const cam = this.scene.cameras.main;
    const key = `${holiday}|${theme}|${scale.toFixed(4)}|${this.scene.scale.width}x${this.scene.scale.height}|${cam.zoom.toFixed(4)}`;
    if (key === this.mountedKey) return;
    this.mountedKey = key;
    this.clear();
    if (holiday) this.mount(holiday);
  }

  /** 聖誕樹在畫面上的位置（給聖誕禮物擺放使用），沒有樹時回傳 null */
  getTreeBase(): { x: number; y: number } | null {
    if (!this.tree?.active) return null;
    return { x: this.tree.x, y: this.tree.y };
  }

  destroy(): void {
    this.clear();
    this.mountedKey = '';
  }

  private clear(): void {
    this.blinkTimer?.remove();
    this.blinkTimer = undefined;
    this.treeSparkleTimer?.remove();
    this.treeSparkleTimer = undefined;
    this.objects.forEach((o) => o.destroy());
    this.objects = [];
    this.bulbGroups = [[], []];
    this.tree = undefined;
  }

  private mount(holiday: HolidayId): void {
    if (holiday === 'christmas') {
      this.mountChristmasTree();
      this.mountStringLights();
    }
  }

  private mountChristmasTree(): void {
    if (!this.scene.textures.exists('xmas_tree')) return;
    const cfg = getRoomThemeConfig(this.dayNight.getCurrentTheme());
    const base = this.dayNight.roomToWorld(cfg.xmasTreeX, cfg.floorLineY);
    const height = XMAS_TREE_SIZE.h * this.dayNight.getRoomScale();

    const shadow = this.scene.add
      .ellipse(base.x, base.y - 2, height * 0.5, height * 0.09, 0x000000, 0.2)
      .setDepth(TREE_DEPTH);
    const tree = this.scene.add.image(base.x, base.y, 'xmas_tree').setOrigin(0.5, 1).setDepth(TREE_DEPTH);
    tree.setScale(height / tree.height);
    this.tree = tree;
    this.objects.push(shadow, tree);

    // 樹上偶爾閃出小星光
    this.treeSparkleTimer = this.scene.time.addEvent({
      delay: 900,
      loop: true,
      callback: () => {
        if (!tree.active) return;
        const sx = tree.x + (Math.random() - 0.5) * tree.displayWidth * 0.55;
        const sy = tree.y - tree.displayHeight * (0.2 + Math.random() * 0.65);
        const spark = this.scene.add.rectangle(sx, sy, 3, 3, 0xfff6c0, 1).setDepth(TREE_DEPTH + 0.5);
        this.scene.tweens.add({
          targets: spark,
          alpha: 0,
          scale: 2,
          duration: 700,
          ease: 'Quad.easeOut',
          onComplete: () => spark.destroy()
        });
      }
    });
  }

  /** 沿著畫面頂端掛兩段下垂的彩色燈串，兩組燈泡交錯閃爍 */
  private mountStringLights(): void {
    const cam = this.scene.cameras.main;
    const zoom = cam.zoom > 0 ? cam.zoom : 1;
    const viewW = this.scene.scale.width / zoom;
    const viewH = this.scene.scale.height / zoom;
    const left = GAME_WIDTH / 2 - viewW / 2;
    const top = GAME_HEIGHT / 2 - viewH / 2 + 6;

    const wire = this.scene.add.graphics().setDepth(LIGHTS_DEPTH);
    wire.lineStyle(2, 0x2f3a2c, 1);
    this.objects.push(wire);

    const swags = 2;
    const swagW = viewW / swags;
    let bulbIndex = 0;
    for (let i = 0; i < swags; i++) {
      const x0 = left + swagW * i;
      const x1 = x0 + swagW;
      const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(x0, top),
        new Phaser.Math.Vector2((x0 + x1) / 2, top + LIGHTS_SAG * 2),
        new Phaser.Math.Vector2(x1, top)
      );
      curve.draw(wire, 24);

      const count = Math.max(3, Math.floor(swagW / BULB_SPACING));
      for (let b = 1; b < count; b++) {
        const p = curve.getPoint(b / count);
        const color = BULB_COLORS[bulbIndex % BULB_COLORS.length];
        const cap = this.scene.add.rectangle(p.x, p.y + 1, 3, 2, 0x2f3a2c, 1).setDepth(LIGHTS_DEPTH);
        const bulb = this.scene.add
          .rectangle(p.x, p.y + 4, 4, 5, color, 1)
          .setStrokeStyle(1, 0x1e1a18, 0.8)
          .setDepth(LIGHTS_DEPTH);
        this.objects.push(cap, bulb);
        this.bulbGroups[bulbIndex % 2].push(bulb);
        bulbIndex++;
      }
    }

    let phase = 0;
    this.blinkTimer = this.scene.time.addEvent({
      delay: 650,
      loop: true,
      callback: () => {
        phase = 1 - phase;
        this.bulbGroups[phase].forEach((b) => b.setAlpha(1));
        this.bulbGroups[1 - phase].forEach((b) => b.setAlpha(0.35));
      }
    });
  }
}
