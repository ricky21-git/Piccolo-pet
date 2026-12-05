"""
一次性服裝圖處理腳本：raw_outfits/ 11 張穿衣羅威納全姿勢圖 → public/assets/outfits/

每張原始圖是「穿好衣服的整隻狗」重繪版，共 12 個姿勢，依閱讀順序（由上而下、由左而右）
對應原本的寵物影格：
  pet_sheet.png       (2 欄 x 4 列) frame 0~7：站立、吐舌、吃飯、走路愛心、睡覺、睡覺Zzz、委屈坐、趴下
  pet_extra_sheet.png (2 欄 x 2 列) frame 0~3：握手、翻肚肚、背影、墨鏡
由於各張圖排版（2 欄 / 3 欄混排）不一致，這裡不做等分裁切，而是：

1. 四邊界 BFS Flood-Fill 去白底（只移除與外框相連的白色，保護白條紋、頭帶、骨頭等內部亮色）
   + 2 輪 Defringe 去除 JPEG 白毛邊，alpha 僅 0 / 255 保持 16-bit 銳利硬邊
2. 以 1/4 解析度連通區塊偵測每隻狗，愛心 / Zzz / 肉骨頭等小配件併入最近的狗
3. 依列分群 + 由左而右排序，得到 12 個姿勢
4. 每個姿勢先以身體高度縮放到與原始影格同尺寸，再用遮罩 IoU 搜尋最佳縮放與位移，
   讓穿衣狗狗與原本狗狗精準重疊
5. 以「原始影格內容底部置中」為錨點，輸出統一格尺寸的 spritesheet，並產生
   src/data/outfitSheetLayout.ts 供遊戲端計算 origin 對齊

用法：python scripts/process_outfits.py [--preview]
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_outfits"
OUT_DIR = ROOT / "public" / "assets" / "outfits"
LAYOUT_TS = ROOT / "src" / "data" / "outfitSheetLayout.ts"
PREVIEW_DIR = ROOT / "raw_outfits" / "_preview"

# 原始寵物圖集（與 PreloadScene 的 registerTransparentSpriteSheet 設定一致）
PET_MAIN = {"file": ROOT / "public/assets/pet_sheet.png", "threshold": 225, "count": 8}
PET_EXTRA = {"file": ROOT / "public/assets/pet_extra_sheet.png", "threshold": 240, "count": 4}
RUNTIME_PAD = 12  # SpriteProcessor 輸出時底部留白
# 輸出解析度：狗狗在遊戲中約以原圖 0.4 倍顯示，存成一半解析度不損失可見細節，
# 又能以全彩 PNG 保留舌頭 / 愛心等小面積顏色（不做調色盤量化）
OUTPUT_RESOLUTION = 0.5

# 10 套服裝：id → 原始檔名（第 8 套蘇格蘭格紋採用重出的乾淨版本 qkncr0）
OUTFITS = [
    ("bandana", "Gemini_Generated_Image_d8znh1d8znh1d8zn (8).jpg"),
    ("raincoat", "Gemini_Generated_Image_d8znh1d8znh1d8zn (7).jpg"),
    ("sailor", "Gemini_Generated_Image_d8znh1d8znh1d8zn (6).jpg"),
    ("sporty", "Gemini_Generated_Image_d8znh1d8znh1d8zn (5).jpg"),
    ("harness", "Gemini_Generated_Image_d8znh1d8znh1d8zn (4).jpg"),
    ("bee", "Gemini_Generated_Image_d8znh1d8znh1d8zn (3).jpg"),
    ("dino", "Gemini_Generated_Image_d8znh1d8znh1d8zn (2).jpg"),
    ("tartan", "Gemini_Generated_Image_qkncr0qkncr0qknc.jpg"),
    ("space", "Gemini_Generated_Image_d8znh1d8znh1d8zn (1).jpg"),
    ("royal", "Gemini_Generated_Image_d8znh1d8znh1d8zn.jpg"),
    # 聖誕帽：由 Gemini（Antigravity）依 12 姿勢參考圖重繪，原圖 848x1264 以 NEAREST 放大 2 倍
    ("santa", "santa.png"),
    # 跨年派對帽：使用者以 Gemini 依 raw_outfits/pose_reference.png 重繪（純白底 PNG）
    ("partyhat", "partyhat.png"),
    # 第二波 10 套：使用者以 Gemini 依 raw_outfits/pose_reference.png 重繪（2 欄 x 6 列、純白底）
    ("aloha", "aloha.jpg"),
    ("knit", "knit.jpg"),
    ("denim", "denim.jpg"),
    ("lifevest", "lifevest.jpg"),
    ("soccer", "soccer.jpg"),
    ("firefighter", "firefighter.jpg"),
    ("frog", "frog.jpg"),
    ("wizard", "wizard_fixed.png"),  # 左欄站姿腳底與吃飯帽尖只隔 2px，往上移 24px 分開
    ("velvet", "velvet.jpg"),
    ("pumpkin", "pumpkin.jpg"),
]

# 偵測順序 → 全域姿勢索引（0~7 = pet_sheet，8~11 = pet_extra_sheet；None = 略過重複圖）
# 未列出的服裝為標準閱讀順序 0~11。以下三張經人工逐格確認：
FRAME_ORDER: dict[str, list[int | None]] = {
    # 睡覺 / 睡覺Zzz 排在走路愛心前面，且委屈坐重複畫了 2 張（略過第 2 張）
    "raincoat": [0, 1, 2, 4, 5, 3, 6, None, 7, 8, 9, 10, 11],
    # 少了委屈坐（6）與趴下（7）
    "harness": [0, 1, 2, 3, 4, 5, 8, 9, 10, 11],
    # 少了翻肚肚（extra 1 = 全域 9）
    "dino": [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11],
}

OUTFIT_THRESHOLD = 232

# 腳底貼地：這些服裝對齊後若腳底高於原本狗狗的腳底（地面基準線）超過 FEET_SNAP_TOLERANCE px，
# 就整格往下移到貼齊地面。聖誕帽讓身體高度量測偏大、狗狗被縮小，站姿腳底會浮起來
FEET_SNAP_OUTFITS = {"santa"}
FEET_SNAP_TOLERANCE = 2

# 帽頂補圓：Gemini 畫的聖誕版站姿帽頂是平的、最上面直接是紅色沒有描邊，看起來像被切掉。
# 偵測頂端連續的「紅色開頂」欄位，往上補一個小圓頂（沿用該欄最上面的紅色）並加深色描邊
HAT_DOME_OUTFITS = {"santa"}
HAT_DOME_MIN_RUN = 8
HAT_OUTLINE_RGBA = (30, 4, 8, 255)

# 邊緣光暈判定：這批 16-bit 像素狗都有深色描邊（約 #1b1d2e），緊貼透明區的像素應該很暗；
# 偏亮（亮度 > FRINGE_LUMA）且低飽和（max-min < FRINGE_SAT）的邊緣像素是 JPEG 壓縮在輪廓外
# 產生的灰白光暈，逐輪剝除直到碰到深色描邊。棕色毛、黃雨衣、粉紅愛心等高飽和色不受影響。
FRINGE_LUMA = 105
FRINGE_SAT = 55
RAW_FRINGE_PASSES = 4


def is_fringe_color(r: int, g: int, b: int) -> bool:
    return 0.299 * r + 0.587 * g + 0.114 * b > FRINGE_LUMA and max(r, g, b) - min(r, g, b) < FRINGE_SAT
BLOCK = 4


# ==================== 去白底 ====================


class Mask:
    """去背後的影像：RGB bytes + 前景遮罩 bytearray（1 = 保留）"""

    def __init__(self, path: Path, threshold: int):
        im = Image.open(path).convert("RGB")
        self.w, self.h = im.size
        self.rgb = im.tobytes()
        self.fg = bytearray(b"\x01") * (self.w * self.h)
        self._remove_background(threshold)
        self._defringe(RAW_FRINGE_PASSES)

    def _is_bg(self, i: int, threshold: int) -> bool:
        p = i * 3
        r, g, b = self.rgb[p], self.rgb[p + 1], self.rgb[p + 2]
        mn = min(r, g, b)
        return mn >= threshold and max(r, g, b) - mn <= 26

    def _remove_background(self, threshold: int) -> None:
        w, h, fg = self.w, self.h, self.fg
        rgb = self.rgb
        stack: list[int] = []
        for x in range(w):
            stack.append(x)
            stack.append((h - 1) * w + x)
        for y in range(h):
            stack.append(y * w)
            stack.append(y * w + w - 1)
        while stack:
            i = stack.pop()
            if not fg[i]:
                continue
            p = i * 3
            r, g, b = rgb[p], rgb[p + 1], rgb[p + 2]
            mn = r if r < g else g
            mn = mn if mn < b else b
            mx = r if r > g else g
            mx = mx if mx > b else b
            if mn < threshold or mx - mn > 26:
                continue
            fg[i] = 0
            x = i % w
            if x > 0:
                stack.append(i - 1)
            if x < w - 1:
                stack.append(i + 1)
            if i >= w:
                stack.append(i - w)
            if i < (h - 1) * w:
                stack.append(i + w)

    def _defringe(self, passes: int) -> None:
        w, h, fg, rgb = self.w, self.h, self.fg, self.rgb
        for _ in range(passes):
            kill = []
            for y in range(1, h - 1):
                row = y * w
                for x in range(1, w - 1):
                    i = row + x
                    if not fg[i]:
                        continue
                    if fg[i - 1] and fg[i + 1] and fg[i - w] and fg[i + w]:
                        continue
                    p = i * 3
                    if is_fringe_color(rgb[p], rgb[p + 1], rgb[p + 2]):
                        kill.append(i)
            if not kill:
                break
            for i in kill:
                fg[i] = 0


# ==================== 偵測各姿勢 ====================


def detect_frames(m: Mask) -> list[dict]:
    """回傳依閱讀順序排列的姿勢：{bbox:(x0,y0,x1,y1), labels:set, body:(x0,y0,x1,y1)}"""
    bw, bh = math.ceil(m.w / BLOCK), math.ceil(m.h / BLOCK)
    counts = [0] * (bw * bh)
    for y in range(m.h):
        brow = (y // BLOCK) * bw
        row = y * m.w
        for x in range(m.w):
            if m.fg[row + x]:
                counts[brow + x // BLOCK] += 1
    blocks = bytearray(1 if c >= 2 else 0 for c in counts)

    labels = [0] * (bw * bh)
    comps: list[dict] = []
    for start in range(bw * bh):
        if not blocks[start] or labels[start]:
            continue
        lab = len(comps) + 1
        labels[start] = lab
        stack = [start]
        x0 = y0 = 10**9
        x1 = y1 = -1
        n = 0
        while stack:
            i = stack.pop()
            n += 1
            bx, by = i % bw, i // bw
            x0, x1 = min(x0, bx), max(x1, bx)
            y0, y1 = min(y0, by), max(y1, by)
            for dy in (-1, 0, 1):
                ny = by + dy
                if ny < 0 or ny >= bh:
                    continue
                for dx in (-1, 0, 1):
                    nx = bx + dx
                    if nx < 0 or nx >= bw:
                        continue
                    j = ny * bw + nx
                    if blocks[j] and not labels[j]:
                        labels[j] = lab
                        stack.append(j)
        comps.append({"label": lab, "n": n, "bbox": (x0, y0, x1 + 1, y1 + 1)})

    if not comps:
        return []
    max_n = max(c["n"] for c in comps)
    dogs = [c for c in comps if c["n"] >= max_n * 0.18]
    smalls = [c for c in comps if c["n"] < max_n * 0.18 and c["n"] >= 3]

    frames = [
        {"labels": {d["label"]}, "bbox": d["bbox"], "body": d["bbox"], "groups": []} for d in dogs
    ]

    def gap(a, b):
        dx = max(0, a[0] - b[2], b[0] - a[2])
        dy = max(0, a[1] - b[3], b[1] - a[3])
        return math.hypot(dx, dy)

    def assign_cost(g, body):
        # 愛心、Zzz 位在狗狗上方或旁邊；只有肉骨頭會落在腳邊，而且緊貼自己的狗。
        # 配件中心落在某隻狗身體下 1/4 以下、又沒有貼著那隻狗時，多半是下一列狗的配件，提高成本
        d = gap(g, body)
        cy = (g[1] + g[3]) / 2
        if d > 3 and cy > body[3] - (body[3] - body[1]) * 0.25:
            d = d * 3 + 10
        return d

    # 先把彼此相鄰的小配件併成一組（例如 Zzz 的三個字母、成串愛心），再整組分配，
    # 避免單一字母被誤分到隔壁列的狗
    groups: list[dict] = []
    for sm in smalls:
        merged = None
        for g in groups:
            if gap(sm["bbox"], g["bbox"]) <= 8:
                merged = g
                break
        if merged:
            merged["labels"].add(sm["label"])
            b, sb = merged["bbox"], sm["bbox"]
            merged["bbox"] = (min(b[0], sb[0]), min(b[1], sb[1]), max(b[2], sb[2]), max(b[3], sb[3]))
        else:
            groups.append({"labels": {sm["label"]}, "bbox": sm["bbox"]})

    for g in groups:
        best = min(frames, key=lambda f: assign_cost(g["bbox"], f["body"]))
        if gap(g["bbox"], best["body"]) > 40:  # 1/4 解析度下 40 格 = 160px，太遠視為雜點
            continue
        best["labels"] |= g["labels"]
        best["groups"].append(g)
        b, sb = best["bbox"], g["bbox"]
        best["bbox"] = (min(b[0], sb[0]), min(b[1], sb[1]), max(b[2], sb[2]), max(b[3], sb[3]))

    # 依列分群：以垂直中心落在目前列範圍內判定同列
    frames.sort(key=lambda f: (f["body"][1] + f["body"][3]) / 2)
    rows: list[list[dict]] = []
    for f in frames:
        cy = (f["body"][1] + f["body"][3]) / 2
        if rows:
            r = rows[-1]
            top = sum(g["body"][1] for g in r) / len(r)
            bot = sum(g["body"][3] for g in r) / len(r)
            if top <= cy <= bot:
                r.append(f)
                continue
        rows.append([f])
    ordered = [f for r in rows for f in sorted(r, key=lambda g: g["body"][0])]

    for f in ordered:
        f["block_labels"] = labels
        f["bw"] = bw
    return ordered


def scale_frame_coords(f: dict) -> None:
    f["bbox"] = tuple(v * BLOCK for v in f["bbox"])
    f["body"] = tuple(v * BLOCK for v in f["body"])


def recompute_bbox(f: dict) -> None:
    b = f["body"]
    for g in f["groups"]:
        gb = g["bbox"]
        b = (min(b[0], gb[0]), min(b[1], gb[1]), max(b[2], gb[2]), max(b[3], gb[3]))
    f["bbox"] = b


# 會帶有分離配件的姿勢：吃飯（肉骨頭）、走路（愛心）、睡覺 Zzz、背影（搖尾巴動態線）
ACCESSORY_POSES = {2, 3, 5, 10}


def _move_group(src: dict, dst: dict | None, g: dict) -> None:
    src["groups"].remove(g)
    src["labels"] -= g["labels"]
    if dst is not None:
        dst["groups"].append(g)
        dst["labels"] |= g["labels"]


def fix_accessories_by_pose(by_pose: dict[int, dict]) -> None:
    """依姿勢語意修正配件歸屬（座標仍為 1/4 區塊單位）：
    1. 不該有配件的姿勢（站立、吐舌、委屈坐…）身上的零碎小區塊，改歸最近的配件姿勢，太遠就丟棄
    2. 走路愛心（3）的愛心在頭部上方；落在走路狗身體下半部的是下一列睡覺狗（5）的 Zzz"""

    def gap(a, b):
        dx = max(0, a[0] - b[2], b[0] - a[2])
        dy = max(0, a[1] - b[3], b[1] - a[3])
        return math.hypot(dx, dy)

    targets = {gi: f for gi, f in by_pose.items() if gi in ACCESSORY_POSES}
    for gi, f in by_pose.items():
        if gi in ACCESSORY_POSES or not f["groups"]:
            continue
        for g in list(f["groups"]):
            best = min(targets.values(), key=lambda t: gap(g["bbox"], t["body"]), default=None)
            if best is not None and gap(g["bbox"], best["body"]) <= 40:
                _move_group(f, best, g)
            else:
                _move_group(f, None, g)
        recompute_bbox(f)
    for t in targets.values():
        recompute_bbox(t)

    run, sleep_z = by_pose.get(3), by_pose.get(5)
    if not run or not sleep_z:
        return
    mid = (run["body"][1] + run["body"][3]) / 2
    moving = [g for g in run["groups"] if (g["bbox"][1] + g["bbox"][3]) / 2 > mid]
    for g in moving:
        _move_group(run, sleep_z, g)
    if moving:
        recompute_bbox(run)
        recompute_bbox(sleep_z)


def crop_frame(m: Mask, f: dict) -> Image.Image:
    """裁出單一姿勢 RGBA（只保留屬於該姿勢的連通區塊像素，alpha 僅 0 / 255）"""
    x0, y0, x1, y1 = f["bbox"]
    x1, y1 = min(x1, m.w), min(y1, m.h)
    labels, bw, keep = f["block_labels"], f["bw"], f["labels"]
    out = bytearray((x1 - x0) * (y1 - y0) * 4)
    k = 0
    for y in range(y0, y1):
        brow = (y // BLOCK) * bw
        row = y * m.w
        for x in range(x0, x1):
            i = row + x
            if m.fg[i] and labels[brow + x // BLOCK] in keep:
                p = i * 3
                out[k] = m.rgb[p]
                out[k + 1] = m.rgb[p + 1]
                out[k + 2] = m.rgb[p + 2]
                out[k + 3] = 255
            k += 4
    img = Image.frombytes("RGBA", (x1 - x0, y1 - y0), bytes(out))
    bbox = img.getbbox()
    return img.crop(bbox) if bbox else img


def body_height(m_frame: dict) -> int:
    return m_frame["body"][3] - m_frame["body"][1]


# ==================== IoU 對齊 ====================


def mask_rows(img: Image.Image, grid: int) -> tuple[list[int], int, int]:
    """將 RGBA alpha 降採樣成每列一個 int bitmask"""
    w, h = math.ceil(img.width / grid), math.ceil(img.height / grid)
    small = img.split()[3].resize((w, h), Image.BOX)
    px = small.tobytes()
    rows = []
    for y in range(h):
        v = 0
        for x in range(w):
            if px[y * w + x] >= 96:
                v |= 1 << x
        rows.append(v)
    return rows, w, h


def best_shift(orig_rows, out_rows, guess_x, guess_y, radius):
    """在 guess ± radius 內找使 IoU 最大的位移（單位 = grid）"""
    a = sum(r.bit_count() for r in orig_rows)
    b = sum(r.bit_count() for r in out_rows)
    best = (-1.0, guess_x, guess_y)
    M = radius + abs(guess_x) + 64
    shifted_orig = [r << M for r in orig_rows]
    for sy in range(guess_y - radius, guess_y + radius + 1):
        for sx in range(guess_x - radius, guess_x + radius + 1):
            inter = 0
            for oy, r in enumerate(out_rows):
                ty = oy + sy
                if 0 <= ty < len(shifted_orig):
                    inter += ((r << (M + sx)) & shifted_orig[ty]).bit_count()
            iou = inter / max(1, a + b - inter)
            if iou > best[0]:
                best = (iou, sx, sy)
    return best


def align(orig_img: Image.Image, out_img: Image.Image, base_scales: list[float]):
    """回傳 (iou, scaled_img, px, py)：px/py 為縮放後服裝圖左上角相對原始影格左上角的位移"""
    best = None
    o4, _, _ = mask_rows(orig_img, 4)
    o2, _, _ = mask_rows(orig_img, 2)
    candidates = sorted({round(b * f, 4) for b in base_scales for f in (0.85, 0.9, 0.94, 0.97, 1.0, 1.03, 1.06, 1.1, 1.15, 1.2, 1.25)})
    for s in candidates:
        scaled = out_img.resize(
            (max(1, round(out_img.width * s)), max(1, round(out_img.height * s))), Image.NEAREST
        )
        # 初始猜測：底部置中對齊
        gx = (orig_img.width - scaled.width) / 2
        gy = orig_img.height - scaled.height
        r4, _, _ = mask_rows(scaled, 4)
        iou, sx, sy = best_shift(o4, r4, round(gx / 4), round(gy / 4), 8)
        r2, _, _ = mask_rows(scaled, 2)
        iou, sx2, sy2 = best_shift(o2, r2, sx * 2, sy * 2, 3)
        if best is None or iou > best[0]:
            best = (iou, scaled, sx2 * 2, sy2 * 2)
    return best


# ==================== 封閉殘留白底 ====================


# 封閉白區最小面積（原始圖集像素單位）：避開眼睛高光、墨鏡反光等單一像素格的純白
MIN_POCKET_PX = 40
# 重疊度低於此值的姿勢（形狀與原圖差太多），原始輪廓不可靠，不做封閉白底判斷
MIN_IOU_FOR_POCKET = 0.7


# 坐姿（委屈坐、握手）的腿與地面之間常有殘留白底，且這兩格沒有骨頭等白色配件
SITTING_POSES = {6, 8}


def remove_enclosed_background(
    scaled: Image.Image,
    ref_img: Image.Image | None,
    px: int,
    py: int,
    lower_band_only: bool = False,
) -> tuple[Image.Image, int]:
    """移除被腿 / 身體圍住、Flood-Fill 碰不到的殘留白底。

    純看顏色無法區分白底與刻意畫的白色（運動頭帶、骨頭、墨鏡反光都是純白），
    所以以「同姿勢原始狗狗輪廓」為依據：頭帶、骨頭、墨鏡、肉骨頭都在原始輪廓內，
    腳與腳之間的殘留白底則在原始輪廓外（原圖該處透明）。
    條件：近白且接近純白（平均最低通道 ≥ 245，可排除水手服偏灰的白條紋）、
    且過半像素落在原始輪廓外。ref_img 為 None 時視為全部在輪廓外（用於清理原始圖集本身）。

    lower_band_only=True 為坐姿補充規則：不看原始輪廓，改以「位在畫面下方 30%（腿與地面之間）
    且非常接近純白（平均 ≥ 248）」判定，處理服裝圖腿部位置與原圖略有差異而漏掉的白色三角空隙。
    """
    w, h = scaled.size
    data = bytearray(scaled.tobytes())
    if ref_img is None:
        ref_a, rw, rh = b"", 0, 0
    else:
        ref_a = ref_img.split()[3].tobytes()
        rw, rh = ref_img.size
    seen = bytearray(w * h)

    def bg_like(i: int) -> bool:
        q = i * 4
        if data[q + 3] < 128:
            return False
        r, g, b = data[q], data[q + 1], data[q + 2]
        mn = min(r, g, b)
        return mn >= 232 and max(r, g, b) - mn <= 26

    removed = 0
    for start in range(w * h):
        if seen[start] or not bg_like(start):
            continue
        seen[start] = 1
        stack = [start]
        region = []
        while stack:
            i = stack.pop()
            region.append(i)
            x = i % w
            for j in (i - 1 if x > 0 else -1, i + 1 if x < w - 1 else -1, i - w, i + w):
                if 0 <= j < w * h and not seen[j] and bg_like(j):
                    seen[j] = 1
                    stack.append(j)
        if len(region) < MIN_POCKET_PX:
            continue
        mean_min = sum(min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) for i in region) / len(region)
        if lower_band_only:
            cy = sum(i // w for i in region) / len(region)
            if mean_min >= 248 and cy > h * 0.7:
                for i in region:
                    data[i * 4 + 3] = 0
                removed += len(region)
            continue
        if mean_min < 245:
            continue
        outside = 0
        for i in region:
            rx, ry = i % w + px, i // w + py
            if not (0 <= rx < rw and 0 <= ry < rh) or ref_a[ry * rw + rx] < 128:
                outside += 1
        if outside / len(region) >= 0.5:
            for i in region:
                data[i * 4 + 3] = 0
            removed += len(region)
    return Image.frombytes("RGBA", (w, h), bytes(data)), removed


# ==================== 主流程 ====================


def _is_hat_red(c: tuple) -> bool:
    r, g, b, a = c
    return a >= 128 and r > 120 and g < 90 and b < 100


def round_flat_hat_top(img: Image.Image) -> tuple[Image.Image, int]:
    """找出內容最上緣連續頂端是紅色（沒有描邊）的欄位，往上補圓頂與描邊。回傳 (新圖, 往上加高的像素)。"""
    w, h = img.size
    px = img.load()
    bbox = img.getbbox()
    if not bbox:
        return img, 0
    # 每欄最上面的不透明像素；只看內容上緣 6 px 內（帽頂），避免動到其他地方
    tops: dict[int, int] = {}
    for x in range(w):
        for y in range(h):
            if px[x, y][3] >= 128:
                if y <= bbox[1] + 6 and _is_hat_red(px[x, y]):
                    tops[x] = y
                break
    runs, cur = [], []
    for x in sorted(tops):
        if cur and x != cur[-1] + 1:
            runs.append(cur)
            cur = []
        cur.append(x)
    if cur:
        runs.append(cur)
    runs = [r for r in runs if len(r) >= HAT_DOME_MIN_RUN]
    if not runs:
        return img, 0

    patches = []
    max_rise = 0
    for run in runs:
        x0, x1 = run[0], run[-1]
        c = (x0 + x1) / 2
        half = max(1.0, (x1 - x0 + 1) / 2)
        dome = max(2, min(8, round(len(run) * 0.1)))
        for x in run:
            t = (x - c) / half
            rise = round(dome * math.sqrt(max(0.0, 1 - t * t)))
            # 圓頂 + 1 px 描邊
            patches.append((x, tops[x], rise))
            max_rise = max(max_rise, rise + 1 - (tops[x] - bbox[1]))
    grow = max(0, max_rise - bbox[1])
    out = Image.new("RGBA", (w, h + grow), (0, 0, 0, 0))
    out.paste(img, (0, grow))
    o = out.load()
    for x, top, rise in patches:
        top += grow
        fill = o[x, top]
        for k in range(1, rise + 1):
            o[x, top - k] = fill
        o[x, top - rise - 1] = HAT_OUTLINE_RGBA
    # 圓頂兩側的階梯補描邊（相鄰欄高度差 > 1 時把側邊也描起來）
    for x, top, rise in patches:
        top += grow
        y_top = top - rise - 1
        for nx in (x - 1, x + 1):
            if 0 <= nx < out.width:
                for y in range(y_top + 1, top):
                    if o[nx, y][3] < 128:
                        o[nx, y] = HAT_OUTLINE_RGBA
    return out, grow


def load_reference(spec) -> list[Image.Image]:
    m = Mask(spec["file"], spec["threshold"])
    frames = detect_frames(m)
    assert len(frames) == spec["count"], f"{spec['file'].name}: 偵測到 {len(frames)} 格"
    for f in frames:
        scale_frame_coords(f)
    refs = []
    for f in frames:
        # 原始圖集本身也可能有封閉白色空隙（例如委屈坐的前腳之間），先挖掉，
        # 服裝圖對應位置的殘留白底才會被判定為「在輪廓外」
        crop, removed = remove_enclosed_background(crop_frame(m, f), None, 0, 0)
        if removed:
            print(f"   🧹 原始圖集 {spec['file'].name} 移除封閉白色空隙 {removed} px")
        refs.append((crop, body_height(f)))
    return refs


def main() -> None:
    preview = "--preview" in sys.argv
    detect_only = "--detect" in sys.argv
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    print("讀取原始寵物圖集…")
    ref_main = load_reference(PET_MAIN)
    ref_extra = load_reference(PET_EXTRA)
    refs = ref_main + ref_extra  # 全域索引 0~11

    placed: dict[str, list] = {}
    report = []
    for oid, fname in OUTFITS:
        path = RAW_DIR / fname
        m = Mask(path, OUTFIT_THRESHOLD)
        frames = detect_frames(m)
        print(f"[{oid}] {fname}: 偵測到 {len(frames)} 個姿勢")
        if detect_only:
            continue

        order = FRAME_ORDER.get(oid, list(range(12)))
        if len(order) != len(frames):
            raise SystemExit(f"[{oid}] 偵測到 {len(frames)} 個姿勢，但 FRAME_ORDER 有 {len(order)} 筆")
        pairs = [(gi, f) for gi, f in zip(order, frames) if gi is not None]
        fix_accessories_by_pose({gi: f for gi, f in pairs})
        for _, f in pairs:
            scale_frame_coords(f)
        # pet_sheet 與 pet_extra_sheet 原圖繪製比例不同，縮放中位數需分組計算
        group_ratios = {"main": [], "extra": []}
        for gi, f in pairs:
            group_ratios["main" if gi < 8 else "extra"].append(refs[gi][1] / max(1, body_height(f)))
        result = [None] * 12
        for gi, f in pairs:
            ref_img, _ = refs[gi]
            crop = crop_frame(m, f)
            base = refs[gi][1] / max(1, body_height(f))
            # 同時嘗試該格自己的比例與同組（main / extra）中位數比例（披風會讓身體高度失準）
            ratios = sorted(group_ratios["main" if gi < 8 else "extra"])
            med = ratios[len(ratios) // 2]
            iou, scaled, px, py = align(ref_img, crop, [base, med])
            # 少數姿勢面向與原圖相反（如墨鏡、翻肚肚），鏡像後明顯更貼合時採用鏡像，
            # 遊戲端才能沿用原本的 flipX 邏輯
            mirrored = align(ref_img, crop.transpose(Image.FLIP_LEFT_RIGHT), [base, med])
            if mirrored[0] > iou + 0.08:
                print(f"   ↔ {oid} 姿勢 {gi} 面向相反，已鏡像（IoU {iou:.2f} → {mirrored[0]:.2f}）")
                iou, scaled, px, py = mirrored
            removed = 0
            if iou >= MIN_IOU_FOR_POCKET:
                scaled, removed = remove_enclosed_background(scaled, ref_img, px, py)
            if gi in SITTING_POSES:
                scaled, extra_removed = remove_enclosed_background(scaled, None, 0, 0, lower_band_only=True)
                removed += extra_removed
            if removed:
                print(f"   🧹 {oid} 姿勢 {gi} 移除封閉殘留白底 {removed} px")
            if oid in FEET_SNAP_OUTFITS:
                bbox = scaled.getbbox()
                # 錨點 = 原始影格內容底部；內容底部相對錨點的位置 = -rh + py + bbox 底
                feet_gap = ref_img.height - (py + (bbox[3] if bbox else scaled.height))
                if feet_gap > FEET_SNAP_TOLERANCE:
                    print(f"   ⬇ {oid} 姿勢 {gi} 腳底浮起 {feet_gap} px，往下貼齊地面")
                    py += feet_gap
            if oid in HAT_DOME_OUTFITS:
                scaled, grown = round_flat_hat_top(scaled)
                if grown:
                    py -= grown
                    print(f"   🎅 {oid} 姿勢 {gi} 帽頂補圓 {grown} px")
            result[gi] = (scaled, px, py, ref_img.width, ref_img.height)
            report.append((oid, gi, round(iou, 3)))
        placed[oid] = result
        print(f"   IoU：{[r[2] for r in report if r[0] == oid]}")

    if detect_only:
        return

    # 錨點座標：原始影格內容底部置中 = (0, 0)；計算各群組所需格尺寸
    groups = {"main": range(0, 8), "extra": range(8, 12)}
    layout = {}
    for gname, idxs in groups.items():
        half_w, above, below = 0, 0, 0
        for oid in placed:
            for gi in idxs:
                r = placed[oid][gi]
                if not r:
                    continue
                scaled, px, py, rw, rh = r
                left = -rw / 2 + px
                top = -rh + py
                half_w = max(half_w, abs(left), abs(left + scaled.width))
                above = max(above, -top)
                below = max(below, top + scaled.height)
        # 全解析度格尺寸取偶數，縮成一半時格線才會對齊
        def even(v: float) -> int:
            n = math.ceil(v)
            return n + (n % 2)

        bottom_pad = even(max(RUNTIME_PAD, math.ceil(below) + 2))
        fw = even(2 * math.ceil(half_w) + 4)
        fh = even(math.ceil(above) + bottom_pad + 2)
        layout[gname] = {"frameWidth": fw, "frameHeight": fh, "bottomPad": bottom_pad}

    missing_map = {}
    for oid in placed:
        for gname, idxs, cols, rows in (("main", range(0, 8), 2, 4), ("extra", range(8, 12), 2, 2)):
            L = layout[gname]
            fw, fh, bp = L["frameWidth"], L["frameHeight"], L["bottomPad"]
            sheet = Image.new("RGBA", (fw * cols, fh * rows), (0, 0, 0, 0))
            for local, gi in enumerate(idxs):
                r = placed[oid][gi]
                if not r:
                    missing_map.setdefault(oid, {}).setdefault(gname, []).append(local)
                    continue
                scaled, px, py, rw, rh = r
                cx = (local % cols) * fw + fw / 2
                base_y = (local // cols) * fh + fh - bp
                dx = round(cx - rw / 2 + px)
                dy = round(base_y - rh + py)
                sheet.alpha_composite(scaled, (dx, dy))
            out = OUT_DIR / f"outfit_{oid}_{gname}.png"
            small = save_downscaled_png(sheet, out)
            print(f"輸出 {out.relative_to(ROOT)} ({small.width}x{small.height})")

    out_layout = {
        g: {k: int(v * OUTPUT_RESOLUTION) for k, v in L.items()} for g, L in layout.items()
    }
    ts = [
        "// 由 scripts/process_outfits.py 自動產生，請勿手動修改",
        "",
        "/** 服裝 spritesheet 格尺寸與底部基準線（輸出像素；錨點 = 原始影格內容底部置中） */",
        f"export const OUTFIT_SHEET_LAYOUT = {json.dumps(out_layout, indent=2)} as const;",
        "",
        "/** 服裝圖相對原始寵物圖集的解析度（遊戲端需放大 1 / OUTFIT_RESOLUTION 倍） */",
        f"export const OUTFIT_RESOLUTION = {OUTPUT_RESOLUTION};",
        "",
        "/** 原始寵物影格輸出時的底部留白（需與 SpriteProcessor 一致） */",
        f"export const PET_RUNTIME_BOTTOM_PAD = {RUNTIME_PAD};",
        "",
        "/** 各服裝缺少的影格（缺少時該姿勢顯示原本狗狗） */",
        f"export const OUTFIT_MISSING_FRAMES: Record<string, {{ main?: number[]; extra?: number[] }}> = {json.dumps(missing_map, indent=2)};",
        "",
    ]
    LAYOUT_TS.write_text("\n".join(ts), encoding="utf-8")
    print(f"輸出 {LAYOUT_TS.relative_to(ROOT)}")

    low = [r for r in report if r[2] < 0.6]
    if low:
        print("⚠️ IoU 偏低的影格：", low)

    if preview:
        PREVIEW_DIR.mkdir(exist_ok=True)
        build_preview(placed, refs, layout)


def strip_edge_fringe(img: Image.Image, passes: int) -> Image.Image:
    """縮圖後再剝一輪邊緣灰白像素（BOX 平均會把殘餘光暈與描邊混成中間灰）"""
    w, h = img.size
    data = bytearray(img.tobytes())
    for _ in range(passes):
        kill = []
        for y in range(h):
            for x in range(w):
                q = (y * w + x) * 4
                if data[q + 3] < 128:
                    continue
                edge = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if not (0 <= nx < w and 0 <= ny < h) or data[(ny * w + nx) * 4 + 3] < 128:
                        edge = True
                        break
                if edge and is_fringe_color(data[q], data[q + 1], data[q + 2]):
                    kill.append(q)
        if not kill:
            break
        for q in kill:
            data[q + 3] = 0
    return Image.frombytes("RGBA", (w, h), bytes(data))


def save_downscaled_png(sheet: Image.Image, out: Path) -> Image.Image:
    """縮成 OUTPUT_RESOLUTION（Pillow 對 RGBA 以預乘 alpha 做 BOX 平均，不會混入透明黑邊），
    再把 alpha 二值化成 0 / 255 保持 16-bit 硬邊；存成全彩 PNG 保留原本顏色"""
    size = (round(sheet.width * OUTPUT_RESOLUTION), round(sheet.height * OUTPUT_RESOLUTION))
    small = sheet.resize(size, Image.BOX)
    r, g, b, a = small.split()
    a = a.point(lambda v: 255 if v >= 128 else 0)
    small = Image.merge("RGBA", (r, g, b, a))
    small = strip_edge_fringe(small, passes=1)
    small.save(out, optimize=True)
    return small


def build_preview(placed, refs, layout):
    """每套服裝 12 格與原始狗狗輪廓疊圖比對（紅 = 原始輪廓）"""
    for oid, result in placed.items():
        tiles = []
        for gi in range(12):
            ref_img = refs[gi][0]
            r = result[gi]
            W, H = ref_img.width + 160, ref_img.height + 160
            tile = Image.new("RGBA", (W, H), (235, 235, 235, 255))
            if r:
                scaled, px, py, _, _ = r
                tile.alpha_composite(scaled, (80 + px, 80 + py))
            outline = ref_img.split()[3].point(lambda a: 120 if a else 0)
            red = Image.new("RGBA", ref_img.size, (255, 0, 0, 0))
            red.putalpha(outline)
            tile.alpha_composite(red, (80, 80))
            tiles.append(tile.resize((W // 2, H // 2), Image.NEAREST))
        tw = max(t.width for t in tiles)
        th = max(t.height for t in tiles)
        sheet = Image.new("RGBA", (tw * 4, th * 3), (255, 255, 255, 255))
        for i, t in enumerate(tiles):
            sheet.alpha_composite(t, ((i % 4) * tw, (i // 4) * th))
        sheet.convert("RGB").save(PREVIEW_DIR / f"{oid}.jpg", quality=80)


if __name__ == "__main__":
    main()
