#!/usr/bin/env python3
"""flat 파라미터 변형 비교: 한 원본을 프로필 + 여러 params(JSON) 로 변환해 [원본 | 변형들] 시트로 저장.
사용: variant_sheet.py in.png out.png --profile portrait '{}' '{"median":5}' ...   (변형은 병렬 실행)"""
import argparse
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import flat as fl  # noqa: E402


def _run(args):
    path, profile, params = args
    return fl.process_flat(Image.open(path), profile, params=params)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--profile", default="portrait")
    ap.add_argument("--cell", type=int, default=288)
    ap.add_argument("variants", nargs="*")
    a = ap.parse_args(argv)
    variants = [json.loads(v) for v in a.variants] or [{}]
    with ProcessPoolExecutor() as ex:
        outs = list(ex.map(_run, [(a.input, a.profile, v) for v in variants]))
    c = a.cell
    sheet = Image.new("RGB", (c * (len(outs) + 1), c), (60, 60, 90))
    sheet.paste(Image.open(a.input).convert("RGB").resize((c, c)), (0, 0))
    for i, o in enumerate(outs):
        o = o.resize((c, c), Image.NEAREST)
        sheet.paste(o, ((i + 1) * c, 0), o)
    sheet.save(a.output)
    print(a.output)


if __name__ == "__main__":
    main()
