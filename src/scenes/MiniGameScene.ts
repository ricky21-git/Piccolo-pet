import Phaser from 'phaser';
import { attachOutfitLayer } from '../managers/OutfitManager';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, GAME_HEIGHT, GAME_WIDTH } from '../game/config';
import type { SoundManager } from '../managers/SoundManager';

type DropKind = 'bone' | 'ball' | 'poop';

interface FallingItem {
  obj: Phaser.GameObjects.Sprite | Phaser.GameObjects.Container;
  kind: DropKind;
  speed: number;
  radius: number;
}

/**
 * 接骨頭賺金幣迷你小遊戲場景（限時 30 秒）
 * - 畫面精靈維持 16-bit 像素風格，HUD 與結算面板交由原生高解析度 DOM 渲染避免中文字模糊
 * - 支援手指左右滑動拖曳、點擊螢幕左半邊／右半邊，以及桌機方向鍵操作
 * - 骨頭／飼料 (+10)、網球 (+20，較快)、大便 (-15 + 畫面震動)
 * - 結束後結算分數換算金幣 (得分 ÷ 2)，心情 +10、飽食 -5
 */
export class MiniGameScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private player!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private fallingItems: FallingItem[] = [];

  private score = 0;
  private timeLeft = 30;
  private isGameOver = false;

  // 計時器
  private countdownEvent?: Phaser.Time.TimerEvent;
  private spawnEvent?: Phaser.Time.TimerEvent;

  // 觸控與鍵盤控制狀態
  private isDragging = false;
  private dragStartX = 0;
  private holdDirection: -1 | 0 | 1 = 0;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;

  // 角色與移動常數
  private readonly playerY = GAME_HEIGHT - 36;
  private readonly playerScale = 0.34;
  private readonly minX = 44;
  private readonly maxX = GAME_WIDTH - 44;
  private readonly moveSpeed = 290;

  constructor() {
    super({ key: 'MiniGameScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.score = 0;
    this.timeLeft = 30;
    this.isGameOver = false;
    this.fallingItems = [];
    this.isDragging = false;
    this.holdDirection = 0;

    // 通知外部 UI 進入小遊戲模式並同步初始 HUD
    this.game.events.emit('minigame-state', true, 'catch');
    this.game.events.emit('minigame-hud-update', { timeLeft: this.timeLeft, score: this.score });

    // 1. 繪製復古公園草地背景
    this.buildParkBackground();

    // 2. 建立底部奔跑的羅威納犬（使用 Frame 3 跑步幀）
    this.playerShadow = this.add
      .ellipse(GAME_WIDTH / 2, this.playerY - 4, 86, 16, 0x000000, 0.25)
      .setDepth(10);

    this.player = this.add
      .sprite(GAME_WIDTH / 2, this.playerY, 'pet', 3)
      .setOrigin(0.5, 1)
      .setScale(this.playerScale)
      .setDepth(20);
    attachOutfitLayer(this, this.player);

    this.tweens.add({
      targets: this.player,
      scaleY: this.playerScale * 1.05,
      duration: 180,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // 3. 綁定手機觸控（左右滑動拖曳 + 點按左右半邊）與鍵盤操作
    this.setupControls();

    // 4. 監聽外部 DOM 結算畫面的「再玩一次」與「返回房間」事件
    this.game.events.on('minigame-replay', this.handleReplay, this);
    this.game.events.on('minigame-exit', this.handleExit, this);

    // 5. 啟動 30 秒倒數計時與掉落物生成器
    this.countdownEvent = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.isGameOver) return;
        this.timeLeft = Math.max(0, this.timeLeft - 1);
        this.game.events.emit('minigame-hud-update', {
          timeLeft: this.timeLeft,
          score: this.score
        });
        if (this.timeLeft <= 5 && this.timeLeft > 0) {
          this.soundManager?.playClick();
        }
        if (this.timeLeft <= 0) {
          this.finishGame();
        }
      }
    });

    this.spawnEvent = this.time.addEvent({
      delay: 640,
      loop: true,
      callback: () => {
        if (!this.isGameOver) {
          this.spawnFallingItem();
        }
      }
    });

    // 開場馬上先掉 1 個骨頭讓玩家有即時回饋
    this.time.delayedCall(250, () => {
      if (!this.isGameOver) this.spawnFallingItem('bone');
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.countdownEvent?.remove();
      this.spawnEvent?.remove();
      this.game.events.off('minigame-replay', this.handleReplay, this);
      this.game.events.off('minigame-exit', this.handleExit, this);
    });
  }

  update(_time: number, delta: number): void {
    if (this.isGameOver) return;

    const dt = delta / 1000;

    let dir: -1 | 0 | 1 = this.holdDirection;
    if (this.cursors?.left.isDown) dir = -1;
    else if (this.cursors?.right.isDown) dir = 1;

    if (dir !== 0 && !this.isDragging) {
      const nextX = Phaser.Math.Clamp(
        this.player.x + dir * this.moveSpeed * dt,
        this.minX,
        this.maxX
      );
      this.movePlayerTo(nextX);
    }

    const catchX = this.player.x;
    const catchY = this.player.y - 44;

    for (let i = this.fallingItems.length - 1; i >= 0; i--) {
      const item = this.fallingItems[i];
      item.obj.y += item.speed * dt;
      if (item.kind === 'ball') {
        item.obj.angle += 240 * dt;
      }

      const dx = Math.abs(item.obj.x - catchX);
      const dy = Math.abs(item.obj.y - catchY);

      if (dx < 36 + item.radius && dy < 34 + item.radius) {
        this.handleCatch(item);
        item.obj.destroy();
        this.fallingItems.splice(i, 1);
        continue;
      }

      if (item.obj.y > GAME_HEIGHT + 36) {
        item.obj.destroy();
        this.fallingItems.splice(i, 1);
      }
    }
  }

  // ==================== 背景繪製 ====================

  private buildParkBackground(): void {
    const g = this.add.graphics().setDepth(0);
    const padX = 240;
    const padY = 240;
    const fullW = GAME_WIDTH + padX * 2;

    // 藍天漸層（像素分層，延伸覆蓋各種螢幕比例）
    g.fillStyle(0x63b3ed, 1);
    g.fillRect(-padX, -padY, fullW, 160 + padY);
    g.fillStyle(0x8cd0ff, 1);
    g.fillRect(-padX, 160, fullW, 130);
    g.fillStyle(0xb9e5ff, 1);
    g.fillRect(-padX, 290, fullW, 60);

    // 像素白雲
    g.fillStyle(0xffffff, 0.92);
    g.fillRect(36, 78, 52, 14);
    g.fillRect(46, 68, 28, 10);
    g.fillRect(240, 102, 64, 14);
    g.fillRect(256, 92, 32, 10);

    // 遠處像素小山丘
    g.fillStyle(0x5bbf72, 1);
    g.fillRoundedRect(-180, 316, 340, 60, 28);
    g.fillRoundedRect(140, 306, 400, 70, 32);

    // 公園綠草地跑道
    g.fillStyle(0x42a85f, 1);
    g.fillRect(-padX, 344, fullW, GAME_HEIGHT - 344 + padY);
    g.fillStyle(0x369150, 1);
    g.fillRect(-padX, 344, fullW, 6);

    // 地面裝飾小草點
    g.fillStyle(0x68d391, 1);
    for (let x = -padX + 22; x < GAME_WIDTH + padX; x += 52) {
      g.fillRect(x, 372, 6, 4);
      g.fillRect(x + 24, 404, 8, 4);
    }
  }

  // ==================== 觸控與移動 ====================

  private setupControls(): void {
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
    }

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isGameOver) return;
      this.dragStartX = pointer.worldX;
      this.isDragging = false;
      this.holdDirection = pointer.worldX < GAME_WIDTH / 2 ? -1 : 1;
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isGameOver || !pointer.isDown) return;
      if (Math.abs(pointer.worldX - this.dragStartX) > 6) {
        this.isDragging = true;
      }
      if (this.isDragging) {
        this.movePlayerTo(Phaser.Math.Clamp(pointer.worldX, this.minX, this.maxX));
      }
    });

    this.input.on('pointerup', () => {
      this.isDragging = false;
      this.holdDirection = 0;
    });

    this.input.on('pointerupoutside', () => {
      this.isDragging = false;
      this.holdDirection = 0;
    });
  }

  private movePlayerTo(targetX: number): void {
    const dx = targetX - this.player.x;
    if (dx > 0.8) {
      this.player.setFlipX(false);
    } else if (dx < -0.8) {
      this.player.setFlipX(true);
    }
    this.player.x = targetX;
    this.playerShadow.x = targetX;
  }

  // ==================== 掉落物生成與判定 ====================

  private spawnFallingItem(forcedKind?: DropKind): void {
    const x = Phaser.Math.Between(34, GAME_WIDTH - 34);
    const roll = Math.random();
    const kind: DropKind = forcedKind ?? (roll < 0.52 ? 'bone' : roll < 0.78 ? 'ball' : 'poop');

    const speedBonus = (30 - this.timeLeft) * 2.4;

    if (kind === 'bone') {
      const usePixelBone = Math.random() < 0.65;
      const obj = usePixelBone
        ? this.createPixelBoneGraphic(x, -20)
        : this.add.sprite(x, -20, 'items', 0).setScale(0.11).setDepth(18);
      this.fallingItems.push({
        obj,
        kind: 'bone',
        speed: 145 + Math.random() * 45 + speedBonus,
        radius: 16
      });
    } else if (kind === 'ball') {
      const sprite = this.add.sprite(x, -20, 'items', 2).setScale(0.11).setDepth(18);
      if (this.petManager.hasGoldenBall()) {
        sprite.setTint(0xffdf4d);
      }
      this.fallingItems.push({
        obj: sprite,
        kind: 'ball',
        speed: 205 + Math.random() * 55 + speedBonus,
        radius: 15
      });
    } else {
      const sprite = this.add.sprite(x, -20, 'items', 1).setScale(0.11).setDepth(18);
      this.fallingItems.push({
        obj: sprite,
        kind: 'poop',
        speed: 155 + Math.random() * 45 + speedBonus,
        radius: 15
      });
    }
  }

  private createPixelBoneGraphic(x: number, y: number): Phaser.GameObjects.Container {
    const container = this.add.container(x, y).setDepth(18);
    const g = this.add.graphics();
    g.fillStyle(0x1b1d2e, 1);
    g.fillRect(-16, -9, 10, 18);
    g.fillRect(6, -9, 10, 18);
    g.fillRect(-10, -5, 20, 10);
    g.fillStyle(0xfff9ec, 1);
    g.fillRect(-14, -7, 6, 6);
    g.fillRect(-14, 1, 6, 6);
    g.fillRect(8, -7, 6, 6);
    g.fillRect(8, 1, 6, 6);
    g.fillRect(-10, -3, 20, 6);
    container.add(g);
    return container;
  }

  private handleCatch(item: FallingItem): void {
    if (item.kind === 'bone') {
      this.score += 10;
      this.soundManager?.playBark();
      this.spawnScorePopup(item.obj.x, item.obj.y, '+10', '#ffe680');
    } else if (item.kind === 'ball') {
      this.score += 20;
      this.soundManager?.playHappyBark();
      this.spawnScorePopup(item.obj.x, item.obj.y, '+20', '#7bed9f');
    } else {
      this.score = Math.max(0, this.score - 15);
      this.soundManager?.playGrowl();
      this.cameras.main.shake(220, 0.015);
      this.spawnScorePopup(item.obj.x, item.obj.y, '-15', '#ff6b81');
    }

    this.game.events.emit('minigame-hud-update', {
      timeLeft: this.timeLeft,
      score: this.score
    });
  }

  private spawnScorePopup(x: number, y: number, label: string, color: string): void {
    const txt = this.add
      .text(x, y, label, {
        fontFamily: '"Courier New", monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#0b0d17',
        strokeThickness: 4,
        resolution: 2
      })
      .setOrigin(0.5)
      .setDepth(60);

    this.tweens.add({
      targets: txt,
      y: y - 38,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy()
    });
  }

  // ==================== 30 秒結算 ====================

  private finishGame(): void {
    this.isGameOver = true;
    this.holdDirection = 0;
    this.isDragging = false;
    this.countdownEvent?.remove();
    this.spawnEvent?.remove();

    this.fallingItems.forEach((f) => f.obj.destroy());
    this.fallingItems = [];

    const summary = this.petManager.applyMiniGameReward('catch', this.score);
    if (this.score > 0) {
      this.soundManager?.playHappyBark();
    } else {
      this.soundManager?.playWhine();
    }

    // 透過事件通知原生高解析度 DOM 顯示結算視窗
    this.game.events.emit('minigame-result', summary);
  }

  private handleReplay(): void {
    const check = this.petManager.canPlayMiniGame('catch');
    if (!check.success) {
      this.handleExit();
      return;
    }
    this.scene.restart();
  }

  private handleExit(): void {
    this.game.events.emit('minigame-state', false);
    this.scene.start('RoomScene');
  }
}
