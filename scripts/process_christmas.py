"""
將 Gemini（Antigravity）生成的聖誕節單張素材（純洋紅 #FF00FF 底）去背、裁切並縮放：
- raw_christmas/christmas_tree.png → public/assets/holiday/christmas_tree.png（房間聖誕樹）
- raw_christmas/gift_box.png       → public/assets/holiday/gift_box.png（聖誕禮物）
- raw_christmas/snowman.png        → public/encounters/special_snowman.png（公園遭遇）
- raw_christmas/santa_puppy.png    → public/encounters/special_santa_puppy.png（公園遭遇）

用法：python scripts/process_christmas.py
"""

from pathlib import Path

from PIL import Image

from slice_encounters_wave2 import remove_magenta_background

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_christmas"
PADDING_PX = 2

# (原始檔名, 輸出路徑, 最長邊像素)
JOBS = [
    ("christmas_tree.png", ROOT / "public" / "assets" / "holiday" / "christmas_tree.png", 224),
    ("gift_box.png", ROOT / "public" / "assets" / "holiday" / "gift_box.png", 96),
    ("snowman.png", ROOT / "public" / "encounters" / "special_snowman.png", 192),
    ("santa_puppy.png", ROOT / "public" / "encounters" / "special_santa_puppy.png", 192),
]


def crop_and_resize(img: Image.Image, max_dim: int) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    scale = min(1.0, max_dim / max(cw, ch))
    if scale < 1.0:
        cropped = cropped.resize(
            (max(1, round(cw * scale)), max(1, round(ch * scale))), Image.Resampling.NEAREST
        )
    out = Image.new("RGBA", (cropped.width + PADDING_PX * 2, cropped.height + PADDING_PX * 2), (0, 0, 0, 0))
    out.paste(cropped, (PADDING_PX, PADDING_PX))
    return out


def main() -> None:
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
