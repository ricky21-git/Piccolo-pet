import localforage from 'localforage';
import type { AlbumPhoto } from '../types/pet';

const ALBUM_KEY = 'album_photos_v1';
/** 相簿最多保留幾張（每張約 30～60 KB） */
export const ALBUM_MAX_PHOTOS = 30;

/**
 * 📸 狗狗相簿：照片另存在獨立的 IndexedDB 儲存區，
 * 不放進 PetState，讓存檔碼維持輕量（匯出／匯入存檔碼不含照片）。
 */
export class PhotoAlbumService {
  private store: LocalForage;

  constructor() {
    this.store = localforage.createInstance({
      name: 'RetroPixelPetDB',
      storeName: 'pet_album_store',
      driver: [localforage.INDEXEDDB, localforage.WEBSQL, localforage.LOCALSTORAGE],
      description: '狗狗相簿照片'
    });
  }

  /** 讀取全部照片（新 → 舊） */
  async list(): Promise<AlbumPhoto[]> {
    try {
      const data = await this.store.getItem<AlbumPhoto[]>(ALBUM_KEY);
      if (!Array.isArray(data)) return [];
      return data
        .filter((p) => p && typeof p.id === 'string' && typeof p.dataUrl === 'string' && typeof p.at === 'number')
        .sort((a, b) => b.at - a.at);
    } catch (err) {
      console.warn('[PhotoAlbumService] 讀取相簿失敗:', err);
      return [];
    }
  }

  /** 新增一張照片；已滿時回傳 false 不寫入 */
  async add(photo: AlbumPhoto): Promise<boolean> {
    const photos = await this.list();
    if (photos.length >= ALBUM_MAX_PHOTOS) return false;
    try {
      await this.store.setItem(ALBUM_KEY, [photo, ...photos]);
      return true;
    } catch (err) {
      console.warn('[PhotoAlbumService] 儲存照片失敗:', err);
      return false;
    }
  }

  async remove(id: string): Promise<void> {
    const photos = await this.list();
    try {
      await this.store.setItem(
        ALBUM_KEY,
        photos.filter((p) => p.id !== id)
      );
    } catch (err) {
      console.warn('[PhotoAlbumService] 刪除照片失敗:', err);
    }
  }
}
