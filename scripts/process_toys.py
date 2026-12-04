"""
將 Gemini（Antigravity）生成的房間玩具素材（純洋紅 #FF00FF 底）去背、裁切並縮放：
- raw_toys/squeaky_bone.png → public/assets/toys/squeaky_bone.png（丟玩具追逐：啾啾骨頭）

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
