"""
將 raw_agility/ 下由 Gemini 生成的 16-bit 像素風障礙賽素材（純白背景），
進行四邊界 Flood-Fill 去白底 + 內部封閉白洞清理（如跳圈中間、跨欄下方、支架內）+ 邊緣去白毛邊 + 緊密裁切，
輸出為透明 PNG 至 public/assets/agility/。
"""

from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_agility"
OUT_DIR = ROOT / "public" / "assets" / "agility"

# 每個素材的輸出目標最大寬/高，以及是否清除內部封閉純白孔洞
ASSETS = [
    {"name": "tunnel", "max_dim": 220, "clear_inner_white": False},
    {"name": "seesaw_base", "max_dim": 120, "clear_inner_white": True},
    {"name": "seesaw_plank", "max_dim": 240, "clear_inner_white": False},
    {"name": "hoop", "max_dim": 200, "clear_inner_white": True},
    {"name": "hurdle", "max_dim": 180, "clear_inner_white": True},
    {"name": "weave_pole", "max_dim": 180, "clear_inner_white": False},
]

PADDING_PX = 2


def is_bg_pixel(r: int, g: int, b: int, threshold: int = 232, max_sat: int = 26) -> bool:
    mn = min(r, g, b)
    mx = max(r, g, b)
    return mn >= threshold and (mx - mn) <= max_sat


def remove_background(img: Image.Image, clear_inner_white: bool) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # 1. 四邊界 BFS Flood-Fill 去白底
    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def push_if_bg(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a == 0 or is_bg_pixel(r, g, b):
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

    # 2. 若物件內含透空結構（跳圈內洞、跨欄桿下、支架內），清除較大面積的內部純白封閉區塊
    if clear_inner_white:
        inner_vis = bytearray(w * h)
        for y in range(h):
            for x in range(w):
                idx = y * w + x
                if inner_vis[idx]:
                    continue
                r, g, b, a = px[x, y]
                if a == 0 or not is_bg_pixel(r, g, b, threshold=236, max_sat=20):
                    continue
                # 找出連通白塊
                comp: list[tuple[int, int]] = []
                cq: deque[tuple[int, int]] = deque([(x, y)])
                inner_vis[idx] = 1
                while cq:
                    cx, cy = cq.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            nidx = ny * w + nx
                            if not inner_vis[nidx]:
                                nr, ng, nb, na = px[nx, ny]
                                if na > 0 and is_bg_pixel(nr, ng, nb, threshold=236, max_sat=20):
                                    inner_vis[nidx] = 1
                                    cq.append((nx, ny))
                # 只清除面積夠大的純白背景洞（保護白色紅白條紋小高光）
                if len(comp) >= max(45, (w * h) // 400):
                    for cx, cy in comp:
                        px[cx, cy] = (0, 0, 0, 0)

    # 3. 兩輪邊緣 Defringe，清掉抗鋸齒灰白毛邊並保持硬邊
    for pass_i in range(2):
        clear_thr = 135 if pass_i == 0 else 155
        to_clear: list[tuple[int, int]] = []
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
                avg = (r + g + b) / 3
                sat = max(r, g, b) - min(r, g, b)
                if sat <= 36 and avg >= clear_thr:
                    to_clear.append((x, y))
        for cx, cy in to_clear:
            px[cx, cy] = (0, 0, 0, 0)

    return rgba


def tight_crop_and_resize(img: Image.Image, max_dim: int) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    scale = min(1.0, max_dim / max(cw, ch))
    if scale < 1.0:
        nw = max(1, round(cw * scale))
        nh = max(1, round(ch * scale))
        cropped = cropped.resize((nw, nh), Image.Resampling.NEAREST)
    out = Image.new("RGBA", (cropped.width + PADDING_PX * 2, cropped.height + PADDING_PX * 2), (0, 0, 0, 0))
    out.paste(cropped, (PADDING_PX, PADDING_PX))
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for spec in ASSETS:
        src = RAW_DIR / f"{spec['name']}.png"
        if not src.exists():
            print(f"[SKIP] Missing {src}")
            continue
        img = Image.open(src)
        cleaned = remove_background(img, spec["clear_inner_white"])
        final = tight_crop_and_resize(cleaned, spec["max_dim"])
        dst = OUT_DIR / f"{spec['name']}.png"
        final.save(dst, "PNG")
        print(f"[OK] {dst} ({final.size[0]}x{final.size[1]})")


if __name__ == "__main__":
    main()
