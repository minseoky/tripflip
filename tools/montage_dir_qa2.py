"""out/qa2 에서 glob 패턴에 맞는 캡처를 N 장씩 시트로: python3 tools/montage_dir_qa2.py <glob> <prefix> <per_sheet> <cols> <scale>"""
import glob
import subprocess
import sys

pat, prefix, per, cols, scale = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5]
files = sorted(glob.glob(pat))
for i in range(0, len(files), per):
    subprocess.run([sys.executable, 'tools/montage_qa2.py', f'{prefix}{i // per}.png', cols, scale, *files[i:i + per]], check=True)
