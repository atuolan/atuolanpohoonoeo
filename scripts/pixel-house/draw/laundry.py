"""
洗衣小遊戲、曬衣繩上的衣服、窗外飄的季節小東西。

輸出 public/pixel-house/laundry/laundry.png 和 src/components/pixelHouse/laundry/laundry.json（名字 → [x, y, w, h]）。
衣服畫成灰階（灰的部分顯示時換成他衣服的顏色），其他（外框、手機、紅襪子）是固定的顏色：
  s- 掛在曬衣繩上的小件；f- 往洗衣盆裡飛的；big- 搓的那一件；t- 洗衣盆；bg- 背景；x- 口袋裡的東西
"""
import json
import os

from PIL import Image

from food import pack
from kit import ROOT, Cv, hx

OUT_JSON = os.path.normpath(os.path.join(ROOT, "..", "..", "src", "components", "pixelHouse", "laundry", "laundry.json"))
# 可以換色的灰：亮、底、暗、更暗
HI, MID, SH, DK = "#e4e4e4", "#c0c0c0", "#9c9c9c", "#7e7e7e"
OL = "#5b3a29"


def shirt(w, h, sleeve, collar=True):
    """上衣：身體＋兩隻垂下來的袖子"""
    c = Cv(w + 2, h + 2)
    bx, bw = 1 + sleeve, w - sleeve * 2
    sl = round(h * 0.5)
    c.poly([(bx, 1), (bx + bw - 1, 1), (w, 1 + max(2, sleeve // 2)), (w, sl), (w - sleeve + 1, sl), (w - sleeve, h // 3), (w - sleeve, h), (bx, h), (bx, h // 3), (bx - 1, sl), (1, sl), (1, 1 + max(2, sleeve // 2))], MID)
    c.rect(bx, h // 3, bw, h - h // 3, MID)
    c.rect(bx, h - max(1, h // 14), bw, max(1, h // 14), SH)
    c.rect(bx + bw - min(5, max(1, bw // 7)), h // 3, min(5, max(1, bw // 7)), h - h // 3, SH)
    c.rect(bx, h // 3, min(3, max(1, bw // 9)), h // 2, HI)
    c.rect(1, sl - max(1, h // 14), sleeve, max(1, h // 14), SH).rect(w - sleeve + 1, sl - max(1, h // 14), sleeve, max(1, h // 14), SH)
    if collar:
        n = max(3, bw // 3)
        x = bx + (bw - n) // 2
        c.rect(x, 1, n, max(1, h // 12), DK).rect(x + 1, 1 + max(1, h // 12), n - 2, max(1, h // 16), SH)
    return c


def pants(w, h):
    c = Cv(w + 2, h + 2)
    leg = (w - max(1, w // 8)) // 2
    c.rect(1, 1, w, h // 3, MID).rect(1, 1, leg, h, MID).rect(w - leg + 1, 1, leg, h, MID)
    c.rect(1, 1, w, max(1, h // 9), SH)
    c.rect(leg - max(0, leg // 5), h // 3, max(1, leg // 5), h - h // 3, SH).rect(w - max(1, leg // 5) + 1, h // 5, max(1, leg // 5), h - h // 5, SH)
    c.rect(1, h // 4, 1, h // 2, HI)
    c.rect(1, h, leg, 1, DK).rect(w - leg + 1, h, leg, 1, DK)
    return c


def sock(c1=MID, c2=SH, c3=HI, big=False):
    k = 2 if big else 1
    c = Cv(8 * k + 2, 10 * k + 2)
    c.rect(1, 1, 4 * k, 7 * k, c1).rect(1, 6 * k, 7 * k, 3 * k, c1).rect(2, 9 * k, 6 * k, 1, c2)
    c.rect(1, 1, 4 * k, 2 * k, c3).rect(4 * k, 3 * k, 1, 3 * k, c2).rect(6 * k + 1, 6 * k + 1, k, 2 * k, c2)
    return c


def towel(w, h):
    c = Cv(w + 2, h + 2)
    c.rect(1, 1, w, h, "#9ccbe8").rect(w - 1, 1, 2, h, "#73a9cf").rect(1, 1, 1, h, "#c7e4f5")
    c.rect(1, h - 3, w, 1, "#fdf9f0").rect(1, h - 1, w, 1, "#fdf9f0")
    return c


def line_shirt():
    return shirt(16, 17, 3).outline()


def phone():
    c = Cv(14, 20)
    c.rrect(1, 1, 12, 18, "#4a4a52").rect(2, 3, 10, 13, "#9ccbe8").rect(2, 3, 10, 5, "#c7e4f5").rect(4, 9, 6, 1, "#fdf9f0").rect(4, 11, 4, 1, "#fdf9f0").rect(6, 17, 2, 1, "#959a9f")
    return c.outline()


def duck():
    c = Cv(18, 16)
    c.ell(1, 7, 15, 8, "#f4c965").ell(8, 1, 8, 8, "#f4c965").rect(3, 12, 10, 2, "#dba544").rect(9, 2, 4, 1, "#fbe29b").rect(12, 4, 1, 2, OL).rect(15, 5, 2, 2, "#e9925a").rect(4, 9, 5, 2, "#dba544")
    return c.outline()


def pet_ball():
    """縮成一團飛過去的寵物：淺灰換成牠的主色、深灰換成牠的暗色"""
    c = Cv(24, 21)
    c.ell(2, 5, 20, 15, MID).poly([(4, 7), (5, 1), (10, 6)], MID).poly([(14, 6), (19, 1), (20, 7)], MID)
    c.rect(6, 4, 2, 2, "#f2a9a3").rect(17, 4, 2, 2, "#f2a9a3")
    c.ell(3, 14, 18, 6, SH).ell(5, 8, 14, 9, MID)
    # 大眼睛：自己也嚇一跳
    for x in (7, 14):
        c.rect(x, 9, 3, 4, "#fdf9f0").rect(x + 1, 10, 1, 2, OL)
    c.rect(11, 13, 2, 1, "#dd857f").rect(11, 15, 2, 2, OL)
    c.rect(1, 16, 4, 3, MID).rect(19, 16, 4, 3, MID)
    return c.outline()


def big_shirt():
    c = shirt(76, 62, 13)
    # 皺褶、縫線、胸前口袋
    c.rect(14, 26, 1, 24, SH).rect(30, 40, 1, 14, SH).rect(52, 34, 1, 16, SH).rect(22, 52, 10, 1, SH).rect(46, 20, 12, 1, SH)
    c.rect(44, 24, 13, 13, SH).rect(45, 25, 11, 11, MID).rect(44, 24, 13, 2, DK)
    c.rect(38, 8, 1, 50, SH)
    for y in (14, 24, 34, 44, 54):
        c.rect(37, y, 3, 2, "#fdf9f0")
    return c.outline()


def tub():
    """木頭洗衣盆：前面這片蓋在水和衣服前面"""
    c = Cv(118, 34)
    c.poly([(1, 1), (116, 1), (110, 32), (7, 32)], "#c98d5a")
    for i, x in enumerate(range(12, 112, 12)):
        c.line(x, 2, round(58 + (x - 58) * 0.9), 31, "#8f5a34")
    c.poly([(2, 7), (115, 7), (114, 12), (3, 12)], "#959a9f").rect(3, 7, 112, 1, "#dfe2e4")
    c.poly([(5, 24), (112, 24), (111, 28), (6, 28)], "#959a9f").rect(6, 24, 106, 1, "#dfe2e4")
    c.rect(1, 1, 116, 3, "#e0aa76")
    return c.outline()


def tub_back():
    c = Cv(118, 20)
    c.ell(0, 0, 118, 30, "#8f5a34").ell(3, 2, 112, 26, "#b0733f").ell(4, 6, 110, 26, "#8fc7e4").ell(10, 8, 98, 18, "#a9d8ee")
    return c.outline()


def board():
    """洗衣板"""
    c = Cv(94, 80)
    c.rrect(1, 1, 92, 78, "#c98d5a").rect(1, 1, 92, 3, "#e0aa76").rect(7, 8, 80, 66, "#dfe2e4")
    for y in range(10, 74, 5):
        c.rect(7, y, 80, 2, "#bfc3c7").rect(7, y + 2, 80, 1, "#fdf9f0")
    return c.outline()


def bg_tile(floor=94):
    c = Cv(130, 120)
    c.rect(0, 0, 130, 120, "#d3eee4")
    for i, y in enumerate(range(0, floor, 12)):
        c.rect(0, y, 130, 1, "#b9e0d2")
        for x in range(-(i % 2) * 11, 130, 22):
            c.rect(x, y, 1, 12, "#b9e0d2")
    c.rect(0, floor - 4, 130, 4, "#9fcdbd").rect(0, floor, 130, 120 - floor, "#fbfaf4")
    for i, x in enumerate(range(0, 130, 13)):
        for j, y in enumerate(range(floor, 120, 13)):
            if (i + j) % 2 == 0:
                c.rect(x, y, 13, 13, "#d3e7dc")
    return c


def basket():
    c = Cv(28, 24)
    c.poly([(1, 5), (26, 5), (24, 22), (3, 22)], "#e0b98a")
    for y in range(8, 22, 3):
        c.rect(3, y, 22, 1, "#c99c6a")
    for x in range(5, 25, 4):
        c.rect(x, 6, 1, 16, "#c99c6a")
    c.rect(1, 4, 26, 3, "#c98d5a").rect(1, 4, 26, 1, "#edc596")
    return c.outline()


def note():
    c = Cv(18, 15)
    c.rect(1, 1, 16, 13, "#fffbf0").rect(1, 11, 16, 3, "#ece4d6").rect(4, 4, 9, 1, "#8a6248").rect(4, 7, 7, 1, "#8a6248")
    c.art(12, 8, ["r.r", "rrr", ".r."], {"r": "#e8627a"})
    return c.outline()


def coin():
    c = Cv(13, 13)
    c.ell(1, 1, 11, 11, "#dba544").ell(1, 1, 10, 10, "#f4c965").rect(5, 3, 2, 6, "#dba544").rect(4, 2, 3, 1, "#fbe29b")
    return c.outline()


def button():
    c = Cv(12, 12)
    c.ell(1, 1, 10, 10, "#dd857f").ell(2, 2, 7, 7, "#f2a9a3").rect(4, 4, 1, 1, OL).rect(7, 4, 1, 1, OL).rect(4, 7, 1, 1, OL).rect(7, 7, 1, 1, OL)
    return c.outline()


def peg():
    return Cv(3, 4).rect(0, 0, 3, 4, "#e0aa76").rect(1, 0, 1, 4, "#8f5a34")


def hook():
    return Cv(5, 6).rect(0, 0, 5, 3, "#959a9f").rect(1, 0, 3, 1, "#dfe2e4").rect(2, 3, 2, 3, "#6f7479")


def sprites():
    red = ("#d9574c", "#b53f38", "#ec7f6f")
    return {
        "s-shirt": line_shirt().im,
        "s-jacket": shirt(18, 19, 4).outline().im,
        "s-pants": pants(11, 18).outline().im,
        "s-sock": sock().outline().im,
        "s-towel": towel(13, 15).outline().im,
        "f-shirt": shirt(26, 24, 5).outline().im,
        "f-pants": pants(17, 26).outline().im,
        "f-sock": sock(big=True).outline().im,
        "f-towel": towel(20, 20).outline().im,
        "f-red": sock(*red, big=True).outline().im,
        "f-phone": phone().im,
        "f-duck": duck().im,
        "f-pet": pet_ball().im,
        "big-shirt": big_shirt().im,
        "t-tub": tub().im,
        "t-tub-back": tub_back().im,
        "t-board": board().im,
        "t-basket": basket().im,
        "bg-tile": bg_tile().im,
        "x-note": note().im,
        "x-coin": coin().im,
        "x-button": button().im,
        "peg": peg().im,
        "hook": hook().im,
    }


def save():
    items = sprites()
    sheet, rects = pack(items, 264)
    d = os.path.join(ROOT, "laundry")
    os.makedirs(d, exist_ok=True)
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    sheet.save(os.path.join(d, "laundry.png"), optimize=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump({"size": list(sheet.size), "rects": dict(sorted(rects.items()))}, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    return sheet


if __name__ == "__main__":
    save()
