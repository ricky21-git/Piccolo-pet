import type Phaser from 'phaser';
import type { TimePeriod } from './systems/DayNightSystem';
import { GAME_WIDTH } from './constants';

export interface ParkPalette {
  sky: [number, number, number];
  hill: number;
  grass: number;
  grassEdge: number;
  /** 草地上的小草點 */
  grassDot: number;
  water: number;
  waterLight: number;
}

/** 公園白天／黃昏／夜晚配色（與一起跑步的場景一致） */
export const PARK_PALETTES: Record<TimePeriod, ParkPalette> = {
  day: {
    sky: [0x5eb8ff, 0x8cd0ff, 0xc4ebff],
    hill: 0x63c778,
    grass: 0x47b362,
    grassEdge: 0x3a9952,
    grassDot: 0x6fd38b,
    water: 0x3a8fd6,
    waterLight: 0x8fd0ff
  },
  dusk: {
    sky: [0x5c427a, 0xc25468, 0xffc36b],
    hill: 0x526b4f,
    grass: 0x4a7545,
    grassEdge: 0x3b5e37,
    grassDot: 0x5f8c58,
    water: 0x5a4f8a,
    waterLight: 0xf2a27a
  },
  night: {
    sky: [0x0f1530, 0x1b234a, 0x26305c],
    hill: 0x1f3834,
    grass: 0x214738,
    grassEdge: 0x173328,
    grassDot: 0x2e5c49,
    water: 0x16224a,
    waterLight: 0x6a7fc4
  }
};

const PAD = 240;

/**
 * 畫出公園天空、遠山與草地（含延伸區，任何螢幕比例都不會露出黑邊）
 * @param grassTop 草地上緣的 y 座標
 */
export function drawParkBackdrop(
  scene: Phaser.Scene,
  period: TimePeriod,
  grassTop: number
): Phaser.GameObjects.Graphics {
  const p = PARK_PALETTES[period];
  const g = scene.add.graphics().setDepth(0);
  const fullW = GAME_WIDTH + PAD * 2;

  // 三段天空
  const band = (grassTop + PAD) / 3;
  g.fillStyle(p.sky[0], 1);
  g.fillRect(-PAD, -PAD, fullW, band + 1);
  g.fillStyle(p.sky[1], 1);
  g.fillRect(-PAD, -PAD + band, fullW, band + 1);
  g.fillStyle(p.sky[2], 1);
  g.fillRect(-PAD, -PAD + band * 2, fullW, band);

  if (period === 'night') {
    g.fillStyle(0xffe670, 1);
    g.fillCircle(290, 80, 16);
    g.fillStyle(p.sky[0], 1);
    g.fillCircle(298, 74, 13);
    g.fillStyle(0xfff7cc, 1);
    for (const [sx, sy] of [[40, 60], [110, 96], [176, 50], [232, 112], [330, 140], [70, 150]]) {
      g.fillRect(sx, sy, 3, 3);
    }
  } else if (period === 'dusk') {
    g.fillStyle(0xfff1a8, 1);
    g.fillCircle(284, grassTop - 70, 24);
  } else {
    g.fillStyle(0xffffff, 0.92);
    g.fillRect(36, 78, 52, 14);
    g.fillRect(46, 68, 28, 10);
    g.fillRect(240, 102, 64, 14);
    g.fillRect(256, 92, 32, 10);
  }

  // 遠山
  g.fillStyle(p.hill, 1);
  g.fillRoundedRect(-200, grassTop - 50, 380, 90, 40);
  g.fillRoundedRect(120, grassTop - 62, 440, 100, 44);

  // 草地
  g.fillStyle(p.grass, 1);
  g.fillRect(-PAD, grassTop, fullW, 700);
  g.fillStyle(p.grassEdge, 1);
  g.fillRect(-PAD, grassTop, fullW, 5);
  g.fillStyle(p.grassDot, 1);
  for (let y = grassTop + 20; y < grassTop + 400; y += 34) {
    for (let x = -PAD + ((y / 34) % 2) * 26; x < GAME_WIDTH + PAD; x += 52) {
      g.fillRect(x, y, 6, 4);
    }
  }
  return g;
}
