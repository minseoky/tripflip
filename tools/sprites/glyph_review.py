#!/usr/bin/env python3
"""글리프 검수용 확대 시트: python3 tools/sprites/glyph_review.py out.png name1 name2 ..."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glyphs  # noqa: E402

if __name__ == "__main__":
    out, names = sys.argv[1], sys.argv[2:]
    glyphs.sheet(names, scale=8, cols=6, path=out)
    print(out, len(names))
