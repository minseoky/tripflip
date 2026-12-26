#!/usr/bin/env python3
"""BGM 후처리: 후보 중 선택 → -16 LUFS 정규화 → 루프 이음새(크로스페이드) → mp3 저장 + 매니페스트.
사용: python3 tools/bgm_finalize.py           (assets_raw/bgm_nfs 의 mp3 → assets/audio/bgm/<id>.mp3)
선택 규칙: PICK 에 지정된 후보(없으면 xl_s11). 평균 음량이 -26dB 보다 작으면(무음 근접) 다른 후보로 대체.
loop=False 트랙(승리·패배 징글)은 이음새 처리 없이 페이드아웃만.
"""
import glob, json, os, re, subprocess, sys, wave
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW = os.path.join(ROOT, "assets_raw", "bgm_nfs")
OUT = os.path.join(ROOT, "assets", "audio", "bgm")
TMP = os.path.join(ROOT, "out", "bgm_tmp")
SR = 44100
XFADE = 2.5
LOOP_OFF = {"bgm_victory", "bgm_defeat"}
PICK = {}  # {"bgm_hub": "xl_s11"} 로 덮어쓰기 가능(눈·귀 검수 후)


def dk(*args):
    return subprocess.run(["docker", "run", "--rm", "-v", ROOT + ":/w", "rlyeh-ffmpeg"] + list(args), check=True,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE)


def cands(tid):
    r = {}
    for f in glob.glob(os.path.join(RAW, tid + "_*_0_bgm_*.mp3")) + glob.glob(os.path.join(RAW, tid + "_*.mp3")):
        m = re.match(re.escape(tid) + r"_((?:xl|turbo)_s\d+)_0_", os.path.basename(f))
        if m:
            r[m.group(1)] = f
    return r


def decode(path):
    os.makedirs(TMP, exist_ok=True)
    w = os.path.join(TMP, "dec.wav")
    dk("ffmpeg", "-y", "-i", "/w/" + os.path.relpath(path, ROOT), "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", "/w/" + os.path.relpath(w, ROOT))
    with wave.open(w) as f:
        a = np.frombuffer(f.readframes(f.getnframes()), dtype=np.int16).reshape(-1, 2).astype(np.float32) / 32768
    return a


def mean_db(a):
    return 20 * np.log10(np.sqrt(np.mean(a ** 2)) + 1e-9)


def make_loop(a):
    n = int(XFADE * SR)
    body, tail = a[:-n], a[-n:]
    t = np.linspace(0, 1, n)[:, None]
    # 등전력 크로스페이드: 꼬리(페이드아웃)와 머리(페이드인)를 섞어 본문 앞에 둔다
    mix = tail * np.cos(t * np.pi / 2) + body[:n] * np.sin(t * np.pi / 2)
    return np.concatenate([mix, body[n:]], axis=0)


def write_wav(a, path):
    pcm = (np.clip(a, -1, 1) * 32767).astype(np.int16)
    with wave.open(path, "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes(pcm.tobytes())


def finalize(tid, force=None):
    c = cands(tid)
    if not c:
        return None
    order = [force or PICK.get(tid) or "xl_s11"] + sorted(c)
    chosen = None
    for k in order:
        if k not in c:
            continue
        a = decode(c[k])
        if mean_db(a) > -26:
            chosen = k
            break
    if chosen is None:
        return None
    if tid in LOOP_OFF:
        n = int(0.4 * SR)
        a[-n:] *= np.linspace(1, 0, n)[:, None]
    else:
        a = make_loop(a)
    wav = os.path.join(TMP, tid + ".wav")
    write_wav(a, wav)
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, tid + ".mp3")
    dk("ffmpeg", "-y", "-i", "/w/" + os.path.relpath(wav, ROOT), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", str(SR),
       "-c:a", "libmp3lame", "-b:a", "112k", "/w/" + os.path.relpath(dest, ROOT))
    return {"id": tid, "file": "assets/audio/bgm/%s.mp3" % tid, "source": c[chosen].split("/")[-1], "pick": chosen,
            "loop": tid not in LOOP_OFF, "seconds": round(len(a) / SR, 1), "candidates": sorted(c)}


if __name__ == "__main__":
    ids = sorted({re.match(r"(bgm_.+?)_(?:xl|turbo)_s\d+", os.path.basename(f)).group(1) for f in glob.glob(RAW + "/*.mp3")})
    only = sys.argv[1:] or ids
    res = []
    for t in only:
        r = finalize(t)
        print(t, r and (r["pick"], r["seconds"]))
        if r:
            res.append(r)
    mp = os.path.join(ROOT, "assets", "audio", "bgm_manifest.json")
    json.dump({"license": "Generated with ACE-Step 1.5 (Apache-2.0); instrumental; outputs owned by the user", "tracks": res},
              open(mp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
