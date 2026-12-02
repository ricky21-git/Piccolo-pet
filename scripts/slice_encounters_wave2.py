"""
將 Gemini 生成的 5×4 公園遭遇擴充合圖（純洋紅 #FF00FF 去背底色），
智慧偵測空白切線並切分為 20 張獨立透明 PNG，輸出至 public/encounters/。
"""

from collections import deque
from pathlib import Path
import sys
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "encounters"

NAMES_5X4 = [
    # Row 1: 5 dogs
    "dog_husky",
    "dog_french_bulldog",
    "dog_dachshund",
    "dog_pug",
    "dog_dalmatian",
    # Row 2: 5 dogs
    "dog_bichon",
    "dog_akita",
    "dog_schnauzer",
    "dog_bernese",
    "dog_maltese",
    # Row 3: 5 critters
    "critter_duckling",
    "critter_frog",
    "critter_bunny",
    "critter_butterfly",
    "critter_raccoon",
    # Row 4: 1 critter + 2 rare + 2 obstacles
    "critter_cat_calico",
    "special_rainbow_bird",
    "special_moon_fox",
    "hazard_mud_puddle",
    "hazard_beehive",
]

MAX_OUT_DIM = 192
PADDING_PX = 2


def is_magenta_bg(r: int, g: int, b: int) -> bool:
    """判斷是否為洋紅 #FF00FF 或其 JPEG 壓縮鄰近背景像素"""
    return r >= 145 and b >= 145 and g <= 130 and (r - g) >= 48 and (b - g) >= 48


def is_magenta_fringe(r: int, g: int, b: int) -> bool:
    """判斷是否為緊貼透明邊緣的洋紅抗鋸齒殘影"""
    return (r - g) >= 24 and (b - g) >= 24 and min(r, b) >= g + 20


def find_smart_splits(img: Image.Image, segments: int, axis: str) -> list[int]:
    w, h = img.size
    px = img.load()
    total = h if axis == "horizontal" else w
    other = w if axis == "horizontal" else h
    points = [0]

    for i in range(1, segments):
        ideal = round(total * i / segments)
        radius = min(70, total // segments // 3)
        min_pos = max(1, ideal - radius)
        max_pos = min(total - 2, ideal + radius)

        counts: list[int] = []
        min_count = other + 1
        for pos in range(min_pos, max_pos + 1):
            non_bg = 0
            for o in range(0, other, 2):
                x = o if axis == "horizontal" else pos
                y = pos if axis == "horizontal" else o
                r, g, b = px[x, y][:3]
                if not is_magenta_bg(r, g, b):
                    non_bg += 1
            counts.append(non_bg)
            if non_bg < min_count:
                min_count = non_bg

        best_pos = ideal
        best_dist = 10**9
        idx = 0
        while idx < len(counts):
            if counts[idx] <= min_count + 1:
                start = idx
                while idx < len(counts) and counts[idx] <= min_count + 1:
                    idx += 1
                mid = min_pos + (start + idx - 1) // 2
                dist = abs(mid - ideal)
                if dist < best_dist:
                    best_dist = dist
                    best_pos = mid
            else:
                idx += 1
        points.append(best_pos)

    points.append(total)
    return points


def remove_magenta_background(cell: Image.Image) -> Image.Image:
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # 1. 四邊界 BFS Flood-Fill 去洋紅底
    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def push_if_bg(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a == 0 or is_magenta_bg(r, g, b):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        push_if_bg(x, 0)
        push_if_bg(x, h - 1)
    for y in range(h):
        push_if_bg(0, y)
        push_if_bg(w - 1, y)

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        if cx > 0:
            push_if_bg(cx - 1, cy)
        if cx + 1 < w:
            push_if_bg(cx + 1, cy)
        if cy > 0:
            push_if_bg(cx, cy - 1)
        if cy + 1 < h:
            push_if_bg(cx, cy + 1)

    # 2. 清除角色內部封閉的洋紅背景孔洞（如腿間、尾巴捲圈內、樹枝間）
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and is_magenta_bg(r, g, b):
                px[x, y] = (0, 0, 0, 0)

    # 3. 兩輪洋紅邊緣去毛邊（Defringe + Despill）
    for _ in range(2):
        to_clear: list[tuple[int, int]] = []
        to_despill: list[tuple[int, int]] = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_trans = False
                for dy in (-1, 0, 1):
                    ny = y + dy
                    if ny < 0 or ny >= h:
                        continue
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx = x + dx
                        if 0 <= nx < w and px[nx, ny][3] == 0:
                            touches_trans = True
                            break
                    if touches_trans:
                        break
                if not touches_trans:
                    continue
                if is_magenta_fringe(r, g, b):
                    avg = (r + g + b) / 3
                    if avg >= 95:
                        to_clear.append((x, y))
                    else:
                        to_despill.append((x, y))
        for cx, cy in to_clear:
            px[cx, cy] = (0, 0, 0, 0)
        for cx, cy in to_despill:
            r, g, b, a = px[cx, cy]
            # 壓暗回黑框色調，消除洋紅暈圈
            m = min(r, g, b)
            px[cx, cy] = (m, m, m, 255)

    return rgba


def tight_crop_and_resize(img: Image.Image) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    scale = min(1.0, MAX_OUT_DIM / max(cw, ch))
    if scale < 1.0:
        nw = max(1, round(cw * scale))
        nh = max(1, round(ch * scale))
        cropped = cropped.resize((nw, nh), Image.Resampling.NEAREST)
    out = Image.new("RGBA", (cropped.width + PADDING_PX * 2, cropped.height + PADDING_PX * 2), (0, 0, 0, 0))
    out.paste(cropped, (PADDING_PX, PADDING_PX))
    return out


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python slice_encounters_wave2.py <path_to_5x4_sheet>")
        sys.exit(1)
    src = Path(sys.argv[1])
    img = Image.open(src).convert("RGB")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    cols, rows = 5, 4
    col_bounds = find_smart_splits(img, cols, "vertical")
    row_bounds = find_smart_splits(img, rows, "horizontal")
    print("Col bounds:", col_bounds)
    print("Row bounds:", row_bounds)

    for r in range(rows):
        for c in range(cols):
            idx = r * cols + c
            name = NAMES_5X4[idx]
            cell = img.crop((col_bounds[c], row_bounds[r], col_bounds[c + 1], row_bounds[r + 1]))
            cleaned = remove_magenta_background(cell)
            final = tight_crop_and_resize(cleaned)
            dst = OUT_DIR / f"{name}.png"
            final.save(dst, "PNG", optimize=True)
            print(f"[OK] {dst.name} ({final.size[0]}x{final.size[1]})")


if __name__ == "__main__":
    main()
