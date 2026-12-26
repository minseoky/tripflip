#!/usr/bin/env python3
"""UI 목업(A2 검수): 전투 HUD·상점·이벤트 3장을 640×360 로 합성 → ×2 → out/art/ui_mock.png (세로 3장) + ui_mock_{battle,shop,event}.png
폰트: assets/fonts/*.woff2 → fontTools 로 out/fonts/*.ttf 변환(PIL 이 woff2 를 못 읽음). 텍스트는 임계값 비트맵(fontmode 1)."""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import uikit as K  # noqa: E402
from uikit import ROOT, PAL  # noqa: E402
import ui_review as R  # noqa: E402

FONTDIR = os.path.join(ROOT, "out", "fonts")


def fonts():
    from fontTools.ttLib import TTFont
    os.makedirs(FONTDIR, exist_ok=True)
    for n in ("Galmuri11", "Galmuri9", "neodgm"):
        out = os.path.join(FONTDIR, n + ".ttf")
        if not os.path.exists(out):
            f = TTFont(os.path.join(ROOT, "assets", "fonts", n + ".woff2"))
            f.flavor = None
            f.save(out)
    return {
        "body": ImageFont.truetype(os.path.join(FONTDIR, "Galmuri11.ttf"), 12),
        "small": ImageFont.truetype(os.path.join(FONTDIR, "Galmuri9.ttf"), 10),
        "title": ImageFont.truetype(os.path.join(FONTDIR, "neodgm.ttf"), 16),
    }


FN = fonts()
C = dict(white=31, sub=30, dis=29, yellow=27, dmg=23, heal=17, block=13, trip=9, orange=24, cyan=13, lime=17, void=0)

_cache = {}


def asset(aid, sub="ui"):
    if aid not in _cache:
        _cache[aid] = R.load(aid, sub)
    return _cache[aid]


def nine(cv, aid, x, y, w, h, frame=0, corner=8, sub="ui", src=None):
    im, m = asset(aid, sub)
    fw = m["size"][0]
    s = R.frame(im, m, frame)
    sw, sh = (fw, im.height)
    cv.alpha_composite(K.nine_patch(s, 0, 0, sw, sh, corner, w, h).to_rgba(), (x, y))


def spr(cv, aid, x, y, frame=0, sub="ui"):
    im, m = asset(aid, sub)
    fw = m["size"][0]
    cv.alpha_composite(im.crop((frame * fw, 0, (frame + 1) * fw, im.height)), (x, y))


def text(cv, x, y, s, font="body", color="white", shadow=True):
    d = ImageDraw.Draw(cv)
    d.fontmode = "1"
    f = FN[font]
    col = PAL[C[color] if isinstance(color, str) else color] + (255,)
    if shadow:
        d.text((x + 1, y + 1), s, font=f, fill=PAL[0] + (255,))
    d.text((x, y), s, font=f, fill=col)
    return 0 if "\n" in s else d.textlength(s, font=f)


def bar(cv, kind, x, y, w, h, ratio):
    im, m = asset("ui_bar_" + kind)
    bg, fl = R.frame(im, m, 0), R.frame(im, m, 1)
    cv.alpha_composite(K.nine_patch(bg, 0, 0, 8, 8, 3, w, h).to_rgba(), (x, y))
    fw = max(0, round((w - 2) * ratio))
    if fw >= 4:
        cv.alpha_composite(K.nine_patch(fl, 0, 0, 8, 8, 2, fw, h - 2).to_rgba(), (x + 1, y + 1))


def bg_layer(cv, act):
    for layer in ("far", "mid", "near"):
        p = os.path.join(ROOT, "assets", "bg", "bg_%s_%s.png" % (act, layer))
        if os.path.exists(p):
            cv.alpha_composite(Image.open(p).convert("RGBA"), (0, 0))


def coin(cv, x, y, tails=False):
    p = os.path.join(ROOT, "assets", "coins", "coin_body.png")
    im = Image.open(p).convert("RGBA")
    f = 6 if tails else 0
    cv.alpha_composite(im.crop((f * 32, 0, f * 32 + 32, 32)), (x, y))


def blob(cv, cx, base, col=8, hi=9, sh=7):
    """적 자리 표시(RD 에셋 도착 전): 마젠타 슬라임 128px."""
    from PIL import ImageDraw as D
    d = D.Draw(cv)
    p = lambda i: PAL[i] + (255,)  # noqa: E731
    d.ellipse((cx - 44, base - 80, cx + 44, base), fill=p(6))
    d.ellipse((cx - 42, base - 78, cx + 42, base - 2), fill=p(sh))
    d.ellipse((cx - 42, base - 78, cx + 38, base - 8), fill=p(col))
    d.ellipse((cx - 34, base - 72, cx - 6, base - 50), fill=p(hi))
    for ex in (cx - 22, cx + 6):
        d.ellipse((ex, base - 60, ex + 22, base - 34), fill=p(31))
        d.ellipse((ex + 4, base - 52, ex + 14, base - 38), fill=p(4))


def battle():
    cv = Image.new("RGBA", (640, 360), PAL[1] + (255,))
    bg_layer(cv, "act1")
    # 바닥 띠(손패 영역)
    d = ImageDraw.Draw(cv)
    d.rectangle((0, 240, 640, 360), fill=PAL[2] + (255,))
    d.rectangle((0, 240, 640, 241), fill=PAL[20] + (255,))
    # 상단 HUD
    nine(cv, "ui_frame_dark", -4, -6, 648, 34)
    text(cv, 6, 6, "체력", "small", "sub")
    bar(cv, "hp", 28, 6, 84, 9, 0.7)
    text(cv, 118, 5, "42/60", "body")
    spr(cv, "ui_icon_pouch", 160, 1)
    text(cv, 186, 5, "128", "body", "yellow")
    # 유물 줄
    for i in range(6):
        spr(cv, "ui_slot_relic", 230 + i * 26, 0, 0 if i < 5 else 2)
    for i in range(5):
        d.rectangle((231 + i * 26 + 5, 7 + 5, 231 + i * 26 + 16, 7 + 16), fill=PAL[[26, 13, 9, 17, 20][i]] + (255,))
    for i in range(3):
        spr(cv, "ui_slot_consum", 482 + i * 30, -1, 0 if i < 2 else 2)
    spr(cv, "ui_badge_round", 598, 7, 0)
    text(cv, 614, 5, "설정", "small", "sub")
    # 방어도·행운
    text(cv, 6, 30, "방어 8", "small", "block")
    bar(cv, "block", 44, 30, 56, 7, 0.4)
    # 트립 게이지(왼쪽 가장자리)
    spr(cv, "ui_trip_gauge_bg_s4", 0, 44)
    im, m = asset("ui_trip_gauge_bg_s4")
    cm, cmeta = asset("ui_trip_cells")
    for k in range(6):
        fi = (4 if k >= 4 else 0) + 1
        cv.alpha_composite(cm.crop((fi * 10, 0, fi * 10 + 10, 8)), (9, 44 + 5 + (11 - k) * 9))
    text(cv, 26, 144, "트립 6", "small", "trip")
    text(cv, 26, 156, "다음 토스\n배드 트립 20%", "small", "orange")
    text(cv, 26, 188, "행운", "small", "yellow")
    bar(cv, "luck", 26, 200, 52, 7, 0.62)
    text(cv, 26, 210, "+15", "small", "yellow")
    # 플레이어 / 적
    for (x, y, c) in ((84, 190, 12),):
        pass
    blob(cv, 500, 236)
    text(cv, 470, 54, "공격 7", "body", "dmg")
    bar(cv, "hp", 452, 70, 96, 8, 0.8)
    text(cv, 452, 80, "점액 슬롯  19/24", "small", "sub")
    # 테이블
    for r in range(2):
        for c5 in range(5):
            spr(cv, "ui_coin_slot", 160 + 36 * c5 - 16 + 16, 152 + r * 36 - 16 + 16 - 2)
    coin(cv, 168, 152)
    coin(cv, 204, 152, True)
    coin(cv, 240, 152)
    text(cv, 170, 186, "12", "small", "yellow")
    text(cv, 206, 186, "5", "small", "cyan")
    text(cv, 242, 186, "12", "small", "yellow")
    # 손패
    for i in range(5):
        coin(cv, 180 + 40 * i, 296, i == 3)
    text(cv, 190, 332, "네온 잽", "small", "white")
    # 모조·콜·정산·더미
    text(cv, 10, 252, "모조", "body", "white")
    bar(cv, "mojo", 10, 268, 56, 9, 1.0)
    text(cv, 10, 280, "3 / 3", "small", "sub")
    text(cv, 10, 300, "콜", "body", "white")
    nine(cv, "ui_button", 30, 296, 44, 22, 0)
    text(cv, 38, 301, "   앞", "small", "orange")
    nine(cv, "ui_button", 78, 296, 44, 22, 1)
    text(cv, 86, 301, "   뒤", "small", "cyan")
    nine(cv, "ui_button", 558, 292, 76, 28, 0)
    text(cv, 580, 299, "정산", "body", "white")
    nine(cv, "ui_button", 558, 324, 76, 24, 2)
    text(cv, 566, 329, "더미 보기", "small", "dis")
    text(cv, 10, 340, "드로우 12", "small", "sub")
    # 툴팁
    nine(cv, "ui_frame_tooltip", 176, 214, 188, 52, 0)
    text(cv, 188, 222, "네온 잽", "body", "yellow")
    text(cv, 188, 238, "앞: 피해 6   뒤: 피해 3", "small", "white")
    text(cv, 188, 250, "앞면 확률 50%  비용 1", "small", "sub")
    # 한 번 더 배지
    nine(cv, "ui_badge_pill", 262, 266, 66, 20, 0, corner=5)
    text(cv, 272, 270, "한 번 더?", "small", "yellow")
    spr(cv, "ui_cursor", 262, 296, 1)
    return cv


def shop():
    cv = Image.new("RGBA", (640, 360), PAL[1] + (255,))
    bg_layer(cv, "act2")
    d = ImageDraw.Draw(cv)
    nine(cv, "ui_frame_dark", -4, -6, 648, 34)
    spr(cv, "ui_icon_pouch", 8, 1)
    text(cv, 36, 5, "골드 128", "body", "yellow")
    text(cv, 250, 4, "문어 딜러의 가게", "title", "white")
    nine(cv, "ui_frame_popup", 24, 34, 592, 300)
    # 딜러 + 말풍선
    d.ellipse((50, 190, 120, 290), fill=PAL[8] + (255,))
    d.ellipse((58, 198, 112, 282), fill=PAL[9] + (255,))
    for ex in (66, 88):
        d.ellipse((ex, 214, ex + 16, 234), fill=PAL[31] + (255,))
        d.ellipse((ex + 4, 222, ex + 12, 232), fill=PAL[4] + (255,))
    nine(cv, "ui_bubble", 40, 76, 150, 64, 0)
    spr(cv, "ui_bubble_tail", 78, 138, 0)
    text(cv, 52, 86, "어서 와, 손님.", "body", "white")
    text(cv, 52, 102, "한 번 더 던져 볼래?", "small", "sub")
    text(cv, 52, 116, "확률은 내가 만들지.", "small", "sub")
    # 코인 진열 5
    names = ["네온 잽", "껍질 방패", "별자리표", "포자 폭탄", "그림자칼"]
    prices = [35, 28, 42, 55, 61]
    for i in range(5):
        x = 206 + i * 82
        nine(cv, "ui_frame_warm" if i != 3 else "ui_frame_cool", x - 6, 44, 70, 108, 0)
        coin(cv, x + 6, 56, i % 2 == 1)
        text(cv, x + 4, 94, names[i], "small", "white")
        text(cv, x + 4, 106, "앞 피해 6", "small", "orange")
        text(cv, x + 4, 116, "뒤 피해 3", "small", "cyan")
        text(cv, x + 10, 134, "%dG" % prices[i], "body", "yellow" if prices[i] <= 128 else "dis")
    # 서비스 버튼
    svc = [("코인 제거", 75), ("코인 강화", 60), ("코인 합성", 90), ("리포지", 45)]
    for i, (n, p) in enumerate(svc):
        x = 210 + (i % 2) * 190
        y = 190 + (i // 2) * 36
        st = 2 if i == 3 else (1 if i == 1 else 0)
        nine(cv, "ui_button", x, y, 176, 28, st)
        text(cv, x + 12, y + 7, n, "body", "sub" if st == 2 else "white")
        text(cv, x + 128, y + 7, "%dG" % p, "body", "sub" if st == 2 else "yellow")
    # 유물 2·소모품
    for i in range(2):
        nine(cv, "ui_frame_neon", 210 + i * 60, 268, 52, 52, 0)
        spr(cv, "ui_slot_relic", 223 + i * 60, 281, 0)
        text(cv, 216 + i * 60, 322, "%dG" % (110 + i * 20), "small", "yellow")
    for i in range(3):
        spr(cv, "ui_slot_consum", 360 + i * 36, 276, 0)
        text(cv, 364 + i * 36, 306, "%dG" % (20 + i * 5), "small", "yellow")
    nine(cv, "ui_button", 520, 296, 84, 28, 0)
    text(cv, 540, 303, "나가기", "body", "white")
    spr(cv, "ui_cursor", 560, 280, 0)
    return cv


def event():
    cv = Image.new("RGBA", (640, 360), PAL[1] + (255,))
    bg_layer(cv, "act1")
    d = ImageDraw.Draw(cv)
    # 일러스트 자리(192×192 그라데이션)
    ill = Image.new("RGBA", (192, 192), PAL[3] + (255,))
    di = ImageDraw.Draw(ill)
    for i in range(0, 96, 12):
        di.ellipse((96 - 90 + i, 96 - 90 + i, 96 + 90 - i, 96 + 90 - i), fill=PAL[[19, 8, 4, 20, 7, 3][(i // 12) % 6]] + (255,))
    cv.alpha_composite(ill, (24, 40))
    nine(cv, "ui_poster_frame", 16, 32, 208, 208, 0)
    text(cv, 240, 40, "속삭이는 버섯 달", "title", "yellow")
    nine(cv, "ui_frame_panel", 236, 66, 390, 112, 0)
    lines = ["숲 한가운데서 거대한 버섯이 눈을 뜬다.", "갓 위의 달이 천천히 녹아내리며 속삭인다.", "\"동전 하나만 던져 줘. 앞이면 선물,", " 뒤면... 글쎄, 뒤는 비밀이야.\""]
    for i, ln in enumerate(lines):
        text(cv, 248, 76 + i * 16, ln, "body", "white")
    text(cv, 248, 148, "현재 골드 128  ·  체력 42/60", "small", "sub")
    # 선택지
    ch = [("동전을 던진다  (앞 50%: 유물 / 뒤 50%: 체력 -8)", 0, "white"), ("골드 50 을 바친다", 1, "white"), ("[조건 불충족] 유물 '거울 조각' 필요", 2, "sub")]
    for i, (t, st, col) in enumerate(ch):
        y = 194 + i * 34
        nine(cv, "ui_button", 236, y, 390, 28, st)
        text(cv, 250, y + 7, t, "body", col)
    text(cv, 16, 250, "이벤트 일러스트 자리(RD 에셋 예정)", "small", "sub")
    # 하단 토스트
    nine(cv, "ui_toast", 200, 300, 240, 30, 1)
    spr(cv, "icon_face_smile", 210, 308, 0, sub="icons")
    text(cv, 230, 308, "행운 +15 를 얻었다", "body", "lime")
    spr(cv, "ui_cursor", 400, 205, 0)
    return cv


if __name__ == "__main__":
    shots = [("battle", battle()), ("shop", shop()), ("event", event())]
    big = Image.new("RGB", (1280, 720 * 3 + 16), (10, 6, 20))
    for i, (n, im) in enumerate(shots):
        b = im.convert("RGB").resize((1280, 720), Image.NEAREST)
        b.save(os.path.join(ROOT, "out", "art", "ui_mock_%s.png" % n))
        big.paste(b, (0, i * 728))
    big.save(os.path.join(ROOT, "out", "art", "ui_mock.png"))
    print("ok")
