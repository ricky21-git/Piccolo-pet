// 由 scripts/process_outfits.py 自動產生，請勿手動修改

/** 服裝 spritesheet 格尺寸與底部基準線（輸出像素；錨點 = 原始影格內容底部置中） */
export const OUTFIT_SHEET_LAYOUT = {
  "main": {
    "frameWidth": 204,
    "frameHeight": 161,
    "bottomPad": 8
  },
  "extra": {
    "frameWidth": 275,
    "frameHeight": 235,
    "bottomPad": 21
  }
} as const;

/** 服裝圖相對原始寵物圖集的解析度（遊戲端需放大 1 / OUTFIT_RESOLUTION 倍） */
export const OUTFIT_RESOLUTION = 0.5;

/** 原始寵物影格輸出時的底部留白（需與 SpriteProcessor 一致） */
export const PET_RUNTIME_BOTTOM_PAD = 12;

/** 各服裝缺少的影格（缺少時該姿勢顯示原本狗狗） */
export const OUTFIT_MISSING_FRAMES: Record<string, { main?: number[]; extra?: number[] }> = {
  "harness": {
    "main": [
      6,
      7
    ]
  },
  "dino": {
    "extra": [
      1
    ]
  }
};
