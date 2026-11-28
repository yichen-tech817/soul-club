# -*- coding: utf-8 -*-
"""生成小红书上架用商品图：封面 / 20 款九宫格 / 三步说明"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = r"C:\Users\35952\OneDrive\文档\deepseek-harness\default-workspace\soul-lab"
OUT = os.path.join(ROOT, "assets", "covers")
os.makedirs(OUT, exist_ok=True)

BG = (14, 17, 32)
ACCENT = (123, 97, 255)
ACCENT2 = (255, 107, 166)
GOLD = (230, 194, 131)
TEXT = (233, 236, 247)
MUTED = (152, 161, 189)

F_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
F_REG = r"C:\Windows\Fonts\msyh.ttc"
F_SERIF = r"C:\Windows\Fonts\STSONG.TTF"


def font(path, size):
    return ImageFont.truetype(path, size)


def bg_image(w, h):
    img = Image.new("RGB", (w, h), BG)
    # 两层光晕
    glow = Image.new("RGB", (w, h), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-w * 0.25, -h * 0.35, w * 0.55, h * 0.45], fill=(70, 48, 160))
    gd.ellipse([w * 0.55, h * 0.55, w * 1.3, h * 1.3], fill=(120, 40, 90))
    glow = glow.filter(ImageFilter.GaussianBlur(160))
    return Image.blend(img, Image.blend(img, glow, 0.75), 0.9)


def rounded(im, radius):
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.size[0], im.size[1]], radius=radius, fill=255)
    out = im.convert("RGBA")
    out.putalpha(mask)
    return out


def paste_card(base, card_path, cx, cy, target_w, angle=0):
    card = Image.open(card_path).convert("RGB")
    # 去掉底部页脚/二维码区域，避免商品图里出现"上线后自动生成"占位
    card = card.crop((0, 0, card.width, int(card.height * 0.80)))
    ratio = target_w / card.width
    card = card.resize((target_w, int(card.height * ratio)), Image.LANCZOS)
    card = rounded(card, 34)
    if angle:
        card = card.rotate(angle, expand=True, resample=Image.BICUBIC)
    # 阴影
    shadow = Image.new("RGBA", card.size, (0, 0, 0, 0))
    shadow.putalpha(card.split()[3].filter(ImageFilter.GaussianBlur(24)))
    shadow = Image.composite(Image.new("RGBA", card.size, (0, 0, 0, 150)), shadow, shadow.split()[3])
    x = int(cx - card.width / 2)
    y = int(cy - card.height / 2)
    base.alpha_composite(shadow, (x + 10, y + 18))
    base.alpha_composite(card, (x, y))


def spacing_text(draw, xy, text, f, fill, spacing=0):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=f, fill=fill)
        x += draw.textlength(ch, font=f) + spacing
    return x


def make_cover():
    W = H = 1080
    img = bg_image(W, H).convert("RGBA")
    d = ImageDraw.Draw(img)

    spacing_text(d, (96, 108), "SOUL LAB · 灵魂研究所", font(F_REG, 30), MUTED, 4)

    d.text((96, 168), "20 款", font=font(F_BOLD, 138), fill=TEXT)
    d.text((96, 322), "趣味人格测试", font=font(F_BOLD, 88), fill=ACCENT2)

    d.text((100, 448), "测完给你一份值得截图的结果", font=font(F_REG, 34), fill=MUTED)

    # 标签行
    tags = ["MBTI", "历史人物", "灵魂动物", "恋爱人格", "隐藏天赋"]
    x = 96
    for t in tags:
        f = font(F_REG, 24)
        w = d.textlength(t, font=f) + 40
        d.rounded_rectangle([x, 512, x + w, 562], radius=25, outline=(74, 80, 116), width=2)
        d.text((x + 20, 522), t, font=f, fill=MUTED)
        x += w + 12

    # 三张不同结果的卡片
    paste_card(img, os.path.join(ROOT, "assets", "covers", "card-history.png"), 268, 826, 300, -10)
    paste_card(img, os.path.join(ROOT, "assets", "covers", "card-love.png"), 812, 818, 292, 9)
    paste_card(img, os.path.join(ROOT, "assets", "covers", "card-soul-animal.png"), 540, 852, 350, 0)

    img.convert("RGB").save(os.path.join(OUT, "01-cover.png"), quality=95)
    print("01-cover.png")


def make_grid():
    W = H = 1080
    img = bg_image(W, H).convert("RGBA")
    d = ImageDraw.Draw(img)

    d.text((96, 92), "20 款，一晚上测不完", font=font(F_BOLD, 66), fill=TEXT)
    d.text((96, 186), "每一款都有自己的结果和彩蛋", font=font(F_REG, 32), fill=MUTED)

    names = ["MBTI 16型", "原创抽象", "七宗罪", "荣格原型", "九型人格",
             "灵魂动物", "NPC 感", "灵魂食物", "显眼包", "氛围感",
             "依恋风格", "恋爱人格", "社交搭子", "回消息", "理想朋友",
             "历史人物", "RPG 职业", "灵魂城市", "隐藏天赋", "修仙剧本"]
    colors = [ACCENT, ACCENT2, (74, 214, 192), GOLD, (155, 123, 255)]
    cols, rows = 4, 5
    pad_x, pad_y = 96, 280
    gap = 18
    cw = (W - pad_x * 2 - gap * (cols - 1)) // cols
    ch = 130
    for i, n in enumerate(names):
        r, c = divmod(i, cols)
        x = pad_x + c * (cw + gap)
        y = pad_y + r * (ch + gap)
        col = colors[i % len(colors)]
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=22, fill=(26, 31, 52), outline=(44, 51, 78), width=2)
        d.rounded_rectangle([x + 18, y + 22, x + 24, y + 40], radius=3, fill=col)
        d.text((x + 36, y + 24), n, font=font(F_REG, 30), fill=TEXT)

    img.convert("RGB").save(os.path.join(OUT, "02-grid.png"), quality=95)
    print("02-grid.png")


def make_howto():
    W, H = 1080, 1350
    img = bg_image(W, H).convert("RGBA")
    d = ImageDraw.Draw(img)

    d.text((96, 110), "3 步，拿到你的结果", font=font(F_BOLD, 72), fill=TEXT)
    d.text((96, 214), "不用注册，不用下载", font=font(F_REG, 34), fill=MUTED)

    steps = [
        ("1", "付款后收到兑换码", "形如 XHS-XXXX-XXXX，自动发货"),
        ("2", "打开测试站，输码解锁", "20 款全部解锁，永久有效"),
        ("3", "选一个测试，3 分钟出结果", "可保存卡片，发朋友圈"),
    ]
    y = 330
    for num, title, sub in steps:
        d.rounded_rectangle([96, y, W - 96, y + 190], radius=28, fill=(26, 31, 52), outline=(44, 51, 78), width=2)
        d.ellipse([132, y + 60, 202, y + 130], fill=ACCENT)
        d.text((160, y + 76), num, font=font(F_BOLD, 44), fill=(255, 255, 255))
        d.text((240, y + 52), title, font=font(F_BOLD, 40), fill=TEXT)
        d.text((240, y + 112), sub, font=font(F_REG, 28), fill=MUTED)
        y += 220

    d.text((96, H - 130), "灵魂研究所 SOUL LAB · 仅供娱乐", font=font(F_REG, 26), fill=(110, 118, 145))
    img.convert("RGB").save(os.path.join(OUT, "03-howto.png"), quality=95)
    print("03-howto.png")


make_cover()
make_grid()
make_howto()
print("done ->", OUT)
