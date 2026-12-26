#!/usr/bin/env python3
"""ART_BIBLE §12.4 ID 표 → data/assets_manifest.json

사용: python3 tools/assets/build_manifest.py [--doc docs/ART_BIBLE.md] [--out data/assets_manifest.json]
                                             [--captions 'data/rd/captions_*.json'] [--palette palette/trip32.hex]

파서 규칙(ART_BIBLE §12.3 정본):
- `#### 12.4.N <제목>` 절마다 첫 번째 마크다운 표를 읽는다. 열 순서 `| ID | kind | group | 크기 | 프레임 | source | 설명 |`.
- ID 셀의 백틱 토큰 각각이 한 항목(크기·설명 공유). `_` 로 시작하는 ID 와 `…` 행은 자리표시자로 무시.
- 크기 `W×H`(× 또는 x). 프레임 정수(기본 1). source `rd | code | reuse:<id>`.
- RD 항목은 `data/rd/captions_*.json` 에 같은 ID 의 캡션이 있어야 하며, 없으면 status "no_caption".
출력: {version, palette_name, palette, summary, assets:[{id, kind, group, size, w, h, frames, source, desc, file, status, elite?}]}
"""
import argparse
import glob
import json
import os
import re
import sys
from collections import Counter, OrderedDict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# kind → assets/<dir> (ART_BIBLE §12.1)
KIND_DIR = {
    "coin": "coins", "relic": "relics", "consum": "consum", "alien": "aliens", "boss": "bosses",
    "species": "species", "portrait": "portraits", "event": "events", "bg": "bg", "icon": "icons",
    "fx": "fx", "ui": "ui", "logo": "logo",
}
ID_RE = re.compile(r"^[a-z]+_[a-z0-9_]+$")
SIZE_RE = re.compile(r"(\d+)\s*[×x]\s*(\d+)")
SECTION_RE = re.compile(r"^####\s+12\.4\.\d+")
HEADER_COLS = ["ID", "kind", "group", "크기", "프레임", "source", "설명"]


class ParseError(Exception):
    pass


def split_row(line):
    """'| a | b |' → ['a', 'b'] (가장자리 파이프 제거, 셀 공백 정리)."""
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def iter_section_tables(text):
    """(절 제목, 표 행 리스트) 를 §12.4.N 절마다 하나씩 낸다(첫 표만)."""
    lines = text.splitlines()
    i, n = 0, len(lines)
    while i < n:
        if SECTION_RE.match(lines[i]):
            title = lines[i].strip("# ").strip()
            j = i + 1
            # 다음 절 전까지에서 첫 표 찾기
            while j < n and not lines[j].lstrip().startswith("|") and not lines[j].startswith("#"):
                j += 1
            rows = []
            while j < n and lines[j].lstrip().startswith("|"):
                rows.append(lines[j])
                j += 1
            if rows:
                yield title, rows
            i = j
        else:
            i += 1


def parse_table(title, rows):
    header = split_row(rows[0])
    if [h.strip() for h in header[:7]] != HEADER_COLS:
        raise ParseError("%s: 표 머리 열이 다름: %r" % (title, header))
    out = []
    for raw in rows[2:]:  # rows[1] = 구분선
        cells = split_row(raw)
        if len(cells) < 7:
            raise ParseError("%s: 열 수 부족: %r" % (title, raw))
        ids = re.findall(r"`([^`]+)`", cells[0])
        if not ids or "…" in cells[0] and not ids:
            continue
        ids = [x for x in ids if not x.startswith("_") and x != "…"]
        if not ids:
            continue
        kind, group = cells[1], cells[2]
        m = SIZE_RE.search(cells[3])
        if not m:
            raise ParseError("%s: 크기 형식 오류 %r (%s)" % (title, cells[3], ids))
        w, h = int(m.group(1)), int(m.group(2))
        frames = int(cells[4]) if cells[4].strip() else 1
        source = cells[5].strip()
        if not (source in ("rd", "code") or source.startswith("reuse:")):
            raise ParseError("%s: source 오류 %r (%s)" % (title, source, ids))
        if kind not in KIND_DIR:
            raise ParseError("%s: kind 오류 %r (%s)" % (title, kind, ids))
        desc = cells[6].strip()
        for aid in ids:
            if not ID_RE.match(aid):
                raise ParseError("%s: ID 규칙 위반 %r" % (title, aid))
            out.append(OrderedDict(id=aid, kind=kind, group=group, size="%dx%d" % (w, h), w=w, h=h,
                                   frames=frames, source=source, desc=desc,
                                   file="assets/%s/%s.png" % (KIND_DIR[kind], aid)))
    return out


def parse_doc(text):
    assets = []
    for title, rows in iter_section_tables(text):
        assets.extend(parse_table(title, rows))
    seen = Counter(a["id"] for a in assets)
    dup = [k for k, v in seen.items() if v > 1]
    if dup:
        raise ParseError("ID 중복: %s" % dup)
    # reuse:<id> 는 대상의 파일을 그대로 가리킨다(같은 PNG 를 두 ID 로 로드; 대상은 표에 있어야 한다)
    by_id = {a["id"]: a for a in assets}
    for a in assets:
        if a["source"].startswith("reuse:"):
            target = a["source"][6:]
            if target not in by_id:
                raise ParseError("reuse 대상 없음: %s → %s" % (a["id"], target))
            if by_id[target]["source"].startswith("reuse:"):
                raise ParseError("reuse 연쇄 금지: %s → %s" % (a["id"], target))
            a["file"] = by_id[target]["file"]
    return assets


def load_palette(path):
    with open(path, encoding="utf-8") as f:
        return ["#" + l.strip().lower() for l in f if l.strip()]


def load_caption_ids(pattern):
    ids = set()
    for p in sorted(glob.glob(pattern)):
        with open(p, encoding="utf-8") as f:
            ids.update(json.load(f).keys())
    return ids


def build(doc_text, palette, caption_ids):
    assets = parse_doc(doc_text)
    for a in assets:
        if a["source"] == "rd":
            a["status"] = "todo" if a["id"] in caption_ids else "no_caption"
        elif a["source"].startswith("reuse:"):
            a["status"] = "reuse"
        else:
            a["status"] = "todo"
        if a["group"] == "elite":
            a["elite"] = True
    summary = OrderedDict()
    summary["total"] = len(assets)
    summary["by_kind"] = OrderedDict(sorted(Counter(a["kind"] for a in assets).items()))
    summary["by_group"] = OrderedDict(sorted(Counter(a["group"] for a in assets).items()))
    summary["by_source"] = OrderedDict(sorted(Counter(a["source"].split(":")[0] for a in assets).items()))
    summary["no_caption"] = sorted(a["id"] for a in assets if a["status"] == "no_caption")
    return OrderedDict(version=1, palette_name="trip32", palette=palette, summary=summary, assets=assets)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--doc", default=os.path.join(ROOT, "docs", "ART_BIBLE.md"))
    ap.add_argument("--out", default=os.path.join(ROOT, "data", "assets_manifest.json"))
    ap.add_argument("--captions", default=os.path.join(ROOT, "data", "rd", "captions_*.json"))
    ap.add_argument("--palette", default=os.path.join(ROOT, "palette", "trip32.hex"))
    a = ap.parse_args(argv)
    with open(a.doc, encoding="utf-8") as f:
        text = f.read()
    man = build(text, load_palette(a.palette), load_caption_ids(a.captions))
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
        f.write("\n")
    s = man["summary"]
    print("assets %d → %s" % (s["total"], os.path.relpath(a.out, ROOT)))
    print(" by_kind:", dict(s["by_kind"]))
    print(" by_source:", dict(s["by_source"]))
    if s["no_caption"]:
        print(" no_caption(%d):" % len(s["no_caption"]), s["no_caption"][:30])
    return 0


if __name__ == "__main__":
    sys.exit(main())
