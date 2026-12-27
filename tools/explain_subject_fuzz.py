#!/usr/bin/env python3
"""FX5 해설 주체 퍼저 실행기: node tools/explain_subject_fuzz.mjs 를 호출하고 종료 코드를 그대로 돌려준다.
사용: python3 tools/explain_subject_fuzz.py [턴수] [시드수]"""
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
args = sys.argv[1:3]
sys.exit(subprocess.call(['node', str(root / 'tools' / 'explain_subject_fuzz.mjs'), *args], cwd=root))
