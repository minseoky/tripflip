#!/usr/bin/env python3
"""assets_raw/<asset_id>_<seed>.png 들을 매니페스트에 따라 일괄 후처리하고 상위 N장을 assets/ 에 저장.

사용: python3 tools/pixelize/batch.py manifest.json [--raw assets_raw] [--out assets] [--top 3] [--sheet sheet.png]
매니페스트: {"assets":[{"id":"enemy_xxx","profile":"enemy","dir":"enemies","prompt":"...",
             "model":"animagine-xl-4.0+pixel-art-xl","seeds":[1,2,3]}]}   (README 참고)
"""
import argparse
import datetime
import glob
import json
import os
import re
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pixelize as px  # noqa: E402
import score as sc  # noqa: E402

PALETTE_NAME = "trip32"


def find_raw(raw_dir, asset_id, seeds=None):
    """<asset_id>_<seed>.png → [(seed, path)]. seeds 가 있으면 그 시드만."""
    pat = re.compile(r"^%s_(\d+)\.png$" % re.escape(asset_id))
    found = []
    for p in sorted(glob.glob(os.path.join(raw_dir, glob.escape(asset_id) + "_*.png"))):
        m = pat.match(os.path.basename(p))
        if m and (not seeds or int(m.group(1)) in {int(s) for s in seeds}):
            found.append((int(m.group(1)), p))
    return found


def process_asset(entry, raw_dir, out_dir, palette, top=3, palette_path=None):
    aid, profile = entry["id"], entry["profile"]
    if profile not in px.PROFILES:
        raise ValueError("%s: 알 수 없는 profile %r" % (aid, profile))
    raws = find_raw(raw_dir, aid, entry.get("seeds"))
    if not raws:
        return None
    opts = entry.get("pixelize", {})
    cands = []
    for seed, path in raws:
        try:
            img, info = px.pixelize_image(Image.open(path), profile, palette=palette,
                                          grid=opts.get("grid"), outline=opts.get("outline"),
                                          margin=opts.get("margin"))
        except ValueError as e:
            print("  skip %s: %s" % (path, e), file=sys.stderr)
            continue
        s = sc.score_image(img, palette=palette, occupancy=(profile != "bg"))
        cands.append(dict(seed=seed, raw=os.path.basename(path), image=img, info=info, score=s))
    if not cands:
        return None
    cands.sort(key=lambda c: -c["score"]["total"])
    chosen = cands[:max(1, min(top, 3))]
    d = os.path.join(out_dir, entry.get("dir", profile))
    os.makedirs(d, exist_ok=True)
    files = []
    for n, c in enumerate(chosen):
        name = aid + ".png" if n == 0 else "%s.alt%d.png" % (aid, n)
        c["image"].save(os.path.join(d, name), optimize=True)
        files.append(name)
        c["file"] = name
    meta = {k: v for k, v in entry.items() if k != "dir"}
    meta.update(
        file=files[0], alternates=files[1:], chosen_seed=chosen[0]["seed"],
        palette=PALETTE_NAME, palette_file=os.path.basename(palette_path or px.DEFAULT_PALETTE),
        postprocess=chosen[0]["info"], score=chosen[0]["score"],
        candidates=[dict(seed=c["seed"], raw=c["raw"], total=c["score"]["total"],
                         file=c.get("file")) for c in cands],
        processed_at=datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
    with open(os.path.join(d, aid + ".json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
        f.write("\n")
    return dict(dir=d, files=files, meta=meta)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("manifest")
    ap.add_argument("--raw", default="assets_raw")
    ap.add_argument("--out", default="assets")
    ap.add_argument("--top", type=int, default=3, help="저장할 상위 장수(1~3)")
    ap.add_argument("--palette", default=px.DEFAULT_PALETTE)
    ap.add_argument("--sheet", help="결과 전체 contact sheet PNG 경로")
    ap.add_argument("--only", help="이 id 만 처리(쉼표 구분)")
    a = ap.parse_args(argv)
    with open(a.manifest, encoding="utf-8") as f:
        manifest = json.load(f)
    palette = px.load_palette(a.palette)
    only = set(a.only.split(",")) if a.only else None
    saved = []
    for entry in manifest["assets"]:
        if only and entry["id"] not in only:
            continue
        r = process_asset(entry, a.raw, a.out, palette, a.top, a.palette)
        if r is None:
            print("%-32s 원본 없음/실패" % entry["id"])
            continue
        print("%-32s %s  best=%.1f (seed %s)" % (entry["id"], r["files"][0], r["meta"]["score"]["total"],
                                                 r["meta"]["chosen_seed"]))
        saved += [os.path.join(r["dir"], f) for f in r["files"]]
    if a.sheet and saved:
        import sheet
        sheet.make_sheet(saved).save(a.sheet)
    return 0


if __name__ == "__main__":
    sys.exit(main())
