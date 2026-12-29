"""
窗外的風景：天空、遠山、近處的小鎮，三層分開畫，左右接得起來（可以一直捲）。

滑動房間時三層走的速度不一樣（roomView.ts）：越遠的越像跟著你走，窗戶才像一個洞，看得到外面。
白天、黃昏、晚上是同一個地方，只有顏色和燈不一樣。

輸出 public/pixel-house/view/<day|dusk|night>.png（夏天）和 <…>-<spring|autumn|winter>.png：160 × 144，由上到下是天空、遠山、近處（各 48 高）；
post-1～3.png：廚房｜客廳｜臥室｜浴室中間的隔牆，26 × 282。
"""
import math
import os
import random

from PIL import Image

from kit import CLEAR, ROOT, Cv, hx

W, H = 160, 48

PALS = {
    "day": {
        "sky": ["#8fc6ea", "#a5d3ee", "#bfe3f6", "#d8effa", "#ecf7f6"],
        "cloud": "#ffffff", "cloud2": "#e2f0f8",
        "mt1": "#a9c9dc", "mt2": "#93b8cf", "snow": "#f4fafc", "mt3": "#9cc7bb",
        "h1": "#a6d391", "h2": "#8bc27d", "h3": "#74ae69", "h1hi": "#bce0a4",
        "t1": "#5f9b58", "t2": "#4b8249", "t3": "#7fba6a", "trunk": "#8a6248",
        "wall": "#fbf1dc", "wall2": "#e8d8ba", "roof": "#d9705f", "roof2": "#b9574b", "roofb": "#7f9fc2", "roofb2": "#6786ab",
        "win": "#8fb6d0", "door": "#9a6a45", "path": "#ecdcb6", "fence": "#fdf6e6", "lamp": "#7a6a62", "bulb": "#fdf6e6",
    },
    "dusk": {
        "sky": ["#c98fae", "#e6a19d", "#f4b48f", "#f9cd98", "#fce3b1"],
        "cloud": "#fbd9c4", "cloud2": "#eab0a4",
        "mt1": "#b98aa8", "mt2": "#a27798", "snow": "#f6cfc0", "mt3": "#97808f",
        "h1": "#a99f72", "h2": "#8c8c66", "h3": "#74795c", "h1hi": "#c9b27c",
        "t1": "#66704f", "t2": "#505a45", "t3": "#87835a", "trunk": "#6b4a3c",
        "wall": "#f0c9a4", "wall2": "#d8a98a", "roof": "#b8574f", "roof2": "#954541", "roofb": "#8b7c9c", "roofb2": "#726587",
        "win": "#ffe08a", "door": "#7d5240", "path": "#dcb58a", "fence": "#ecc9a8", "lamp": "#5d4a48", "bulb": "#ffe9a6",
    },
    "night": {
        "sky": ["#1f2850", "#27315d", "#2e3866", "#374375", "#435087"],
        "cloud": "#46538a", "cloud2": "#3c4a80",
        "mt1": "#333f6d", "mt2": "#2b3660", "snow": "#5a69a0", "mt3": "#27335a",
        "h1": "#25344c", "h2": "#1f2c42", "h3": "#192438", "h1hi": "#2f415c",
        "t1": "#1d2c3c", "t2": "#16222f", "t3": "#2a3d4b", "trunk": "#1a2028",
        "wall": "#4a5480", "wall2": "#3c456e", "roof": "#3a3158", "roof2": "#2e274a", "roofb": "#2f3b66", "roofb2": "#263056",
        "win": "#ffd97a", "door": "#2a2b48", "path": "#36446a", "fence": "#4a5682", "lamp": "#232842", "bulb": "#fff1b8",
    },
}
PALS = {k: {n: ([hx(c) for c in v] if isinstance(v, list) else hx(v)) for n, v in p.items()} for k, p in PALS.items()}
# 松樹跟闊葉樹分開：換季時松樹還是綠的
for _p in PALS.values():
    _p.update(p1=_p["t1"], p2=_p["t2"], t4=_p["t1"], t5=_p["t2"], t6=_p["t3"], snowy=False)

# 四季：只寫白天的顏色，黃昏和晚上照那時候的光調（夏天就是上面原本的）。t4～t6 是另一種樹的顏色
SEASONS = {
    "spring": {
        "h1": "#b9dd9a", "h2": "#a2cf8b", "h3": "#8cc07a", "h1hi": "#d3ecb4", "mt3": "#b3d4bd",
        "t1": "#f2a9bd", "t2": "#dd8aa6", "t3": "#fbd3dd", "t4": "#7fba6a", "t5": "#69a35c", "t6": "#a6d68c",
    },
    "autumn": {
        "h1": "#d9c07a", "h2": "#c4a560", "h3": "#b08d50", "h1hi": "#ead79a", "mt3": "#c0b487",
        "t1": "#dd8a3e", "t2": "#bd6a30", "t3": "#f0b45c", "t4": "#c9573d", "t5": "#a34432", "t6": "#e07f55", "p1": "#64895a", "p2": "#4f7048",
    },
    "winter": {
        "h1": "#f6fafd", "h2": "#e2ecf4", "h3": "#edf4f9", "h1hi": "#ffffff", "mt1": "#c3d5e2", "mt2": "#aac1d2", "mt3": "#d2e0ea",
        "t1": "#e6eff6", "t2": "#b7c9d8", "t3": "#ffffff", "t4": "#e6eff6", "t5": "#b7c9d8", "t6": "#ffffff", "p1": "#6c9080", "p2": "#55776a",
        "path": "#dbe6ee",
    },
}


def lit(c, scene, snow=False):
    """白天的顏色 → 黃昏、晚上看起來的樣子"""
    if scene == "day":
        return c
    if snow:
        # 雪會反光：黃昏偏粉、晚上偏藍，都比草地亮
        to, k, dim = ((246, 178, 160), 0.5, 0.98) if scene == "dusk" else ((84, 104, 172), 0.66, 0.5)
    else:
        to, k, dim = ((214, 138, 104), 0.36, 0.86) if scene == "dusk" else ((44, 56, 104), 0.62, 0.5)
    return tuple(min(255, round(v * dim * (1 - k) + t * k)) for v, t in zip(c[:3], to)) + (255,)


def pal(scene, season="summer"):
    p = dict(PALS[scene])
    for n, c in SEASONS.get(season, {}).items():
        p[n] = lit(hx(c), scene, season == "winter" and n not in ("p1", "p2"))
    p["snowy"] = season == "winter"
    p["cap"] = lit(hx("#ffffff"), scene, True)
    return p


BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def wrap(cv, x, y, w, h, c):
    """畫方塊，超出右邊的接回左邊"""
    for i in range(w):
        cv.rect((x + i) % W, y, 1, h, c)


def sky(p, name):
    cv = Cv(W, H)
    n = len(p["sky"])
    for y in range(H):
        t = y / (H - 9) * (n - 1)
        i = min(int(t), n - 1)
        f = t - i
        for x in range(W):
            # 顏色交界的地方用網點，不會一條一條
            up = i + 1 < n and max(0.0, (f - 0.55) / 0.45) * 16 > BAYER[y % 4][x % 4]
            cv.px(x, y, p["sky"][i + 1 if up else i])
    if name == "night":
        rnd = random.Random(7)
        for _ in range(46):
            x, y = rnd.randrange(W), rnd.randrange(H - 14)
            cv.px(x, y, "#fff4c8" if rnd.random() < 0.6 else "#aab6e6")
        for x, y in ((22, 7), (71, 13), (131, 5)):
            cv.pts([(x, y - 1), (x, y + 1), (x - 1, y), (x + 1, y)], "#8c99d0").px(x, y, "#ffffff")
        for x in (38, 118):
            cv.ell(x, 5, 9, 9, "#fbf0c6")
            cv.ell(x + 3, 4, 8, 8, p["sky"][0])
    if name == "dusk":
        for x in (30, 110):
            cv.ell(x - 2, 22, 17, 17, "#fbd79a")
            cv.ell(x, 24, 13, 13, "#fff0c0")
    # 雲：一團一團疊起來，底下平平的
    puffs = [(6, 9, 1.0), (47, 17, 0.7), (66, 6, 1.1), (97, 14, 0.8), (126, 21, 0.6), (143, 8, 1.0)]
    for cx, cy, k in puffs:
        if name == "night" and k > 0.9:
            continue
        w = round(17 * k)
        for x in range(w):
            u = (x + 0.5) / w
            top = max(math.sin(u * math.pi) * 2.2, 5.4 * k * math.exp(-(((u - 0.38) / 0.17) ** 2)), 4.0 * k * math.exp(-(((u - 0.68) / 0.15) ** 2)))
            t = max(1, round(top))
            wrap(cv, cx + x, cy - t, 1, t, p["cloud"])
            wrap(cv, cx + x, cy - 1, 1, 1, p["cloud2"])
    return cv


def far(p):
    """遠山：後面一排尖的（有雪）、前面一排圓的"""
    cv = Cv(W, H)
    peaks = [(14, 22, 26), (39, 15, 24), (60, 11, 22), (83, 19, 28), (109, 23, 26), (131, 13, 24), (152, 17, 22)]
    for x in range(W):
        h, left = 0, True
        for cx, ph, half in peaks:
            d = (x - cx + W // 2) % W - W // 2
            v = ph * (1 - abs(d) / half)
            if v > h:
                h, left, top, dd = v, d < 0, ph, abs(d)
        h = round(h)
        cv.rect(x, H - 8 - h, 1, h + 8, p["mt1"] if left else p["mt2"])
        if h > 0 and top > 18:
            s = max(0, (12 if p["snowy"] else 6) - round(dd * 0.75) + (x % 3 == 0) - (x % 4 == 1))
            cv.rect(x, H - 8 - h, 1, min(s, h), p["snow"])
        hill = round(6 + 2.6 * math.sin(x / W * math.tau * 3 + 0.8) + 1.4 * math.sin(x / W * math.tau * 7))
        cv.rect(x, H - 8 - hill, 1, hill + 8, p["mt3"])
    return cv


def tree(cv, p, x, base, size, kind=0):
    """圓圓的樹：左上亮、右下暗。kind 1 是另一種樹（春秋兩季顏色不一樣）"""
    r = size
    wrap(cv, x, base - 2, 1, 3, p["trunk"])
    cy = base - 2 - r
    for j in range(-r, r + 1):
        for i in range(-r, r + 1):
            if i * i + j * j > r * r + 1:
                continue
            c = "t3" if i + j < -r * 0.7 else "t2" if i + j > r * 0.75 else "t1"
            c = {"t1": "t4", "t2": "t5", "t3": "t6"}[c] if kind else c
            wrap(cv, x + i, cy + j, 1, 1, p[c])


def pine(cv, p, x, base, h):
    wrap(cv, x, base - 1, 1, 2, p["trunk"])
    for j in range(h):
        half = (j % 4) // 2 + j // 4
        for i in range(-half, half + 1):
            wrap(cv, x + i, base - 2 - h + 1 + j, 1, 1, p["cap"] if p["snowy"] and (j % 4 == 0 or j == 0) else p["p1" if i <= 0 else "p2"])


def house(cv, p, x, base, w, h, roof="roof", chimney=True):
    rh = w // 2
    if chimney:
        wrap(cv, x + w - 4, base - h - rh + 1, 2, 4, p["wall2"])
    wrap(cv, x, base - h, w, h, p["wall"])
    wrap(cv, x + w - 2, base - h, 2, h, p["wall2"])
    for j in range(rh):
        half = j + 1
        snow = p["snowy"] and j < rh - 2
        wrap(cv, x + w // 2 - half, base - h - rh + j, half * 2, 1, p["cap"] if snow else p[roof])
        wrap(cv, x + w // 2 + half - 2, base - h - rh + j, 2, 1, p["h2"] if snow else p[roof + "2"])
    wrap(cv, x + 2, base - h + 2, 2, 2, p["win"])
    if w > 8:
        wrap(cv, x + w - 5, base - h + 2, 2, 2, p["win"])
    wrap(cv, x + w // 2 - 1, base - 3, 2, 3, p["door"])


def near(p):
    """近處：山坡、樹、幾間房子、小路和路燈"""
    cv = Cv(W, H)
    back = [round(10 + 3 * math.sin(x / W * math.tau * 2 + 1.2) + 1.2 * math.sin(x / W * math.tau * 5)) for x in range(W)]
    front = [round(4.4 + 2.2 * math.sin(x / W * math.tau * 2 + 3.6) + 0.9 * math.sin(x / W * math.tau * 6 + 1)) for x in range(W)]
    for x, h in enumerate(back):
        cv.rect(x, H - h, 1, h, p["h2"]).px(x, H - h, p["h1"])
    g = lambda x: H - back[x % W] + 1
    for i, (x, s) in enumerate(((4, 3), (52, 3), (57, 2), (99, 3), (150, 2))):
        tree(cv, p, x, g(x), s, i % 2)
    for x, h in ((36, 9), (41, 7), (88, 8), (122, 9), (127, 7)):
        pine(cv, p, x, g(x), h)
    house(cv, p, 14, g(19) + 1, 11, 6)
    house(cv, p, 66, g(71) + 1, 12, 6, "roofb")
    house(cv, p, 80, g(83) + 1, 8, 5, chimney=False)
    house(cv, p, 107, g(112) + 1, 11, 6)
    house(cv, p, 138, g(142) + 1, 9, 5, "roofb")
    for x, h in enumerate(front):
        cv.rect(x, H - h, 1, h, p["h3"]).px(x, H - h, p["h1hi"])
    f = lambda x: H - front[x % W]
    # 籬笆、路燈、草叢
    for x0, n in ((24, 5), (92, 6), (146, 4)):
        for i in range(n):
            wrap(cv, x0 + i * 3, f(x0 + i * 3) - 3, 1, 4, p["fence"])
        for i in range(n * 3 - 2):
            wrap(cv, x0 + i, f(x0 + i) - 2, 1, 1, p["fence"])
    for x in (46, 118):
        wrap(cv, x, f(x) - 8, 1, 9, p["lamp"])
        wrap(cv, x - 1, f(x) - 10, 3, 2, p["bulb"])
    for i, (x, s) in enumerate(((2, 2), (62, 3), (78, 2), (134, 3))):
        tree(cv, p, x, f(x) + 1, s, i % 2)
    return cv


def draw(name, season="summer"):
    p = pal(name, season)
    out = Image.new("RGBA", (W, H * 3), CLEAR)
    for i, cv in enumerate((sky(p, name), far(p), near(p))):
        out.paste(cv.im, (0, H * i))
    return out


def glimpse(night, w, h, base=0):
    """預覽用：窗戶裡停著不動時看到的樣子"""
    im = draw("night" if night else "day")
    out = Image.new("RGBA", (w, h), CLEAR)
    for i in range(3):
        row = im.crop((0, H * i, W, H * (i + 1)))
        out.alpha_composite(row.crop((base, H - h, base + w, H)))
    return out


# ===== 房間和房間中間的隔牆 =====

PW, PH = 26, 282


def post(kind):
    """隔牆的斷面：離你最近，滑過去的時候從眼前掠過。比房間裡的東西暗一點，才像在前面"""
    cv = Cv(PW, PH)
    x0, w = 6, 14
    if kind == "tile":
        cv.rect(x0, 0, w, PH, "#a9cfc2")
        for y in range(6, PH, 12):
            cv.h_(x0, y, w, "#8db8aa")
            cv.v_(x0 + (4 if (y // 12) % 2 else 9), y - 11, 11, "#8db8aa")
        cv.v_(x0 + 1, 0, PH, "#c6e3d9").v_(x0 + w - 2, 0, PH, "#7ea99b")
    else:
        cv.rect(x0, 0, w, PH, "#d9bf97")
        cv.v_(x0 + 4, 0, PH, "#cbae84").v_(x0 + 9, 0, PH, "#cbae84")
        cv.v_(x0 + 1, 0, PH, "#ead6b4").v_(x0 + w - 2, 0, PH, "#b99a70")
        # 護牆板、踢腳板的斷面
        cv.rect(x0 - 1, 124, w + 2, 4, "#a4693c").h_(x0 - 1, 124, w + 2, "#c48a58")
    cv.rect(x0 - 1, PH - 16, w + 2, 16, "#8f5a34").h_(x0 - 1, PH - 16, w + 2, "#b57a4a")
    cv.v_(x0, 0, PH, "ol").v_(x0 + w - 1, 0, PH, "ol")
    rnd = random.Random(kind)
    if kind == "leaf":
        # 從天花板垂下來的藤：離鏡頭很近，葉子很大
        for vx, n in ((7, 74), (12, 104), (17, 88)):
            for i in range(0, n, 5):
                x = vx + round(1.6 * math.sin(i / 11 + vx))
                cv.rect(x, i, 1, 5, "#3f6b3e")
                side = -1 if (i // 5) % 2 else 1
                lx = x + (1 if side > 0 else -5)
                cv.rect(lx, i + 1, 5, 3, "#4c8249").h_(lx + 1, i, 3, "#6aa35c").h_(lx + 1, i + 4, 3, "#3f6b3e")
                cv.px(lx + (3 if side > 0 else 1), i + 1, "#8ec476")
    if kind == "hook":
        # 掛勾上的圍裙和鍋鏟
        cv.rect(8, 96, 10, 2, "#8f5a34").h_(8, 96, 10, "#b57a4a")
        cv.rect(8, 98, 10, 30, "#c9584d").rect(6, 108, 14, 24, "#c9584d")
        cv.v_(8, 100, 30, "#e07a6c").v_(17, 100, 30, "#a4433b").rect(10, 114, 6, 7, "#a4433b").h_(10, 114, 6, "#f3d6c8")
        cv.h_(6, 131, 14, "#f3d6c8")
        cv.rect(5, 107, 1, 26, "ol").rect(20, 107, 1, 26, "ol").h_(6, 132, 14, "ol")
    if kind == "tile":
        cv.rect(8, 100, 10, 2, "#959a9f").h_(8, 100, 10, "#dfe2e4")
        cv.rect(8, 102, 10, 34, "#e9b3ad").v_(8, 102, 34, "#f6cdc7").v_(17, 102, 34, "#c98d87")
        cv.rect(8, 126, 10, 3, "#fdf9f0").rect(7, 102, 1, 35, "ol").rect(18, 102, 1, 35, "ol").h_(8, 136, 10, "ol")
    return cv.im


POSTS = ["hook", "leaf", "tile"]


def save():
    out = os.path.join(ROOT, "view")
    os.makedirs(out, exist_ok=True)
    for name in PALS:
        draw(name).save(os.path.join(out, f"{name}.png"))
        for season in SEASONS:
            draw(name, season).save(os.path.join(out, f"{name}-{season}.png"), optimize=True)
    for i, kind in enumerate(POSTS):
        post(kind).save(os.path.join(out, f"post-{i + 1}.png"))
    return list(PALS)


if __name__ == "__main__":
    import sys

    ims = []
    for name in PALS:
        im = draw(name)
        o = Image.new("RGBA", (W, H))
        for i in range(3):
            o.alpha_composite(im.crop((0, H * i, W, H * (i + 1))))
        ims.append(o)
    sheet = Image.new("RGBA", (W, H * 3 + 4), (255, 255, 255, 255))
    for i, o in enumerate(ims):
        sheet.paste(o, (0, i * (H + 2)))
    sheet.resize((W * 8, sheet.height * 8), Image.NEAREST).save(sys.argv[1])
    posts = Image.new("RGBA", (PW * 4, PH), (247, 232, 207, 255))
    for i, kind in enumerate(POSTS):
        posts.alpha_composite(post(kind), (i * (PW + 8) + 4, 0))
    posts.resize((posts.width * 4, PH * 4), Image.NEAREST).save(sys.argv[1].replace(".png", "-post.png"))
