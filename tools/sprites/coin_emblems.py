#!/usr/bin/env python3
"""90 코인 × 앞/뒤 = 엠블럼 180장 생성 → assets/coins/coin_<slug>_h/_t.png (+ .json), data/coin_glyphs.json

슬러그 = 코인 ID 전체 소문자(`BAS_jab` → `coin_bas_jab`; DATA_SCHEMA §0).
항목 표기: "모티프/강조색/플래그" — 플래그: f 좌우반전, i 잉크(L↔K, 짙은 모양), s 반짝, d 점 3, c 모서리 점, u 밑줄, p 플러스.
규칙: 앞면(필드 주황)에는 주황·노랑 계열 강조색 금지, 뒷면(필드 시안)에는 시안 계열 금지(필드와 합쳐진다).
의미 규칙: 피해=주먹·번개·칼날·다트·망치·베기 / 방어=방패·껍질·벽·금고·거품 / 회복=하트·잎·컵·알약 / 행운=클로버·별·주사위·쿠키 /
          트립=소용돌이·버섯·포자·만화경·글리치 / 복제=쌍둥이 / 리토스=순환 / 뒤집기=뒤집기 / 드로우=화살표·카드·시계 / 없음=금지(null).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib  # noqa: E402
from pxlib import ROOT  # noqa: E402
import glyphs  # noqa: E402

DECO = {"s": "spark", "d": "dots", "c": "corners", "u": "under", "p": "plus"}

COINS = {
    # ---- 기본·저주
    "BAS_jab": ("burst/magenta_3", "burst/violet_3/f"),
    "BAS_shell": ("shell/cyan_3", "shell/violet_4/f"),
    "BAS_penny": ("coin/lime_3/s", "coin/yellow_3/i"),
    "CUR_lead_slug": ("null/violet_3/i", "anvil/magenta_3/i"),
    "CUR_bad_vibe": ("swirl/lime_3/i", "crack/magenta_3"),
    # ---- 종족 전용
    "GLM_star_chart": ("constellation/lime_3", "moon/yellow_3"),
    "GLM_fortune_dart": ("dart/magenta_3", "target/yellow_3"),
    "GLM_oracle_eye": ("eye/violet_3", "eye/magenta_3/i"),
    "GLM_wish_bell": ("bell/cyan_3", "bead/yellow_3/s"),
    "MOG_spore_bomb": ("bomb/violet_3/s", "spore/lime_3"),
    "MOG_mushroom_drum": ("drum/magenta_3", "mushroom/lime_3"),
    "MOG_chill_spore": ("snowflake/cyan_3", "spore/violet_4/i"),
    "MOG_cap_shield": ("mushroom/magenta_3/f", "shield/violet_4"),
    "CAR_shell_slam": ("shell/magenta_3/s", "wall/violet_4/d"),
    "CAR_spike_curl": ("thorn/magenta_3", "shell/lime_3/i"),
    "CAR_tide_pool": ("wave/cyan_3", "bubble/lime_3/f"),
    "CAR_claw": ("slashes/magenta_3", "slashes/violet_3/fi"),
    "ZIZ_spark_chain": ("chain/magenta_3/s", "bolt/yellow_3/f"),
    "ZIZ_eel_tail": ("snake/lime_3", "worm/lime_3/f"),
    "ZIZ_pulse": ("bolt/magenta_3", "sparkle/lime_3/f"),
    "ZIZ_current": ("twin/cyan_3/f", "cycle/yellow_3"),
    "NUL_shade_blade": ("blade/violet_3", "blade/magenta_3/fis"),
    "NUL_inverse_coin": ("arrow_down/violet_3", "cycle/violet_4/fi"),
    "NUL_void_drum": ("shield/violet_3/i", "drum/violet_3/i"),
    "NUL_shadow_mirror": ("mirror/violet_3", "flip/violet_4/i"),
    "ECH_twin_coin": ("twin/lime_3", "dart/lime_3/f"),
    "ECH_jelly_wall": ("gum/cyan_3", "wall/lime_3"),
    "ECH_echo_bell": ("bell/lime_3/s", "cycle/lime_3/f"),
    "ECH_resonator": ("gear/magenta_3", "ripple/magenta_3/i"),
    # ---- 일반(28)
    "COM_laser_lollipop": ("lollipop/violet_3", "null/magenta_3"),
    "COM_bubble_shield": ("bubble/cyan_3", "bubble/violet_4/f"),
    "COM_streak_hammer": ("hammer/magenta_3", "chain/violet_4/f"),
    "COM_lucky_clover": ("clover/lime_3/s", "clover/yellow_3/f"),
    "COM_double_dip": ("slashes/magenta_3/d", "slashes/magenta_2/f"),
    "COM_glow_worm": ("worm/lime_3", "worm/violet_3/f"),
    "COM_neon_dart": ("dart/lime_3/f", "dart/magenta_3/i"),
    "COM_slime_sling": ("gum/lime_3/s", "gum/violet_3/f"),
    "COM_mushroom_tea": ("cup/lime_3", "mushroom/violet_3"),
    "COM_wobble": ("cycle/magenta_3/f", "arrow_up/lime_3"),
    "COM_flipflop": ("flip/cyan_3", "flip/lime_3/f"),
    "COM_mojo_bean": ("bean/lime_3", "seed/lime_3"),
    "COM_cool_breeze": ("wind/cyan_3", "wind/violet_4/f"),
    "COM_hype_horn": ("horn/magenta_3", "horn/magenta_3/fs"),
    "COM_tail_tack": ("thorn/magenta_3/f", "target/magenta_3"),
    "COM_heads_hammer": ("hammer/lime_3/s", "burst/lime_3/f"),
    "COM_rubber_wall": ("wall/magenta_3", "wall/lime_3/fi"),
    "COM_glitter_bomb": ("bomb/lime_3/s", "sparkle/magenta_3/f"),
    "COM_call_card": ("card/lime_3", "card/violet_4/f"),
    "COM_dizzy_disc": ("swirl/magenta_3", "record/lime_3"),
    "COM_pocket_sun": ("sun/magenta_3", "sun/violet_3/fs"),
    "COM_pocket_moon": ("moon/lime_3", "moon/yellow_3/f"),
    "COM_sticky_gum": ("gum/magenta_3", "gum/lime_3/fi"),
    "COM_vanish_star": ("star/violet_3/s", "shield/yellow_3/s"),
    "COM_echo_drop": ("twin/violet_3", "tear/violet_4"),
    "COM_peek_lens": ("lens/magenta_3", "eye/lime_3"),
    "COM_bless_bead": ("bead/lime_3", "bead/yellow_3/fd"),
    "COM_edge_file": ("blade/cyan_3/f", "prism/magenta_3"),
    # ---- 희귀(22)
    "UNC_mirror": ("mirror/cyan_3", "cycle/violet_3/i"),
    "UNC_loaded_die": ("dice/magenta_3", "dice/violet_4/i"),
    "UNC_triple_threat": ("blade/lime_3/s", "burst/yellow_3/f"),
    "UNC_bank_vault": ("vault/cyan_3", "lock/yellow_3"),
    "UNC_hot_streak": ("flame/magenta_3/s", "chain/lime_3/i"),
    "UNC_jackpot_lever": ("lever/magenta_3", "swirl/yellow_3"),
    "UNC_insurance_chip": ("coin/cyan_3", "shield/lime_3/c"),
    "UNC_fortune_cookie": ("cookie/lime_3", "cookie/magenta_3/f"),
    "UNC_tails_tax": ("dart/violet_3", "coin/magenta_3/fd"),
    "UNC_heads_up": ("sun/lime_3/s", "dart/violet_4"),
    "UNC_blink": ("butterfly/magenta_3", "flip/yellow_3/is"),
    "UNC_duplicator": ("twin/magenta_3/s", "twin/yellow_3/f"),
    "UNC_spike_shell": ("thorn/lime_3/i", "shell/violet_4/fi"),
    "UNC_acid_rain": ("rain/lime_3", "tear/lime_3/f"),
    "UNC_void_coin": ("void/lime_3/s", "void/magenta_3/i"),
    "UNC_time_warp": ("hourglass/magenta_3", "clock/lime_3"),
    "UNC_glitch_coin": ("glitch/cyan_3", "glitch/violet_3/f"),
    "UNC_chill_pill": ("pill/cyan_3", "snowflake/violet_4/f"),
    "UNC_rally_cry": ("horn/lime_3", "arrow_up/yellow_3/f"),
    "UNC_marked_card": ("target/lime_3", "card/magenta_3"),
    "UNC_safety_net": ("net/magenta_3", "shield/lime_3/s"),
    "UNC_prophecy": ("comet/lime_3", "moon/violet_3/s"),
    # ---- 전설(11)
    "RAR_third_eye": ("third_eye/lime_3", "third_eye/violet_3/f"),
    "RAR_golden_edge": ("crown/cyan_3/u", "kaleido/yellow_3"),
    "RAR_infinity_coin": ("infinity/magenta_3", "infinity/lime_3/f"),
    "RAR_house_key": ("key/magenta_3", "lock/magenta_3/fi"),
    "RAR_fate_dial": ("dial/lime_3", "dial/magenta_3/f"),
    "RAR_chain_lightning": ("bolt/lime_3/s", "bolt/magenta_3/fi"),
    "RAR_wild_coin": ("kaleido/cyan_3", "prism/yellow_3/f"),
    "RAR_phoenix": ("phoenix/violet_3", "feather/magenta_3"),
    "RAR_dealer_glove": ("glove/cyan_3", "card/yellow_3/f"),
    "RAR_overdose": ("pill/magenta_3/s", "flame/violet_3/f"),
    "RAR_singularity": ("void/cyan_3/c", "ufo/yellow_3"),
}

HEADS_BAN = ("orange_", "yellow_")
TAILS_BAN = ("cyan_",)


def parse(spec):
    parts = spec.split("/")
    motif, accent = parts[0], parts[1]
    flags = parts[2] if len(parts) > 2 else ""
    deco = None
    for ch in flags:
        if ch in DECO:
            deco = DECO[ch]
    return dict(motif=motif, accent=accent, flip="f" in flags, ink="i" in flags, deco=deco)


def slug(cid):
    return "coin_" + cid.lower()


def render(spec, face):
    p = parse(spec)
    return glyphs.emblem(p["motif"], face, accent=p["accent"], deco=p["deco"], flip=p["flip"], ink=p["ink"])


def build():
    d = os.path.join(ROOT, "assets", "coins")
    os.makedirs(d, exist_ok=True)
    mapping = {}
    for cid, (h, t) in COINS.items():
        ph, pt = parse(h), parse(t)
        mapping[cid] = {"h": ph["motif"], "t": pt["motif"], "h_style": h, "t_style": t}
        for face, spec in (("h", h), ("t", t)):
            id_ = "%s_%s" % (slug(cid), face)
            path = os.path.join(d, id_ + ".png")
            pxlib.save(render(spec, face), path)
            with open(path[:-4] + ".json", "w", encoding="utf-8") as f:
                json.dump({"id": id_, "kind": "coin", "size": [16, 16], "frames": 1}, f)
    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    with open(os.path.join(ROOT, "data", "coin_glyphs.json"), "w", encoding="utf-8") as f:
        json.dump(mapping, f, ensure_ascii=False, indent=1)
    return mapping


if __name__ == "__main__":
    m = build()
    print(len(m), "coins →", 2 * len(m), "emblems")
