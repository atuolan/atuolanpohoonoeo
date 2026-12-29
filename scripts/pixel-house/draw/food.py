"""
做菜小遊戲、餐桌上的菜、購物清單的食材圖。

輸出一張大圖 public/pixel-house/cook/food.png 和每一格的位置 src/components/pixelHouse/cook/food.json（名字 → [x, y, w, h]）。
食材（i-）、切菜用的大食材（cut-）、鍋裡的小塊（bit-，左生右熟）、鍋具（t-）、成品（dish-）、餐桌上的小盤（plate-）、背景（bg-）。
顏色、外框跟家具同一套；遊戲畫面的一格＝房間的一格。
"""
import json
import os

from PIL import Image

import ledger
from kit import ROOT, Cv, hx

OUT_JSON = os.path.normpath(os.path.join(ROOT, "..", "..", "src", "components", "pixelHouse", "cook", "food.json"))
SHADE = hx("#4a2c20", 52)


def blob(cv, x, y, w, h, c, hi=None, sh=None):
    """圓的東西：底色、右下暗、左上亮"""
    if sh:
        cv.ell(x, y, w, h, sh)
        cv.ell(x, y, w - max(1, w // 9), h - max(1, h // 8), c)
    else:
        cv.ell(x, y, w, h, c)
    if hi:
        cv.ell(x + w // 5, y + h // 6, max(2, w // 4), max(1, h // 5), hi)
    return cv


def pill(cv, x, y, w, h, c, r=1):
    """圓角方塊，疊在別的東西上面用（kit 的 rrect 會把角挖成透明）"""
    one = Cv(cv.w, cv.h)
    one.rrect(x, y, w, h, c, r)
    return cv.paste(one, 0, 0)


# ===== 食材的小圖（16×16） =====

def icon(draw):
    cv = Cv(16, 16)
    draw(cv)
    return cv.outline()


def i_tomato(c):
    blob(c, 2, 4, 12, 10, "r1", "r3", "r2")
    c.art(5, 2, ["..l...", "llhll.", ".l.l.."], {"l": "leaf2", "h": "leaf1"})


def i_egg(c):
    c.ell(1, 5, 8, 9, "#e9c49a").ell(1, 5, 7, 8, "#f6dcbb").rect(3, 7, 2, 2, "#fff3e0")
    e = Cv(16, 16)
    e.ell(6, 3, 9, 11, "wh2").ell(6, 3, 8, 10, "wh").rect(8, 6, 2, 2, "#ffffff")
    e.outline()
    c.paste(e, 0, 0)


def i_rice(c):
    c.art(2, 2, [
        "...wwwwww...", "..wwswwwww..", ".wwwwwwswww.", ".wswwwwwwww.", "wwwwwswwwwsw",
        "bbbbbbbbbbbb", "bhbbbbbbbbd.", ".bhbbbbbbd..", ".bbhbbbbdd..", "..bbbbbdd...", "...dddd.....",
    ], {"w": "wh", "s": "wh3", "b": "b1", "h": "b3", "d": "b2"})


def i_scallion(c):
    for x0, x1, a, b in ((3, 7, "leaf2", "leaf1"), (6, 8, "leaf1", "leaf3"), (12, 9, "leaf2", "leaf1")):
        c.line(x0, 1, x1, 8, a).line(x0 + 1, 1, x1 + 1, 8, b)
    c.rect(7, 8, 3, 5, "wh").v_(9, 8, 5, "#d5e8c0").rect(7, 7, 3, 2, "#c4dfa5")
    c.pts([(6, 13), (8, 14), (10, 13)], "wh3")


def i_corn(c):
    c.ell(5, 1, 7, 12, "y1").ell(5, 1, 5, 10, "y3")
    for y in range(3, 12, 2):
        for x in range(6, 11, 2):
            c.px(x, y, "y2")
    c.poly([(2, 7), (6, 14), (8, 14), (6, 9)], "leaf1").poly([(14, 6), (9, 14), (7, 14), (11, 8)], "leaf2").px(4, 10, "leaf3")


def i_milk(c):
    c.rect(4, 5, 8, 9, "wh").rect(10, 5, 2, 9, "wh2").poly([(4, 5), (6, 2), (10, 2), (11, 5)], "b1").rect(6, 1, 5, 1, "b2")
    c.rect(4, 9, 8, 3, "b1").rect(10, 9, 2, 3, "b2").rect(6, 10, 2, 1, "wh")


def i_potato(c):
    c.ell(1, 4, 13, 10, "#b5834a").ell(1, 3, 12, 9, "#d6a566").ell(3, 4, 5, 3, "#e9c58c")
    c.pts([(9, 6), (5, 9), (10, 10)], "#a8743f")


def i_carrot(c):
    c.poly([(3, 6), (6, 3), (9, 5), (14, 13), (13, 14), (5, 9)], "o1").line(5, 5, 11, 11, "#f5b07e").line(6, 9, 12, 13, "#cc7340")
    c.line(7, 8, 9, 6, "#cc7340").art(0, 0, ["l.h..", ".lhl.", "hhll.", ".ll.."], {"l": "leaf2", "h": "leaf3"})


def i_meat(c):
    c.rrect(1, 4, 14, 9, "#e98e86", 2).rrect(2, 5, 12, 6, "#f2aaa2", 1).rect(1, 11, 13, 2, "#cf6f69")
    c.line(3, 6, 7, 9, "wh").line(7, 9, 12, 6, "wh").rect(2, 5, 3, 1, "wh2")


def i_salmon(c):
    c.poly([(1, 8), (5, 3), (13, 4), (14, 8), (12, 13), (3, 12)], "#ee8a5f")
    c.poly([(1, 8), (3, 12), (12, 13), (13, 11), (4, 10)], "s2")
    for x in (5, 8, 11):
        c.line(x, 4, x - 1, 10, "#fbc3a2")


def i_lemon(c):
    c.ell(2, 3, 12, 10, "y1").ell(2, 3, 11, 8, "#fbe06a").rect(1, 7, 2, 2, "y1").rect(13, 7, 2, 2, "y2").rect(5, 5, 3, 1, "#fff6bd")
    c.art(9, 1, ["lll", ".lh"], {"l": "leaf2", "h": "leaf3"})


def i_flour(c):
    c.rrect(3, 3, 10, 11, "#efe0c4", 1).rect(11, 4, 2, 9, "#d9c39d").rect(4, 1, 8, 2, "#e0caa3").h_(4, 3, 8, "#c9ae82")
    c.rect(5, 6, 6, 5, "wh").art(6, 7, [".y.y", "yyy.", ".y.."], {"y": "y2"})


def i_noodles(c):
    c.rrect(2, 3, 12, 10, "y1", 1)
    for y in range(4, 12, 2):
        for x in range(3, 13):
            c.px(x, y + (x // 2) % 2, "y3")
        c.h_(3, y + 1, 10, "y2") if y % 4 == 0 else None
    c.rect(2, 12, 12, 1, "y2")


def i_honey(c):
    c.rrect(3, 5, 10, 9, "y1", 1).rect(11, 6, 2, 7, "y2").rect(4, 2, 8, 3, "w1").h_(4, 2, 8, "w3").rect(5, 8, 5, 4, "y3")
    c.art(6, 9, [".k.", "kyk", ".k."], {"k": "w4", "y": "y1"})


def i_sugar(c):
    c.rrect(2, 7, 7, 7, "wh", 1).rect(7, 8, 2, 5, "wh2")
    b = Cv(16, 16)
    b.rrect(7, 5, 7, 7, "wh", 1).rect(12, 6, 2, 5, "wh2")
    c.outline().paste(b.outline(), 0, 0)
    t = Cv(16, 16)
    t.rrect(4, 1, 7, 6, "wh", 1).rect(9, 2, 2, 4, "wh2")
    c.paste(t.outline(), 0, 0)


ICONS = {
    "tomato": i_tomato, "egg": i_egg, "rice": i_rice, "scallion": i_scallion, "corn": i_corn, "milk": i_milk, "potato": i_potato,
    "carrot": i_carrot, "meat": i_meat, "salmon": i_salmon, "lemon": i_lemon, "flour": i_flour, "noodles": i_noodles, "honey": i_honey, "sugar": i_sugar,
}


# ===== 切菜：躺在砧板上的大食材 =====

def cut_tomato():
    c = Cv(48, 36)
    c.ell(4, 4, 40, 30, "r2").ell(4, 4, 37, 27, "r1").ell(10, 7, 14, 7, "r3").rect(13, 9, 5, 2, "#f9b3a4")
    c.art(1, 13, ["..ll...", ".lhhl..", "llhllll", ".lhhl..", "..ll..."], {"l": "leaf2", "h": "leaf1"})
    return c.outline()


def cut_scallion():
    c = Cv(84, 18)
    for y, a, b in ((4, "leaf2", "leaf1"), (8, "leaf1", "leaf3"), (12, "leaf2", "leaf1")):
        c.rect(26, y - 1, 54 - (y - 8) ** 2 // 6, 3, a).h_(26, y - 1, 54 - (y - 8) ** 2 // 6, b)
    c.poly([(8, 6), (28, 3), (28, 14), (8, 12)], "#bcd99a").poly([(8, 7), (28, 4), (28, 7), (8, 9)], "#dcedc4")
    c.rect(4, 6, 12, 7, "wh").h_(4, 6, 12, "#ffffff").h_(4, 12, 12, "wh3")
    c.pts([(3, 6), (2, 5), (3, 8), (1, 9), (3, 11), (2, 13)], "wh3")
    return c.outline()


def cut_potato():
    c = Cv(58, 34)
    c.ell(2, 3, 53, 29, "#b5834a").ell(2, 2, 50, 26, "#d6a566").ell(8, 5, 20, 8, "#e9c58c")
    for x, y in ((36, 9), (19, 19), (42, 19), (30, 24), (12, 14)):
        c.rect(x, y, 2, 1, "#a8743f")
    return c.outline()


def cut_carrot():
    c = Cv(82, 26)
    c.poly([(14, 3), (22, 2), (60, 7), (78, 12), (78, 14), (60, 19), (22, 23), (14, 22), (10, 17), (10, 8)], "o1")
    c.poly([(16, 5), (24, 4), (60, 9), (70, 11), (24, 9)], "#f5b07e")
    c.poly([(14, 22), (22, 23), (60, 19), (76, 14), (60, 16), (22, 20)], "#cc7340")
    for x, y, n in ((26, 6, 5), (36, 15, 4), (46, 8, 4), (56, 13, 3), (30, 17, 3)):
        c.v_(x, y, n, "#cc7340")
    c.art(0, 4, [
        "...hh.......", "..hllh.hh...", ".hlllhhllh..", "..llldllllh.", ".hh.lldlllll", "hlllllldllll", "hllllldlllll", ".hh.lldllll.",
        "..llldllllh.", ".hlllhhllh..", "..hllh.hh...", "...hh.......",
    ], {"l": "leaf1", "h": "leaf3", "d": "leaf2"})
    return c.outline()


def cut_lemon():
    c = Cv(52, 32)
    c.ell(4, 2, 43, 27, "y2").ell(4, 2, 41, 24, "#fbe06a").ell(11, 5, 15, 6, "#fff6bd").rect(1, 12, 5, 6, "y1").rect(45, 12, 5, 6, "y2")
    for x, y in ((34, 9), (20, 18), (38, 17), (29, 21), (14, 14)):
        c.px(x, y, "y2")
    return c.outline()


CUTS = {"tomato": cut_tomato, "scallion": cut_scallion, "potato": cut_potato, "carrot": cut_carrot, "lemon": cut_lemon}


# ===== 鍋裡的小塊（生｜熟） =====

BITS = {
    # 名字: (列, 生的顏色, 熟的顏色)
    "tomato": ([".rrrr.", "rhhrrr", "rrrrrd", ".rddd."], {"r": "r1", "h": "r3", "d": "r2"}, {"r": "#c9493c", "h": "#e9785f", "d": "#a13a30"}),
    "egg": ([".yyyy..", "yyhhyyy", "yhyyyyd", ".yyydd."], {"y": "#fbe38a", "h": "#fff4c4", "d": "#efca5d"}, {"y": "y1", "h": "y3", "d": "y2"}),
    "rice": (["..www..", ".wwwsw.", "wswwwww", ".wwsws."], {"w": "wh", "s": "wh3"}, {"w": "#f8e2b0", "s": "#dcb673"}),
    "scallion": ([".gg.", "gwwg", ".gg."], {"g": "leaf1", "w": "#d5edb8"}, {"g": "leaf2", "w": "#a9cc7f"}),
    "carrot": ([".oooo", "ohhoo", "ooood", ".ddd."], {"o": "o1", "h": "#f8bd92", "d": "#cc7340"}, {"o": "#db7a45", "h": "#ef9f6c", "d": "#b05f31"}),
    "potato": ([".pppp.", "phhppp", "pppppd", ".pddd."], {"p": "#f3dca2", "h": "#fdf0cb", "d": "#d9b871"}, {"p": "#e5b75f", "h": "#f3d188", "d": "#bd8a3d"}),
    "meat": ([".mmmmm.", "mmhhmmm", "mwwmmmd", ".mmddd."], {"m": "#ee9891", "h": "#f8bdb6", "w": "#fbe4dc", "d": "#cf6f69"}, {"m": "#a9683f", "h": "#c98d5a", "w": "#dcae7c", "d": "#7c4a2c"}),
}


def bit(name, cooked):
    rows, raw, done = BITS[name]
    c = Cv(len(rows[0]) + 2, len(rows) + 2)
    c.art(1, 1, rows, done if cooked else raw)
    return c.outline()


# ===== 煎的東西：一面一張（生、金黃） =====

def pancake(kind):
    a, b, d = {"raw": ("#f8e7bd", "#fdf3d6", "#e2c98f"), "done": ("#d99a4e", "#eab66c", "#a9692f")}[kind]
    c = Cv(38, 22)
    c.ell(1, 4, 36, 17, d).ell(1, 1, 36, 17, a).ell(5, 3, 26, 10, b)
    if kind == "raw":
        for x, y in ((9, 7), (17, 5), (25, 8), (14, 12), (23, 13), (30, 9)):
            c.px(x, y, d)
    else:
        c.ell(9, 5, 19, 7, a)
        for x, y in ((12, 13), (26, 11), (7, 9)):
            c.rect(x, y, 2, 1, d)
    return c.outline()


def fillet(kind):
    a, b, d = {"raw": ("#ee8a5f", "#fbc3a2", "#cf6a43"), "done": ("#d9854f", "#f2bb84", "#9c5529")}[kind]
    c = Cv(46, 24)
    pts = [(2, 13), (8, 4), (22, 1), (38, 3), (44, 10), (40, 18), (20, 20), (6, 19)]
    c.poly([(x, y + 2) for x, y in pts], "s2" if kind == "raw" else "#7c4a2c")
    c.poly(pts, a)
    for x in (12, 20, 28, 36):
        c.line(x, 4, x - 4, 11, b).line(x - 4, 11, x, 17, b).line(x + 1, 4, x - 3, 11, b)
    if kind == "done":
        for x in (10, 19, 28):
            c.line(x, 16, x + 9, 5, d)
    return c.outline()


# ===== 鍋具 =====

def t_board():
    """砧板：從前上方看下去"""
    c = Cv(118, 62)
    c.rrect(1, 6, 116, 54, "w2", 3).rrect(1, 1, 116, 55, "w3", 3).h_(5, 1, 108, "w5")
    for y, x0, n in ((9, 8, 60), (18, 40, 66), (27, 6, 40), (36, 58, 50), (44, 12, 70), (50, 70, 34)):
        c.h_(x0, y, n, "#d49b66")
    pill(c, 104, 22, 7, 11, "w4", 2)
    return c.outline()


def t_knife():
    """菜刀：從上面看，刀尖朝裡、刀柄朝你"""
    c = Cv(13, 72)
    c.poly([(6, 1), (9, 8), (9, 48), (3, 48), (3, 10)], "s1").poly([(6, 1), (4, 8), (4, 47), (3, 47), (3, 10)], "wh").v_(8, 9, 39, "s2").v_(9, 10, 38, "s4")
    c.rect(2, 48, 9, 3, "s2").h_(2, 48, 9, "s3")
    c.rrect(2, 51, 9, 20, "w4", 2).v_(4, 52, 17, "w2").rect(6, 55, 2, 2, "s3").rect(6, 63, 2, 2, "s3")
    return c.outline()


def t_pan():
    """平底鍋：從前上方看"""
    c = Cv(130, 78)
    c.rrect(98, 30, 31, 9, "w4", 2).h_(100, 31, 27, "w2").rect(94, 31, 7, 7, "s2")
    c.ell(2, 8, 98, 68, "k2").ell(2, 2, 98, 68, "k1").ell(6, 5, 90, 60, "k2").ell(9, 8, 84, 54, "#44444c")
    c.ell(18, 13, 40, 14, "#50505a").ell(20, 15, 34, 10, "#44444c")
    c.outline("#2a2a30")
    return c


def t_pot():
    """湯鍋：從前上方看，看得到裡面"""
    c = Cv(118, 82)
    c.rrect(1, 32, 14, 10, "r2", 2).rrect(103, 32, 14, 10, "r2", 2)
    c.rrect(9, 22, 100, 56, "r1", 6).rect(9, 22, 6, 44, "r3").rect(97, 22, 12, 46, "r2").rect(15, 72, 88, 4, "r2")
    c.ell(9, 2, 100, 40, "r3").ell(12, 5, 94, 34, "r2").ell(14, 7, 90, 31, "k1")
    c.outline()
    return c


def t_lid():
    c = Cv(98, 34)
    c.ell(1, 4, 96, 29, "r2").ell(1, 3, 96, 26, "r1").ell(14, 6, 40, 9, "r3").rrect(42, 1, 14, 8, "k2", 2).h_(45, 2, 8, "k3")
    return c.outline()


def t_bowl():
    """打蛋的碗"""
    c = Cv(98, 74)
    c.ell(24, 60, 50, 12, "b2").poly([(2, 26), (96, 26), (82, 54), (66, 66), (32, 66), (16, 54)], "b1")
    c.poly([(70, 30), (95, 28), (82, 54), (66, 66), (56, 66)], "b2").poly([(4, 30), (14, 32), (24, 54), (18, 52)], "b3")
    c.ell(1, 4, 96, 44, "b3").ell(4, 7, 90, 38, "b2").ell(6, 9, 86, 35, "#5f93ba")
    return c.outline()


def t_spatula():
    c = Cv(26, 60)
    c.poly([(16, 1), (21, 1), (14, 36), (9, 36)], "w1").line(17, 2, 11, 34, "w3")
    c.poly([(5, 36), (18, 36), (20, 54), (17, 57), (4, 57), (2, 53)], "s1").poly([(5, 36), (8, 36), (6, 55), (4, 56), (2, 53)], "s3")
    for x in (9, 13):
        c.rect(x, 41, 2, 10, "s4")
    return c.outline()


def t_whisk():
    c = Cv(26, 60)
    # 鐵絲的範圍先填滿、描框、再挖空，中間才不會每一根都有外框
    c.poly([(11, 27), (14, 27), (21, 42), (21, 49), (15, 57), (10, 57), (4, 49), (4, 42)], "s4").outline()
    c.poly([(12, 30), (13, 30), (19, 42), (19, 49), (14, 55), (11, 55), (6, 49), (6, 42)], "#e9eef0")
    c.v_(12, 28, 28, "s2").v_(13, 28, 28, "s1").line(11, 30, 8, 44, "s2").line(8, 44, 11, 55, "s2").line(14, 30, 17, 44, "s2").line(17, 44, 14, 55, "s2")
    h = Cv(26, 60)
    h.rect(10, 1, 6, 24, "w1").v_(11, 2, 22, "w3").v_(15, 2, 22, "w2").rect(10, 24, 6, 3, "s2")
    return c.paste(h.outline(), 0, 0)


def t_shaker(kind):
    body, cap, label = {"salt": ("wh", "s1", "b1"), "pepper": ("#8a6248", "k1", "w3"), "honey": ("y1", "w1", "y3"), "caramel": ("#a9592b", "wh", "y2")}[kind]
    c = Cv(26, 40)
    c.rrect(3, 11, 20, 27, body, 2).rect(18, 13, 4, 23, "wh2" if kind == "salt" else {"pepper": "w4", "honey": "y2", "caramel": "#8a4420"}[kind]).rect(3, 20, 20, 10, label)
    c.rrect(5, 2, 16, 9, cap, 2).h_(7, 3, 11, {"salt": "s3", "pepper": "k3", "honey": "w3", "caramel": "#ffffff"}[kind])
    for x in (8, 12, 16):
        c.px(x, 5, "k2")
    return c.outline()


# ===== 成品 =====

def big_plate(c, y=22, rim="b1"):
    c.ell(1, y, 62, 20, "wh3").ell(1, y - 3, 62, 20, rim).ell(3, y - 2, 58, 17, "wh").ell(9, y, 46, 12, "wh2").ell(10, y, 44, 10, "wh")


def big_bowl(c, broth, hi):
    c.poly([(5, 17), (59, 17), (49, 37), (42, 41), (22, 41), (15, 37)], "r1").poly([(44, 18), (58, 18), (49, 37), (42, 41), (36, 41)], "r2").poly([(8, 22), (12, 23), (19, 37), (17, 37)], "r3")
    c.ell(3, 7, 58, 21, "wh").ell(5, 9, 54, 17, broth).ell(13, 11, 22, 5, hi)


def scatter(c, name, spots, cooked=True):
    b = bit(name, cooked)
    for x, y in spots:
        c.paste(b, x, y)


def dish(draw):
    c = Cv(64, 44)
    draw(c)
    return c.outline()


def d_tomato_egg(c):
    big_plate(c)
    scatter(c, "egg", ((14, 16), (24, 13), (34, 14), (42, 17), (19, 20), (30, 19), (38, 22), (26, 24)))
    scatter(c, "tomato", ((18, 14), (30, 12), (40, 20), (23, 21), (33, 24), (13, 21)))
    for x, y in ((22, 15), (35, 19), (28, 22), (41, 16)):
        c.rect(x, y, 2, 1, "leaf1")


def d_fried_rice(c):
    big_plate(c, rim="g1")
    c.ell(14, 6, 36, 25, "#e4c07c").ell(14, 5, 34, 22, "#f8e2b0").ell(19, 8, 14, 7, "#fdf0cf")
    for i, (x, y) in enumerate(((18, 14), (26, 9), (35, 11), (42, 17), (22, 20), (31, 17), (38, 23), (28, 25), (16, 21), (44, 22))):
        c.rect(x, y, 3 if i % 3 else 2, 2, ("y1", "leaf1", "o1")[i % 3])


def d_corn_soup(c):
    big_bowl(c, "#f7d983", "#fdeeb5")
    for x, y in ((18, 17), (24, 20), (33, 15), (40, 19), (46, 15), (29, 22)):
        c.rect(x, y, 2, 2, "y2")
    for x, y in ((28, 14), (37, 21), (21, 13)):
        c.rect(x, y, 2, 1, "leaf1")
    c.rect(41, 13, 5, 3, "#d6a566").rect(41, 13, 5, 1, "#edc596")


def d_curry(c):
    big_plate(c, rim="y1")
    c.ell(8, 8, 28, 22, "wh3").ell(8, 7, 27, 20, "wh").ell(12, 9, 10, 5, "#ffffff")
    c.poly([(30, 14), (50, 16), (57, 23), (50, 30), (26, 30), (22, 24)], "#a8682f").poly([(31, 15), (49, 17), (54, 22), (32, 21)], "#c4853f")
    scatter(c, "carrot", ((32, 18), (45, 23)))
    scatter(c, "potato", ((38, 21), (28, 23)))
    scatter(c, "meat", ((41, 16), (35, 24)))


def d_salmon(c):
    big_plate(c)
    c.paste(fillet("done"), 5, 7)
    lemon = Cv(16, 14)
    lemon.ell(1, 1, 13, 12, "y1").ell(2, 2, 11, 10, "#fff6bd").line(7, 3, 7, 10, "y1").line(3, 7, 11, 7, "y1").line(4, 4, 10, 10, "y1").line(10, 4, 4, 10, "y1")
    c.paste(lemon.outline(), 45, 18)
    c.art(6, 24, [".l.h.", "lhlhl", ".lll."], {"l": "leaf2", "h": "leaf3"})


def d_pancake(c):
    big_plate(c, rim="pk1")
    for y in (13, 8, 3):
        c.paste(pancake("done"), 13, y)
    c.poly([(22, 7), (40, 6), (44, 11), (42, 20), (40, 11), (35, 13), (34, 24), (32, 13), (25, 12), (24, 18), (22, 12)], "#c9812f").poly([(24, 7), (38, 7), (36, 9), (26, 10)], "#e6a94f")
    c.rrect(27, 3, 9, 6, "y3", 1).h_(28, 3, 7, "#fff6d8").h_(28, 8, 7, "y1")


def d_ramen(c):
    big_bowl(c, "#d99a4e", "#eab66c")
    for i in range(4):
        c.line(11 + i * 2, 18 + i, 32 + i, 12 + i, "y3").line(12 + i * 2, 18 + i, 33 + i, 13 + i, "y1")
    c.ell(33, 9, 13, 10, "wh").ell(36, 11, 7, 6, "y1").rect(37, 12, 2, 1, "y3")
    for x, y in ((22, 20), (27, 21), (47, 18), (43, 21), (24, 12)):
        c.rect(x, y, 2, 2, "leaf1").px(x, y, "leaf3")
    c.rect(49, 5, 5, 12, "g4").rect(49, 5, 1, 12, "g2")


def d_pudding(c):
    big_plate(c)
    c.poly([(21, 6), (43, 6), (49, 28), (15, 28)], "y1").poly([(37, 6), (43, 6), (49, 28), (40, 28)], "y2").poly([(23, 12), (25, 12), (22, 26), (19, 26)], "y3")
    c.ell(15, 23, 35, 9, "y2").ell(16, 23, 30, 7, "y1")
    c.ell(21, 2, 23, 8, "#8f4a22").ell(23, 2, 17, 5, "#b2652f").rect(22, 7, 3, 5, "#8f4a22").rect(31, 8, 3, 6, "#8f4a22").rect(40, 7, 3, 4, "#8f4a22")
    c.ell(29, 0, 6, 5, "r1").px(30, 1, "r3")


DISHES = {
    "tomatoEgg": d_tomato_egg, "friedRice": d_fried_rice, "cornSoup": d_corn_soup, "curry": d_curry,
    "salmon": d_salmon, "pancake": d_pancake, "ramen": d_ramen, "pudding": d_pudding,
}

# 餐桌上的小盤（家具的大小）：上面一團的顏色、盤子還是碗
PLATES = {
    "tomatoEgg": ("plate", ["..yrryyr..", ".ryyryyrry"], {"y": "y1", "r": "r1"}),
    "friedRice": ("plate", ["...rryr...", "..ryrrgrr.", ".rrgrrrryr"], {"r": "#f8e2b0", "y": "y2", "g": "leaf1"}),
    "cornSoup": ("bowl", ["yyhyyyyghy"], {"y": "#f7d983", "h": "y2", "g": "leaf1"}),
    "curry": ("plate", ["..www.....", ".wwwwcccc.", "wwwwcococc"], {"w": "wh", "c": "#a8682f", "o": "o1"}),
    "salmon": ("plate", ["..ssssss..", ".shsshssly"], {"s": "#d9854f", "h": "#f2bb84", "l": "leaf1", "y": "y1"}),
    "pancake": ("plate", ["....yy....", "..phhhhp..", "..pppppp..", "..phhhhp.."], {"p": "#a9692f", "h": "#eab66c", "y": "y3"}),
    "ramen": ("bowl", ["yyhwwyyggy"], {"y": "#d99a4e", "h": "y3", "w": "wh", "g": "leaf1"}),
    "pudding": ("plate", ["...cccc...", "...yhyy...", "..yyhyyy.."], {"c": "#8f4a22", "y": "y1", "h": "y3"}),
}


def table_plate(name):
    kind, rows, pal = PLATES[name]
    c = Cv(16, 10)
    if kind == "bowl":
        c.rect(2, 4, 12, 1, "wh").rect(2, 5, 12, 2, "r1").rect(4, 7, 8, 1, "r2").rect(12, 5, 2, 2, "r2")
        c.art(3, 4 - len(rows) + 1, rows, pal)
    else:
        c.rect(1, 6, 14, 1, "wh").rect(3, 7, 10, 1, "wh3")
        c.art(3, 6 - len(rows), rows, pal)
    return c.outline()


# ===== 背景（130×120） =====

def grocery_bag():
    """他買菜回來拎的紙袋：露出蔥和麵包"""
    c = Cv(14, 19)
    c.rect(3, 1, 2, 7, "leaf2").rect(4, 0, 1, 6, "leaf1").rect(6, 3, 1, 5, "leaf1")
    c.rect(8, 2, 3, 7, "#d99b55").rect(8, 2, 1, 7, "#f0c07a").rect(9, 4, 1, 1, "#fbe0a8").rect(9, 6, 1, 1, "#fbe0a8")
    c.rect(1, 7, 12, 11, "#d9b27c").rect(1, 7, 3, 11, "#e9c997").rect(11, 7, 2, 11, "#bd9460")
    c.rect(1, 7, 12, 1, "#f3dcb2").rect(5, 11, 4, 3, "leaf2").rect(6, 10, 2, 1, "leaf1")
    return c.outline()


def popcorn():
    """看電影的爆米花桶（擺在茶几上）"""
    c = Cv(13, 15)
    for i, x in enumerate((2, 4, 6, 8, 10)):
        c.rect(x, 6, 1, 8, "r1" if i % 2 == 0 else "wh")
    c.rect(2, 6, 9, 8, "wh")
    for x in (2, 5, 8, 10):
        c.rect(x, 6, 2 if x < 10 else 1, 8, "r1")
    c.rect(3, 13, 7, 1, "r2")
    for x, y, k in ((2, 4, 0), (4, 2, 1), (7, 2, 0), (9, 4, 1), (5, 4, 0), (7, 4, 1), (3, 5, 1), (6, 1, 1)):
        c.rect(x, y, 2, 2, "#fff3cf" if k else "#f7d983").rect(x, y, 1, 1, "#fffdf4")
    return c.outline()


def kernel():
    c = Cv(6, 6)
    c.rect(1, 2, 4, 2, "#fff3cf").rect(2, 1, 2, 4, "#fff3cf").rect(2, 2, 1, 1, "#ffffff").rect(3, 3, 1, 1, "#e9b95b")
    return c.outline()


def diary_book(big=True):
    """他的日記本：藏在相框後面。big＝偷看小遊戲裡的，小的是房間裡露出來的一角"""
    if not big:
        c = Cv(8, 10)
        c.rect(1, 1, 6, 8, "#5f86a8").rect(1, 1, 1, 8, "#46667f").rect(3, 3, 3, 2, "#f3ead6").rect(6, 2, 1, 6, "#fbf6ea")
        return c.outline()
    c = Cv(32, 40)
    c.rect(2, 2, 27, 36, "#5f86a8").rect(2, 2, 4, 36, "#46667f").rect(2, 36, 27, 2, "#46667f").rect(8, 3, 20, 1, "#83a7c6")
    c.rect(28, 4, 2, 32, "#fbf6ea").rect(28, 8, 2, 1, "#d9cdb4").rect(28, 14, 2, 1, "#d9cdb4").rect(28, 20, 2, 1, "#d9cdb4").rect(28, 26, 2, 1, "#d9cdb4")
    c.rect(10, 9, 15, 10, "#f3ead6").rect(12, 12, 11, 1, "#b9a98c").rect(12, 15, 7, 1, "#b9a98c")
    c.art(13, 25, [".r.r.", "rrrrr", "rrrrr", ".rrr.", "..r.."], {"r": "#e8627a"})
    c.rect(24, 2, 2, 36, "#3b5468")
    return c.outline()


def photo_frame():
    """偷看日記：前面的大相框（跟臥室牆上那個風景相框同一張）"""
    c = Cv(46, 50)
    c.rect(1, 1, 44, 48, "#b0733f").rect(1, 1, 44, 2, "#d99b55").rect(1, 1, 2, 48, "#c98a4b").rect(1, 47, 44, 2, "#8a5a2b").rect(43, 1, 2, 48, "#8a5a2b")
    c.rect(6, 6, 34, 38, "#fffaf0").rect(9, 9, 28, 32, "#a9d8ee")
    c.ell(27, 12, 7, 7, "#fff1bf").rect(12, 14, 8, 2, "#ffffff").rect(14, 13, 4, 1, "#ffffff")
    c.art(9, 22, ["....mm..............mm......", "...mmmm...........mmmmm.....", "..mmmmmm.......mmmmmmmmm....", ".mmmmmmmmm...mmmmmmmmmmmmm..", "mmmmmmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmmmmmm"], {"m": "#8fb0c9"})
    c.rect(9, 28, 28, 13, "leaf1").rect(9, 28, 28, 1, "#a9d49a").rect(9, 35, 28, 6, "leaf2")
    c.rect(16, 30, 7, 6, "wh").rect(15, 29, 9, 2, "r1").rect(16, 28, 7, 1, "r1").rect(19, 33, 2, 3, "#b0733f")
    c.rect(28, 31, 1, 5, "#8a5a2b").ell(25, 25, 7, 7, "leaf2").rect(27, 26, 2, 2, "leaf1")
    return c.outline()


def backdrop(kind):
    w, h, top = 130, 120, 26
    c = Cv(w, h)
    c.rect(0, 0, w, top, "#f6faf5")
    for x in range(5, w, 12):
        c.v_(x, 0, top, "#d5e9e0")
    for y in range(1, top, 12):
        c.h_(0, y, w, "#d5e9e0")
    c.rect(0, top - 3, w, 2, "t4").h_(0, top - 1, w, "ol")
    if kind == "wood":
        c.rect(0, top, w, h - top, "w1").h_(0, top, w, "w5")
        for y in range(top + 18, h, 19):
            c.h_(0, y, w, "w2")
        for x, y in ((38, 27), (92, 45), (20, 64), (74, 83), (110, 102), (46, 102)):
            c.v_(x, y, 18, "w2")
        for x, y, n in ((8, 35, 18), (60, 32, 24), (104, 54, 16), (34, 55, 20), (6, 76, 22), (84, 72, 26), (50, 94, 22), (12, 111, 26), (88, 112, 20)):
            c.h_(x, y, n, "w3")
    else:
        # 爐台：深色玻璃、一圈爐架
        c.rect(0, top, w, h - top, "s1").h_(0, top, w, "s3")
        pill(c, 3, top + 4, w - 6, h - top - 12, "k2", 3).h_(7, top + 5, w - 14, "k3")
        c.ell(13, 40, 104, 68, "k1").ell(17, 43, 96, 62, "k2")
        for x, y, ww, hh in ((61, 38, 8, 14), (61, 96, 8, 14), (9, 71, 16, 6), (105, 71, 16, 6)):
            pill(c, x, y, ww, hh, "k3").h_(x + 1, y, ww - 2, "s4")
        c.rect(0, h - 6, w, 6, "s2").h_(0, h - 6, w, "s3")
    return c


def sprites():
    out = {}
    for n, f in ICONS.items():
        out[f"i-{n}"] = icon(f).im
    for n, f in CUTS.items():
        out[f"cut-{n}"] = f().im
    for n in BITS:
        out[f"bit-{n}"] = bit(n, False).im
        out[f"bit-{n}-done"] = bit(n, True).im
    for k in ("raw", "done"):
        out[f"pancake-{k}"] = pancake(k).im
        out[f"fillet-{k}"] = fillet(k).im
    out.update({
        "t-board": t_board().im, "t-knife": t_knife().im, "t-pan": t_pan().im, "t-pot": t_pot().im, "t-lid": t_lid().im, "t-bowl": t_bowl().im,
        "t-spatula": t_spatula().im, "t-whisk": t_whisk().im,
    })
    for k in ("salt", "pepper", "honey", "caramel"):
        out[f"t-{k}"] = t_shaker(k).im
    for n, f in DISHES.items():
        out[f"dish-{n}"] = dish(f).im
        out[f"plate-{n}"] = table_plate(n).im
    out["bag"] = grocery_bag().im
    out["popcorn"] = popcorn().im
    out["kernel"] = kernel().im
    out["diary"] = diary_book(False).im
    out["diary-big"] = diary_book().im
    out["frame-big"] = photo_frame().im
    out["bg-wood"] = backdrop("wood").im
    out["bg-stove"] = backdrop("stove").im
    out.update(ledger.sprites())
    return out


def pack(items, width=264):
    """一列一列排進大圖（高的先排），中間留 1 格"""
    rects, x, y, row = {}, 0, 0, 0
    for n, im in sorted(items.items(), key=lambda t: (-t[1].height, t[0])):
        if x + im.width > width:
            x, y, row = 0, y + row + 1, 0
        rects[n] = [x, y, im.width, im.height]
        x, row = x + im.width + 1, max(row, im.height)
    sheet = Image.new("RGBA", (width, y + row), (0, 0, 0, 0))
    for n, im in items.items():
        sheet.paste(im, tuple(rects[n][:2]))
    return sheet, rects


def save():
    items = sprites()
    sheet, rects = pack(items)
    d = os.path.join(ROOT, "cook")
    os.makedirs(d, exist_ok=True)
    sheet.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(os.path.join(d, "food.png"), optimize=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump({"size": list(sheet.size), "rects": dict(sorted(rects.items()))}, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    return items


def preview(path):
    sheet, _ = pack(sprites())
    bg = Image.new("RGBA", sheet.size, (222, 190, 160, 255))
    bg.alpha_composite(sheet)
    bg.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(path)
