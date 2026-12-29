"""UIQ2: git HEAD 의 assets/bg 를 out/uiq2/before_assets/assets/bg 에 풀어 '전' 합성을 만든다(작업 트리의 새 에셋과 섞이지 않게).
usage: python3 tools/uiq2_before_assets.py   →   cd out/uiq2/before_assets && python3 ../../../tools/uiq2_bgcomp.py ../comp_before act1 ..."""
import io
import os
import subprocess
import tarfile

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
dst = os.path.join(root, "out", "uiq2", "before_assets")
os.makedirs(dst, exist_ok=True)
data = subprocess.run(["git", "archive", "HEAD", "assets/bg"], cwd=root, check=True, capture_output=True).stdout
with tarfile.open(fileobj=io.BytesIO(data)) as tf:
    tf.extractall(dst)
print("extracted", len(os.listdir(os.path.join(dst, "assets", "bg"))), "files")
