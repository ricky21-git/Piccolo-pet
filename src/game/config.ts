import Phaser from 'phaser';
import { MiniGameScene } from '../scenes/MiniGameScene';
import { OutdoorScene } from '../scenes/OutdoorScene';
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
      mode: Phaser.Scale.FIT,
      // 置中交給 CSS（.game-container 的 flex 置中）處理；
      // 若同時開 CENTER_BOTH，Phaser 會再加 margin，與 flex 置中疊加後畫面會偏右、左側出現黑塊
      autoCenter: Phaser.Scale.NO_CENTER,
      width: GAME_WIDTH,
      height: GAME_HEIGHT
    },
    scene: [PreloadScene, RoomScene, MiniGameScene, OutdoorScene]
  };
}
