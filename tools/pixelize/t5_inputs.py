#!/usr/bin/env python3
"""T5 시험 입력 모음 시트(원본 미리보기). 사용: python3 tools/pixelize/t5_inputs.py out.png f1 f2 ..."""
import sys

from PIL import Image

out, files = sys.argv[1], sys.argv[2:]
im = Image.new("RGB", (256 * len(files), 256))
for i, f in enumerate(files):
    im.paste(Image.open(f).convert("RGB").resize((256, 256)), (256 * i, 0))
im.save(out)
