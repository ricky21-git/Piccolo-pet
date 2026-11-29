import Phaser from 'phaser';
import type { PetManager } from '../core/PetManager';
import { bindResponsiveCamera, GAME_HEIGHT, GAME_WIDTH } from '../game/config';
import type { SoundManager } from '../managers/SoundManager';
import type { OutdoorSummary } from '../types/pet';

export type OutdoorEventKind = 'treasure' | 'butterfly' | 'sniff' | 'poop';

export interface OutdoorEventPayload {
  kind: OutdoorEventKind;
  title: string;
  desc: string;
  actionLabel: string;
}

/**
 * 戶外公園散步場景（20 秒散步旅程 + 3 次隨機互動事件）
 * - 同步現實時間的白天／黃昏／夜晚天空色調
 * - 草地、小花、遠山持續向左捲動，狗狗開心奔跑
 * - 事件對話與結算卡透過事件交由原生高解析度 DOM 呈現
 */
export class OutdoorScene extends Phaser.Scene {
  private petManager!: PetManager;
  private soundManager?: SoundManager;

  private petSprite!: Phaser.GameObjects.Sprite;
  private runHopTween?: Phaser.Tweens.Tween;

  // 捲動背景物件
  private scrollProps: Phaser.GameObjects.GameObject[] = [];
  private clouds: Phaser.GameObjects.Graphics[] = [];
  private activeProp?: Phaser.GameObjects.GameObject;

  // 散步旅程狀態
  private timeLeft = 20;
  private isPausedForEvent = false;
  private isFinished = false;
  private activeEventKind: OutdoorEventKind | null = null;
  private triggeredEventMarks: Set<number> = new Set();

  // 本次散步累計戰利品與數值
  private summary: OutdoorSummary = {
    coins: 0,
    dentalBones: 0,
    happinessDelta: 5, // 出門散步基礎保底心情 +5
    healthDelta: 0,
    hygieneDelta: 0,
    eventsCount: 0
  };

  private countdownEvent?: Phaser.Time.TimerEvent;
  private readonly dogX = 112;
  private readonly dogY = 368;
  private readonly dogScale = 0.36;

  constructor() {
    super({ key: 'OutdoorScene' });
  }

  create(): void {
    bindResponsiveCamera(this);
    this.petManager = this.registry.get('petManager') as PetManager;
    this.soundManager = this.registry.get('soundManager') as SoundManager | undefined;

    this.timeLeft = 20;
    this.isPausedForEvent = false;
    this.isFinished = false;
    this.activeEventKind = null;
    this.triggeredEventMarks.clear();
    this.scrollProps = [];
    this.clouds = [];
    this.summary = {
      coins: 0,
      dentalBones: 0,
      happinessDelta: 5,
      healthDelta: 0,
      hygieneDelta: 0,
      eventsCount: 0
    };

    // 通知外部 UI 切換為散步模式
    this.game.events.emit('outdoor-state', true);
    this.game.events.emit('outdoor-hud-update', { timeLeft: this.timeLeft });

    // 1. 繪製同步現實時間的公園天空、遠山、草地與可捲動花草樹木
    this.buildOutdoorScenery();

    // 2. 建立奔跑中的羅威納犬與腳底陰影
    this.add
      .ellipse(this.dogX, this.dogY - 5, 92, 16, 0x000000, 0.25)
      .setDepth(15);

    this.petSprite = this.add
      .sprite(this.dogX, this.dogY, 'pet', 3)
      .setOrigin(0.5, 1)
      .setScale(this.dogScale)
      .setDepth(20);

    this.startRunningAnim();
    // 出門散步興奮短吠
    this.soundManager?.playBark();

    // 3. 點擊畫面也能互動（追蝴蝶跳躍等）
    this.input.on('pointerdown', () => {
      if (this.isPausedForEvent && this.activeEventKind) {
        this.resolveCurrentEvent();
      }
    });

    // 4. 監聽外部 DOM 按鈕事件
    this.game.events.on('outdoor-event-action', this.resolveCurrentEvent, this);
    this.game.events.on('outdoor-return-home', this.returnHome, this);

    // 5. 啟動 20 秒散步倒數，分別在第 16s、10s、5s 觸發 3 次隨機互動事件
    this.countdownEvent = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.isPausedForEvent || this.isFinished) return;
        this.timeLeft = Math.max(0, this.timeLeft - 1);
        this.game.events.emit('outdoor-hud-update', { timeLeft: this.timeLeft });

        if (
          (this.timeLeft === 16 || this.timeLeft === 10 || this.timeLeft === 5) &&
          !this.triggeredEventMarks.has(this.timeLeft)
        ) {
          this.triggeredEventMarks.add(this.timeLeft);
          this.triggerRandomEvent();
          return;
        }

        if (this.timeLeft <= 0) {
          this.finishWalk();
        }
      }
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.countdownEvent?.remove();
      this.game.events.off('outdoor-event-action', this.resolveCurrentEvent, this);
      this.game.events.off('outdoor-return-home', this.returnHome, this);
    });
  }

  update(_time: number, delta: number): void {
    if (this.isPausedForEvent || this.isFinished) return;

    const dt = delta / 1000;
    // 地面小花與灌木向左捲動營造前進感
    for (const obj of this.scrollProps) {
      const sprite = obj as Phaser.GameObjects.Container;
      sprite.x -= 95 * dt;
      if (sprite.x < -36) {
        sprite.x = GAME_WIDTH + 36 + Math.random() * 40;
      }
    }

    // 雲朵緩慢飄移
    for (const cloud of this.clouds) {
      cloud.x -= 18 * dt;
      if (cloud.x < -80) {
        cloud.x = GAME_WIDTH + 40;
      }
    }
  }

  // ==================== 同步現實時間的公園背景 ====================

  private buildOutdoorScenery(): void {
    const hour = new Date().getHours();
    const isDay = hour >= 6 && hour < 17;
    const isDusk = hour >= 17 && hour < 19;

    const g = this.add.graphics().setDepth(0);
    const padX = 240;
    const padY = 240;
    const fullW = GAME_WIDTH + padX * 2;

    if (isDay) {
      // 白天：清澈藍天
      g.fillStyle(0x5eb8ff, 1);
      g.fillRect(-padX, -padY, fullW, 140 + padY);
      g.fillStyle(0x8cd0ff, 1);
      g.fillRect(-padX, 140, fullW, 120);
      g.fillStyle(0xc4ebff, 1);
      g.fillRect(-padX, 260, fullW, 70);
      // 遠山與草地
      g.fillStyle(0x63c778, 1);
      g.fillRoundedRect(-180, 270, 360, 80, 36);
      g.fillRoundedRect(130, 258, 420, 90, 40);
      g.fillStyle(0x47b362, 1);
      g.fillRect(-padX, 318, fullW, GAME_HEIGHT - 318 + padY);
      g.fillStyle(0x3a9952, 1);
      g.fillRect(-padX, 318, fullW, 6);
    } else if (isDusk) {
      // 黃昏：浪漫橘紅晚霞
      g.fillStyle(0x5c427a, 1);
      g.fillRect(-padX, -padY, fullW, 95 + padY);
      g.fillStyle(0xc25468, 1);
      g.fillRect(-padX, 95, fullW, 85);
      g.fillStyle(0xf27d52, 1);
      g.fillRect(-padX, 180, fullW, 80);
      g.fillStyle(0xffc36b, 1);
      g.fillRect(-padX, 260, fullW, 70);
      // 夕陽落日
      g.fillStyle(0xfff1a8, 1);
      g.fillCircle(284, 216, 26);
      // 夕陽山丘與草地
      g.fillStyle(0x526b4f, 1);
      g.fillRoundedRect(-180, 270, 360, 80, 36);
      g.fillRoundedRect(130, 258, 420, 90, 40);
      g.fillStyle(0x4a7545, 1);
      g.fillRect(-padX, 318, fullW, GAME_HEIGHT - 318 + padY);
      g.fillStyle(0x3b5e37, 1);
      g.fillRect(-padX, 318, fullW, 6);
    } else {
      // 夜晚：深藍星空與彎月
      g.fillStyle(0x0f1530, 1);
      g.fillRect(-padX, -padY, fullW, 170 + padY);
      g.fillStyle(0x1b234a, 1);
      g.fillRect(-padX, 170, fullW, 150);
      // 黃色彎月
      g.fillStyle(0xffe670, 1);
      g.fillCircle(286, 86, 18);
      g.fillStyle(0x0f1530, 1);
      g.fillCircle(295, 80, 15);
      // 像素星星
      g.fillStyle(0xfff7cc, 1);
      for (const [sx, sy] of [
        [44, 62],
        [98, 92],
        [164, 54],
        [218, 108],
        [324, 132],
        [68, 138]
      ]) {
        g.fillRect(sx, sy, 4, 4);
      }
      // 夜晚山丘與深綠草地
      g.fillStyle(0x1f3834, 1);
      g.fillRoundedRect(-180, 270, 360, 80, 36);
      g.fillRoundedRect(130, 258, 420, 90, 40);
      g.fillStyle(0x214738, 1);
      g.fillRect(-padX, 318, fullW, GAME_HEIGHT - 318 + padY);
      g.fillStyle(0x173328, 1);
      g.fillRect(-padX, 318, fullW, 6);
    }

    // 雲朵（白天與黃昏顯示）
    if (isDay || isDusk) {
      const cloudColor = isDay ? 0xffffff : 0xffb38a;
      for (const [cx, cy] of [
        [52, 82],
        [210, 114]
      ]) {
        const c = this.add.graphics().setDepth(2);
        c.fillStyle(cloudColor, 0.9);
        c.fillRect(0, 8, 54, 12);
        c.fillRect(10, 0, 28, 10);
        c.setPosition(cx, cy);
        this.clouds.push(c);
      }
    }

    // 可捲動的像素小花與小灌木
    const flowerColors = [0xffe66d, 0xff8fab, 0xffffff, 0x90e0ef];
    for (let i = 0; i < 6; i++) {
      const x = i * 72 + 24;
      const y = i % 2 === 0 ? 336 : 398;
      const prop = this.add.container(x, y).setDepth(i % 2 === 0 ? 12 : 25);
      const pg = this.add.graphics();
      // 葉子
      pg.fillStyle(0x2d7a47, 1);
      pg.fillRect(-6, 0, 12, 6);
      // 花瓣
      pg.fillStyle(flowerColors[i % flowerColors.length], 1);
      pg.fillRect(-4, -6, 8, 6);
      pg.fillStyle(0xffb703, 1);
      pg.fillRect(-1, -4, 2, 2);
      prop.add(pg);
      this.scrollProps.push(prop);
    }
  }

  private startRunningAnim(): void {
    this.runHopTween?.stop();
    this.petSprite.setFrame(3);
    this.petSprite.setY(this.dogY);
    this.runHopTween = this.tweens.add({
      targets: this.petSprite,
      y: this.dogY - 7,
      scaleY: this.dogScale * 1.05,
      duration: 190,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  private pauseRunningAnim(frame: number): void {
    this.runHopTween?.stop();
    this.petSprite.setY(this.dogY);
    this.petSprite.setScale(this.dogScale);
    this.petSprite.setFrame(frame);
  }

  // ==================== 散步隨機互動事件 ====================

  private triggerRandomEvent(): void {
    const kinds: OutdoorEventKind[] = ['treasure', 'butterfly', 'sniff', 'poop'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    this.isPausedForEvent = true;
    this.activeEventKind = kind;
    this.summary.eventsCount += 1;

    this.activeProp?.destroy();
    this.activeProp = undefined;

    let payload: OutdoorEventPayload;

    if (kind === 'treasure') {
      this.pauseRunningAnim(1);
      // 草叢閃光星星
      const sparkle = this.add.sprite(244, 344, 'items', 5).setScale(0.16).setDepth(24);
      this.tweens.add({
        targets: sparkle,
        scale: 0.22,
        duration: 380,
        yoyo: true,
        repeat: -1
      });
      this.activeProp = sparkle;
      this.soundManager?.playBark();
      payload = {
        kind,
        title: '✨ 草叢裡有亮晶晶的東西！',
        desc: '狗狗興奮地對著草叢挖呀挖，快看看撿到什麼寶物！',
        actionLabel: '🎁 查看寶物'
      };
    } else if (kind === 'butterfly') {
      this.pauseRunningAnim(1);
      // 繪製一隻會翩翩飛舞的像素小蝴蝶
      const bf = this.add.container(252, 236).setDepth(26);
      const bg = this.add.graphics();
      bg.fillStyle(0xffe066, 1);
      bg.fillRect(-10, -8, 8, 8);
      bg.fillRect(2, -8, 8, 8);
      bg.fillStyle(0x48dbfb, 1);
      bg.fillRect(-8, 0, 6, 6);
      bg.fillRect(2, 0, 6, 6);
      bg.fillStyle(0x1b1d2e, 1);
      bg.fillRect(-2, -6, 4, 14);
      bf.add(bg);
      this.tweens.add({
        targets: bf,
        y: 210,
        x: 226,
        duration: 500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      this.activeProp = bf;
      this.soundManager?.playBark();
      payload = {
        kind,
        title: '🦋 一隻可愛的蝴蝶飛過！',
        desc: '點擊讓狗狗高高跳起來追蝴蝶，牠會超開心喔！',
        actionLabel: '🐾 跳起來追！'
      };
    } else if (kind === 'sniff') {
      this.pauseRunningAnim(2); // 坐下低頭嗅聞
      const clover = this.add.circle(214, 356, 12, 0x7bed9f, 0.45).setDepth(18);
      this.activeProp = clover;
      this.soundManager?.playClick();
      payload = {
        kind,
        title: '👃 狗狗在路邊用力聞聞...',
        desc: '草地裡似乎藏著特別的味道，會發現幸運草還是泥巴呢？',
        actionLabel: '🍀 湊近看看'
      };
    } else {
      // 戶外解放
      this.pauseRunningAnim(2);
      const poop = this.add.sprite(this.dogX - 42, this.dogY - 12, 'items', 1).setScale(0.14).setDepth(18);
      this.activeProp = poop;
      this.soundManager?.playPoop();
      payload = {
        kind,
        title: '💩 狗狗在草地上解放了！',
        desc: '戶外上廁所不弄髒家裡，當個模範飼主把它撿起來吧！',
        actionLabel: '🧹 勤勞撿便 (+10🪙)'
      };
    }

    this.game.events.emit('outdoor-event-show', payload);
  }

  private resolveCurrentEvent(): void {
    if (!this.isPausedForEvent || !this.activeEventKind) return;
    const kind = this.activeEventKind;
    this.activeEventKind = null;

    let toastMsg = '';

    if (kind === 'treasure') {
      // 開啟墨鏡造型時，散步撿到金幣的機率額外 +10%（70% -> 80%）
      const coinChance = this.petManager.getState().sunglassesMode ? 0.8 : 0.7;
      if (Math.random() < coinChance) {
        const coins = 10 + Math.floor(Math.random() * 21);
        this.summary.coins += coins;
        toastMsg = this.petManager.getState().sunglassesMode
          ? `🕶️ 墨鏡好運加成！草叢裡撿到 +${coins} 金幣！`
          : `🪙 太棒了！草叢裡撿到 +${coins} 金幣！`;
      } else {
        this.summary.dentalBones += 1;
        toastMsg = '🦴 幸運撿到 1 根免費潔牙骨（已存入背包）！';
      }
      this.soundManager?.playClean();
      this.soundManager?.playHappyBark();
      this.spawnHeartBurst(this.dogX + 30, this.dogY - 96, 4);
    } else if (kind === 'butterfly') {
      this.summary.happinessDelta += 15;
      toastMsg = '🦋 狗狗開心地跳起來追蝴蝶！心情 +15';
      this.soundManager?.playHappyBark();
      // 狗狗高高跳躍動畫
      this.tweens.add({
        targets: this.petSprite,
        y: this.dogY - 56,
        duration: 240,
        yoyo: true,
        ease: 'Quad.easeOut'
      });
      this.spawnHeartBurst(this.dogX + 12, this.dogY - 110, 5);
    } else if (kind === 'sniff') {
      if (Math.random() < 0.6) {
        this.summary.healthDelta += 10;
        this.summary.happinessDelta += 5;
        toastMsg = '🍀 發現四葉幸運草！健康 +10、心情 +5';
        this.soundManager?.playHappyBark();
        this.spawnHeartBurst(this.dogX, this.dogY - 102, 3);
      } else {
        this.summary.hygieneDelta -= 10;
        toastMsg = '💦 哎呀踩到泥巴了！清潔 -10（回家記得洗澡喔）';
        this.soundManager?.playGrowl();
      }
    } else {
      // 模範飼主撿便獎勵
      this.summary.coins += 10;
      toastMsg = '🏆 模範飼主！撿便完成獲得 +10 金幣獎勵！';
      this.soundManager?.playClean();
      this.soundManager?.playBark();
      this.spawnHeartBurst(this.dogX - 30, this.dogY - 54, 3);
    }

    this.activeProp?.destroy();
    this.activeProp = undefined;

    this.game.events.emit('outdoor-event-resolved', toastMsg);

    // 稍等 0.65 秒恢復奔跑繼續散步
    this.time.delayedCall(650, () => {
      if (!this.scene.isActive() || this.isFinished) return;
      this.isPausedForEvent = false;
      this.startRunningAnim();
    });
  }

  private spawnHeartBurst(originX: number, originY: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const fx = this.add
        .sprite(originX + (Math.random() - 0.5) * 60, originY, 'items', 5)
        .setScale(0.1)
        .setDepth(35);
      this.tweens.add({
        targets: fx,
        y: fx.y - 50,
        alpha: 0,
        duration: 700,
        ease: 'Cubic.easeOut',
        onComplete: () => fx.destroy()
      });
    }
  }

  // ==================== 散步結束結算 ====================

  private finishWalk(): void {
    this.isFinished = true;
    this.countdownEvent?.remove();
    this.pauseRunningAnim(1);
    this.soundManager?.playHappyBark();

    // 寫入本次散步戰利品與數值變化並存檔
    this.petManager.applyOutdoorResult(this.summary);
    this.game.events.emit('outdoor-result', this.summary);
  }

  private returnHome(): void {
    this.game.events.emit('outdoor-state', false);
    this.scene.start('RoomScene');
  }
}
