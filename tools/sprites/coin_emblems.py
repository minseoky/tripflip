#!/usr/bin/env python3
"""153 코인(v2) × 앞/뒤 = 엠블럼 306장 생성 → assets/coins/coin_<slug>_h/_t.png (+ .json), data/coin_glyphs.json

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
    "COM_slime_sling": ("gum/lime_3/s", "gum/violet_3/f"),
    "COM_mushroom_tea": ("cup/lime_3", "mushroom/violet_3"),
    "COM_wobble": ("cycle/magenta_3/f", "arrow_up/lime_3"),
    "COM_mojo_bean": ("bean/lime_3", "seed/lime_3"),
    "COM_cool_breeze": ("wind/cyan_3", "wind/violet_4/f"),
    "COM_tail_tack": ("thorn/magenta_3/f", "target/magenta_3"),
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
    "COM_edge_file": ("blade/cyan_3/f", "star/magenta_3/s"),
    # ---- 희귀(22)
    "UNC_mirror": ("mirror/cyan_3", "cycle/violet_3/i"),
    "UNC_loaded_die": ("dice/magenta_3", "dice/violet_4/i"),
    "UNC_triple_threat": ("blade/lime_3/s", "burst/yellow_3/f"),
    "UNC_bank_vault": ("vault/cyan_3", "lock/yellow_3"),
    "UNC_hot_streak": ("flame/magenta_3/s", "chain/lime_3/i"),
    "UNC_insurance_chip": ("coin/cyan_3", "shield/lime_3/c"),
    "UNC_fortune_cookie": ("cookie/lime_3", "cookie/magenta_3/f"),
    "UNC_blink": ("butterfly/magenta_3", "flip/yellow_3/is"),
    "UNC_duplicator": ("twin/magenta_3/s", "twin/yellow_3/f"),
    "UNC_spike_shell": ("thorn/lime_3/i", "shell/violet_4/fi"),
    "UNC_acid_rain": ("rain/lime_3", "tear/lime_3/f"),
    "UNC_void_coin": ("void/lime_3/s", "void/magenta_3/i"),
    "UNC_time_warp": ("hourglass/magenta_3", "clock/lime_3"),
    "UNC_glitch_coin": ("glitch/cyan_3", "burst/violet_3/fs"),
    "UNC_rally_cry": ("horn/lime_3", "arrow_up/yellow_3/f"),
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
    # ---- v2 신규: 저주·종족 전용
    "CUR_hot_coal": ("flame/violet_3/i", "coal/magenta_3/i"),
    "CUR_mimic_mold": ("spore/violet_3/i", "cycle/magenta_3/i"),
    "GLM_sunspot": ("sunspot/magenta_3", "star/violet_4/f"),
    "GLM_rewrite": ("card/lime_3/p", "flip/violet_3/id"),
    "GLM_omen": ("crow/magenta_3", "bead/lime_3/s"),
    "GLM_shooting_star": ("comet/magenta_3/s", "star/yellow_3/s"),
    "GLM_eclipse": ("sun/violet_3/c", "moon/magenta_3/i"),
    "GLM_twin_star": ("twin/lime_3/s", "clover/magenta_3/f"),
    "GLM_halo": ("halo/lime_3/c", "shield/magenta_3/s"),
    "GLM_comet": ("planet/lime_3", "dice/yellow_3/s"),
    "MOG_ember_cap": ("ember/magenta_3", "snowflake/violet_3/f"),
    "MOG_slow_burn": ("logs/violet_3", "icicle/lime_3/f"),
    "MOG_puffball": ("mushroom/lime_3/d", "wind/magenta_3/f"),
    "MOG_compost": ("leaf/magenta_3", "snowflake/magenta_3/f"),
    "MOG_fireworks": ("burst/lime_3/s", "spore/magenta_3/f"),
    "MOG_sauna": ("heart/lime_3", "cloud/violet_4/f"),
    "MOG_hot_stone": ("shield/magenta_3", "snowflake/lime_3/f"),
    "MOG_spore_cloud": ("cloud/magenta_3/s", "ice/violet_4/s"),
    "CAR_molting": ("husk/lime_3", "hedgehog/violet_4/f"),
    "CAR_shell_toss": ("shellthrow/magenta_3", "vault/violet_4/d"),
    "CAR_barnacle": ("barnacle/magenta_3/d", "wall/magenta_3/i"),
    "CAR_hermit": ("conch/cyan_3/d", "bubble/violet_4"),
    "CAR_breakwater": ("wall/cyan_3/c", "wave/lime_3/f"),
    "CAR_rebound": ("burst/magenta_3/f", "thorn/lime_3/s"),
    "CAR_pincer_twice": ("pincer/magenta_3/d", "arrow_down/lime_3"),
    "CAR_shell_quake": ("crack/magenta_3/s", "shell/lime_3/c"),
    "ZIZ_static": ("sparkle/magenta_3/s", "cycle/violet_4/f"),
    "ZIZ_tail_whip": ("whip/magenta_3", "bolt/lime_3/s"),
    "ZIZ_rhythm": ("drum/lime_3/c", "record/magenta_3/f"),
    "ZIZ_eel_skin": ("scales/lime_3", "worm/violet_4/i"),
    "ZIZ_thunderclap": ("thunder/magenta_3/d", "burst/lime_3/f"),
    "ZIZ_relay": ("chain/lime_3/s", "twin/magenta_3/f"),
    "ZIZ_zigzag": ("zigzag/magenta_3/f", "zigzag/lime_3/i"),
    "ZIZ_overload": ("bolt/violet_3/s", "flip/magenta_3/s"),
    "NUL_moth": ("moth/violet_3/i", "moth/magenta_3/f"),
    "NUL_lights_out": ("moon/violet_3/i", "candle/magenta_3/f"),
    "NUL_black_cat": ("cat/violet_3/d", "thorn/magenta_3/fi"),
    "NUL_hush": ("bell/violet_3/i", "cloud/magenta_3/fs"),
    "NUL_coal": ("snowflake/violet_3/i", "flame/magenta_3/f"),
    "NUL_umbra": ("void/violet_3/i", "fist/magenta_3/f"),
    "NUL_puppet": ("puppet/violet_3", "twin/magenta_3/fi"),
    "NUL_midnight": ("clock/violet_3/i", "moon/magenta_3/s"),
    "ECH_chorus": ("note/lime_3/s", "dart/magenta_3/f"),
    "ECH_jelly_drop": ("tear/lime_3", "bubble/magenta_3/f"),
    "ECH_jelly_cube": ("cube/cyan_3/c", "twin/violet_4/d"),
    "ECH_jelly_mold": ("pudding/magenta_3/d", "target/violet_4"),
    "ECH_stereo": ("speaker/magenta_3/d", "hammer/lime_3/s"),
    "ECH_round": ("cycle/lime_3/s", "card/lime_3/f"),
    "ECH_crowd": ("crowd/magenta_3/s", "arrow_up/lime_3/d"),
    "ECH_feedback": ("mic/lime_3/s", "burst/magenta_3/fi"),
    # ---- v2 신규: 일반
    "COM_match_box": ("matchbox/magenta_3", "flame/lime_3/f"),
    "COM_snowball": ("snowball/cyan_3/s", "ripple/violet_4/f"),
    "COM_tinderbox": ("bomb/lime_3", "card/magenta_3/f"),
    "COM_salt_line": ("salt/lime_3/u", "shield/violet_3/u"),
    "COM_pepper_bomb": ("pepper/magenta_3/s", "tear/violet_4/f"),
    "COM_fuse": ("fuse/lime_3/u", "worm/magenta_3/f"),
    "COM_rewind_tape": ("tape/magenta_3", "clock/violet_4/f"),
    "COM_paper_crane": ("crane/lime_3", "bead/magenta_3/f"),
    "COM_kazoo": ("horn/magenta_3/f", "note/violet_4/f"),
    "COM_side_bell": ("bell/magenta_3/s", "bell/lime_3/f"),
    # ---- v2 신규: 희귀·전설
    "UNC_kiln": ("kiln/magenta_3/c", "wall/lime_3/f"),
    "UNC_thermostat": ("thermo/cyan_3", "ice/lime_3"),
    "UNC_tuning_fork": ("fork/magenta_3/s", "ripple/lime_3/f"),
    "UNC_porcupine": ("hedgehog/lime_3/s", "hammer/magenta_3/f"),
    "UNC_venom_pin": ("needle/magenta_3/i", "crack/lime_3/f"),
    "UNC_juggler": ("balls/lime_3/d", "arrow_up/magenta_3/fd"),
    "UNC_hex_doll": ("doll/violet_3/i", "heart/lime_3/f"),
    "UNC_two_faced": ("mask/magenta_3", "flip/lime_3/f"),
    "RAR_supernova": ("nova/magenta_3/s", "snowflake/violet_3/c"),
    "RAR_hydra": ("hydra/lime_3/d", "ripple/magenta_3/fs"),
    "RAR_cursed_crown": ("skull/violet_3/i", "anvil/magenta_3/fd"),
    "RAR_glass_cannon": ("cannon/magenta_3/s", "target/lime_3/f"),
    # ---- A6 저주 재설계: 저주(보라·자홍 + 잉크 = 새겨진/깨진 느낌)
    "CUR_moth_hole": ("holes/violet_3/i", "moth/magenta_3/fi"),
    "CUR_tab_ledger": ("ledger/magenta_3/i", "ember/violet_3/i"),
    "CUR_late_fee": ("bill/violet_3/i", "clock/magenta_3/i"),
    "CUR_leech_seal": ("leech/magenta_3/i", "stamp/violet_3/i"),
    "CUR_mold_spread": ("mold/violet_3/i", "spore/magenta_3/fi"),
    "CUR_gnaw_interest": ("coin/magenta_3/i", "teeth/violet_3/i"),
    "CUR_ominous_clap": ("hands/violet_3/i", "skull/magenta_3/i"),
    "CUR_ash_pile": ("ashpile/violet_3/i", "wind/violet_3/fi"),
    "CUR_salt_wound": ("bandage/magenta_3/i", "salt/violet_3/i"),
    "CUR_double_bill": ("bill/magenta_3/id", "bomb/violet_3/i"),
    "CUR_rust_lock": ("lock/violet_3/ic", "chain/violet_3/fi"),
    "CUR_wet_fuse": ("fuse/violet_3/i", "tear/magenta_3/fi"),
    "CUR_staring_eye": ("eyes/magenta_3/i", "eyes/violet_3/fi"),
    "CUR_shadow_debt": ("coin/violet_3/id", "silhouette/magenta_3/i"),
    # ---- A6 지원(저주 연료·변환·증식): 일반 코인 톤(밝은 본색) + 저주 모티프
    "COM_curse_candle": ("candle/violet_3/s", "net/violet_3/c"),
    "COM_ash_broom": ("broom/lime_3", "sparkle/violet_4/fs"),
    "UNC_hex_mortar": ("mortar/magenta_3", "snowflake/lime_3/c"),
    "UNC_debt_bell": ("bell/magenta_3/d", "mold/lime_3/p"),
    "RAR_black_ledger": ("ledger/lime_3/s", "ledger/violet_4/f"),
    "COM_cold_ashes": ("urn/lime_3", "icicle/violet_4"),
    "UNC_scapegoat": ("goat/lime_3", "shield/violet_3/c"),
    "NUL_shadow_tab": ("silhouette/violet_3/p", "dart/violet_3/i"),
    "MOG_coal_bed": ("coal/lime_3/p", "burst/violet_4"),
    "ECH_mold_twin": ("mold/magenta_3/s", "mold/violet_3/fd"),
    # ---- A7 직업 코인(F6): 종족 문양 — 글림 연두·보라 별/눈, 무그 자홍·연두 버섯 곁가지, 카라파스 자홍·연두 껍질 곁가지, 지지 번개, 눌 보라 잉크, 에코 젤리
    "GLM_side_glance": ("eye/lime_3/s", "star/violet_3/fs"),
    "GLM_star_string": ("thread/lime_3/s", "constellation/violet_3/f"),
    "GLM_fortune_top": ("top/lime_3/s", "nova/violet_3/f"),
    "MOG_coal_glove": ("glove/magenta_3/s", "icicle/lime_3"),
    "CAR_venom_claw": ("teeth/lime_3/d", "tear/magenta_3/f"),
    "CAR_spike_scatter": ("thorn/lime_3/fd", "target/magenta_3/fd"),
    "ZIZ_spark_hands": ("fist/lime_3/s", "thunder/magenta_3/f"),
    "NUL_shadow_haggle": ("scales/violet_3/i", "card/violet_3/fp"),
    "ECH_jelly_dome": ("pudding/cyan_3/s", "conch/lime_3/f"),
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
