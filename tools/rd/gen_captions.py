#!/usr/bin/env python3
"""RD Flow 64 캡션 전량 생성 → data/rd/captions_{aliens,bosses,species,portraits,events}.json
python3 tools/rd/gen_captions.py [--check-only]
정본은 tools/rd/captions/*.py 의 데이터이며 JSON 은 산출물이다(ART_BIBLE §4.2·§4.3).
검사: 단어 120~200, 금지어, 팔레트 ≤14(이벤트는 None), 외형 블록 공유(종족↔초상화, 보스 core↔위성·초상화), 소품 문구 고유성.
"""
import json
import os
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from captions import common as cm  # noqa: E402
from captions.aliens_a12 import ALIENS as A12  # noqa: E402
from captions.aliens_a3_elite import ALIENS as A3E  # noqa: E402
from captions.bosses import BOSSES  # noqa: E402
from captions.species_npc import SPECIES, NPCS  # noqa: E402
from captions.events import EVENTS  # noqa: E402

OUT = os.path.join(cm.ROOT, "data", "rd")


def words_of(e):
    return e.get("words") or cm.SET_WORDS[e["set"]]


def base_seed(aid):
    """rd_jobs.py 의 기본 시드(라운드 0)와 같은 식."""
    return (zlib.crc32(aid.encode()) % 900000) * 10


def link_seeds(files):
    """초상화 seed = 전신(seed_of) 시드 + 1 (ART_BIBLE §4.3.5). rd_jobs.py 가 "seed" 를 읽는다."""
    for d in files.values():
        for v in d.values():
            if v.get("seed_of"):
                v["seed"] = base_seed(v["seed_of"]) + 1


def build():
    aliens, bosses, species, portraits, events = {}, {}, {}, {}, {}
    props = {}
    for e in A12 + A3E:
        pal = cm.palette_of(e["set"], e.get("extra", ()))
        cap = cm.sprite(e["noun"], e["verb"], e["app"], e["pose"], "left", words_of(e))
        meta = {"body": e["body"], "set": e["set"]}
        if e.get("elite"):
            meta["elite"] = True
        aliens["alien_" + e["id"]] = cm.entry(cap, pal, e["note"], **meta)
        props["alien_" + e["id"]] = e["prop"]
    for b in BOSSES:
        pal = cm.palette_of(b["set"], b.get("extra", ()))
        w = words_of(b)
        app = b["core"] + " " + b["app"]
        bosses["boss_" + b["id"]] = cm.entry(cm.sprite(b["noun"], b["verb"], app, b["pose"], "left", w), pal, b["note"], set=b["set"])
        props["boss_" + b["id"]] = b["prop"]
        for k, (sat_noun, sat_desc, sat_note) in enumerate(b["sats"], 1):
            sid = "boss_%s_sat%d" % (b["id"], k)
            bosses[sid] = cm.entry(cm.satellite(sat_noun, b["noun"], b["core"], sat_desc, w), pal, b["note"].split(":")[0] + " " + sat_note, set=b["set"], owner="boss_" + b["id"])
        for suffix, e_noun, e_verb, e_desc, e_pose, e_note in b.get("ents", ()):
            eid = "boss_%s_%s" % (b["id"], suffix)
            bosses[eid] = cm.entry(cm.sprite(e_noun, e_verb, b["core"] + " " + e_desc, e_pose, "left", w), pal, b["note"].split(":")[0] + " " + e_note, set=b["set"], owner="boss_" + b["id"])
        portraits["portrait_" + b["id"]] = cm.entry(cm.bust(b["noun"], app, b["bpose"], w), pal, "보스 흉상 — " + b["note"], set=b["set"], seed_of="boss_" + b["id"])
    for s in SPECIES:
        pal = cm.palette_of(s["set"], s.get("extra", ()))
        w = words_of(s)
        species["species_" + s["id"]] = cm.entry(cm.sprite(s["noun"], s["verb"], s["app"], s["pose"], "right", w), pal, s["note"], set=s["set"])
        portraits["portrait_" + s["id"]] = cm.entry(cm.bust(s["noun"], s["app"], s["bpose"], w), pal, "종족 흉상 — " + s["note"], set=s["set"], seed_of="species_" + s["id"])
        props["species_" + s["id"]] = s["prop"]
    for n in NPCS:
        pal = cm.palette_of(n["set"], n.get("extra", ()))
        portraits["portrait_" + n["id"]] = cm.entry(cm.bust(n["noun"], n["app"], n["bpose"], words_of(n)), pal, n["note"], set=n["set"])
        props["portrait_" + n["id"]] = n["prop"]
    for v in EVENTS:
        events["event_" + v["id"]] = cm.entry(cm.scene(v["what"], v["desc"], v["framing"], v["words"]), None, v["note"], opaque=True)
    files = {"aliens": aliens, "bosses": bosses, "species": species, "portraits": portraits, "events": events}
    link_seeds(files)
    return files, props


def validate(files, props):
    errs = []
    allcaps = {k: v for d in files.values() for k, v in d.items()}
    for k, v in allcaps.items():
        for e in cm.check(k, v["caption"], v["palette"]):
            errs.append("%s: %s" % (k, e))
        low = v["caption"].lower()
        if k.startswith("event_"):
            if "transparent" in low:
                errs.append("%s: event must be opaque" % k)
        elif "the background is transparent." not in low:
            errs.append("%s: missing transparent sentence" % k)
    # 외형 블록 공유
    for s in SPECIES:
        for key in ("species_" + s["id"], "portrait_" + s["id"]):
            if s["app"] not in allcaps[key]["caption"]:
                errs.append("%s: appearance block not shared" % key)
    for b in BOSSES:
        for key in [k for k in allcaps if k.startswith("boss_" + b["id"])] + ["portrait_" + b["id"]]:
            if b["core"] not in allcaps[key]["caption"]:
                errs.append("%s: core block not shared" % key)
    # 소품 문구 고유성: prop 문구가 다른 캡션(같은 캐릭터 계열 제외)에 나타나면 안 됨
    for k, p in props.items():
        base = k.split("_", 1)[1]
        for k2, v in allcaps.items():
            if base in k2:
                continue
            if p.lower() in v["caption"].lower():
                errs.append("%s: prop '%s' also in %s" % (k, p, k2))
    # 색 단어가 잠금 팔레트 안의 색만 쓰는지(캐릭터만, 색 단어 사전 기준)
    name_of_hex = {h: n for n, h in cm.C.items()}
    for k, v in allcaps.items():
        if v["palette"] is None:
            continue
        allowed = {cm.WORD[name_of_hex[h]] for h in v["palette"]} | {"dark purple"}
        low = v["caption"].lower()
        for word in set(cm.WORD.values()):
            if word in allowed or word not in low:
                continue
            # 더 긴 허용 단어의 일부인 경우(예: 'cyan' in 'electric cyan')는 그 단어만 쓰였는지 확인
            rest = low
            for a in sorted(allowed, key=len, reverse=True):
                rest = rest.replace(a, " ")
            if word in rest:
                errs.append("%s: colour word '%s' not in lock set" % (k, word))
    return errs


def main(argv=None):
    check_only = "--check-only" in (argv or sys.argv[1:])
    files, props = build()
    errs = validate(files, props)
    total = sum(len(d) for d in files.values())
    for name, d in files.items():
        ws = [len(v["caption"].split()) for v in d.values()]
        print("%-10s %3d captions, words %d~%d (avg %d)" % (name, len(d), min(ws), max(ws), sum(ws) // len(ws)))
    if errs:
        print("\n".join("ERR " + e for e in errs))
        print("%d errors" % len(errs))
        return 1
    if not check_only:
        os.makedirs(OUT, exist_ok=True)
        for name, d in files.items():
            p = os.path.join(OUT, "captions_%s.json" % name)
            with open(p, "w", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False, indent=1)
                f.write("\n")
        print("wrote %d captions → %s" % (total, os.path.relpath(OUT, cm.ROOT)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
