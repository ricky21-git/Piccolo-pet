import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { resolveOutdoorTimePeriod, type EncounterConfig } from '../data/encounters';
import {
  getRunBuddyConfig,
  getRunBuddyTrait,
  RUN_CHEER_LINES,
  RUN_DURATION_SEC,
  type RunBuddyTrait
} from '../data/runBuddies';
import { bindResponsiveCamera, GAME_WIDTH } from '../game/config';
import type { TimePeriod } from '../game/systems/DayNightSystem';
import type { SoundManager } from '../managers/SoundManager';
import type { RunSummary } from '../types/pet';

type FloatingTextFn = (
  text: string,
  tone?: 'good' | 'coin' | 'warn',
  rx?: number,
  ry?: number
) => void;

type ObstacleKind = 'rock' | 'puddle' | 'hurdle';

interface Obstacle {
  obj: Phaser.GameObjects.Container;
  kind: ObstacleKind;
  w: number;
  h: number;
  buddyJumped: boolean;
  resolved: boolean;
}

interface BoneItem {
  obj: Phaser.GameObjects.Container;
  /** 上下漂浮動畫作用在子圖形上，container 的 y 留給磁吸位移使用 */
  art: Phaser.GameObjects.Graphics;
}

interface Runner {
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  x: number;
  /** 腳底離地高度（0 = 站在地上） */
  height: number;
  vy: number;
  baseScale: number;
  bobPhase: number;
}

export interface RunSceneData {
  buddyId: string;
}

export interface RunHudPayload {
  timeLeft: number;
  distance: number;
  hearts: number;
  bones: number;
}

const GROUND_Y = 374;
const PET_X = 136;
const BUDDY_X = 62;
const BASE_SPEED = 210;
const GRAVITY = 1500;
const JUMP_VELOCITY = 560;
/** 每 12px 捲動距離換算 1 公尺 */
const PX_PER_METER = 12;
const INVULNERABLE_MS = 1200;
const CHEER_INTERVAL_SEC = 6;
/** 生成位置（函式延後取值，避免與 config.ts 循環 import 時 GAME_WIDTH 尚未初始化） */
const spawnX = (): number => GAME_WIDTH + 60;
const PAD_X = 240;

/**
 * 和公園好朋友一起跑步（限時 25 秒的橫向跑酷）
 * - Piccolo 與圖鑑中已遇見的狗狗並肩奔跑，點擊畫面跳過石頭、水窪與跨欄
 * - 吃骨頭、跳過障礙累積金幣；撞到障礙會失去愛心，愛心歸零提早結束
 * - 每隻狗狗有不同跑速與特長（護衛、聰明、好鼻子、飛毛腿、啦啦隊、慢慢跑）
 * - HUD 與結算畫面交由原生高解析度 DOM 渲染
 */
export class RunScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;
  private onFloatingText?: FloatingTextFn;

  private buddyConfig!: EncounterConfig;
  private trait!: RunBuddyTrait;

  private pet!: Runner;
  private buddy!: Runner;
  private trackLayer!: Phaser.GameObjects.TileSprite;
  private treeLayer!: Phaser.GameObjects.TileSprite;

  private obstacles: Obstacle[] = [];
  private bones: BoneItem[] = [];

  private elapsed = 0;
  private distancePx = 0;
  private bonesCollected = 0;
  private clears = 0;
  private hearts = 3;
  private invulnerableMs = 0;
  private obstacleTimer = 0;
  private boneTimer = 0;
  private cheerTimer = 0;
  private hudTimer = 0;
  private lastHud = '';
  private isFinished = false;
  private isBackgroundPaused = false;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private spaceKey?: Phaser.Input.Keyboard.Key;

  constructor() {
    super({ key: 'RunScene' });
  }

  create(data: RunSceneData): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;
    this.onFloatingText = this.registry.get('onFloatingText') as FloatingTextFn | undefined;

    const config = getRunBuddyConfig(data?.buddyId ?? '');
    if (!config || !this.textures.exists(config.spriteKey)) {
      this.isFinished = true;
      this.game.events.emit('run-state', false);
      this.scene.start('RoomScene');
      return;
    }
    this.buddyConfig = config;
    this.trait = getRunBuddyTrait(config.id);

    this.obstacles = [];
    this.bones = [];
    this.elapsed = 0;
    this.distancePx = 0;
    this.bonesCollected = 0;
    this.clears = 0;
    this.hearts = this.trait.perk === 'heart' ? 4 : 3;
    this.invulnerableMs = 0;
    this.obstacleTimer = 1.6;
    this.boneTimer = 0.6;
    this.cheerTimer = 2.5;
    this.hudTimer = 0;
    this.lastHud = '';
    this.isFinished = false;
    this.isBackgroundPaused = false;

    this.game.events.emit('run-state', true, { buddyName: config.name, buddyId: config.id });

    this.buildScenery(resolveOutdoorTimePeriod());
    this.createRunners();
    this.setupControls();
    this.emitHud(true);

    this.soundManager?.playHappyBark();

    this.game.events.on('run-replay', this.handleReplay, this);
    this.game.events.on('run-exit', this.handleExit, this);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneCleanup, this);
  }

  update(_time: number, delta: number): void {
    if (this.isFinished || this.isBackgroundPaused) {
      this.updateIdleBob(delta);
      return;
    }

    const dt = Math.min(delta, 50) / 1000;
    this.elapsed += dt;
    const speed = this.currentSpeed();
    this.distancePx += speed * dt;

    // 背景捲動
    this.trackLayer.tilePositionX += speed * dt;
    this.treeLayer.tilePositionX += speed * 0.35 * dt;

    this.updateRunnerPhysics(this.pet, dt);
    this.updateRunnerPhysics(this.buddy, dt);

    this.updateSpawns(dt);
    this.updateObstacles(speed, dt);
    this.updateBones(speed, dt);
    this.updateCheer(dt);

    if (this.invulnerableMs > 0) {
      this.invulnerableMs = Math.max(0, this.invulnerableMs - delta);
      this.pet.sprite.setAlpha(this.invulnerableMs > 0 && Math.floor(this.invulnerableMs / 90) % 2 === 0 ? 0.35 : 1);
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.emitHud();
    }

    if (this.elapsed >= RUN_DURATION_SEC) {
      this.finishRun(true);
    }
  }

  // ==================== 場景建構 ====================

  private buildScenery(period: TimePeriod): void {
    const g = this.add.graphics().setDepth(0);
    const fullW = GAME_WIDTH + PAD_X * 2;
    const padY = 240;

    const palettes: Record<TimePeriod, { sky: number[]; hill: number; grass: number; grassEdge: number }> = {
      day: { sky: [0x5eb8ff, 0x8cd0ff, 0xc4ebff], hill: 0x63c778, grass: 0x47b362, grassEdge: 0x3a9952 },
      dusk: { sky: [0x5c427a, 0xc25468, 0xffc36b], hill: 0x526b4f, grass: 0x4a7545, grassEdge: 0x3b5e37 },
      night: { sky: [0x0f1530, 0x1b234a, 0x26305c], hill: 0x1f3834, grass: 0x214738, grassEdge: 0x173328 }
    };
    const p = palettes[period];

    g.fillStyle(p.sky[0], 1);
    g.fillRect(-PAD_X, -padY, fullW, 130 + padY);
    g.fillStyle(p.sky[1], 1);
    g.fillRect(-PAD_X, 130, fullW, 110);
    g.fillStyle(p.sky[2], 1);
    g.fillRect(-PAD_X, 240, fullW, 80);

    if (period === 'night') {
      g.fillStyle(0xffe670, 1);
      g.fillCircle(290, 80, 16);
      g.fillStyle(p.sky[0], 1);
      g.fillCircle(298, 74, 13);
      g.fillStyle(0xfff7cc, 1);
      for (const [sx, sy] of [[40, 60], [110, 96], [176, 50], [232, 112], [330, 140]]) {
        g.fillRect(sx, sy, 3, 3);
      }
    } else if (period === 'dusk') {
      g.fillStyle(0xfff1a8, 1);
      g.fillCircle(284, 220, 24);
    }

    g.fillStyle(p.hill, 1);
    g.fillRoundedRect(-200, 262, 380, 90, 40);
    g.fillRoundedRect(120, 250, 440, 100, 44);

    // 草地（跑道上下）
    g.fillStyle(p.grass, 1);
    g.fillRect(-PAD_X, 312, fullW, 400);
    g.fillStyle(p.grassEdge, 1);
    g.fillRect(-PAD_X, 312, fullW, 5);

    // 中景樹木（視差捲動）
    this.ensureTreeTexture();
    this.treeLayer = this.add
      .tileSprite(-PAD_X, 316, fullW, 110, 'run_trees')
      .setOrigin(0, 1)
      .setDepth(1);
    if (period === 'dusk') this.treeLayer.setTint(0xd9a07a);
    if (period === 'night') this.treeLayer.setTint(0x5a6f8c);

    // 紅土跑道
    this.ensureTrackTexture();
    this.trackLayer = this.add
      .tileSprite(-PAD_X, 334, fullW, 80, 'run_track')
      .setOrigin(0, 0)
      .setDepth(2);
    if (period === 'night') this.trackLayer.setTint(0x9aa3c4);
  }

  private ensureTrackTexture(): void {
    if (this.textures.exists('run_track')) return;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xc0573b, 1);
    g.fillRect(0, 0, 96, 80);
    g.fillStyle(0xd96d4c, 1);
    g.fillRect(0, 0, 96, 4);
    g.fillStyle(0x9c4430, 1);
    g.fillRect(0, 76, 96, 4);
    // 白色分道線
    g.fillStyle(0xfff6e8, 0.9);
    g.fillRect(0, 22, 96, 2);
    g.fillRect(0, 56, 96, 2);
    // 中線虛線
    g.fillRect(8, 39, 28, 2);
    g.fillRect(56, 39, 28, 2);
    // 土粒點綴
    g.fillStyle(0xa9492f, 1);
    for (const [x, y] of [[14, 10], [70, 14], [40, 30], [86, 48], [22, 64], [60, 68]]) {
      g.fillRect(x, y, 3, 2);
    }
    g.generateTexture('run_track', 96, 80);
    g.destroy();
  }

  private ensureTreeTexture(): void {
    if (this.textures.exists('run_trees')) return;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const drawTree = (x: number, w: number, h: number, color: number, shade: number) => {
      g.fillStyle(0x6b4226, 1);
      g.fillRect(x + w / 2 - 4, 110 - 26, 8, 26);
      g.fillStyle(shade, 1);
      g.fillRect(x, 110 - h, w, h - 22);
      g.fillStyle(color, 1);
      g.fillRect(x + 4, 110 - h + 4, w - 8, h - 34);
      g.fillRect(x + 8, 110 - h - 6, w - 16, 10);
    };
    drawTree(10, 46, 92, 0x3fa65a, 0x2f8a48);
    drawTree(96, 36, 70, 0x4cb868, 0x35924f);
    // 灌木
    g.fillStyle(0x2f8a48, 1);
    g.fillRect(150, 92, 40, 18);
    g.fillStyle(0x3fa65a, 1);
    g.fillRect(154, 88, 32, 10);
    drawTree(206, 50, 100, 0x379e52, 0x2a7f41);
    g.generateTexture('run_trees', 280, 110);
    g.destroy();
  }

  private createRunners(): void {
    // 夥伴狗狗（後方、朝右奔跑）
    const buddyShadow = this.add.ellipse(BUDDY_X, GROUND_Y - 3, 70, 12, 0x000000, 0.22).setDepth(8);
    const buddySprite = this.add
      .image(BUDDY_X, GROUND_Y, this.buddyConfig.spriteKey)
      .setOrigin(0.5, 1)
      .setFlipX(true)
      .setDepth(9);
    const buddyScale = (this.buddyConfig.displayHeight * 0.82) / Math.max(1, buddySprite.height);
    buddySprite.setScale(buddyScale);
    buddyShadow.width = Math.max(40, Math.min(90, buddySprite.displayWidth * 0.7));

    this.buddy = {
      sprite: buddySprite,
      shadow: buddyShadow,
      x: BUDDY_X,
      height: 0,
      vy: 0,
      baseScale: buddyScale,
      bobPhase: Math.PI / 2
    };

    // Piccolo（前方）
    const petShadow = this.add.ellipse(PET_X, GROUND_Y - 4, 88, 15, 0x000000, 0.25).setDepth(14);
    const petSprite = this.add
      .sprite(PET_X, GROUND_Y, 'pet', 3)
      .setOrigin(0.5, 1)
      .setScale(0.34)
      .setDepth(20);
    attachOutfitLayer(this, petSprite);

    this.pet = {
      sprite: petSprite,
      shadow: petShadow,
      x: PET_X,
      height: 0,
      vy: 0,
      baseScale: 0.34,
      bobPhase: 0
    };
  }

  private setupControls(): void {
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
      this.spaceKey.on('down', () => this.tryJump());
      this.cursors.up.on('down', () => this.tryJump());
    }
    this.input.on('pointerdown', () => this.tryJump());
  }

  // ==================== 跑者物理 ====================

  private tryJump(): void {
    if (this.isFinished || this.isBackgroundPaused) return;
    if (this.pet.height > 0.5) return;
    this.pet.vy = JUMP_VELOCITY;
    this.soundManager?.playClick();
  }

  private jumpRunner(runner: Runner): void {
    if (runner.height > 0.5) return;
    runner.vy = JUMP_VELOCITY;
  }

  private updateRunnerPhysics(runner: Runner, dt: number): void {
    if (runner.height > 0 || runner.vy > 0) {
      runner.vy -= GRAVITY * dt;
      runner.height = Math.max(0, runner.height + runner.vy * dt);
      if (runner.height === 0) runner.vy = 0;
    }

    const airborne = runner.height > 0;
    runner.bobPhase += dt * 16;
    const bob = airborne ? 0 : Math.abs(Math.sin(runner.bobPhase)) * 5;
    runner.sprite.y = GROUND_Y - runner.height - bob;
    runner.sprite.angle = airborne ? Phaser.Math.Clamp(-runner.vy / 60, -9, 9) : 0;
    runner.sprite.scaleY = runner.baseScale * (airborne ? 1 : 1 + Math.abs(Math.sin(runner.bobPhase)) * 0.04);

    const shrink = Phaser.Math.Clamp(1 - runner.height / 160, 0.45, 1);
    runner.shadow.setScale(shrink, 1);
    runner.shadow.setAlpha(0.25 * shrink + 0.05);
  }

  /** 結算後兩隻狗狗原地開心踏步 */
  private updateIdleBob(delta: number): void {
    if (!this.pet || !this.buddy || !this.pet.sprite.active) return;
    const dt = Math.min(delta, 50) / 1000;
    this.updateRunnerPhysics(this.pet, dt);
    this.updateRunnerPhysics(this.buddy, dt);
  }

  private currentSpeed(): number {
    const ramp = 1 + Math.min(1, this.elapsed / RUN_DURATION_SEC) * 0.45;
    return BASE_SPEED * this.trait.pace * ramp;
  }

  // ==================== 障礙與骨頭 ====================

  private updateSpawns(dt: number): void {
    this.obstacleTimer -= dt;
    if (this.obstacleTimer <= 0 && this.elapsed < RUN_DURATION_SEC - 1.2) {
      this.spawnObstacle();
      const steadyMul = this.trait.perk === 'steady' ? 1.3 : 1;
      this.obstacleTimer = Phaser.Math.FloatBetween(1.05, 1.85) * steadyMul;
    }

    this.boneTimer -= dt;
    if (this.boneTimer <= 0) {
      this.spawnBone(false);
      this.boneTimer =
        this.trait.perk === 'sniffer'
          ? Phaser.Math.FloatBetween(0.4, 0.6)
          : Phaser.Math.FloatBetween(0.65, 0.95);
    }
  }

  private spawnObstacle(): void {
    const kinds: ObstacleKind[] = ['rock', 'puddle', 'hurdle'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const container = this.add.container(spawnX(), GROUND_Y).setDepth(16);
    const g = this.add.graphics();
    let w = 30;
    let h = 20;

    if (kind === 'rock') {
      w = 30;
      h = 20;
      g.fillStyle(0x1b1d2e, 1);
      g.fillRect(-1, -17, 32, 18);
      g.fillRect(5, -21, 20, 6);
      g.fillStyle(0x8a8d9e, 1);
      g.fillRect(1, -15, 28, 14);
      g.fillRect(7, -19, 16, 6);
      g.fillStyle(0xb7bacb, 1);
      g.fillRect(8, -17, 8, 4);
      g.fillRect(4, -11, 6, 3);
    } else if (kind === 'puddle') {
      w = 44;
      h = 7;
      g.fillStyle(0x2a6fb0, 1);
      g.fillEllipse(22, -2, 48, 12);
      g.fillStyle(0x5ab0f0, 1);
      g.fillEllipse(22, -3, 40, 8);
      g.fillStyle(0xd6f0ff, 1);
      g.fillRect(12, -5, 8, 2);
      g.fillRect(28, -3, 6, 2);
    } else {
      w = 28;
      h = 34;
      g.fillStyle(0x1b1d2e, 1);
      g.fillRect(0, -34, 5, 34);
      g.fillRect(23, -34, 5, 34);
      g.fillStyle(0xeeeeee, 1);
      g.fillRect(1, -33, 3, 32);
      g.fillRect(24, -33, 3, 32);
      g.fillStyle(0x1b1d2e, 1);
      g.fillRect(-2, -34, 32, 9);
      for (let i = 0; i < 4; i++) {
        g.fillStyle(i % 2 === 0 ? 0xe63946 : 0xffffff, 1);
        g.fillRect(i * 7.5 - 1, -33, 7.5, 7);
      }
    }

    container.add(g);
    this.obstacles.push({ obj: container, kind, w, h, buddyJumped: false, resolved: false });

    // 一半機率在障礙正上方放一根骨頭，鼓勵跳躍時順便吃
    if (Math.random() < 0.5) {
      this.spawnBone(true, spawnX() + w / 2);
    }
  }

  private spawnBone(air: boolean, atX = spawnX()): void {
    // 地面骨頭避免和障礙重疊
    if (!air) {
      const blocked = this.obstacles.some((o) => Math.abs(o.obj.x + o.w / 2 - atX) < 70);
      if (blocked) return;
    }
    const y = air ? GROUND_Y - Phaser.Math.Between(90, 104) : GROUND_Y - 22;
    const container = this.add.container(atX, y).setDepth(18);
    const g = this.add.graphics();
    g.fillStyle(0x1b1d2e, 1);
    g.fillRect(-12, -7, 8, 14);
    g.fillRect(4, -7, 8, 14);
    g.fillRect(-8, -4, 16, 8);
    g.fillStyle(0xfff9ec, 1);
    g.fillRect(-11, -6, 5, 5);
    g.fillRect(-11, 1, 5, 5);
    g.fillRect(6, -6, 5, 5);
    g.fillRect(6, 1, 5, 5);
    g.fillRect(-8, -2, 16, 4);
    container.add(g);
    this.tweens.add({
      targets: g,
      y: -4,
      duration: 380,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    this.bones.push({ obj: container, art: g });
  }

  private updateObstacles(speed: number, dt: number): void {
    const petLeft = this.pet.x - 16;
    const petRight = this.pet.x + 16;
    const petFeet = this.pet.height;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.obj.x -= speed * dt;
      const left = o.obj.x;
      const right = o.obj.x + o.w;

      // 夥伴自動在適當時機起跳
      if (!o.buddyJumped && left - this.buddy.x <= speed * 0.3 && right > this.buddy.x - 12) {
        o.buddyJumped = true;
        this.jumpRunner(this.buddy);
      }

      // 碰撞判定：水平重疊且腳底低於障礙高度
      if (!o.resolved && right > petLeft && left < petRight && petFeet < o.h) {
        o.resolved = true;
        this.handleHit(o);
      } else if (!o.resolved && right < petLeft) {
        o.resolved = true;
        this.clears += 1;
        if (this.clears % 4 === 0) {
          this.onFloatingText?.(`✨ 連續跳過 ×${this.clears}`, 'good', 0.42, 0.5);
        }
      }

      if (right < -PAD_X / 2) {
        o.obj.destroy();
        this.obstacles.splice(i, 1);
      }
    }
  }

  private updateBones(speed: number, dt: number): void {
    const feetY = GROUND_Y - this.pet.height;
    const cx = this.pet.x + 6;
    const cy = feetY - 28;
    const magnet = this.trait.perk === 'magnet';
    const reachX = magnet ? 44 : 26;
    // 以 Piccolo 身體範圍（腳底往上約 56px）做收集判定
    const bodyTop = feetY - 56 - 14;
    const bodyBottom = feetY + 8;

    for (let i = this.bones.length - 1; i >= 0; i--) {
      const b = this.bones[i];
      b.obj.x -= speed * dt;

      const dx = cx - b.obj.x;
      const dy = cy - b.obj.y;
      const dist = Math.hypot(dx, dy);

      // 聰明夥伴：骨頭靠近時被「趕」向 Piccolo
      if (magnet && dist < 110 && b.obj.x > cx - 10) {
        b.obj.y += dy * Math.min(1, dt * 5);
      }

      if (Math.abs(dx) < reachX && b.obj.y > bodyTop && b.obj.y < bodyBottom) {
        this.bonesCollected += 1;
        this.soundManager?.playChew();
        this.spawnPopup(b.obj.x, b.obj.y, '+1🦴');
        this.tweens.killTweensOf(b.art);
        b.obj.destroy();
        this.bones.splice(i, 1);
        continue;
      }

      if (b.obj.x < -PAD_X / 2) {
        this.tweens.killTweensOf(b.art);
        b.obj.destroy();
        this.bones.splice(i, 1);
      }
    }
  }

  private handleHit(o: Obstacle): void {
    if (this.invulnerableMs > 0) return;
    this.hearts = Math.max(0, this.hearts - 1);
    this.invulnerableMs = INVULNERABLE_MS;
    this.soundManager?.playGrowl();
    this.cameras.main.shake(200, 0.012);
    const label = o.kind === 'puddle' ? '💦 踩到水窪！' : o.kind === 'hurdle' ? '💥 撞到跨欄！' : '💥 絆到石頭！';
    this.onFloatingText?.(label, 'warn', 0.4, 0.5);
    this.emitHud(true);

    if (this.hearts <= 0) {
      this.finishRun(false);
    }
  }

  private updateCheer(dt: number): void {
    this.cheerTimer -= dt;
    if (this.cheerTimer > 0) return;
    this.cheerTimer = CHEER_INTERVAL_SEC + Math.random() * 2;
    const line = RUN_CHEER_LINES[Math.floor(Math.random() * RUN_CHEER_LINES.length)];
    this.onFloatingText?.(`${this.buddyConfig.name}：${line}`, 'good', 0.22, 0.6);
    if (Math.random() < 0.5) this.soundManager?.playBark();
  }

  private spawnPopup(x: number, y: number, label: string): void {
    const txt = this.add
      .text(x, y, label, {
        fontFamily: '"Courier New", monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffe680',
        stroke: '#0b0d17',
        strokeThickness: 4,
        resolution: 2
      })
      .setOrigin(0.5)
      .setDepth(60);
    this.tweens.add({
      targets: txt,
      y: y - 30,
      alpha: 0,
      duration: 560,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy()
    });
  }

  // ==================== HUD 與結算 ====================

  private distanceMeters(): number {
    return Math.floor(this.distancePx / PX_PER_METER);
  }

  private emitHud(force = false): void {
    const payload: RunHudPayload = {
      timeLeft: Math.max(0, Math.ceil(RUN_DURATION_SEC - this.elapsed)),
      distance: this.distanceMeters(),
      hearts: this.hearts,
      bones: this.bonesCollected
    };
    const key = `${payload.timeLeft}|${payload.distance}|${payload.hearts}|${payload.bones}`;
    if (!force && key === this.lastHud) return;
    this.lastHud = key;
    this.game.events.emit('run-hud-update', payload);
  }

  private finishRun(completed: boolean): void {
    if (this.isFinished) return;
    this.isFinished = true;
    this.emitHud(true);

    for (const o of this.obstacles) o.obj.destroy();
    for (const b of this.bones) {
      this.tweens.killTweensOf(b.art);
      b.obj.destroy();
    }
    this.obstacles = [];
    this.bones = [];
    this.pet.sprite.setAlpha(1);
    this.pet.sprite.setFrame(completed ? 1 : 2);

    const distance = this.distanceMeters();
    const coins = Math.floor(distance / 20) + this.bonesCollected + this.clears;
    const summary: RunSummary = {
      buddyId: this.buddyConfig.id,
      distance,
      bones: this.bonesCollected,
      clears: this.clears,
      heartsLeft: this.hearts,
      completed,
      coins,
      happinessDelta: (completed ? 12 : 6) + (this.trait.perk === 'cheer' ? 10 : 0),
      healthDelta: completed ? 6 : 3,
      hygieneDelta: -5,
      hungerDelta: -10
    };

    if (completed) {
      this.soundManager?.playHappyBark();
      this.jumpRunner(this.pet);
      this.jumpRunner(this.buddy);
    } else {
      this.soundManager?.playWhine();
    }

    const result = this.petManager.applyRunResult(summary);
    this.time.delayedCall(450, () => {
      if (!this.scene.isActive()) return;
      this.game.events.emit('run-result', result);
    });
  }

  private handleReplay(): void {
    const check = this.petManager.canGoRun(this.buddyConfig.id);
    if (!check.success) {
      const toast = this.registry.get('onToast') as ((msg: string) => void) | undefined;
      toast?.(check.message);
      this.handleExit();
      return;
    }
    this.scene.restart({ buddyId: this.buddyConfig.id });
  }

  private handleExit(): void {
    this.game.events.emit('run-state', false);
    this.scene.start('RoomScene');
  }

  private handleVisibilityChange = (): void => {
    if (!this.scene.isActive()) return;
    this.isBackgroundPaused = document.visibilityState === 'hidden';
  };

  private handleSceneCleanup(): void {
    this.game.events.off('run-replay', this.handleReplay, this);
    this.game.events.off('run-exit', this.handleExit, this);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.spaceKey?.removeAllListeners();
    this.cursors?.up.removeAllListeners();
  }
}
