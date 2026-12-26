#!/usr/bin/env python3
"""assets/**/*.png(+json 메타) 인벤토리 ↔ ART_BIBLE §12.4 표 대조.
python3 tools/assets/inventory.py            # 디스크에만/표에만 있는 ID 목록 + 크기 불일치
python3 tools/assets/inventory.py --rows ui  # 디스크 기준 마크다운 표 행 출력(dir 이름)
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_manifest as bm  # noqa: E402

ROOT = bm.ROOT


def disk():
    out = {}
    for png in sorted(glob.glob(os.path.join(ROOT, "assets", "*", "*.png"))):
        d = os.path.basename(os.path.dirname(png))
        aid = os.path.basename(png)[:-4]
        meta = {}
        mp = png[:-4] + ".json"
        if os.path.exists(mp):
            try:
                meta = json.load(open(mp, encoding="utf-8"))
            except Exception as e:  # noqa: BLE001
                meta = {"_err": str(e)}
        out[aid] = dict(dir=d, meta=meta, path=os.path.relpath(png, ROOT))
    return out


def main(argv):
    text = open(os.path.join(ROOT, "docs", "ART_BIBLE.md"), encoding="utf-8").read()
    table = {a["id"]: a for a in bm.parse_doc(text)}
    files = disk()
    if "--rows" in argv:
        want = argv[argv.index("--rows") + 1]
        for aid, f in files.items():
            if f["dir"] != want:
                continue
            m = f["meta"]
            size = m.get("size") or [0, 0]
            kind = m.get("kind", "?")
            print("| `%s` | %s | %s | %d×%d | %s | code | %s |" % (aid, kind, "", size[0], size[1], m.get("frames", 1), m.get("desc", "")))
        return 0
    code_table = {k: v for k, v in table.items() if v["source"] == "code"}
    only_disk = sorted(set(files) - set(table))
    only_table = sorted(set(code_table) - set(files))
    print("disk png:", len(files), " table code:", len(code_table))
    print("ONLY ON DISK (%d):" % len(only_disk))
    for aid in only_disk:
        m = files[aid]["meta"]
        print("  %-32s %-8s %s f=%s %s" % (aid, files[aid]["dir"], m.get("size"), m.get("frames"), (m.get("desc") or "")[:50]))
    print("ONLY IN TABLE (%d):" % len(only_table))
    for aid in only_table:
        print("  %-32s %s" % (aid, code_table[aid]["desc"][:60]))
    print("SIZE/FRAME MISMATCH:")
    for aid in sorted(set(code_table) & set(files)):
        m = files[aid]["meta"]
        t = code_table[aid]
        if m.get("size") and (list(m["size"]) != [t["w"], t["h"]] or m.get("frames", 1) != t["frames"]):
            print("  %-32s disk %s f=%s | table %dx%d f=%d" % (aid, m.get("size"), m.get("frames", 1), t["w"], t["h"], t["frames"]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
