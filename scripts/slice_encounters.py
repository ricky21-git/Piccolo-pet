"""
一次性切割與去背腳本：
將 raw_encounters/ 下的 4 張 16-bit 像素風遭遇角色合成圖（純白背景），
依各自網格切分為 28 張獨立透明 PNG，輸出至 public/encounters/。

特色：
1. 智慧空白切線偵測（避免等分裁切到邊緣像素）
2. 四邊界 BFS Flood-Fill 去白底（保護薩摩耶等白色毛皮內部）
3. 針對有黑框 / 無黑框角色區分 Defringe 門檻，保留 16-bit 銳利硬邊（alpha 僅 0 或 255）
4. 自動裁切多餘空白並以 NEAREST 縮放至適合遊戲與 PWA 快取的精簡尺寸
"""

from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_encounters"
OUT_DIR = ROOT / "public" / "encounters"

# 4 張合成圖的網格設定與對應輸出檔名
SHEETS = [
    {
        "file": "sheet1_dogs6.png",
        "cols": 3,
        "rows": 2,
        "names": [
            "dog_golden_retriever",
            "dog_poodle_black",
            "dog_shiba_inu",
            "dog_jack_russell",
            "dog_samoyed",
            "dog_doberman",
        ],
    },
    {
        "file": "sheet2_critters6.png",
        "cols": 3,
        "rows": 2,
        "names": [
            "critter_squirrel",
            "critter_snail",
            "critter_sparrow",
            "critter_turtle",
            "critter_hedgehog",
            "critter_bat",
        ],
    },
    {
        "file": "sheet3_special8.png",
        "cols": 4,
        "rows": 2,
        "names": [
            "special_fireflies",
            "special_owl",
            "special_maple_spirit",
            "special_sakura_fairy",
            "hazard_grumpy_cat",
            "hazard_trash_can",
            "hazard_sidewalk_gum",
            "hazard_sprinkler",
        ],
    },
    {
        "file": "sheet4_dogs8.png",
        "cols": 4,
        "rows": 2,
        "names": [
            "dog_beagle",
            "dog_greyhound",
            "dog_border_collie",
            "dog_cavalier",
            "dog_german_shepherd",
            "dog_chihuahua",
            "dog_pomeranian",
            "dog_corgi",
        ],
    },
]

# 無黑框或具微光/水花/淺灰邊緣的角色，採用更保守的 Defringe 門檻避免誤傷
GENTLE_DEFRINGE_NAMES = {
    "special_fireflies",
    "special_sakura_fairy",
    "hazard_sidewalk_gum",
    "hazard_sprinkler",
}

# 含封閉背景白洞（例如腿間、噴頭環內、樹枝與爪間）且本身非白毛的角色，額外清除內部純白孔洞
CLEAR_INNER_WHITE_HOLES_NAMES = {
    "dog_greyhound",
    "dog_poodle_black",
    "dog_doberman",
    "hazard_sprinkler",
    "critter_bat",
}

# 輸出最大邊長（以 NEAREST 縮放，兼顧 16-bit 銳利度與 PWA 離線快取體積）
MAX_OUT_DIM = 192
PADDING_PX = 2


def is_bg_pixel(r: int, g: int, b: int, threshold: int = 235, max_sat: int = 22) -> bool:
    mn = min(r, g, b)
    mx = max(r, g, b)
    return mn >= threshold and (mx - mn) <= max_sat


def find_smart_splits(img: Image.Image, segments: int, axis: str) -> list[int]:
    """在理論等分線附近搜尋非背景像素最少的空白帶，取其中點為切線"""
    w, h = img.size
    px = img.load()
    total = h if axis == "horizontal" else w
    other = w if axis == "horizontal" else h
    points = [0]

    for i in range(1, segments):
        ideal = round(total * i / segments)
        radius = min(80, total // segments // 3)
        min_pos = max(1, ideal - radius)
        max_pos = min(total - 2, ideal + radius)

        counts = []
        min_count = float("inf")
        for pos in range(min_pos, max_pos + 1):
            non_bg = 0
            for o in range(0, other, 2):
                x, y = (o, pos) if axis == "horizontal" else (pos, o)
                r, g, b, _ = px[x, y]
                if not is_bg_pixel(r, g, b):
                    non_bg += 1
            counts.append(non_bg)
            if non_bg < min_count:
                min_count = non_bg

        best_pos = ideal
        best_dist = float("inf")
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


def remove_background_hard_edge(
    cell: Image.Image, gentle: bool = False, clear_inner_white: bool = False
) -> Image.Image:
    """四邊界 Flood-Fill 去白底 + 可選內部封閉白洞清理 + 硬邊 Defringe（保留銳利 16-bit 邊緣）"""
    cell = cell.convert("RGBA")
    w, h = cell.size
    px = cell.load()

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a == 0 or is_bg_pixel(r, g, b, threshold=232 if not gentle else 238, max_sat=24 if not gentle else 18):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        if cx > 0:
            try_push(cx - 1, cy)
        if cx + 1 < w:
            try_push(cx + 1, cy)
        if cy > 0:
            try_push(cx, cy - 1)
        if cy + 1 < h:
            try_push(cx, cy + 1)

    # 針對有封閉背景孔洞且無白毛的角色，清除內部純白區塊
    if clear_inner_white:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and is_bg_pixel(r, g, b, threshold=232, max_sat=20):
                    px[x, y] = (0, 0, 0, 0)

    # 針對高解析度原圖（抗鋸齒白邊寬約 3~6px）執行多輪硬邊 Defringe：
    # - 有黑框角色：6 輪積極清掉外圍灰白光暈，再 2 輪將殘留貼邊中灰壓暗回黑框色調（避免夜晚深色背景發白）
    # - 無黑框/微光角色（螢火蟲、櫻花仙子、口香糖、灑水器）：4 輪溫和去白霧，保留粉紅花瓣、水花與人行道灰邊
    passes = 4 if gentle else 6
    clear_avg = 212 if gentle else 140
    clear_sat = 22 if gentle else 38

    def touches_transparent(x: int, y: int) -> bool:
        for dy in (-1, 0, 1):
            ny = y + dy
            if ny < 0 or ny >= h:
                continue
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                nx = x + dx
                if nx < 0 or nx >= w:
                    continue
                if px[nx, ny][3] == 0:
                    return True
        return False

    for p in range(passes):
        to_clear: list[tuple[int, int]] = []
        # 有黑框角色前幾輪稍寬鬆、後幾輪精細收邊
        step_avg = clear_avg if gentle else (130 if p < 2 else 145 if p < 4 else 160)
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if not touches_transparent(x, y):
                    continue
                sat = max(r, g, b) - min(r, g, b)
                avg = (r + g + b) / 3
                if sat <= clear_sat and avg >= step_avg:
                    to_clear.append((x, y))

        if not to_clear:
            break
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    # 有黑框角色額外做 2 輪「貼邊中灰壓暗」：把黑框與白底混合出的中灰邊緣壓回深色外框，夜晚背景零白邊
    if not gentle:
        for _ in range(2):
            to_darken: list[tuple[int, int]] = []
            for y in range(h):
                for x in range(w):
                    r, g, b, a = px[x, y]
                    if a == 0:
                        continue
                    if not touches_transparent(x, y):
                        continue
                    sat = max(r, g, b) - min(r, g, b)
                    avg = (r + g + b) / 3
                    if sat <= 34 and 50 <= avg < 165:
                        to_darken.append((x, y))
            for x, y in to_darken:
                r, g, b, a = px[x, y]
                px[x, y] = (int(r * 0.25), int(g * 0.25), int(b * 0.25), 255)

    # 確保所有保留的前景像素 alpha 為 255（硬邊）
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and a < 255:
                px[x, y] = (r, g, b, 255)

    return cell


def trim_and_resize(img: Image.Image) -> Image.Image:
    """緊密裁切透明空白，加 2px 安全留白並以 NEAREST 等比縮放"""
    bbox = img.getbbox()
    if not bbox:
        return img
    cropped = img.crop(bbox)
    cw, ch = cropped.size

    # 先以 NEAREST 縮放至最大邊長 MAX_OUT_DIM（若超過才縮）
    scale = min(1.0, (MAX_OUT_DIM - PADDING_PX * 2) / max(cw, ch))
    if scale < 1.0:
        nw = max(1, round(cw * scale))
        nh = max(1, round(ch * scale))
        cropped = cropped.resize((nw, nh), Image.Resampling.NEAREST)
    else:
        nw, nh = cw, ch

    out = Image.new("RGBA", (nw + PADDING_PX * 2, nh + PADDING_PX * 2), (0, 0, 0, 0))
    out.paste(cropped, (PADDING_PX, PADDING_PX))
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    generated: list[tuple[str, str, int, int, int]] = []

    for sheet in SHEETS:
        src_path = RAW_DIR / sheet["file"]
        img = Image.open(src_path).convert("RGBA")
        cols = sheet["cols"]
        rows = sheet["rows"]
        col_bounds = find_smart_splits(img, cols, "vertical")
        row_bounds = find_smart_splits(img, rows, "horizontal")

        idx = 0
        for r in range(rows):
            for c in range(cols):
                name = sheet["names"][idx]
                idx += 1
                box = (col_bounds[c], row_bounds[r], col_bounds[c + 1], row_bounds[r + 1])
                cell = img.crop(box)
                clean = remove_background_hard_edge(
                    cell,
                    gentle=(name in GENTLE_DEFRINGE_NAMES),
                    clear_inner_white=(name in CLEAR_INNER_WHITE_HOLES_NAMES),
                )
                final_img = trim_and_resize(clean)

                out_path = OUT_DIR / f"{name}.png"
                final_img.save(out_path, format="PNG", optimize=True)
                size_kb = out_path.stat().st_size
                generated.append((sheet["file"], out_path.name, final_img.width, final_img.height, size_kb))

    total_bytes = sum(item[4] for item in generated)
    print(f"Done! Generated {len(generated)} PNG files in {OUT_DIR} (total {total_bytes / 1024:.1f} KB)")
    for src, fname, w, h, sz in generated:
        print(f"  [{src}] -> {fname:28s} {w:3d}x{h:3d}  ({sz / 1024:4.1f} KB)")


if __name__ == "__main__":
    main()
