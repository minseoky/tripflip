"""A5 일회성: coin_emblems.py 의 COINS 에서 폐기 코인 줄을 빼고, 개편 코인 줄을 갈고, v2 신규 코인 블록을 덧붙인다."""
import re

NEW = [
    ("# ---- v2 신규: 저주·종족 전용", None),
    ("CUR_hot_coal", ("flame/violet_3/i", "coal/magenta_3/i")),
    ("CUR_mimic_mold", ("spore/violet_3/i", "cycle/magenta_3/i")),
    ("GLM_sunspot", ("sunspot/magenta_3", "star/violet_4/f")),
    ("GLM_rewrite", ("card/lime_3/p", "flip/violet_3/i")),
    ("GLM_omen", ("crow/magenta_3", "bead/lime_3/s")),
    ("GLM_shooting_star", ("comet/magenta_3/s", "star/yellow_3/s")),
    ("GLM_eclipse", ("sun/violet_3/c", "moon/magenta_3/i")),
    ("GLM_twin_star", ("twin/lime_3/s", "clover/magenta_3/f")),
    ("GLM_halo", ("halo/lime_3/c", "shield/magenta_3/s")),
    ("GLM_comet", ("planet/lime_3", "dice/yellow_3/s")),
    ("MOG_ember_cap", ("ember/magenta_3", "snowflake/violet_3/f")),
    ("MOG_slow_burn", ("logs/violet_3", "cloud/lime_3/f")),
    ("MOG_puffball", ("mushroom/lime_3/d", "icicle/violet_3/f")),
    ("MOG_compost", ("leaf/magenta_3", "snowflake/magenta_3/f")),
    ("MOG_fireworks", ("burst/lime_3/s", "spore/magenta_3/f")),
    ("MOG_sauna", ("heart/lime_3", "bubble/violet_3/f")),
    ("MOG_hot_stone", ("shield/magenta_3", "snowflake/lime_3/f")),
    ("MOG_spore_cloud", ("cloud/magenta_3/s", "icicle/magenta_3/s")),
    ("CAR_molting", ("husk/lime_3", "thorn/violet_4/f")),
    ("CAR_shell_toss", ("shellthrow/magenta_3", "shield/violet_4/d")),
    ("CAR_barnacle", ("barnacle/magenta_3/d", "wall/magenta_3/i")),
    ("CAR_hermit", ("conch/cyan_3/d", "bubble/violet_4")),
    ("CAR_breakwater", ("wall/cyan_3", "wave/lime_3/f")),
    ("CAR_rebound", ("burst/magenta_3/f", "thorn/lime_3/s")),
    ("CAR_pincer_twice", ("pincer/magenta_3/d", "arrow_down/lime_3")),
    ("CAR_shell_quake", ("crack/magenta_3/s", "shell/lime_3/c")),
    ("ZIZ_static", ("sparkle/magenta_3/s", "cycle/violet_4/f")),
    ("ZIZ_tail_whip", ("whip/magenta_3", "bolt/lime_3/s")),
    ("ZIZ_rhythm", ("drum/lime_3", "record/magenta_3/f")),
    ("ZIZ_eel_skin", ("scales/lime_3", "shield/violet_3")),
    ("ZIZ_thunderclap", ("thunder/magenta_3/d", "burst/lime_3/f")),
    ("ZIZ_relay", ("chain/lime_3/s", "twin/magenta_3/f")),
    ("ZIZ_zigzag", ("zigzag/magenta_3/f", "zigzag/lime_3/i")),
    ("ZIZ_overload", ("bolt/lime_3/s", "flip/magenta_3/i")),
    ("NUL_moth", ("moth/violet_3/i", "moth/magenta_3/f")),
    ("NUL_lights_out", ("moon/violet_3/i", "candle/magenta_3/f")),
    ("NUL_black_cat", ("cat/violet_3/d", "slashes/magenta_3/fi")),
    ("NUL_hush", ("hush/violet_3", "cloud/magenta_3/f")),
    ("NUL_coal", ("snowflake/violet_3/i", "flame/magenta_3/f")),
    ("NUL_umbra", ("void/violet_3/i", "fist/magenta_3/f")),
    ("NUL_puppet", ("puppet/violet_3", "twin/magenta_3/fi")),
    ("NUL_midnight", ("clock/violet_3/i", "moon/magenta_3/s")),
    ("ECH_chorus", ("note/lime_3/s", "dart/magenta_3/f")),
    ("ECH_jelly_drop", ("tear/lime_3", "bubble/magenta_3/f")),
    ("ECH_jelly_cube", ("cube/cyan_3/c", "twin/violet_4/d")),
    ("ECH_jelly_mold", ("pudding/magenta_3/d", "target/violet_4")),
    ("ECH_stereo", ("horn/magenta_3/d", "hammer/lime_3/s")),
    ("ECH_round", ("cycle/lime_3/s", "card/lime_3/f")),
    ("ECH_crowd", ("crowd/magenta_3/s", "shield/lime_3/d")),
    ("ECH_feedback", ("mic/lime_3/s", "burst/magenta_3/fi")),
    ("# ---- v2 신규: 일반", None),
    ("COM_match_box", ("matchbox/magenta_3", "flame/lime_3/f")),
    ("COM_snowball", ("snowball/cyan_3/s", "ripple/violet_4/f")),
    ("COM_tinderbox", ("bomb/lime_3", "card/magenta_3/f")),
    ("COM_salt_line", ("salt/lime_3/u", "shield/violet_3/u")),
    ("COM_pepper_bomb", ("pepper/magenta_3/s", "tear/violet_4/f")),
    ("COM_fuse", ("fuse/lime_3/u", "worm/magenta_3/f")),
    ("COM_rewind_tape", ("tape/magenta_3", "clock/violet_4/f")),
    ("COM_paper_crane", ("crane/lime_3", "bead/magenta_3/f")),
    ("COM_kazoo", ("horn/magenta_3/f", "note/violet_4/f")),
    ("COM_side_bell", ("bell/magenta_3/s", "bell/lime_3/f")),
    ("# ---- v2 신규: 희귀·전설", None),
    ("UNC_kiln", ("kiln/magenta_3/c", "wall/lime_3/f")),
    ("UNC_thermostat", ("thermo/cyan_3", "ice/lime_3")),
    ("UNC_tuning_fork", ("fork/magenta_3/s", "shield/lime_3/f")),
    ("UNC_porcupine", ("hedgehog/lime_3/s", "hammer/magenta_3/f")),
    ("UNC_venom_pin", ("needle/magenta_3/i", "crack/lime_3/f")),
    ("UNC_juggler", ("balls/lime_3/d", "arrow_up/magenta_3/f")),
    ("UNC_hex_doll", ("doll/violet_3/i", "heart/lime_3/f")),
    ("UNC_two_faced", ("mask/magenta_3", "flip/lime_3/f")),
    ("RAR_supernova", ("nova/magenta_3/s", "snowflake/violet_3/c")),
    ("RAR_hydra", ("hydra/lime_3/d", "ripple/magenta_3/fs")),
    ("RAR_cursed_crown", ("skull/violet_3/i", "anvil/magenta_3/fd")),
    ("RAR_glass_cannon", ("cannon/magenta_3/s", "target/lime_3/f")),
]
REWRITE = {
    "UNC_glitch_coin": ("glitch/cyan_3", "burst/violet_3/fs"),
    "COM_edge_file": ("blade/cyan_3/f", "star/magenta_3/s"),
}
RETIRED = ["COM_neon_dart", "COM_heads_hammer", "UNC_heads_up", "UNC_tails_tax", "UNC_jackpot_lever",
           "COM_flipflop", "UNC_chill_pill", "UNC_marked_card", "COM_hype_horn"]

p = "tools/sprites/coin_emblems.py"
lines = open(p, encoding="utf-8").read().split("\n")
out = []
for ln in lines:
    m = re.match(r'    "([A-Z]{3}_\w+)": \(', ln)
    if m and m.group(1) in RETIRED:
        continue
    if m and m.group(1) in REWRITE:
        h, t = REWRITE[m.group(1)]
        ln = '    "%s": ("%s", "%s"),' % (m.group(1), h, t)
    if ln == "}" and out and out[-1].startswith('    "RAR_singularity"'):
        for k, v in NEW:
            if v is None:
                out.append("    " + k)
            else:
                out.append('    "%s": ("%s", "%s"),' % (k, v[0], v[1]))
    out.append(ln)
open(p, "w", encoding="utf-8").write("\n".join(out))
