#!/usr/bin/env python3
"""BGM(인스트루멘털) 생성 요청을 만든다 (ACE-Step 1.5). 결과 mp3 는 큐 워커가 /work/results 에 저장한다.
사용: python3 tools/genbgm.py   →  queue_local/bgm_*.json   →  sh tools/gen_nfs.sh put queue_local/bgm_*.json
"""
import json, os, sys

INFO = json.load(open(os.path.join(os.path.dirname(__file__), "..", "assets_raw", "ace_object_info.json")))
MODELS = {
    "turbo": dict(unet="acestep_v1.5_turbo.safetensors", clip2="qwen_1.7b_ace15.safetensors", steps=8, cfg=1.0),
    "xl": dict(unet="acestep_v1.5_xl_sft_bf16.safetensors", clip2="qwen_4b_ace15.safetensors", steps=50, cfg=7.0),
}


def build(spec):
    prompt = {}
    for nid, (ct, vals) in spec.items():
        d = INFO[ct]["input"]
        ins = {}
        for sect in ("required", "optional"):
            for name, defn in (d.get(sect) or {}).items():
                t = defn[0]
                opts = defn[1] if len(defn) > 1 and isinstance(defn[1], dict) else {}
                if name in vals:
                    ins[name] = vals[name]
                elif sect == "required":
                    if isinstance(t, list):
                        ins[name] = t[0]
                    elif "default" in opts:
                        ins[name] = opts["default"]
                    else:
                        raise SystemExit(f"{ct}.{name} 값이 필요함")
        prompt[nid] = {"class_type": ct, "inputs": ins}
    return prompt


def graph(kind, seed, tags, bpm, dur, prefix, key="C major", ts="4"):
    m = MODELS[kind]
    spec = {
        "1": ("UNETLoader", {"unet_name": m["unet"], "weight_dtype": "default"}),
        "2": ("DualCLIPLoader", {"clip_name1": "qwen_0.6b_ace15.safetensors", "clip_name2": m["clip2"], "type": "ace"}),
        "3": ("VAELoader", {"vae_name": "ace_1.5_vae.safetensors"}),
        "4": ("TextEncodeAceStepAudio1.5", {"clip": ["2", 0], "tags": tags, "lyrics": "[Instrumental]", "seed": seed,
                                           "bpm": bpm, "duration": float(dur), "timesignature": ts, "language": "en",
                                           "keyscale": key, "generate_audio_codes": True}),
        "5": ("ConditioningZeroOut", {"conditioning": ["4", 0]}),
        "6": ("EmptyAceStep1.5LatentAudio", {"seconds": float(dur), "batch_size": 1}),
        "7": ("ModelSamplingAuraFlow", {"model": ["1", 0], "shift": 3.0}),
        "8": ("KSampler", {"model": ["7", 0], "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0],
                           "seed": seed, "steps": m["steps"], "cfg": m["cfg"], "sampler_name": "euler",
                           "scheduler": "simple", "denoise": 1.0}),
        "9": ("VAEDecodeAudio", {"samples": ["8", 0], "vae": ["3", 0]}),
        "10": ("SaveAudioMP3", {"audio": ["9", 0], "filename_prefix": "audio/" + prefix}),
    }
    return build(spec)


COMMON = "instrumental, no vocals, video game music, loopable, seamless loop"
TRACKS = {
    "bgm_title": ("slow deep sea synth pad, playful theremin melody, mysterious, whimsical, comedic, lighthouse", 70, 80, "D minor", "4"),
    "bgm_hub": ("lofi jazz, cozy office, mellow electric piano, upright bass, brushed drums, bubbling water sounds, warm", 82, 80, "F major", "4"),
    "bgm_map_ch1": ("cheerful chiptune adventure, sea shanty feel, accordion-like synth, waves, bouncy bass with underwater filter", 110, 80, "G major", "4"),
    "bgm_map_ch2": ("minimal airy chiptune, flat horizon, wide open, smug marching rhythm, light percussion, dry", 100, 80, "C major", "4"),
    "bgm_map_ch3": ("bureaucratic elevator muzak mixed with chiptune, dull cheerful office, typewriter clicks, mellow bass", 96, 80, "Eb major", "4"),
    "bgm_map_ch4": ("cute eerie hospital waltz, music box and chiptune, slightly off key, dripping IV sounds, 3/4", 90, 80, "A minor", "3"),
    "bgm_map_ch5": ("stately dark synth march, purple neon, grand marble lobby, slow elevator ambience, comedic pomp", 92, 80, "B minor", "4"),
    "bgm_battle": ("fast chiptune funk punk, 8-bit, driving bassline, energetic, comedic, catchy riff", 140, 75, "E minor", "4"),
    "bgm_boss": ("church organ and distorted bass, odd meter 7/8, dramatic but silly, heavy drums, tense", 130, 80, "D minor", "4"),
    "bgm_final": ("epic boss theme, church organ, distorted bass, office telephone ringing, rubber stamp percussion, grand comedic finale", 135, 90, "C minor", "4"),
    "bgm_victory": ("short triumphant fanfare, 8-bit chiptune, bright, celebratory", 120, 10, "C major", "4"),
    "bgm_defeat": ("short sad descending trombone, water drops, comedic defeat jingle, quiet", 70, 8, "A minor", "4"),
    "bgm_ending": ("slow warm lofi jazz, nostalgic, soft piano and bass, gentle, hopeful, comedic sunset ending", 72, 90, "F major", "4"),
}

if __name__ == "__main__":
    os.makedirs("queue_local", exist_ok=True)
    n = 0
    for tid, (tags, bpm, dur, key, ts) in TRACKS.items():
        for kind, seeds in (("xl", (11,)), ("turbo", (21, 22))):
            for s in seeds:
                jid = "bgm_%s_%s_s%d" % (tid[4:], kind, s)
                wf = graph(kind, s, tags + ", " + COMMON, bpm, dur, jid, key, ts)
                json.dump({"id": jid, "workflow": wf, "timeout": 1500}, open("queue_local/%s.json" % jid, "w"))
                n += 1
    print(n, "jobs")
