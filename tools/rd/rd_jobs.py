#!/usr/bin/env python3
"""RD Flow 64 요청 JSON 생성.
python3 tools/rd/rd_jobs.py <captions.json ...> --out queue_rd [--n 6] [--round 0] [--only id,id] [--palette-all]
captions.json 형식: {id: {"caption": str, "palette": [hex..]|null, "note": str}} (또는 {id: caption}).
- 작업 id = 에셋 id (라운드>0 이면 id@rN). 시드 = crc32(id)*10 + 라운드*1000 (재현 가능). 캡션에 "seed" 가 있으면 그 값 + 라운드*1000(초상화 = 전신 시드 + 1, ART_BIBLE §4.3.5).
- palette 가 null/없음: 카드·장면은 trip32 전체로 잠금, 캐릭터는 trip32 전체. 있으면 그 팔레트로 잠금.
- 투명 여부: 캡션에 'background is transparent' 가 있으면 투명, 아니면 불투명."""
import argparse, json, os, zlib
ap = argparse.ArgumentParser(); ap.add_argument("captions", nargs="+"); ap.add_argument("--out", default="queue_rd")
ap.add_argument("--n", type=int, default=6); ap.add_argument("--round", type=int, default=0); ap.add_argument("--only", default="")
ap.add_argument("--steps", type=int, default=16); ap.add_argument("--guidance", type=float, default=4.0)
a = ap.parse_args()
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
dsr = ["#" + l.strip() for l in open(os.path.join(root, "palette", "trip32.hex")) if l.strip()]
only = set(x for x in a.only.split(",") if x)
os.makedirs(a.out, exist_ok=True); n = 0
for f in a.captions:
    for aid, v in json.load(open(f, encoding="utf-8")).items():
        if only and aid not in only: continue
        cap = v if isinstance(v, str) else v["caption"]
        pal = None if isinstance(v, str) else v.get("palette")
        jid = aid if a.round == 0 else "%s@r%d" % (aid, a.round)
        base = (v.get("seed") if isinstance(v, dict) else None) or (zlib.crc32(aid.encode()) % 900000) * 10
        seed = base + a.round * 1000
        spec = {"id": jid, "caption": cap, "n": a.n, "seed": seed, "transparent": "background is transparent" in cap.lower(),
                "palette": pal or dsr, "steps": a.steps, "guidance": a.guidance}
        json.dump(spec, open(os.path.join(a.out, jid.replace("@", "_") + ".json"), "w"), ensure_ascii=False); n += 1
print(n, "jobs →", a.out)
