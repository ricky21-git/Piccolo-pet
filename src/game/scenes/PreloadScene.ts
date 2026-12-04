import Phaser from 'phaser';
import { bindResponsiveCamera, GAME_HEIGHT, GAME_WIDTH } from '../config';
import {
  ENCOUNTER_CONFIGS,
  getEncounterAssetUrl,
  getEncounterTextureKey
} from '../../data/encounters';
import { registerTransparentSpriteSheet } from '../../utils/SpriteProcessor';
import { finalizeOutfitSheets, preloadOutfitSheets } from '../../managers/OutfitManager';
import { ROOM_THEMES } from '../../data/rooms';
import { DOG_GIFTS, getDogGiftAssetPath, getDogGiftTextureKey } from '../../data/dogGifts';

/** 節日活動貼圖 [key, 路徑] */
const HOLIDAY_TEXTURES: ReadonlyArray<[string, string]> = [
  ['xmas_tree', 'assets/holiday/christmas_tree.png'],
  ['xmas_gift', 'assets/holiday/gift_box.png']
];

/** 房間丟玩具追逐用的玩具貼圖 [key, 路徑]（見 scripts/process_toys.py） */
const TOY_TEXTURES: ReadonlyArray<[string, string]> = [
  ['toy_squeaky_bone', 'assets/toys/squeaky_bone.png'],
  // 狗狗主動叼來的小禮物
  ...DOG_GIFTS.map((g): [string, string] => [getDogGiftTextureKey(g.id), getDogGiftAssetPath(g.id)])
];

/**
 * 預載場景：
 * 1. 載入 pet_sheet.png 與 items_sheet.png
 * 2. 透過離屏 Canvas 自動將純白背景 (RGB > 240) 去背並裁切為 Sprite Sheet
 * 3. 建立寵物各狀態動畫，完成後切換至 RoomScene
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super({ key: 'PreloadScene' });
  }

  preload(): void {
    bindResponsiveCamera(this);
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    // 簡易復古像素載入條
    const barBg = this.add.rectangle(cx, cy, 220, 22, 0x2c304b).setStrokeStyle(3, 0xf8e7b5);
    const barFill = this.add.rectangle(cx - 104, cy, 0, 14, 0x7bd88f).setOrigin(0, 0.5);
    const loadingText = this.add
      .text(cx, cy - 28, 'LOADING PET...', {
        fontFamily: '"Courier New", monospace',
        fontSize: '14px',
        color: '#f8e7b5',
        fontStyle: 'bold'
      })
      .setOrigin(0.5);

    this.load.on('progress', (value: number) => {
      barFill.width = 208 * value;
    });

    this.load.on('complete', () => {
      barBg.destroy();
      barFill.destroy();
      loadingText.destroy();
    });

    // 載入原始白底素材圖
    this.load.image('pet_raw', 'assets/pet_sheet.png');
    this.load.image('pet_extra_raw', 'assets/pet_extra_sheet.png');
    this.load.image('items_raw', 'assets/items_sheet.png');
    this.load.image('beds_raw', 'assets/beds_sheet.png');

    // 載入戶外散步遭遇角色圖檔（使用 BASE_URL 確保子路徑部署與 PWA precache 正常）
    for (const encounter of ENCOUNTER_CONFIGS) {
      this.load.image(getEncounterTextureKey(encounter.id), getEncounterAssetUrl(encounter.id));
    }

    // 載入 10 套服裝圖集（已離線去白底並與 pet / pet_extra 影格對齊，見 scripts/process_outfits.py）
    preloadOutfitSheets(this);

    // 載入狗狗障礙賽 16-bit 像素素材
    const agilityKeys = ['tunnel', 'seesaw_base', 'seesaw_plank', 'hoop', 'hurdle', 'weave_pole'];
    for (const key of agilityKeys) {
      this.load.image(`agility_${key}`, `assets/agility/${key}.png`);
    }

    // 載入 16-bit 像素風格房間背景圖
    for (const room of ROOM_THEMES) {
      if (room.textureKey && room.assetPath) {
        this.load.image(room.textureKey, room.assetPath);
      }
    }

    // 節日活動素材（聖誕樹與聖誕禮物，見 scripts/process_christmas.py）
    for (const [key, path] of [...HOLIDAY_TEXTURES, ...TOY_TEXTURES]) {
      this.load.image(key, path);
    }
  }

  create(): void {
    // 1. 自動去背並依空白線精準裁切寵物動作表 (2 欄 x 4 列，腳底對齊)
    registerTransparentSpriteSheet(this, {
      sourceKey: 'pet_raw',
      targetKey: 'pet',
      cols: 2,
      rows: 4,
      whiteThreshold: 225,
      verticalAlign: 'bottom'
    });

    // 1.5 自動去背並裁切擴充動作表 (2 欄 x 2 列：握手 / 翻肚肚 / 背影 / 墨鏡)
    registerTransparentSpriteSheet(this, {
      sourceKey: 'pet_extra_raw',
      targetKey: 'pet_extra',
      cols: 2,
      rows: 2,
      whiteThreshold: 240,
      verticalAlign: 'bottom'
    });

    // 2. 自動去背並依空白線精準裁切互動道具表 (2 欄 x 3 列，置中對齊)
    registerTransparentSpriteSheet(this, {
      sourceKey: 'items_raw',
      targetKey: 'items',
      cols: 2,
      rows: 3,
      whiteThreshold: 225,
      verticalAlign: 'center'
    });

    // 3. 自動去背並依空白線精準裁切 4 款 16-bit 像素小窩表 (2 欄 x 2 列，底部對齊)
    registerTransparentSpriteSheet(this, {
      sourceKey: 'beds_raw',
      targetKey: 'beds',
      cols: 2,
      rows: 2,
      whiteThreshold: 225,
      verticalAlign: 'bottom'
    });

    // 3.5 將遭遇角色貼圖設為 NEAREST 濾鏡，保持 16-bit 像素銳利邊緣
    for (const encounter of ENCOUNTER_CONFIGS) {
      const key = getEncounterTextureKey(encounter.id);
      if (this.textures.exists(key)) {
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }

    // 3.6 服裝圖集同樣使用 NEAREST 濾鏡
    finalizeOutfitSheets(this);

    // 3.7 障礙賽與房間背景素材套用 NEAREST 濾鏡維持 16-bit 銳利像素邊緣
    for (const key of ['tunnel', 'seesaw_base', 'seesaw_plank', 'hoop', 'hurdle', 'weave_pole']) {
      const texKey = `agility_${key}`;
      if (this.textures.exists(texKey)) {
        this.textures.get(texKey).setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
    for (const room of ROOM_THEMES) {
      if (room.textureKey && this.textures.exists(room.textureKey)) {
        this.textures.get(room.textureKey).setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
    for (const [key] of [...HOLIDAY_TEXTURES, ...TOY_TEXTURES]) {
      if (this.textures.exists(key)) {
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }

    // 4. 建立寵物動畫
    this.createPetAnimations();

    // 5. 進入寵物房間主場景
    this.scene.start('RoomScene');
  }

  private createPetAnimations(): void {
    // 正常待機：Frame 0 (閉嘴), Frame 1 (吐舌開心)
    this.anims.create({
      key: 'pet-idle',
      frames: this.anims.generateFrameNumbers('pet', { frames: [0, 1] }),
      frameRate: 2.2,
      repeat: -1
    });

    // 睡覺：Frame 4 (閉眼), Frame 5 (冒 Zzz)
    this.anims.create({
      key: 'pet-sleep',
      frames: this.anims.generateFrameNumbers('pet', { frames: [4, 5] }),
      frameRate: 1.4,
      repeat: -1
    });

    // 委屈 / 肚子餓：Frame 6
    this.anims.create({
      key: 'pet-sad',
      frames: [{ key: 'pet', frame: 6 }],
      frameRate: 1,
      repeat: -1
    });

    // 生病 / 虛弱：Frame 7
    this.anims.create({
      key: 'pet-sick',
      frames: [{ key: 'pet', frame: 7 }],
      frameRate: 1,
      repeat: -1
    });
  }
}
