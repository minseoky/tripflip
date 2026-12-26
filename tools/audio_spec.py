#!/usr/bin/env python3
"""WAV → 스펙트로그램 PNG(위) + RMS 엔벨로프(아래). 사용: python3 tools/audio_spec.py out/k4/bgm_hub.wav [...]
출력: 입력과 같은 폴더의 <이름>_spec.png (예: out/k4/bgm_hub_spec.png). 세로축 = 로그 주파수(40Hz~16kHz), 가로 = 시간(5초 격자)."""
import sys, wave, os
import numpy as np
from PIL import Image, ImageDraw


def load(path):
    with wave.open(path) as w:
        sr, n, ch = w.getframerate(), w.getnframes(), w.getnchannels()
        raw = np.frombuffer(w.readframes(n), dtype='<i2').astype(np.float32) / 32768.0
    return sr, raw.reshape(-1, ch).mean(axis=1)


def palette():
    # 검정 → 보라 → 마젠타 → 주황 → 노랑(밝은 쪽이 강한 에너지)
    stops = [(0.0, (4, 2, 16)), (0.25, (60, 10, 110)), (0.5, (190, 30, 130)), (0.75, (250, 140, 40)), (1.0, (255, 250, 170))]
    lut = np.zeros((256, 3), np.uint8)
    for i in range(256):
        t = i / 255
        for (a, ca), (b, cb) in zip(stops, stops[1:]):
            if a <= t <= b:
                u = (t - a) / (b - a)
                lut[i] = [int(ca[k] + (cb[k] - ca[k]) * u) for k in range(3)]
    return lut


def render(path):
    sr, x = load(path)
    dur = len(x) / sr
    W = int(min(1400, max(480, dur * 18)))
    H = 360
    N = 2048
    hop = max(1, int(len(x) / W))
    win = np.hanning(N).astype(np.float32)
    frames = []
    for i in range(W):
        s = i * hop
        seg = x[s:s + N]
        if len(seg) < N:
            seg = np.pad(seg, (0, N - len(seg)))
        frames.append(np.abs(np.fft.rfft(seg * win)))
    S = np.array(frames).T  # (bins, W)
    db = 20 * np.log10(S + 1e-7)
    freqs = np.fft.rfftfreq(N, 1 / sr)
    # 로그 주파수 축으로 리샘플
    ys = np.geomspace(40, min(16000, sr / 2 - 1), H)
    idx = np.clip(np.searchsorted(freqs, ys), 0, len(freqs) - 1)
    img = db[idx][::-1]
    hi = np.percentile(img, 99.5)
    img = np.clip((img - (hi - 75)) / 75, 0, 1)
    rgb = palette()[(img * 255).astype(np.uint8)]
    # RMS 엔벨로프
    env = np.array([np.sqrt(np.mean(x[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(W)])
    envdb = np.clip(20 * np.log10(env + 1e-9), -60, 0)
    EH = 70
    top = Image.fromarray(rgb)
    canvas = Image.new('RGB', (W, H + EH + 14), (8, 6, 20))
    canvas.paste(top, (0, 0))
    d = ImageDraw.Draw(canvas)
    pts = [(i, H + 6 + int((-envdb[i]) / 60 * (EH - 8))) for i in range(W)]
    d.line(pts, fill=(120, 255, 200), width=1)
    for sec in range(0, int(dur) + 1, 5):
        px = int(sec / dur * W)
        d.line([(px, 0), (px, H + EH)], fill=(255, 255, 255) if sec % 10 == 0 else (90, 90, 120), width=1)
        d.text((px + 2, H + EH + 1), f'{sec}s', fill=(220, 220, 240))
    for f in (100, 1000, 10000):
        py = int(H - 1 - np.log(f / 40) / np.log(min(16000, sr / 2 - 1) / 40) * (H - 1))
        d.line([(0, py), (W, py)], fill=(70, 70, 100), width=1)
        d.text((2, py - 10), f'{f}Hz', fill=(220, 220, 240))
    out = os.path.splitext(path)[0] + '_spec.png'
    canvas.save(out)
    return out


if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(render(p))
