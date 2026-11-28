import localforage from 'localforage';
import type { PetState } from '../types/pet';

const STORAGE_KEY = 'retro_pixel_pet_state_v1';

/**
 * 使用 IndexedDB (透過 localforage) 封裝遊戲存檔，
 * 避免 iOS Safari 在長時間未開啟時自動清除 localStorage。
 */
export class StorageService {
  private store: LocalForage;

  constructor() {
    this.store = localforage.createInstance({
      name: 'RetroPixelPetDB',
      storeName: 'pet_save_store',
      driver: [localforage.INDEXEDDB, localforage.WEBSQL, localforage.LOCALSTORAGE],
      description: '16-bit 復古像素電子雞遊戲存檔'
    });
  }

  /** 讀取存檔；若尚未有存檔或讀取失敗則回傳 null */
  async load(): Promise<PetState | null> {
    try {
      const data = await this.store.getItem<PetState>(STORAGE_KEY);
      if (!data || typeof data.lastSaved !== 'number') {
        return null;
      }
      return data;
    } catch (err) {
      console.warn('[StorageService] 讀取存檔失敗，將使用預設狀態:', err);
      return null;
    }
  }

  /** 寫入存檔至 IndexedDB */
  async save(state: PetState): Promise<void> {
    try {
      await this.store.setItem(STORAGE_KEY, { ...state });
    } catch (err) {
      console.warn('[StorageService] 寫入存檔失敗:', err);
    }
  }

  /** 清除存檔（開發除錯或重置用） */
  async clear(): Promise<void> {
    try {
      await this.store.removeItem(STORAGE_KEY);
    } catch (err) {
      console.warn('[StorageService] 清除存檔失敗:', err);
    }
  }
}
