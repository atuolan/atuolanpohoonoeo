"""
髒亂：地上的碎屑、灰塵、衣服、水漬、便便。輸出 public/pixel-house/mess/<id>.png。

- 一處一張，看得出是怎麼弄髒的（牛奶倒了、剛洗完澡走出來的腳印…），不要共用同一張圖
- 顏色和外框跟家具同一套（kit.py 的 PAL），影子直接畫在圖裡（往右下，半透明）
- 圖多大要跟 houseChores.ts 的 DIRT、petHome.ts 的 MESS_SIZE 一樣（houseMess.test.ts 會檢查）
"""
import os

from PIL import Image

from kit import CLEAR, ROOT, Cv, col, hx

# 家具影子的顏色（roomShade.ts 的 INK，0.2）
SHADE = hx("#4a2c20", 52)


def ground(cv, dx=2, dy=1, rows=4):
    """腳底的影子：最下面那幾列往右下挪一點，墊在後面"""
    src = cv.im.copy()
    a = src.getchannel("A").load()
    out = Image.new("RGBA", src.size, CLEAR)
    o = out.load()
    for x in range(cv.w):
        ys = [y for y in range(cv.h) if a[x, y] > 200]
        if not ys:
            continue
        for y in range(max(ys[-1] - rows + 1, ys[0]), ys[-1] + 1):
            if x + dx < cv.w and y + dy < cv.h:
                o[x + dx, y + dy] = SHADE
    out.alpha_composite(src)
    cv.im.paste(out)
    return cv


def plate(cv, x, y, w, c, rim):
    """一個盤子（側面看，盤緣比底寬）；一個一個描框，疊起來才分得開"""
    one = Cv(cv.w, cv.h)
    one.rect(x, y, w, 1, rim).rect(x + 1, y + 1, w - 2, 1, c)
    one.outline()
    cv.paste(one, 0, 0)


def dishes():
    """水槽裡疊著的碗盤：兩個盤子，右邊壓著沾醬的碗和叉子（左邊留給水龍頭），底下一圈泡泡"""
    cv = Cv(24, 18)
    plate(cv, 3, 13, 16, "wh2", "wh")
    plate(cv, 4, 10, 14, "b2", "b1")
    bowl = Cv(24, 18)
    bowl.art(11, 4, ["rryyyyy", "yryyyyy", ".yyyyo.", "..yoo.."], {"y": "y1", "r": "r1", "o": "y2"})
    bowl.outline()
    cv.paste(bowl, 0, 1)
    fork = Cv(24, 18)
    fork.px(18, 2, "s1").px(18, 3, "s1").px(17, 4, "s1")
    fork.outline()
    fork.paste(cv, 0, 0)
    cv = fork
    for x, y in ((2, 14), (5, 15), (8, 14), (11, 15), (14, 14), (17, 15)):
        cv.rect(x, y, 2, 2, "wh").px(x + 1, y + 1, "b3")
    return cv


def crumbs():
    """咬了一口的餅乾掉在餐桌底下，旁邊一路的屑"""
    cv = Cv(26, 11)
    cv.art(8, 2, [
        "..cccc..",
        ".chccdc.",
        "ccdcccc.",
        "cccccd..",
        "cdcchc..",
        ".cccc...",
    ], {"c": "y2", "h": "y3", "d": "w4"})
    cv.outline()
    ground(cv, 1, 1, 2)
    for x, y, c in ((2, 4, "w4"), (4, 7, "y2"), (5, 3, "y3"), (1, 7, "y3"), (18, 3, "w4"), (19, 7, "y2"), (20, 5, "y3"), (22, 8, "w4"), (23, 4, "y2"), (16, 9, "w4")):
        cv.px(x, y, c)
    cv.rect(18, 7, 2, 1, "y2").rect(21, 8, 2, 1, "w4").rect(4, 6, 1, 2, "y2")
    return cv


def milk():
    """倒掉的牛奶盒，流出來一灘"""
    cv = Cv(32, 15)
    cv.art(8, 5, [
        "......mmmmmmm........",
        "...mmmmmmmmmmmmmm....",
        ".mmmmmmmmmmmmmmmmmm..",
        "mmmmmmmmmmmmmmmmmmmm.",
        ".mmmmmmmmmmmmmmmmmmm.",
        "..mmmmmsssssmmmmmmm..",
        "....ssss...sssssss...",
    ], {"m": "wh", "s": "wh3"})
    cv.art(27, 10, ["mm.", "ss.", "...", ".m."], {"m": "wh", "s": "wh3"})
    box = Cv(32, 15)
    # 躺著的紙盒：盒身、藍色的邊、斜的屋頂、開口朝右
    box.rect(1, 2, 9, 6, "wh").rect(1, 6, 9, 2, "wh2").rect(3, 2, 2, 6, "b1").rect(3, 6, 2, 2, "b2").rect(7, 4, 2, 2, "b1")
    box.rect(10, 3, 2, 4, "b1").rect(12, 4, 1, 3, "b2")
    box.outline()
    ground(box, 1, 1, 3)
    cv.paste(box, 0, 1)
    return cv


BUNNY = {"g": "#b9ada3", "h": "#d8cec4", "d": "#988a80", "e": "ol"}


def bunny_big(cv, x, y):
    cv.art(x, y, [
        "...g..hg..",
        ".ghhhggg..",
        "gghhhgggg.",
        "ghgeggegd.",
        "ggggggggdg",
        ".gggggddd.",
        "..dgddd...",
    ], BUNNY)


def bunny_small(cv, x, y):
    cv.art(x, y, [
        ".g.g..",
        "ghhgg.",
        "gegegd",
        "gggddd",
        ".ddd..",
    ], BUNNY)


def fuzz(cv):
    """灰塵的外框淡一點（毛毛的，不是硬的東西）"""
    return cv.outline("#7d6c62")


def dust_sofa():
    """沙發後面探頭出來的灰塵球（下半截被沙發擋住）"""
    cv = Cv(24, 12)
    bunny_big(cv, 1, 2)
    bunny_small(cv, 15, 5)
    return fuzz(cv)


def dust_tv():
    """電視櫃前面滾出來的一團"""
    cv = Cv(20, 11)
    bunny_small(cv, 1, 4)
    bunny_big(cv, 8, 1)
    return ground(fuzz(cv), 1, 1, 2)


def dust_shelf():
    """書櫃腳邊排成一排"""
    cv = Cv(26, 11)
    bunny_big(cv, 1, 1)
    bunny_small(cv, 12, 4)
    cv.art(19, 6, [".g..", "ghgg", "gddd"], BUNNY)
    return ground(fuzz(cv), 1, 1, 2)


def shirt_sofa():
    """披在沙發扶手上的條紋上衣，袖子垂下來"""
    cv = Cv(18, 20)
    cv.art(2, 1, [
        "...wwww......",
        ".wwwkkwwww...",
        "rrrrrrrrrrrr.",
        "wwwwwwwwwwwww",
        "wwwwwwwwwwwsw",
        "rrrrrrrrrrrqr",
        "wwwwwwwwwwwsw",
        "wwwwwwwwwwwsw",
        "rrrrrrrrrrqrr",
        "wwswwwwwwwsww",
        "wws.wwwww.sww",
        "rrq.......rrr",
        "ww........www",
        "ww.........ww",
        "rr..........r",
        "ww...........",
    ], {"w": "wh", "s": "wh3", "r": "b2", "q": "b2", "k": "wh3"})
    cv.outline()
    return ground(cv, 1, 1, 2)


def clothes_heap():
    """脫下來就丟在床邊的一堆：牛仔褲攤著，帽T壓在上面，旁邊一隻襪子"""
    cv = Cv(36, 22)
    # 牛仔褲：褲頭在右上，兩條褲管往左邊攤開
    cv.art(1, 7, [
        "..............jjjjjjjjj..",
        "....jjjjjjjjjjjjjjjjjbbj.",
        "..jjjjjjjjjjjjjjjjjjjbbjj",
        "lljjjjjjjjkkjjjjjjjjjjjj.",
        "lljjjjjkkk..jjjjjjjjjj...",
        ".l....jjjjjjjjjjjjjj.....",
        "...lljjjjjjjjjkkk........",
        "...lljjjjjkkkk...........",
        "....l....................",
    ], {"j": "#6f8fb8", "k": "#557399", "l": "#a9c0dc", "b": "w4"})
    cv.outline()
    top = Cv(36, 22)
    # 帽T：帽子朝上，一隻袖子甩到右邊
    top.art(11, 1, [
        "....pppppp...........",
        "...phqqqqpp..........",
        "...pqdddqpp..........",
        "..pppqqqppppp........",
        ".pphpwppwpppppppp....",
        "ppphppwpwppqpppppppp.",
        "pphpppwpppppqqqpppphh",
        "ppppppppppppp..qppphh",
        "ppqqpppppqqpp....pp..",
        ".pppqqqqqppp.........",
        "..ppppppppp..........",
    ], {"p": "pk1", "q": "pk2", "h": "pk3", "w": "wh", "d": "#c56f6b"})
    top.outline()
    cv.paste(top, 0, 0)
    sock = Cv(36, 22)
    sock.art(27, 11, ["ww..", "yy..", "www.", "wwyy", ".wwy"], {"w": "wh", "y": "y1"})
    sock.outline()
    cv.paste(sock, 0, 0)
    return ground(cv, 1, 1, 2)


def paper_balls():
    """寫壞了揉掉的紙：書桌腳邊三團，一團還看得到字"""
    cv = Cv(30, 14)
    big = ["..www..", ".wwsww.", "wsswwww", "wwwbswb", "wwswwss", ".wwsss.", "..sss.."]
    mid = [".www.", "wwsww", "wswws", "wwwss", ".sss."]
    pal = {"w": "wh", "s": "wh3", "b": "b2"}
    cv.art(2, 2, mid, pal)
    cv.art(11, 4, big, pal)
    cv.art(21, 1, mid, pal)
    cv.outline()
    return ground(cv, 1, 1, 2)


def wet_steps():
    """洗完澡沒擦乾：浴缸邊一灘水，一路走到浴墊的濕腳印"""
    cv = Cv(34, 56)
    pal = {"w": "#b4ddf2", "h": "wh", "d": "b2"}
    cv.art(1, 1, [
        ".....wwwwwwwwww.......",
        "..wwwwwwwwwwwwwwwwww..",
        ".wwhhhwwwwwwwwwwwhwww.",
        "wwhwwwwwwwwwwwwwwwwwww",
        "wwwwwwwwwwwwwwwwwwhwww",
        ".wwwwwwwwwdwwwwwwwwww.",
        "...ddwwwwd..ddwwwdd...",
        "......dd......dd......",
    ], pal)
    # 腳印往下走：腳趾在下面那頭
    left = [".ww..", "wwww.", "wwww.", ".www.", ".wwww", "wwwww", "wwwww", "w.w.w"]
    right = [r[::-1] for r in left]
    for n, (x, y) in enumerate(((10, 12), (17, 20), (12, 29), (20, 37), (16, 46))):
        cv.art(x, y, left if n % 2 else right, pal)
        cv.px(x + 2, y + 5, "wh")
    return cv


def laundry():
    """滿出洗衣籃的衣服：堆成小山，袖子和褲管掛在籃子外面"""
    cv = Cv(34, 26)
    cv.art(5, 1, [
        ".........yyyy...........",
        "......yyyyhhyyy.gggg....",
        "....yyyyyyyyyyygggggg...",
        "...bbbbyyyyyyygggkgggg..",
        "..bbbbbbbyyyygggggkggggg",
        ".bbbbcbbbbbwwwwggggggggg",
        ".bbbbbcbbwwwwwwwwggggggg",
        "bbbbbbbbbwwsssswwwwggggk",
        "bbbbbbbbwwwwwwwwwwwggggk",
        "bbbb.bb..wwwww..www.gggk",
        "bbbb......www.......gggk",
        ".bbb................gggk",
        ".bbc................ggg.",
        ".bbc.................gg.",
        "..bc....................",
    ], {"y": "y1", "h": "y3", "b": "b1", "c": "b2", "g": "g1", "k": "g2", "w": "wh", "s": "wh3"})
    return cv.outline()


def shampoo():
    """倒掉的沐浴乳，流出一灘還冒著泡泡"""
    cv = Cv(36, 18)
    cv.art(9, 7, [
        "....pppppppppp........",
        "..ppppppppppppppp.....",
        ".ppqqpppppppppppppppp.",
        "pppppppppppppqpppppppp",
        ".ppppppppppppppppppp..",
        "...dddppppppdddddd....",
        "......dddddd..........",
    ], {"p": "#9fd8a8", "q": "#d9f3d2", "d": "#74b886"})
    for x, y, r in ((17, 5, 4), (22, 8, 5), (29, 6, 3), (14, 11, 3), (27, 13, 3)):
        cv.ell(x, y, r, r, "wh")
        cv.px(x + r - 1, y + r - 2, "b1").px(x + r - 2, y + r - 1, "b1")
    bottle = Cv(36, 18)
    bottle.rect(1, 3, 10, 7, "pu1").rect(1, 8, 10, 2, "pu2").rect(3, 4, 5, 3, "wh").rect(4, 5, 3, 1, "pu1").rect(11, 5, 2, 4, "wh2").rect(13, 6, 2, 2, "s1")
    bottle.outline()
    ground(bottle, 1, 1, 3)
    cv.paste(bottle, 0, 1)
    return cv


def pee():
    cv = Cv(20, 9)
    cv.art(1, 1, [
        "....yyyyyyy.......",
        "..yyyhhyyyyyyyy...",
        ".yyyhyyyyyyyyyyy..",
        "yyyyyyyyyyyhyyyyy.",
        ".yyyyyyyyyyyyyyy..",
        "...ddyyyyddddd....",
    ], {"y": "#ecd06a", "h": "y3", "d": "y2"})
    return cv.px(17, 6, "#ecd06a").px(18, 6, "y2")


def poop():
    cv = Cv(12, 11)
    cv.art(1, 1, [
        "....b...",
        "...hb...",
        "..hbbd..",
        "..bbbd..",
        ".hbbbbd.",
        "hbbbbbbd",
        "bbbbbddd",
    ], {"b": "#8d5a3a", "h": "#b98360", "d": "#6e4329"})
    cv.outline()
    return ground(cv, 2, 1, 3)


# 打掃的工具和亮晶晶（打掃的那一下才出現）
def cloth():
    """你點的時候用的抹布（粉紅格子，放在水上才看得出來）"""
    cv = Cv(16, 12)
    cv.art(1, 1, [
        "...pppwppp....",
        ".ppphpwppppw..",
        "wwwwwwwwwwwww.",
        "ppphpppwpppppw",
        ".pppppppwppppw",
        "wwwwwwwwwwwwww",
        ".qppppppwpppq.",
        "..qqppqqwpqq..",
    ], {"p": "pk1", "h": "pk3", "q": "pk2", "w": "wh"})
    return cv.outline()


def mop():
    """他拖地用的"""
    cv = Cv(18, 34)
    cv.rect(8, 1, 2, 21, "w3").v_(9, 1, 21, "w1")
    cv.rect(5, 21, 8, 2, "b2")
    cv.art(2, 23, [
        "...ssssssss...",
        "..swswswwsws..",
        ".swwswwswwsws.",
        ".swswwswwswws.",
        "swwswwswswwsws",
        "swswwswwswwsws",
        "ws.ws.wws.ws.w",
    ], {"w": "wh", "s": "wh3"})
    return cv.outline()


def broom():
    cv = Cv(16, 34)
    cv.rect(9, 1, 2, 20, "w3").v_(10, 1, 20, "w1")
    cv.rect(7, 20, 6, 3, "r1").h_(7, 22, 6, "r2")
    cv.art(3, 23, [
        "...yyyyyyy...",
        "..yyyhyyyyy..",
        "..yhyyydyyy..",
        ".yyhyyydyyyy.",
        ".yhyydyydyyy.",
        "yyhyydyyydyyy",
        "yhyydyyyydyyd",
        "y.yd.yy.yd.yd",
    ], {"y": "y1", "h": "y3", "d": "y2"})
    return cv.outline()


def sponge():
    cv = Cv(16, 12)
    cv.rect(2, 3, 11, 3, "g1").rect(2, 3, 11, 1, "g3").rect(2, 6, 11, 4, "y1").rect(2, 9, 11, 1, "y2").pts([(4, 7), (8, 8), (11, 7)], "y2")
    cv.outline()
    for x, y in ((0, 8), (12, 9), (5, 0)):
        cv.ell(x, y, 3, 3, "wh")
    return cv


MESS = {
    "k-dishes": dishes, "k-crumbs": crumbs, "k-spill": milk,
    "l-dust-a": dust_sofa, "l-dust-b": dust_tv, "l-socks": shirt_sofa,
    "b-clothes": clothes_heap, "b-paper": paper_balls, "b-dust": dust_shelf,
    "t-puddle": wet_steps, "t-laundry": laundry, "t-foam": shampoo,
    "pee": pee, "poop": poop,
    "tool-cloth": cloth, "tool-broom": broom, "tool-mop": mop, "tool-sponge": sponge,
}


def build():
    return {k: f().crop()[0] for k, f in MESS.items()}


def save():
    out = os.path.join(ROOT, "mess")
    os.makedirs(out, exist_ok=True)
    ims = build()
    for name, im in ims.items():
        im.save(os.path.join(out, f"{name}.png"))
    return ims


def preview(path):
    ims = build()
    z = 6
    sheet = Image.new("RGBA", (7 * 40 * z, 3 * 50 * z), hx("#c98d5a"))
    for n, (name, im) in enumerate(ims.items()):
        bg = Image.new("RGBA", (38 * z, 48 * z), hx("#d3eee4") if name[0] == "t" else hx("#cf955f"))
        bg.alpha_composite(im.resize((im.width * z, im.height * z), Image.NEAREST), (z, z))
        sheet.paste(bg, ((n % 7) * 40 * z, (n // 7) * 50 * z))
    sheet.save(path)
    print(" ".join(f"{k}:{i.width}x{i.height}" for k, i in ims.items()))
