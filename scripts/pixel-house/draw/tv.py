"""
電視上播的東西：一列一個節目，一格 24×14（電視玻璃的大小），一列 8 格照順序播。

輸出 public/pixel-house/living/tv-shows.png。列的順序跟程式的 TV_SHOWS（src/components/pixelHouse/houseTv.ts）一樣，要一起改。
晚上整間會變暗，畫面上的顏色要比房間亮一點才像在發光。
"""
import os

from PIL import Image

from kit import ROOT, Cv, hx

W, H, N = 24, 14, 8
INK = "#2a2036"


def pts(c, x, y, rows, pal):
    """小圖：一個字一格，點是空的"""
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != "." and 0 <= x + i < W and 0 <= y + j < H:
                c.px(x + i, y + j, pal[ch])


def horror(f):
    """門自己開了，一雙眼睛，突然一張臉"""
    c = Cv(W, H).rect(0, 0, W, H, "#26304f")
    if f < 4:
        c.rect(0, 11, W, 3, "#3a466b").rect(4, 2, 3, 4, "#8fa5dc").rect(5, 2, 1, 4, "#26304f")
        c.rect(13, 1, 7, 10, "#4f5d8c")
        gap = [0, 0, 2, 5][f]
        c.rect(14, 2, 5, 9, "#6d7cae").rect(14, 2, gap, 9, "#0b0d1c")
        if not gap:
            c.px(18, 7, "#f2d98a")
        else:
            c.rect(14 - gap, 11, gap + 1, 1, "#0b0d1c")
    elif f < 6:
        c.rect(0, 0, W, H, "#0d1022")
        c.rect(8, 6, 2, 2, "#f6f3d8").rect(14, 6, 2, 2, "#f6f3d8")
        if f == 5:
            c.rect(7, 5, 3, 3, "#f6f3d8").rect(14, 5, 3, 3, "#f6f3d8").px(8, 6, "#c0304a").px(15, 6, "#c0304a")
    elif f == 6:
        c.rect(0, 0, W, H, "#c0304a").ell(4, 0, 16, 15, "#eef0ff")
        c.rect(7, 4, 3, 4, INK).rect(14, 4, 3, 4, INK).ell(9, 9, 6, 5, INK).px(8, 5, "#ff6a6a").px(15, 5, "#ff6a6a")
    else:
        for y in range(H):
            for x in range(W):
                k = (x * 7 + y * 13 + x * y * 3) % 5
                c.px(x, y, ["#8f9bc4", "#5a678f", "#d3daf0", "#39446b", "#aab4d8"][k])
    return c


def romance(f):
    """夕陽下兩個人越走越近"""
    c = Cv(W, H).rect(0, 0, W, 5, "#f7a8b8").rect(0, 5, W, 4, "#fbc89a").ell(9, 4, 7, 7, "#fff0b8").rect(0, 9, W, 5, "#c0688c")
    for x in range(1, W, 5):
        c.px(x + f % 2, 11, "#f7a8b8")
    d = [8, 7, 5, 4, 2, 1, 1, 1][f]
    man = ["hh", "hs", "bb", "bb", "bb", "l.", "l."] if f % 2 or f > 4 else ["hh", "hs", "bb", "bb", "bb", "ll", ".."]
    girl = ["hh", "sh", "ww", "ww", "ww", ".l", ".."]
    pts(c, 11 - d, 6, man, {"h": INK, "s": "#fbd8c0", "b": "#4a5a96", "l": INK})
    pts(c, 11 + d, 6, girl, {"h": "#7a3b3b", "s": "#fbd8c0", "w": "#fff4ea", "l": INK})
    if f >= 6:
        k = 1 if f == 7 else 0
        pts(c, 10, 2 - k, ["r.r", "rrr", ".r."], {"r": "#e8325a"})
    return c


def comedy(f):
    """踩到香蕉皮"""
    c = Cv(W, H).rect(0, 0, W, 10, "#a5dcf0").rect(0, 10, W, 4, "#8fcf7a").rect(3, 2, 5, 2, "#ffffff").rect(16, 3, 6, 2, "#ffffff")
    pal = {"h": INK, "s": "#fbd8c0", "r": "#e8583a", "b": "#3f5aa8"}
    if f < 4:
        x = [1, 4, 7, 10][f]
        pts(c, x, 4, ["hh.", "ss.", "rrr", "rr.", "bb.", "b.b" if f % 2 else ".b.", "b.b" if f % 2 else ".b."], pal)
        pts(c, 14, 10, ["y.y", "yyy"], {"y": "#ffd93b"})
    elif f < 6:
        y = 1 if f == 4 else 0
        pts(c, 11, y + 2, ["...bb", "ssrrb", "hsrrb", ".r..."], pal)
        pts(c, 19, 6 + f % 2, ["y.y", "yyy"], {"y": "#ffd93b"})
    else:
        pts(c, 10, 9, ["ss...bb", "hsrrbb.", "h.rr..."], pal)
        for i, (x, y) in enumerate([(8, 6), (12, 4), (16, 6)]):
            if (i + f) % 2:
                pts(c, x - 1, y - 1, [".y.", "yyy", ".y."], {"y": "#fff27a"})
            else:
                c.px(x, y, "#fff27a")
    return c


def action(f):
    """車子往前衝，後面爆炸"""
    c = Cv(W, H).rect(0, 0, W, 9, "#ffb066").rect(0, 9, W, 5, "#4d4660")
    for i in range(5):
        x = (i * 7 - f * 3) % 35 - 6
        h = [5, 3, 6, 4, 5][i]
        c.rect(x, 9 - h, 5, h, "#b0607a").rect(x + 1, 10 - h, 1, 1, "#ffe08a")
    for i in range(4):
        c.rect((i * 8 - f * 5) % 32 - 4, 12, 4, 1, "#f2e6c8")
    if f < 5:
        pts(c, 9 + (f % 2), 7 - (f % 2), ["..ggg...", ".rggrr..", "rrrrrrry", "kkrrrkk.", "kk...kk."], {"r": "#e23c3c", "g": "#bfe6ff", "k": INK, "y": "#fff27a"})
        if f > 2:
            c.ell(1, 4, 6, 6, "#fff27a").ell(2, 5, 4, 4, "#ff7a2e")
    else:
        r = [6, 11, 15][f - 5]
        c.ell(12 - r, 7 - r * 2 // 3, r * 2, r * 4 // 3, "#fff27a")
        c.ell(12 - r * 2 // 3, 7 - r // 2, r * 4 // 3, r, "#ff9a3a")
        if f > 5:
            c.ell(12 - r // 3, 7 - r // 4, r * 2 // 3, r // 2, "#fff6d8")
    return c


def anime(f):
    """騎著雲飛過彩虹"""
    c = Cv(W, H).rect(0, 0, W, H, "#8edff0").rect(0, 11, W, 3, "#7fd39b")
    for i, col in enumerate(["#ff8fa6", "#ffd27a", "#b8f0a0", "#c3a5f5"]):
        c.ell(6 - i * 0 + i, 3 + i, 22 - i * 2, 22 - i * 2, col)
    c.ell(10, 7, 14, 14, "#8edff0").rect(0, 11, W, 3, "#7fd39b")
    for i in range(5):
        c.px((i * 6 - f * 2) % 24, 12, "#fff6d8")
    y = 5 + [0, 0, 1, 1, 1, 0, 0, -1][f]
    x = 2 + [0, 1, 2, 3, 4, 5, 6, 7][f]
    pts(c, x, y - 4, [".o.o...", ".ooo...", ".kok...", ".www..o", ".wwwooo", "ccccccc", "cccccccc", ".ccccc."], {"o": "#f29a4a", "k": INK, "w": "#fff4e0", "c": "#ffffff"})
    for i in range(3):
        c.px((x - 2 - i * 2) % 24 if x - 2 - i * 2 >= 0 else 0, y + 2 - i % 2, "#fff27a")
    return c


def mystery(f):
    """放大鏡在找線索；那個杯子換位置了"""
    c = Cv(W, H).rect(0, 0, W, 9, "#6f86a8").rect(0, 9, W, 5, "#a07850").rect(0, 9, W, 1, "#c49a68")
    c.rect(2, 1, 6, 6, "#e6d9a8").rect(3, 2, 4, 4, "#8a7a58").rect(17, 0, 1, 2, INK).poly([(15, 4), (19, 4), (18, 2), (16, 2)], "#ffe9a0")
    cup = 4 if f < 5 else 16
    pts(c, cup, 7, ["www.", "wwww", "www."], {"w": "#ffffff"})
    if f in (4,):
        c.rect(0, 0, W, H, "#1d2338")
    else:
        x = [1, 4, 8, 12, 0, 1, 7, 13][f]
        c.ell(x, 4, 8, 8, INK).ell(x + 1, 5, 6, 6, "#d5efff").line(x + 7, 11, x + 9, 13, INK)
        if f in (0, 1, 5):
            c.px(x + 3, 8, "#c0304a").px(x + 5, 7, "#c0304a")
        if f == 7:
            c.rect(x + 2, 6, 4, 4, "#ffffff").rect(x + 3, 7, 1, 2, "#c0304a")
    return c


def tear(f):
    """狗在車站等，等到下雪，他回來了"""
    sky, ground = [("#9fd0ea", "#93c47a"), ("#9fd0ea", "#93c47a"), ("#f0bf7f", "#c98a4c"), ("#f0bf7f", "#c98a4c"), ("#8fa6d2", "#e8eefc"), ("#8fa6d2", "#e8eefc"), ("#8fa6d2", "#e8eefc"), ("#b7b4e0", "#f2f4ff")][f]
    c = Cv(W, H).rect(0, 0, W, 10, sky).rect(0, 10, W, 4, ground)
    c.rect(15, 2, 9, 8, "#8a5a44").rect(14, 1, 10, 2, "#5e3b33").rect(17, 5, 4, 5, "#ffe2a0" if f > 3 else "#5e3b33")
    if f > 3:
        for i in range(8):
            c.px((i * 5 + f * 2) % 24, (i * 7 + f * 3) % 11, "#ffffff")
    elif f > 1:
        for i in range(4):
            c.px((i * 6 + f * 3) % 15, (i * 5 + f * 2) % 10, "#e2622c")
    dog = ["....o.", "o...oo", ".ooook", ".oooo.", ".o..o."] if f % 2 else ["....o.", "....oo", "oooook", ".oooo.", ".o..o."]
    pts(c, 6 if f < 6 else 7, 7, dog, {"o": "#d98a3c", "k": INK})
    if f >= 6:
        pts(c, 14 if f == 6 else 13, 4, ["hh", "ss", "gg", "gg", "gg", "gg", "k.", "k."], {"h": INK, "s": "#fbd8c0", "g": "#4d6a58", "k": INK})
    if f == 7:
        pts(c, 9, 2, ["r.r", "rrr", ".r."], {"r": "#e8325a"})
    return c


def docu(f):
    """企鵝排隊走路，最後換章魚"""
    if f < 6:
        c = Cv(W, H).rect(0, 0, W, 6, "#9cc7ea").rect(0, 6, W, 8, "#eef6ff").poly([(1, 6), (5, 2), (9, 6)], "#cfe3f7").poly([(14, 6), (19, 1), (23, 6)], "#cfe3f7")
        for i in range(4):
            x = i * 7 - 6 + f
            lean = (f + i) % 2
            pts(c, x + 1, 5 + lean, [".kk.", ".kwo", "kww.", "kww.", ".ww."], {"k": INK, "w": "#ffffff", "o": "#ff9a3a"})
            c.px(x + 2 + lean, 10 + lean, "#ff9a3a")
        return c
    c = Cv(W, H).rect(0, 0, W, H, "#2f7fb5").rect(0, 11, W, 3, "#e0c48a")
    c.ell(8, 1, 9, 8, "#f0785a").rect(10, 5, 2, 2, "#ffffff").rect(14, 5, 2, 2, "#ffffff").px(11, 6, INK).px(14, 6, INK)
    for i in range(4):
        d = (i + f) % 2
        c.v_(8 + i * 3 - d + (i > 1), 8, 4 - d, "#f0785a").px(8 + i * 3 - d * 2 + 1 + (i > 1), 11 - d, "#f0785a")
    for i in range(3):
        c.px(3 + i * 8, (10 - f * 3 + i * 4) % 10, "#bfe9ff")
    return c


def show(f):
    """平常看的：氣象和綜藝"""
    if f < 4:
        c = Cv(W, H).rect(0, 0, W, H, "#5fb0e8").poly([(12, 2), (17, 1), (19, 6), (16, 12), (12, 11), (10, 6)], "#8fd68a")
        sun = [".y.y.", "yyyyy", ".yyy.", "yyyyy", ".y.y."]
        rain = [".www.", "wwwww", ".b.b.", "b.b.."] if f % 2 else [".www.", "wwwww", "b.b..", ".b.b."]
        pts(c, 17, 1, sun if f < 2 else rain, {"y": "#fff27a", "w": "#ffffff", "b": "#2f6fc4"})
        pts(c, 2, 3, ["hhh", "hsh", "rrr" if f % 2 else "rrrs", "rrrs" if f % 2 else "rrr", "rrr"], {"h": INK, "s": "#fbd8c0", "r": "#e8627a"})
        return c.rect(0, 11, W, 3, "#fff6e0").rect(2, 12, 6 + f * 3, 1, "#e8583a")
    c = Cv(W, H).rect(0, 0, W, H, "#ffd35c").rect(0, 10, W, 4, "#e8627a")
    for i in range(6):
        c.px(i * 4 + f % 2 * 2, 1, "#ffffff")
    for i, col in enumerate(["#4a8fd0", "#58b878", "#a06ad0"]):
        y = 5 - ((f + i) % 2)
        pts(c, 2 + i * 7, y, [".hh.", ".ss.", "cccc", ".cc."], {"h": INK, "s": "#fbd8c0", "c": col})
        c.rect(1 + i * 7, 9, 6, 4, "#fffaf0").rect(3 + i * 7, 10, 2, 2, col if (f + i) % 3 else "#e8325a")
    return c


def game(f):
    """他在玩的平台遊戲：跳過坑、頂到金幣"""
    c = Cv(W, H).rect(0, 0, W, H, "#7ab8ff").rect(0, 11, W, 3, "#6bbf59").rect(0, 12, W, 2, "#a0643c")
    s = f * 3
    for i in range(3):
        x = (i * 12 - s // 2) % 36 - 8
        c.rect(x, 2 + i % 2, 5, 2, "#ffffff")
    hole = (20 - s) % 24
    c.rect(hole, 11, 3, 3, "#7ab8ff")
    box = (30 - s) % 24
    c.rect(box, 4, 4, 3, "#e8a33d").px(box + 1, 5, "#fff6d8")
    y = 6 - [0, 0, 2, 3, 2, 0, 0, 1][f]
    pts(c, 9, y + 0, ["rrr", "rss", "bbb", "b.b" if f % 2 else ".bb", "k.k" if f % 2 else ".kk"], {"r": "#7b4fb0", "s": "#fbd8c0", "b": "#f0803c", "k": INK})
    if f in (3, 4):
        c.ell(box, 0 if f == 4 else 1, 3, 3, "#fff27a")
    for i in range(1 + f // 2):
        c.px(1 + i * 2, 1, "#fff27a")
    return c


def end(f):
    """演職員表往上跑"""
    c = Cv(W, H).rect(0, 0, W, H, "#2b2550")
    for i in range(12):
        y = i * 3 - f * 3 % 18
        w = [10, 6, 12, 8, 14, 6][i % 6]
        c.rect((W - w) // 2, y, w, 1, "#f4ecd8" if i % 6 % 2 == 0 else "#b8a8e0")
    c.px(2, 3 + f % 2, "#fff27a").px(21, 9 - f % 2, "#fff27a")
    return c


SHOWS = [horror, romance, comedy, action, anime, mystery, tear, docu, show, game, end]


def sheet():
    im = Image.new("RGBA", (W * N, H * len(SHOWS)), hx(INK))
    for j, fn in enumerate(SHOWS):
        for i in range(N):
            im.alpha_composite(fn(i).im.crop((0, 0, W, H)), (i * W, j * H))
    return im


def save():
    sheet().save(os.path.join(ROOT, "living", "tv-shows.png"))
    return SHOWS


if __name__ == "__main__":
    save()
