import Phaser from 'phaser';
import { BubbleScene } from '../scenes/BubbleScene';
import { MemoryScene } from '../scenes/MemoryScene';
import { MiniGameScene } from '../scenes/MiniGameScene';
import { OutdoorScene } from '../scenes/OutdoorScene';
import { RunScene } from '../scenes/RunScene';
import { PreloadScene } from './scenes/PreloadScene';
import { RoomScene } from './scenes/RoomScene';

/** 遊戲基準寬高（直向 Portrait，基準寬度 360px） */
export const GAME_WIDTH = 360;
export const GAME_HEIGHT = 440;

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
    scene: [PreloadScene, RoomScene, MiniGameScene, BubbleScene, MemoryScene, OutdoorScene, RunScene]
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
