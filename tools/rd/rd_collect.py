#!/usr/bin/env python3
"""고른 후보(data/rd/picks_*.json) → assets/ 로 복사(64×64 RGBA PNG, 팔레트 이미 trip32/지정 팔레트로 잠금) + 메타 JSON.
python3 tools/rd/rd_collect.py [--picks data/rd/picks_*.json ...] [--raw assets_raw/rd] [--suffix @r1] [--dry]
- 에셋 id → 파일: data/assets_manifest.json 의 file; master_* → assets/masters/<id>.png; bg_* → assets_raw/rd_bg/<id>.png (배경은 별도 합성).
- picks 값 -1 은 건너뜀. 후보 파일 이름 규칙: <id>[@rN]_<i>.png. 라운드 접미사는 picks 파일 안에 "round": N 이 있으면 사용(없으면 0)."""
import argparse, glob, json, os, shutil, sys, zlib
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(root)
ap = argparse.ArgumentParser(); ap.add_argument("--picks", nargs="*"); ap.add_argument("--raw", default="assets_raw/rd"); ap.add_argument("--dry", action="store_true")
a = ap.parse_args()
files = a.picks or sorted(glob.glob("data/rd/picks_*.json"))
man = {x["id"]: x for x in json.load(open("data/assets_manifest.json", encoding="utf-8"))["assets"]}
pal = {("#" + l.strip()) for l in open("palette/trip32.hex") if l.strip()}
done = 0; skipped = []
for pf in files:
    d = json.load(open(pf, encoding="utf-8")); rnd = d.get("round", 0); rounds = d.get("rounds", {})
    for aid, k in d["picks"].items():
        if k is None or k < 0: skipped.append(aid); continue
        r = rounds.get(aid, rnd)
        src = os.path.join(a.raw, "%s%s_%d.png" % (aid, "" if not r else "@r%d" % r, k))
        if not os.path.exists(src): print("MISSING", src); continue
        if aid in man: dst = man[aid]["file"]
        elif aid.startswith("master_"): dst = "assets/masters/%s.png" % aid
        elif aid.startswith("bg_"): dst = "assets_raw/rd_bg/%s.png" % aid
        else: print("NO DEST", aid); continue
        im = Image.open(src).convert("RGBA")
        assert im.size == (64, 64), (aid, im.size)
        if a.dry: print(aid, "->", dst); continue
        os.makedirs(os.path.dirname(dst), exist_ok=True); im.save(dst)
        cols = {("#%02x%02x%02x" % p[:3]) for p in im.getdata() if p[3]}
        meta = {"id": aid, "source": "ai", "model": "rd-flow-64", "job": os.path.basename(src)[:-4], "seed": (zlib.crc32(aid.encode()) % 900000) * 10 + r * 1000 + k,
                "round": r, "candidate": k, "size": [64, 64], "colors": len(cols), "off_palette": len(cols - pal)}
        json.dump(meta, open(dst[:-4] + ".json", "w"), ensure_ascii=False, indent=1); done += 1
print("복사 %d, 건너뜀(-1) %d: %s" % (done, len(skipped), skipped[:20]))
