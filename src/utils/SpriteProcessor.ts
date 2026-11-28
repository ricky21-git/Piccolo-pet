import Phaser from 'phaser';

export interface SpriteSheetProcessOptions {
  /** 原始載入的圖片 key */
  sourceKey: string;
  /** 去背後註冊給 Phaser 使用的 spritesheet key */
  targetKey: string;
  /** 網格欄數 */
  cols: number;
  /** 網格列數 */
  rows: number;
  /** 純白背景判斷門檻（預設 225，會涵蓋 RGB > 240 與周圍輕微壓縮灰白） */
  whiteThreshold?: number;
  /** 垂直對齊方式：寵物建議 'bottom' 讓站姿腳底切齊，道具用 'center' */
  verticalAlign?: 'center' | 'bottom';
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * 透過離屏 Canvas 進行：
 * 1. 自動偵測各欄/列之間的空白分隔線（避免固定等分裁切到頭或腳）
 * 2. 雙階段去背：四邊界 Flood-Fill 去除純白/近白背景 + 2 輪邊緣去白毛邊（Defringe）
 * 3. 將每格精靈重新對齊排版到統一尺寸的乾淨 Sprite Sheet Canvas，再註冊給 Phaser
 */
export function registerTransparentSpriteSheet(
  scene: Phaser.Scene,
  options: SpriteSheetProcessOptions
): { frameWidth: number; frameHeight: number } {
  const {
    sourceKey,
    targetKey,
    cols,
    rows,
    whiteThreshold = 225,
    verticalAlign = 'center'
  } = options;

  const sourceTexture = scene.textures.get(sourceKey);
  const sourceImage = sourceTexture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;

  const width = sourceImage.width;
  const height = sourceImage.height;

  // 1. 繪製原圖至暫存離屏 Canvas 並讀取像素資料
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = width;
  srcCanvas.height = height;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) {
    throw new Error('[SpriteProcessor] 無法取得 Canvas 2D Context');
  }

  srcCtx.drawImage(sourceImage, 0, 0);
  const srcImageData = srcCtx.getImageData(0, 0, width, height);
  const data = srcImageData.data;

  // 判斷是否為白底 / 淺灰背景（高亮度 + 低飽和度）
  const isBgPixel = (idx: number): boolean => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const min = Math.min(r, g, b);
    const max = Math.max(r, g, b);
    return min >= whiteThreshold && max - min <= 26;
  };

  // 2. 先自動找出每一列與每一欄的最佳空白切線（在理論等分線附近 ±45px 搜尋最乾淨的空白線）
  const rowBounds = findSmartSplitPoints(width, height, rows, 'horizontal', isBgPixel);
  const colBounds = findSmartSplitPoints(width, height, cols, 'vertical', isBgPixel);

  // 3. 針對每一個自動切出的格子執行 Flood-Fill 去背 + 去白邊
  const cellBoxes: Box[] = [];
  let maxContentW = 0;
  let maxContentH = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const box: Box = {
        x0: colBounds[c],
        y0: rowBounds[r],
        x1: colBounds[c + 1],
        y1: rowBounds[r + 1]
      };
      removeCellBackground(data, width, box, isBgPixel);

      // 量測去背後該格實際非透明內容的緊密邊界
      const tight = measureTightBounds(data, width, box);
      cellBoxes.push(tight);
      maxContentW = Math.max(maxContentW, tight.x1 - tight.x0);
      maxContentH = Math.max(maxContentH, tight.y1 - tight.y0);
    }
  }

  srcCtx.putImageData(srcImageData, 0, 0);

  // 4. 建立統一格尺寸的全新乾淨 Sprite Sheet，保留適當安全留白避免貼邊
  const pad = 12;
  const frameWidth = Math.max(64, maxContentW + pad * 2);
  const frameHeight = Math.max(64, maxContentH + pad * 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = frameWidth * cols;
  outCanvas.height = frameHeight * rows;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('[SpriteProcessor] 無法建立輸出 Canvas');
  }
  outCtx.imageSmoothingEnabled = false;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const tight = cellBoxes[idx];
      const cw = tight.x1 - tight.x0;
      const ch = tight.y1 - tight.y0;
      if (cw <= 0 || ch <= 0) continue;

      const destCellX = c * frameWidth;
      const destCellY = r * frameHeight;

      const dx = destCellX + Math.floor((frameWidth - cw) / 2);
      const dy =
        verticalAlign === 'bottom'
          ? destCellY + frameHeight - pad - ch
          : destCellY + Math.floor((frameHeight - ch) / 2);

      outCtx.drawImage(srcCanvas, tight.x0, tight.y0, cw, ch, dx, dy, cw, ch);
    }
  }

  // 5. 註冊為 Phaser Sprite Sheet
  if (scene.textures.exists(targetKey)) {
    scene.textures.remove(targetKey);
  }

  scene.textures.addSpriteSheet(targetKey, outCanvas as unknown as HTMLImageElement, {
    frameWidth,
    frameHeight
  });

  scene.textures.get(targetKey).setFilter(Phaser.Textures.FilterMode.NEAREST);

  return { frameWidth, frameHeight };
}

/**
 * 在理論等分線附近搜尋非背景像素最少的空白分隔帶，並取空白帶中點作為精準切線
 */
function findSmartSplitPoints(
  width: number,
  height: number,
  segments: number,
  axis: 'horizontal' | 'vertical',
  isBgPixel: (idx: number) => boolean
): number[] {
  const total = axis === 'horizontal' ? height : width;
  const other = axis === 'horizontal' ? width : height;
  const points: number[] = [0];

  for (let i = 1; i < segments; i++) {
    const ideal = Math.round((total * i) / segments);
    const searchRadius = Math.min(55, Math.floor(total / segments / 3));
    const minPos = Math.max(1, ideal - searchRadius);
    const maxPos = Math.min(total - 2, ideal + searchRadius);

    // 計算範圍內每一條掃描線的非背景像素數
    const counts: number[] = [];
    let minCount = Infinity;
    for (let pos = minPos; pos <= maxPos; pos++) {
      let nonBg = 0;
      for (let o = 0; o < other; o += 2) {
        const x = axis === 'horizontal' ? o : pos;
        const y = axis === 'horizontal' ? pos : o;
        if (!isBgPixel((y * width + x) * 4)) {
          nonBg++;
        }
      }
      counts.push(nonBg);
      if (nonBg < minCount) {
        minCount = nonBg;
      }
    }

    // 找出所有達到最小雜訊數（通常為 0）的連續空白區段，取最靠近理論線的空白區段中點
    let bestPos = ideal;
    let bestDist = Infinity;
    let idx = 0;
    while (idx < counts.length) {
      if (counts[idx] <= minCount + 1) {
        const start = idx;
        while (idx < counts.length && counts[idx] <= minCount + 1) {
          idx++;
        }
        const mid = minPos + Math.floor((start + idx - 1) / 2);
        const dist = Math.abs(mid - ideal);
        if (dist < bestDist) {
          bestDist = dist;
          bestPos = mid;
        }
      } else {
        idx++;
      }
    }

    points.push(bestPos);
  }

  points.push(total);
  return points;
}

/**
 * 對單一格子執行：
 * 1) 四邊界 Flood-Fill 移除白底
 * 2) 2 輪邊緣 Defringe 消除抗鋸齒造成的灰白色毛邊
 */
function removeCellBackground(
  data: Uint8ClampedArray,
  imgWidth: number,
  box: Box,
  isBgPixel: (idx: number) => boolean
): void {
  const cw = box.x1 - box.x0;
  const ch = box.y1 - box.y0;
  if (cw <= 0 || ch <= 0) return;

  const visited = new Uint8Array(cw * ch);
  const queue = new Int32Array(cw * ch * 2);
  let head = 0;
  let tail = 0;

  const pushIfBg = (gx: number, gy: number) => {
    const lx = gx - box.x0;
    const ly = gy - box.y0;
    const vIdx = ly * cw + lx;
    if (visited[vIdx]) return;
    const pIdx = (gy * imgWidth + gx) * 4;
    if (isBgPixel(pIdx)) {
      visited[vIdx] = 1;
      queue[tail++] = gx;
      queue[tail++] = gy;
    }
  };

  for (let x = box.x0; x < box.x1; x++) {
    pushIfBg(x, box.y0);
    pushIfBg(x, box.y1 - 1);
  }
  for (let y = box.y0; y < box.y1; y++) {
    pushIfBg(box.x0, y);
    pushIfBg(box.x1 - 1, y);
  }

  while (head < tail) {
    const cx = queue[head++];
    const cy = queue[head++];
    const pIdx = (cy * imgWidth + cx) * 4;
    data[pIdx + 3] = 0;

    if (cx > box.x0) pushIfBg(cx - 1, cy);
    if (cx + 1 < box.x1) pushIfBg(cx + 1, cy);
    if (cy > box.y0) pushIfBg(cx, cy - 1);
    if (cy + 1 < box.y1) pushIfBg(cx, cy + 1);
  }

  // 三輪邊緣去白毛邊 + 顏色去霧（專門清掉黑色像素外框在深色夜晚背景上顯現的灰白抗鋸齒暈圈）
  const toClear: number[] = [];
  const toDarken: number[] = [];

  for (let pass = 0; pass < 3; pass++) {
    toClear.length = 0;
    toDarken.length = 0;
    // 前兩輪積極清除外圍亮灰白邊，第三輪針對貼邊殘留做精細收邊
    const clearThreshold = pass === 0 ? 125 : pass === 1 ? 140 : 155;

    for (let y = box.y0; y < box.y1; y++) {
      for (let x = box.x0; x < box.x1; x++) {
        const pIdx = (y * imgWidth + x) * 4;
        if (data[pIdx + 3] === 0) continue;

        // 檢查 8 鄰域是否接觸透明背景（涵蓋斜角抗鋸齒像素）
        let touchesTransparent = false;
        for (let dy = -1; dy <= 1 && !touchesTransparent; dy++) {
          const ny = y + dy;
          if (ny < box.y0 || ny >= box.y1) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < box.x0 || nx >= box.x1) continue;
            if (data[(ny * imgWidth + nx) * 4 + 3] === 0) {
              touchesTransparent = true;
              break;
            }
          }
        }

        if (!touchesTransparent) continue;

        const r = data[pIdx];
        const g = data[pIdx + 1];
        const b = data[pIdx + 2];
        const min = Math.min(r, g, b);
        const max = Math.max(r, g, b);
        const avg = (r + g + b) / 3;
        const sat = max - min;

        // 低飽和度的亮灰／泛白外緣像素直接移除
        if (sat <= 38 && avg >= clearThreshold) {
          toClear.push(pIdx);
        } else if (pass === 2 && sat <= 32 && avg >= 65 && avg < clearThreshold) {
          // 黑框與白底混合出的中灰邊緣：壓暗回黑框色調，避免關燈後在深色背景發白
          toDarken.push(pIdx);
        }
      }
    }

    for (let i = 0; i < toClear.length; i++) {
      data[toClear[i] + 3] = 0;
    }
    for (let i = 0; i < toDarken.length; i++) {
      const idx = toDarken[i];
      data[idx] = Math.round(data[idx] * 0.3);
      data[idx + 1] = Math.round(data[idx + 1] * 0.3);
      data[idx + 2] = Math.round(data[idx + 2] * 0.3);
    }
  }
}

/** 計算去背後實際非透明內容的最小包圍盒 */
function measureTightBounds(data: Uint8ClampedArray, imgWidth: number, box: Box): Box {
  let minX = box.x1;
  let minY = box.y1;
  let maxX = box.x0;
  let maxY = box.y0;
  let found = false;

  for (let y = box.y0; y < box.y1; y++) {
    for (let x = box.x0; x < box.x1; x++) {
      if (data[(y * imgWidth + x) * 4 + 3] > 0) {
        found = true;
        if (x < minX) minX = x;
        if (x + 1 > maxX) maxX = x + 1;
        if (y < minY) minY = y;
        if (y + 1 > maxY) maxY = y + 1;
      }
    }
  }

  if (!found) {
    return box;
  }
  return { x0: minX, y0: minY, x1: maxX, y1: maxY };
}
