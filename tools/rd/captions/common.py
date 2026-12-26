"""RD Flow 64 캡션 공통 뼈대(ART_BIBLE §4.3) — 팔레트 이름, 잠금 세트, 문장 조립기."""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
NAMES = ["void", "midnight", "indigo", "deep_purple", "ultra_dark", "plum", "ink_purple",
         "magenta_1", "magenta_2", "magenta_3", "magenta_4", "cyan_1", "cyan_2", "cyan_3", "cyan_4",
         "lime_1", "lime_2", "lime_3", "lime_4", "violet_2", "violet_3", "violet_4",
         "orange_1", "orange_2", "orange_3", "orange_4", "yellow_2", "yellow_3", "yellow_4",
         "mauve_1", "mauve_2", "white"]
HEX = ["#" + l.strip().lower() for l in open(os.path.join(ROOT, "palette", "trip32.hex"), encoding="utf-8") if l.strip()]
assert len(HEX) == 32 == len(NAMES)
C = dict(zip(NAMES, HEX))

# 캡션에서 쓰는 색 단어(§4.3.1 허용 목록) ↔ 팔레트 이름
WORD = {"magenta_1": "dark magenta", "magenta_2": "magenta", "magenta_3": "hot magenta", "magenta_4": "pale pink",
        "cyan_1": "deep teal", "cyan_2": "cyan", "cyan_3": "electric cyan", "cyan_4": "pale aqua",
        "lime_1": "dark green", "lime_2": "lime green", "lime_3": "acid lime", "lime_4": "pale lime",
        "ultra_dark": "deep violet", "violet_2": "violet", "violet_3": "ultraviolet", "violet_4": "lavender",
        "orange_1": "dark red-orange", "orange_2": "orange", "orange_3": "sunset orange", "orange_4": "peach",
        "yellow_2": "gold", "yellow_3": "solar yellow", "yellow_4": "cream",
        "mauve_1": "dark grey-mauve", "mauve_2": "grey-mauve", "white": "off-white",
        "plum": "dark purple", "ink_purple": "dark purple", "indigo": "indigo", "midnight": "midnight blue", "void": "near-black"}

# 잠금 세트(§4.3.4): 외곽선 1 + 주 램프 + 보조 램프 + 동공 + 눈 흰자 + 강조. 캐릭터당 ≤ 14색(선택 ≤ 3 추가 가능).
SETS = {
    "A": ["plum", "magenta_1", "magenta_2", "magenta_3", "magenta_4", "cyan_1", "cyan_2", "cyan_3", "ultra_dark", "white", "yellow_3"],
    "B": ["ultra_dark", "cyan_1", "cyan_2", "cyan_3", "cyan_4", "magenta_2", "magenta_3", "magenta_4", "ink_purple", "white", "yellow_3"],
    "C": ["ink_purple", "lime_1", "lime_2", "lime_3", "lime_4", "violet_2", "violet_3", "violet_4", "ultra_dark", "white", "orange_3"],
    "D": ["ink_purple", "ultra_dark", "violet_2", "violet_3", "violet_4", "yellow_2", "yellow_3", "yellow_4", "white", "cyan_3"],
    "E": ["plum", "orange_1", "orange_2", "orange_3", "orange_4", "cyan_2", "cyan_3", "cyan_4", "ink_purple", "white", "lime_3"],
    "F": ["plum", "orange_1", "yellow_2", "yellow_3", "yellow_4", "violet_2", "violet_3", "violet_4", "ink_purple", "white", "magenta_3"],
    "N": ["ink_purple", "mauve_1", "mauve_2", "white", "orange_1", "yellow_3"],  # + 보조 램프 3 은 캐릭터별 extra 로
    "H": ["plum", "magenta_1", "magenta_2", "magenta_3", "magenta_4", "yellow_2", "yellow_3", "yellow_4", "ultra_dark", "white", "cyan_3"],
}
# 세트별 기본 색 단어(주 램프 3단 + 보조 + 강조 + off-white). 캐릭터가 words 를 주면 그것을 쓴다.
SET_WORDS = {
    "A": "dark magenta, hot magenta, pale pink, electric cyan, deep teal, solar yellow and off-white",
    "B": "deep teal, cyan, electric cyan, pale aqua, hot magenta, solar yellow and off-white",
    "C": "dark green, lime green, acid lime, pale lime, ultraviolet, sunset orange and off-white",
    "D": "deep violet, ultraviolet, lavender, gold, solar yellow, electric cyan and off-white",
    "E": "dark red-orange, orange, sunset orange, peach, electric cyan, acid lime and off-white",
    "F": "gold, solar yellow, cream, dark red-orange, ultraviolet, hot magenta and off-white",
    "N": "dark grey-mauve, grey-mauve, off-white, solar yellow and dark purple",
    "H": "dark magenta, hot magenta, pale pink, gold, solar yellow, electric cyan and off-white",
}

BANNED = ["pixel art", "pixelated", "64x64", "sprite", "image", "picture", "possibly", "appears", "seems", "cute", "creepy", "this shows"]

SPRITE_VIEW = ("The view is from the front at a slight three-quarter angle, showing the full body. "
               "The figure is centred and fills most of the frame height. "
               "The whole figure is visible with a clear margin on every side and nothing cut off. The background is transparent.")
BUST_VIEW = ("The view is from the front, showing the head and shoulders only, and the head fills most of the frame. "
             "The whole bust is visible with a clear margin on every side and nothing cut off. The background is transparent.")
SAT_VIEW = ("The view is from the front at a slight three-quarter angle, showing the whole object. "
            "The object is centred and fills most of the frame height. "
            "The whole object is visible with a clear margin on every side and nothing cut off. The background is transparent.")


def render(words):
    return ("A thin dark purple outline surrounds the figure, with flat hard-edged cel shading in three tones, "
            "light from the upper left, and a limited palette of %s." % words)


def _cap(s):
    return s[0].upper() + s[1:]


def palette_of(set_key, extra=()):
    names = list(SETS[set_key]) + [e for e in extra if e not in SETS[set_key]]
    assert len(names) <= 14, (set_key, len(names), names)
    return [C[n] for n in names]


def sprite(noun, verb, app, pose, facing, words):
    """[1 정체] [2 외형] [3 자세·방향] [4 구도] [5 배경] [6 렌더링]"""
    return ("%s %s, drawn in a chibi style with a large head and a small body. %s %s It faces three-quarters to the %s. %s %s"
            % (_cap(noun), verb, app, pose, facing, SPRITE_VIEW, render(words)))


def bust(noun, app, bpose, words):
    return ("A close-up bust portrait of %s looking straight at the viewer, drawn in a chibi style with a large head. %s %s %s %s"
            % (noun, app, bpose, BUST_VIEW, render(words)))


def satellite(sat_noun, owner, core, sat_desc, words):
    """보스 위성: 본체와 같은 외형 문장(core) 을 글자 그대로 공유 + 위성 고유 형태."""
    return ("%s floats in the air, a companion that belongs to %s, drawn large and simple. %s %s It floats facing three-quarters to the left. %s %s"
            % (_cap(sat_noun), owner, core, sat_desc, SAT_VIEW, render(words)))


def scene(what, desc, framing, words):
    """이벤트 일러스트(불투명 장면, 64×64 에서 1~2 오브젝트)."""
    return ("A scene of %s fills the frame edge to edge. %s %s "
            "The rendering uses thin dark purple outlines, flat hard-edged cel shading in three tones, light from the upper left, "
            "and a limited palette of %s." % (what, desc, framing, words))


def entry(caption, palette, note, **kw):
    d = {"caption": caption, "palette": palette, "note": note}
    d.update(kw)
    return d


def check(cid, cap, palette, max_pal=14, lo=120, hi=200):
    """단어 수·금지어·팔레트 검사. 위반 목록을 돌려준다(비어 있으면 통과)."""
    errs = []
    n = len(cap.split())
    if not lo <= n <= hi:
        errs.append("words %d" % n)
    low = cap.lower()
    for b in BANNED:
        if b in low:
            errs.append("banned '%s'" % b)
    if palette is not None:
        bad = [p for p in palette if p not in HEX]
        if bad:
            errs.append("off-palette %s" % bad)
        if len(palette) > max_pal:
            errs.append("palette %d > %d" % (len(palette), max_pal))
        if len(set(palette)) != len(palette):
            errs.append("palette dup")
    return errs
