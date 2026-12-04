import Phaser from 'phaser';
import type { FetchToyId } from '../../types/pet';
import { isPointerOnCanvas } from '../config';

/** 玩具在畫面上的寬度（世界座標） */
const TOY_DISPLAY_WIDTH: Record<FetchToyId, number> = {
  tennis: 22,
  golden: 24,
  squeaky: 36
};

/** 落地後的彈跳：高度與沿拋出方向多滾的距離 */
const BOUNCES = [
  { height: 20, roll: 22, duration: 260 },
  { height: 8, roll: 9, duration: 170 }
];

export interface Point {
  x: number;
  y: number;
}

/** 與狗狗相同的地板深度換算（狗狗 20～29），玩具略在同排狗狗前面 */
export function floorDepth(groundY: number): number {
  return 20 + Phaser.Math.Clamp(Math.round((groundY - 320) / 10), 0, 9) + 0.4;
}

/**
 * 房間丟玩具追逐的玩具本體：拋物線飛行、落地彈跳、被狗狗叼著跟著移動、放下。
 * 狗狗的走位與獎勵由 RoomScene 控制。
 */
export class FetchToy {
  readonly toyId: FetchToyId;
  private readonly scene: Phaser.Scene;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly baseScale: number;
  private trailTimer?: Phaser.Time.TimerEvent;
  private motion?: Phaser.Tweens.Tween;
  private carriedBy?: () => Point & { depth: number };
  /** 玩具目前所在的地面點（影子位置） */
  private ground: Point;

  /**
   * @param visual 改用其他貼圖（例如狗狗叼來的小禮物）；給了就不套用玩具的特殊效果
   */
  constructor(
    scene: Phaser.Scene,
    toyId: FetchToyId,
    start: Point,
    visual?: { texture: string; width: number }
  ) {
    this.scene = scene;
    this.toyId = toyId;
    this.ground = { ...start };
    if (visual) {
      this.sprite = scene.add.image(start.x, start.y, visual.texture);
    } else {
      this.sprite =
        toyId === 'squeaky'
          ? scene.add.image(start.x, start.y, 'toy_squeaky_bone')
          : scene.add.image(start.x, start.y, 'items', 2);
    }
    const width = visual?.width ?? TOY_DISPLAY_WIDTH[toyId];
    this.baseScale = width / this.sprite.width;
    this.sprite.setScale(this.baseScale).setDepth(31);
    if (!visual && toyId === 'golden') {
      this.sprite.setTint(0xffd700);
      this.trailTimer = scene.time.addEvent({ delay: 80, loop: true, callback: () => this.spawnStar() });
    }
    this.shadow = scene.add
      .ellipse(start.x, start.y, width * 0.9, 6, 0x000000, 0.22)
      .setDepth(10)
      .setVisible(false);
  }

  get position(): Point {
    return { ...this.ground };
  }

  get active(): boolean {
    return this.sprite.active;
  }

  /**
   * 從手指放開處拋向落點：start 為放開時的畫面位置，startGroundY 為其對應地面高度
   * （高出地面的部分會在飛行中慢慢降下），落地後沿方向彈跳兩下停住。
   */
  throwTo(startGroundY: number, landing: Point, bounds: { minX: number; maxX: number; minY: number; maxY: number }, onRest: () => void): void {
    const sx = this.sprite.x;
    const sy = this.sprite.y;
    const startHeight = Math.max(0, startGroundY - sy);
    const dist = Math.hypot(landing.x - sx, landing.y - startGroundY);
    const arc = Phaser.Math.Clamp(dist * 0.45, 40, 110);
    const duration = Phaser.Math.Clamp(Math.round(dist * 2.6), 420, 820);
    const dirLen = Math.max(1, dist);
    const dir = { x: (landing.x - sx) / dirLen, y: (landing.y - startGroundY) / dirLen };
    this.shadow.setVisible(true);

    const flySegment = (
      from: Point,
      to: Point,
      fromHeight: number,
      height: number,
      ms: number,
      spin: number,
      done: () => void
    ) => {
      const startAngle = this.sprite.angle;
      this.motion = this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: ms,
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          const gx = Phaser.Math.Linear(from.x, to.x, t);
          const gy = Phaser.Math.Linear(from.y, to.y, t);
          const h = fromHeight * (1 - t) + height * 4 * t * (1 - t);
          this.setGround(gx, gy, h);
          if (this.toyId !== 'squeaky' || spin !== 0) {
            this.sprite.setAngle(startAngle + spin * t);
          }
        },
        onComplete: () => {
          this.motion = undefined;
          done();
        }
      });
    };

    const clampPoint = (p: Point): Point => ({
      x: Phaser.Math.Clamp(p.x, bounds.minX, bounds.maxX),
      y: Phaser.Math.Clamp(p.y, bounds.minY, bounds.maxY)
    });

    const spinDir = dir.x >= 0 ? 1 : -1;
    flySegment({ x: sx, y: startGroundY }, landing, startHeight, arc, duration, spinDir * 540, () => {
      this.onLand();
      let from = landing;
      const bounce = (i: number) => {
        if (i >= BOUNCES.length) {
          this.sprite.setAngle(this.toyId === 'squeaky' ? spinDir * 8 : this.sprite.angle);
          onRest();
          return;
        }
        const b = BOUNCES[i];
        const to = clampPoint({ x: from.x + dir.x * b.roll, y: from.y + dir.y * b.roll * 0.5 });
        flySegment(from, to, 0, b.height, b.duration, spinDir * 160, () => {
          from = to;
          if (i === 0) this.onLand();
          bounce(i + 1);
        });
      };
      bounce(0);
    });
  }

  /** 讓玩具跳到狗狗嘴邊，之後每幀跟著 mouth() 移動 */
  pickUp(mouth: () => Point & { depth: number }, onDone: () => void): void {
    this.motion?.stop();
    const m = mouth();
    this.shadow.setVisible(false);
    this.sprite.setDepth(m.depth);
    this.motion = this.scene.tweens.add({
      targets: this.sprite,
      x: m.x,
      y: m.y,
      angle: this.toyId === 'squeaky' ? 0 : this.sprite.angle,
      duration: 180,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.motion = undefined;
        this.carriedBy = mouth;
        onDone();
      }
    });
  }

  /** 從嘴邊放到地上（彈一下） */
  drop(at: Point, onDone: () => void): void {
    this.carriedBy = undefined;
    this.motion?.stop();
    const from = { x: this.sprite.x, y: at.y };
    const height = Math.max(0, at.y - this.sprite.y);
    this.shadow.setVisible(true);
    this.motion = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 320,
      ease: 'Quad.easeIn',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        this.setGround(Phaser.Math.Linear(from.x, at.x, t), at.y, height * (1 - t) + 10 * Math.sin(Math.PI * t));
      },
      onComplete: () => {
        this.motion = undefined;
        this.onLand();
        onDone();
      }
    });
  }

  /** 放在地上等主人點：輕輕上下彈跳提示，點到時呼叫 onTap（只接受直接點在畫布上） */
  makeTappable(onTap: () => void): void {
    this.sprite.setInteractive({ useHandCursor: true }).setDepth(30);
    const baseY = this.sprite.y;
    this.motion = this.scene.tweens.add({
      targets: this.sprite,
      y: baseY - 5,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    this.sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!isPointerOnCanvas(this.scene, pointer)) return;
      this.sprite.removeAllListeners('pointerdown');
      this.sprite.disableInteractive();
      onTap();
    });
  }

  /** 收下：往上飄並淡出 */
  collect(): void {
    this.motion?.stop();
    this.shadow.setVisible(false);
    this.scene.tweens.add({
      targets: this.sprite,
      y: this.sprite.y - 36,
      alpha: 0,
      scale: this.baseScale * 1.4,
      duration: 480,
      ease: 'Quad.easeOut',
      onComplete: () => this.destroy()
    });
  }

  /** 世界座標（飄字用） */
  get spritePosition(): Point {
    return { x: this.sprite.x, y: this.sprite.y };
  }

  /** 每幀呼叫：被叼著時跟著狗狗嘴巴移動 */
  update(): void {
    if (!this.carriedBy || !this.sprite.active) return;
    const m = this.carriedBy();
    this.sprite.setPosition(m.x, m.y).setDepth(m.depth);
    this.ground = { x: m.x, y: m.y };
  }

  /** 淡出後銷毀 */
  fadeOut(delay = 0): void {
    if (!this.sprite.active) return;
    this.scene.tweens.add({
      targets: [this.sprite, this.shadow],
      alpha: 0,
      delay,
      duration: 380,
      onComplete: () => this.destroy()
    });
  }

  destroy(): void {
    this.motion?.stop();
    this.trailTimer?.remove();
    this.carriedBy = undefined;
    this.sprite.destroy();
    this.shadow.destroy();
  }

  private setGround(gx: number, gy: number, height: number): void {
    this.ground = { x: gx, y: gy };
    const half = this.sprite.displayHeight / 2;
    this.sprite.setPosition(gx, gy - half - height);
    this.sprite.setDepth(height > 6 ? 31 : floorDepth(gy));
    this.shadow.setPosition(gx, gy - 1);
    const shrink = Phaser.Math.Clamp(1 - height / 160, 0.45, 1);
    this.shadow.setScale(shrink, shrink).setAlpha(0.22 * shrink);
  }

  /** 落地壓扁一下 */
  private onLand(): void {
    this.scene.tweens.add({
      targets: this.sprite,
      scaleY: this.baseScale * 0.78,
      scaleX: this.baseScale * 1.15,
      duration: 70,
      yoyo: true,
      onComplete: () => this.sprite.setScale(this.baseScale)
    });
  }

  private spawnStar(): void {
    if (!this.sprite.active || this.carriedBy) return;
    const star = this.scene.add
      .sprite(this.sprite.x + (Math.random() - 0.5) * 12, this.sprite.y + (Math.random() - 0.5) * 12, 'items', 5)
      .setScale(0.06)
      .setTint(0xffdf4d)
      .setDepth(this.sprite.depth - 0.01);
    this.scene.tweens.add({
      targets: star,
      alpha: 0,
      scale: 0.02,
      y: star.y - 14,
      duration: 360,
      onComplete: () => star.destroy()
    });
  }
}
