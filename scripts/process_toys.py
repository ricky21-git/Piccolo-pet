"""
將 Gemini（Antigravity）生成的房間玩具素材（純洋紅 #FF00FF 底）去背、裁切並縮放：
- raw_toys/squeaky_bone.png → public/assets/toys/squeaky_bone.png（丟玩具追逐：啾啾骨頭）
- raw_toys/gifts/<id>.png    → public/assets/gifts/<id>.png（狗狗主動叼來的小禮物，見 src/data/dogGifts.ts）
- raw_toys/gifts/sheet.png   → 5 欄 × 4 列共 20 格的禮物大圖，依 SHEET_IDS 順序切開後各自輸出

用法：python scripts/process_toys.py
"""

from pathlib import Path

from PIL import Image

from process_christmas import crop_and_resize
from slice_encounters_wave2 import remove_magenta_background

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_toys"

# (原始檔名, 輸出路徑, 最長邊像素)
JOBS = [
    ("squeaky_bone.png", ROOT / "public" / "assets" / "toys" / "squeaky_bone.png", 96),
]
# 狗狗小禮物：raw_toys/gifts 底下有幾張就處理幾張（補圖時直接放進去重跑即可）
for _gift in sorted((RAW_DIR / "gifts").glob("*.png")):
    if _gift.name.startswith("sheet"):
        continue
    JOBS.append((f"gifts/{_gift.name}", ROOT / "public" / "assets" / "gifts" / _gift.name, 64))

GIFT_MAX_DIM = 64
SHEET_COLS, SHEET_ROWS = 5, 4
# 大圖由左到右、由上到下的物品順序（要和 Gemini 提示詞的順序一致）
SHEET_IDS = [
    "sock", "leaf", "pinecone", "acorn", "pebble",
    "rubber_duck", "bottle_cap", "seashell", "mitten", "yarn",
    "dandelion", "mushroom", "biscuit", "ribbon", "old_key",
    "marble", "heart_stone", "star_shard", "gem", "love_letter",
]


def process_gift_sheet() -> None:
    src = RAW_DIR / "gifts" / "sheet.png"
    if not src.exists():
        return
    sheet = Image.open(src).convert("RGB")
    cell_w = sheet.width / SHEET_COLS
    cell_h = sheet.height / SHEET_ROWS
    out_dir = ROOT / "public" / "assets" / "gifts"
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, gift_id in enumerate(SHEET_IDS):
        col, row = i % SHEET_COLS, i // SHEET_COLS
        box = (round(col * cell_w), round(row * cell_h), round((col + 1) * cell_w), round((row + 1) * cell_h))
        cleaned = remove_magenta_background(sheet.crop(box))
        final = crop_and_resize(cleaned, GIFT_MAX_DIM)
        dst = out_dir / f"{gift_id}.png"
        final.save(dst, "PNG", optimize=True)
        print(f"[OK] {dst.relative_to(ROOT)} ({final.size[0]}x{final.size[1]})")


def main() -> None:
    process_gift_sheet()
    for name, dst, max_dim in JOBS:
        src = RAW_DIR / name
        if not src.exists():
            print(f"[SKIP] 找不到 {src}")
            continue
        cleaned = remove_magenta_background(Image.open(src).convert("RGB"))
        final = crop_and_resize(cleaned, max_dim)
        dst.parent.mkdir(parents=True, exist_ok=True)
        final.save(dst, "PNG", optimize=True)
        print(f"[OK] {dst.relative_to(ROOT)} ({final.size[0]}x{final.size[1]})")


if __name__ == "__main__":
    main()
