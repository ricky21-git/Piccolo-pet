import Phaser from 'phaser';
import type { PetManager } from '../core/PetManager';
import {
  OUTFIT_RESOLUTION,
  OUTFIT_SHEET_LAYOUT,
  PET_RUNTIME_BOTTOM_PAD
} from '../data/outfitSheetLayout';
import {
  getOutfitConfig,
  getOutfitAssetUrl,
  OUTFIT_CONFIGS,
  outfitHasFrame,
  type OutfitId,
  type OutfitSheetGroup
} from '../data/outfits';

/** 換裝廣播事件（game.events），payload 為 OutfitId */
export const OUTFIT_CHANGED_EVENT = 'outfit-changed';

/** 狗狗本體 texture key 對應的服裝圖集群組 */
const PET_TEXTURE_GROUP: Record<string, OutfitSheetGroup> = {
  pet: 'main',
  pet_extra: 'extra'
};

/** 在 PreloadScene.preload() 中呼叫：載入 10 套服裝圖集 */
export function preloadOutfitSheets(scene: Phaser.Scene): void {
  for (const outfit of OUTFIT_CONFIGS) {
    if (!outfit.textureKey) continue;
    for (const group of ['main', 'extra'] as const) {
      const layout = OUTFIT_SHEET_LAYOUT[group];
      scene.load.spritesheet(outfit.textureKey[group], getOutfitAssetUrl(outfit.id, group), {
        frameWidth: layout.frameWidth,
        frameHeight: layout.frameHeight
      });
    }
  }
}

/** 在 PreloadScene.create() 中呼叫：服裝材質改用 NEAREST 濾鏡保持像素銳利 */
export function finalizeOutfitSheets(scene: Phaser.Scene): void {
  for (const outfit of OUTFIT_CONFIGS) {
    if (!outfit.textureKey) continue;
    for (const key of [outfit.textureKey.main, outfit.textureKey.extra]) {
      if (scene.textures.exists(key)) {
        scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
  }
}

/**
 * 狗狗換裝圖層：
 * - 服裝圖是「穿好衣服的整隻狗」，影格索引與 pet / pet_extra 完全一致
 * - 每次渲染前（PRE_RENDER）同步狗狗本體的影格、位置、縮放、翻轉、角度、透明度、色調與可見度，
 *   所以各場景既有的 play() / setFrame() / setTexture() / tween 都不用改
 * - 穿著時用 cameraFilter 讓鏡頭略過本體（不改 visible / alpha，點擊判定與既有邏輯不受影響）
 * - 該服裝缺少某個姿勢時，自動顯示原本狗狗
 */
export class OutfitLayer {
  private readonly overlay: Phaser.GameObjects.Sprite;
  private outfitId: OutfitId = 'none';
  private petHidden = false;
  private unsubscribe?: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly pet: Phaser.GameObjects.Sprite,
    petManager?: PetManager
  ) {
    this.overlay = scene.add.sprite(pet.x, pet.y, pet.texture.key, pet.frame.name).setVisible(false);

    scene.events.on(Phaser.Scenes.Events.PRE_RENDER, this.sync, this);
    scene.game.events.on(OUTFIT_CHANGED_EVENT, this.setOutfit, this);
    if (petManager) {
      this.unsubscribe = petManager.subscribe((state) => this.setOutfit(state.currentOutfit));
    }

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
  }

  /** 目前穿著的服裝 */
  get current(): OutfitId {
    return this.outfitId;
  }

  setOutfit(id: OutfitId): void {
    const next = getOutfitConfig(id).id;
    if (next === this.outfitId) return;
    this.outfitId = next;
    this.sync();
  }

  /** 每次渲染前把狗狗本體的狀態複製到服裝圖層 */
  private sync(): void {
    const pet = this.pet;
    const overlay = this.overlay;
    if (!pet.active || !overlay.active) return;

    const outfit = getOutfitConfig(this.outfitId);
    const group = PET_TEXTURE_GROUP[pet.texture.key];
    const frame = Number(pet.frame.name);
    const key = outfit.textureKey && group ? outfit.textureKey[group] : null;

    const canWear =
      key !== null &&
      group !== undefined &&
      Number.isInteger(frame) &&
      outfitHasFrame(outfit.id, group, frame) &&
      this.scene.textures.exists(key);

    if (!canWear) {
      overlay.setVisible(false);
      this.showPet();
      return;
    }

    if (overlay.texture.key !== key || overlay.frame.name !== String(frame)) {
      overlay.setTexture(key, frame);
    }

    // 錨點對齊：狗狗本體影格的內容底部置中，對應服裝影格的 (中心, 底部基準線)。
    // 服裝圖以 OUTFIT_RESOLUTION 倍解析度輸出，本體影格上的位移需換算成服裝圖像素，顯示時再放大回來
    const layout = OUTFIT_SHEET_LAYOUT[group];
    const fw = pet.frame.width;
    const fh = pet.frame.height;
    const ow = overlay.frame.width;
    const oh = overlay.frame.height;
    const dX = (pet.originX * fw - fw / 2) * OUTFIT_RESOLUTION;
    const dY = (pet.originY * fh - (fh - PET_RUNTIME_BOTTOM_PAD)) * OUTFIT_RESOLUTION;
    overlay.setOrigin((ow / 2 + dX) / ow, (oh - layout.bottomPad + dY) / oh);

    overlay.setPosition(pet.x, pet.y);
    overlay.setScale(pet.scaleX / OUTFIT_RESOLUTION, pet.scaleY / OUTFIT_RESOLUTION);
    overlay.setRotation(pet.rotation);
    overlay.setFlip(pet.flipX, pet.flipY);
    overlay.setAlpha(pet.alpha);
    overlay.setVisible(pet.visible);
    overlay.setScrollFactor(pet.scrollFactorX, pet.scrollFactorY);
    overlay.setBlendMode(pet.blendMode);
    overlay.setDepth(pet.depth + 0.001);
    overlay.tintFill = pet.tintFill;
    overlay.setTint(pet.tintTopLeft, pet.tintTopRight, pet.tintBottomLeft, pet.tintBottomRight);

    this.hidePet();
  }

  /**
   * 隱藏狗狗本體：裁切成 0×0 讓它畫不出任何像素。
   * 不能用 cameraFilter / visible / alpha 0，因為 Phaser 的點擊判定會用 willRender() 略過這些物件，
   * 穿上衣服後就摸不到狗狗了；裁切則保留原本的點擊範圍，換影格時也會自動沿用。
   */
  private hidePet(): void {
    if (this.petHidden) return;
    this.petHidden = true;
    this.pet.setCrop(0, 0, 0, 0);
  }

  private showPet(): void {
    if (!this.petHidden) return;
    this.petHidden = false;
    this.pet.setCrop();
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.scene.events.off(Phaser.Scenes.Events.PRE_RENDER, this.sync, this);
    this.scene.game.events.off(OUTFIT_CHANGED_EVENT, this.setOutfit, this);
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    if (this.pet.active) this.showPet();
    if (this.overlay.active) this.overlay.destroy();
  }
}

/** 便利函式：為場景中的狗狗精靈掛上換裝圖層 */
export function attachOutfitLayer(
  scene: Phaser.Scene,
  pet: Phaser.GameObjects.Sprite
): OutfitLayer {
  const petManager = scene.registry.get('petManager') as PetManager | undefined;
  return new OutfitLayer(scene, pet, petManager);
}
