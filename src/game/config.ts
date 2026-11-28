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
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT
    },
    scene: [PreloadScene, RoomScene, MiniGameScene, OutdoorScene]
  };
}
