import Phaser from 'phaser';
import { BubbleScene } from '../scenes/BubbleScene';
import { MemoryScene } from '../scenes/MemoryScene';
import { ShellGameScene } from '../scenes/ShellGameScene';
import { SweepScene } from '../scenes/SweepScene';
import { TrickScene } from '../scenes/TrickScene';
import { EnglishScene } from '../scenes/EnglishScene';
import { FrisbeeScene } from '../scenes/FrisbeeScene';
import { FishingScene } from '../scenes/FishingScene';
import { AgilityScene } from '../scenes/AgilityScene';
import { MiniGameScene } from '../scenes/MiniGameScene';
import { OutdoorScene } from '../scenes/OutdoorScene';
import { RunScene } from '../scenes/RunScene';
import { PreloadScene } from './scenes/PreloadScene';
import { RoomScene } from './scenes/RoomScene';

import { GAME_HEIGHT, GAME_WIDTH } from './constants';

export { GAME_HEIGHT, GAME_WIDTH };

/**
 * 建立 Phaser 3 遊戲設定
 */
export function createGameConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#1b1d2e',
    // 遊戲音效全部由 SoundManager 自己產生，不用 Phaser 的音效系統。
    // 關掉它很重要：Phaser 每一幀都會把 Safari 的 'interrupted' AudioContext 強制 resume，
    // iPhone 唸英文（語音合成）時就會被擠掉，唸 1~2 秒就沒聲音。
    audio: { noAudio: true },
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    scale: {
      // 改用 RESIZE 讓畫布永遠 100% 填滿 #game-container，再由各場景相機等比置中縮放，
      // 徹底避免不同手機比例或 iOS 視窗變化時左右／上下出現黑邊
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width: GAME_WIDTH,
      height: GAME_HEIGHT
    },
    scene: [PreloadScene, RoomScene, MiniGameScene, BubbleScene, MemoryScene, ShellGameScene, TrickScene, SweepScene, FrisbeeScene, FishingScene, AgilityScene, EnglishScene, OutdoorScene, RunScene]
  };
}

/**
 * 綁定響應式相機：保持 360x440 邏輯世界完整顯示在畫面正中央、不變形也不裁切，
 * 超出基準比例的區域則自然顯示延伸背景，並在場景關閉時自動解除監聽。
 */
export function bindResponsiveCamera(scene: Phaser.Scene): void {
  const apply = (width: number, height: number): void => {
    const cam = scene.cameras?.main;
    if (!cam || width <= 0 || height <= 0) return;
    const zoom = Math.min(width / GAME_WIDTH, height / GAME_HEIGHT);
    cam.setZoom(zoom);
    cam.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
  };

  apply(scene.scale.width, scene.scale.height);

  const onResize = (gameSize: Phaser.Structs.Size): void => {
    apply(gameSize.width, gameSize.height);
  };

  scene.scale.on(Phaser.Scale.Events.RESIZE, onResize);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, onResize);
  });
}

/** 把場景世界座標換算成佔 canvas 寬高的比例（給原生 DOM 疊層定位用） */
export function worldToCanvasRatio(scene: Phaser.Scene, x: number, y: number): { rx: number; ry: number } {
  const cam = scene.cameras.main;
  return {
    rx: ((x - cam.worldView.x) * cam.zoom) / scene.scale.width,
    ry: ((y - cam.worldView.y) * cam.zoom) / scene.scale.height
  };
}

export type FloatingTextTone = 'good' | 'coin' | 'warn';

/** 在場景座標上方顯示原生 DOM 飄字（不受 canvas 縮放影響，文字保持清晰） */
/**
 * 這次按下是不是真的按在遊戲畫布上。
 * Phaser 也會處理畫布以外（上層 HTML 彈窗、按鈕）的按下事件並對畫面物件做命中判定，
 * 在彈窗裡點按鈕時會誤觸下方的狗狗、熱點或大便，畫面物件的 pointerdown 一律先檢查。
 */
export function isPointerOnCanvas(scene: Phaser.Scene, pointer: Phaser.Input.Pointer): boolean {
  return pointer.downElement === scene.game.canvas;
}

export function showSceneFloatingText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  tone: FloatingTextTone = 'good'
): void {
  const spawn = scene.registry.get('onFloatingText') as
    | ((text: string, tone?: FloatingTextTone, rx?: number, ry?: number) => void)
    | undefined;
  const { rx, ry } = worldToCanvasRatio(scene, x, y);
  spawn?.(text, tone, rx, ry);
}
