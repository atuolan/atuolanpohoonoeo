"""
記帳的圖：分類小圖（c-）、餅乾罐（jar-）、存錢筒（pig-）。收進做菜那張大圖（food.py 的 sprites 會叫這裡）。
"""
from kit import Cv


def cat_food():
    c = Cv(17, 16)
    c.ell(3, 2, 11, 8, "#fdf9f0").rect(5, 3, 2, 1, "#ece4d6").rect(9, 4, 2, 1, "#ece4d6")
    c.poly([(1, 7), (15, 7), (12, 13), (4, 13)], "#d9705f").rect(1, 7, 15, 1, "#ec7f6f").rect(5, 13, 7, 2, "#b9574b").rect(3, 9, 11, 1, "#fdf9f0")
    return c.outline()


def cat_drink():
    c = Cv(13, 18)
    c.rect(8, 1, 2, 5, "#e8627a")
    c.rect(2, 5, 9, 2, "#fdf9f0").poly([(2, 7), (10, 7), (9, 16), (3, 16)], "#e0b98a").rect(3, 7, 1, 8, "#edd0a8")
    for x, y in ((4, 14), (6, 13), (8, 14), (5, 11), (7, 11)):
        c.rect(x, y, 1, 1, "#4a3328")
    return c.outline()


def cat_move():
    c = Cv(18, 15)
    c.rrect(1, 2, 16, 10, "#6fa8cc").rect(1, 2, 16, 2, "#9ccbe8").rect(3, 5, 3, 4, "#e3f3fb").rect(7, 5, 3, 4, "#e3f3fb").rect(11, 5, 4, 4, "#e3f3fb")
    c.rect(1, 10, 16, 1, "#4f86a8").rect(4, 11, 3, 3, "#4a4a52").rect(12, 11, 3, 3, "#4a4a52").rect(16, 9, 1, 2, "#f4c965")
    return c.outline()


def cat_shop():
    c = Cv(15, 17)
    c.rect(5, 1, 1, 5, "#8a5a34").rect(9, 1, 1, 5, "#8a5a34").rect(5, 1, 5, 1, "#8a5a34")
    c.rect(2, 5, 11, 11, "#f2a9a3").rect(2, 5, 11, 2, "#f9cdc6").rect(11, 7, 2, 9, "#dd857f")
    c.art(5, 9, ["r.r.r"[:5], ".rrr.", "..r.."], {"r": "#fdf9f0"})
    return c.outline()


def cat_fun():
    c = Cv(19, 14)
    c.rrect(1, 3, 17, 9, "#b9a5e0", 2).rect(3, 3, 13, 1, "#d3c6ee").rect(2, 10, 4, 2, "#9783c6").rect(13, 10, 4, 2, "#9783c6")
    c.rect(5, 5, 1, 3, "#4a4a52").rect(4, 6, 3, 1, "#4a4a52").rect(13, 5, 2, 2, "#e8627a").rect(11, 7, 2, 2, "#f4c965")
    return c.outline()


def cat_home():
    c = Cv(17, 16)
    c.rect(3, 8, 11, 7, "#fbf1dc").rect(12, 8, 2, 7, "#e8d8ba")
    for j in range(6):
        c.rect(8 - j - 1, 2 + j, j * 2 + 3, 1, "#d9705f")
    c.rect(12, 2, 2, 3, "#e8d8ba").rect(5, 10, 3, 2, "#8fb6d0").rect(9, 11, 3, 4, "#9a6a45")
    return c.outline()


def cat_health():
    c = Cv(16, 16)
    c.rrect(1, 3, 14, 12, "#fdf9f0", 2).rect(2, 13, 12, 1, "#d6cbb9").rect(5, 1, 6, 2, "#959a9f")
    c.rect(7, 5, 2, 8, "#d9574c").rect(4, 8, 8, 2, "#d9574c")
    return c.outline()


def cat_other():
    c = Cv(16, 15)
    c.poly([(1, 3), (9, 1), (14, 7), (9, 13), (1, 12)], "#8fb07a").rect(2, 4, 7, 1, "#abc995").rect(3, 6, 2, 2, "#fdf9f0").rect(7, 7, 4, 1, "#527a4a").rect(6, 9, 4, 1, "#527a4a")
    return c.outline()


def shirt_icon():
    """洗衣和換季的小圖"""
    c = Cv(18, 16)
    c.poly([(5, 1), (12, 1), (16, 4), (14, 8), (12, 7), (12, 15), (5, 15), (5, 7), (3, 8), (1, 4)], "#9ccbe8").rect(7, 1, 4, 2, "#73a9cf").rect(11, 8, 2, 7, "#73a9cf").rect(6, 5, 1, 7, "#c7e4f5")
    return c.outline()


def cat_income():
    c = Cv(16, 17)
    c.rect(6, 1, 4, 2, "#c99c6a").rect(5, 3, 6, 2, "#8a5a34").ell(1, 4, 14, 12, "#e0b98a").ell(3, 6, 5, 5, "#edd0a8").rect(3, 14, 10, 1, "#c99c6a")
    c.ell(5, 7, 6, 6, "#f4c965").rect(7, 8, 2, 4, "#dba544")
    return c.outline()


def cookie():
    c = Cv(13, 9)
    c.ell(0, 1, 13, 8, "#b0733f").ell(0, 0, 13, 7, "#d99a4e").rect(3, 1, 4, 1, "#edb870")
    c.rect(4, 3, 2, 1, "#4a3328").rect(8, 2, 2, 1, "#4a3328").rect(7, 5, 2, 1, "#4a3328")
    return c


JAR_W, JAR_H = 76, 84


def jar_back():
    c = Cv(JAR_W, JAR_H)
    c.rrect(3, 14, 70, 68, "#d8ebf2", 5).rect(6, 76, 64, 4, "#c0dbe6")
    return c.outline()


def jar_front():
    """蓋在餅乾前面：玻璃的反光、標籤"""
    c = Cv(JAR_W, JAR_H)
    c.rect(8, 21, 3, 38, (255, 255, 255, 170)).rect(8, 62, 3, 6, (255, 255, 255, 170)).rect(64, 22, 2, 22, (255, 255, 255, 120))
    return c


def jar_lid():
    c = Cv(66, 14)
    c.rect(28, 1, 10, 3, "#b0733f").rect(28, 1, 10, 1, "#e0aa76").rrect(1, 4, 64, 9, "#c98d5a", 2).rect(3, 4, 60, 2, "#e0aa76").rect(3, 11, 60, 1, "#8f5a34")
    return c.outline()


def pig():
    c = Cv(66, 52)
    c.rect(14, 40, 9, 11, "#dd857f").rect(42, 40, 9, 11, "#dd857f").rect(14, 49, 9, 2, "#8a5a34").rect(42, 49, 9, 2, "#8a5a34")
    c.ell(4, 9, 54, 38, "#dd857f").ell(4, 8, 52, 35, "#f2a9a3").ell(12, 11, 26, 10, "#f9cdc6")
    c.poly([(40, 12), (44, 2), (51, 13)], "#f2a9a3").poly([(43, 12), (45, 6), (48, 13)], "#dd857f")
    c.rrect(53, 21, 11, 12, "#f9cdc6", 3).rect(56, 25, 2, 4, "#b9574b").rect(60, 25, 2, 4, "#b9574b")
    c.rect(47, 20, 3, 4, "#5b3a29").rect(47, 20, 1, 1, "#fdf9f0").rect(42, 27, 5, 3, "#ec8f8f").rect(51, 35, 5, 1, "#b9574b")
    c.rect(22, 9, 13, 3, "#8a4a44").rect(22, 11, 13, 1, "#b9675f")
    c.rect(1, 20, 4, 2, "#dd857f").rect(0, 22, 2, 4, "#dd857f").rect(2, 25, 3, 2, "#dd857f")
    return c.outline()


def pig_small():
    c = Cv(19, 15)
    c.rect(4, 11, 3, 3, "#dd857f").rect(12, 11, 3, 3, "#dd857f").ell(1, 2, 15, 11, "#dd857f").ell(1, 2, 15, 10, "#f2a9a3").rect(4, 3, 6, 1, "#f9cdc6")
    c.rect(11, 1, 3, 2, "#f2a9a3").rect(14, 6, 4, 4, "#f9cdc6").rect(16, 7, 1, 2, "#b9574b").rect(12, 5, 1, 2, "#5b3a29").rect(6, 2, 4, 1, "#8a4a44")
    return c.outline()


def crack(n):
    c = Cv(66, 52)
    c.art(24, 13, ["o......", ".o.....", ".oo....", "...o...", "..o....", "..oo...", "....o..", "...o..."], {"o": "#7a3f3a"})
    if n > 1:
        c.art(30, 20, ["o....o..", ".o..o...", "..oo....", "...o....", "....oo..", "......o.", ".....o..", "....o...", ".....oo."], {"o": "#7a3f3a"})
        c.art(12, 22, ["......oo", "....oo..", "..oo....", ".o......", "..o.....", "...o...."], {"o": "#7a3f3a"})
    return c


def shard(n):
    c = Cv(16, 14)
    pts = [[(1, 3), (9, 1), (14, 8), (6, 12)], [(2, 1), (13, 4), (9, 12), (1, 9)], [(1, 6), (7, 1), (13, 10), (4, 12)]][n]
    c.poly(pts, "#f2a9a3").line(*pts[0], *pts[1], "#f9cdc6").line(*pts[2], *pts[3], "#dd857f")
    return c.outline()


def sprites():
    out = {f"c-{n}": f().im for n, f in {"food": cat_food, "drink": cat_drink, "move": cat_move, "shop": cat_shop, "fun": cat_fun, "home": cat_home, "health": cat_health, "other": cat_other, "income": cat_income}.items()}
    out["c-shirt"] = shirt_icon().im
    out.update({"jar-back": jar_back().im, "jar-front": jar_front().im, "jar-lid": jar_lid().im, "cookie": cookie().im, "pig": pig().im, "pig-small": pig_small().im, "pig-crack1": crack(1).im, "pig-crack2": crack(2).im})
    out.update({f"pig-shard{i + 1}": shard(i).im for i in range(3)})
    return out
