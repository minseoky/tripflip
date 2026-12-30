"""INTRO3A 새 자산 정지 렌더(960×540, 자산마다 3면 + 135 룩 1장 + 검토 시트).

도커(lunch-pw:1) 안에서: 뷰마다 timeline 덮어쓰기(patch JSON: 카메라 상수 키·자산 상태 트랙·숨김) → index.html?patch=… → renderFrame(n) PNG.
정본 timeline.json 은 건드리지 않는다. 깨끗한 뷰 = lofi 0·global 0(형상·관통·비율 검사용), look = 정본 룩(global 135).
usage: bash tools/intro3d/asset_stills.sh [자산 이름 …]   → out/intro3/assets/<자산>_<뷰>.png, out/intro3/assets/sheet_<자산>.png
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from render_frames import open_page, GRAB, ROOT  # noqa: E402
import base64

OUT = 'out/intro3/assets'
VIEWS_DIR = os.path.join(OUT, 'views')
W, H = 960, 540


def cam(pos, target, fov=30, ortho=0, roll=0):
    k = lambda v: {'interp': 'step', 'keys': [[0, v]]}
    return {'cam.pos': k(pos), 'cam.target': k(target), 'cam.fov': k(fov), 'cam.roll': k(roll), 'cam.ortho': k(ortho), 'cam.shake': k(0)}


def const(**kv):
    return {k.replace('__', '.'): {'interp': 'step', 'keys': [[0, v]]} for k, v in kv.items()}


def variant_tracks(name, keys):
    tl = json.load(open(os.path.join(ROOT, OUT, 'guard', name)))
    return {k: tl['tracks'][k] for k in keys}, tl


ENV = [-1.165, 0.745, -0.49]
PF = [-1.47, 1.40, -1.358]
PHONE = [-1.4, 0.75, -1.08]
C8 = dict(pos=[0, 2.565, 1.471], target=[0, 0.746, -2.089], fov=50.9)

# 봉지 쥔 히어로 손(bag_hold 변형 f215): 손바닥 중심 (0.03, 1.088, −0.16)
bag_tracks, _ = variant_tracks('bag_hold.json', ['hand.pose', 'bag.held'])
BAG = [0.03, 1.07, -0.17]
pin_keys = ['hand.visible', 'handL.visible', 'hand.wrist', 'hand.shoulder', 'hand.pole', 'hand.pron', 'hand.flex', 'hand.dev', 'hand.pose', 'hand.tremor', 'hand.melt']
pin_tracks, pin_tl = variant_tracks('pinch_bc.json', pin_keys)
PIN_B, PIN_C = [-1.165, 0.75, -1.10], [-1.186, 0.75, -1.338]
ARR = const(counter__lower=1, capfloor__fill=1, moog__sprite=1, moog__fill=1)

ASSETS = {
    'envelopes': [
        ('a_oblique', 100, cam([-0.86, 1.02, -0.18], ENV, 32), {}),
        ('b_low', 100, cam([-1.05, 0.80, -0.20], ENV, 34), {}),
        ('c_top', 100, cam([-1.165, 1.22, -0.40], ENV, 30), {}),
        ('look_c2', 200, cam([-1.02, 0.90, -0.12], [-1.2, 0.745, -0.62], 34), {'look': True}),
    ],
    'photo_frame': [
        ('a_room', 100, cam([-0.95, 1.62, -0.95], PF, 28), {}),
        ('b_shelf', 100, cam([-1.18, 1.50, -1.00], PF, 30), {}),
        ('c_top', 100, cam([-1.42, 1.92, -1.27], PF, 28), {}),
        ('look_c1', 10, {}, {'look': True}),
    ],
    'bag_held': [
        ('a_pov', 215, {}, {'tracks': bag_tracks}),
        ('b_front', 215, cam([-0.30, 1.20, 0.10], [0.0, 1.0, -0.15], 34), {'tracks': bag_tracks}),
        ('c_under', 215, cam([0.05, 0.86, 0.10], BAG, 32), {'tracks': bag_tracks}),
        ('look_pov_down', 215, cam([-0.08, 1.24, 0.14], [0.05, 0.95, -0.40], 58), {'tracks': bag_tracks, 'look': True}),
    ],
    'pinch_b': [
        ('a_shoulder', 5, cam([-0.62, 1.36, -0.74], PIN_B, 36), {'tracks': pin_tracks, 'candies': True}),
        ('b_side', 5, cam([-1.16, 0.82, -0.86], PIN_B, 26), {'tracks': pin_tracks, 'candies': True}),
        ('c_front', 5, cam([-1.36, 0.86, -1.02], PIN_B, 28), {'tracks': pin_tracks, 'candies': True}),
        ('look_shoulder', 5, cam([-0.62, 1.36, -0.74], PIN_B, 37), {'tracks': pin_tracks, 'candies': True, 'look': True}),
    ],
    'pinch_c': [
        ('a_shoulder', 15, cam([-0.62, 1.36, -0.74], PIN_C, 36), {'tracks': pin_tracks, 'candies': True}),
        ('b_side', 15, cam([-1.18, 0.82, -1.62], PIN_C, 26), {'tracks': pin_tracks, 'candies': True}),
        ('c_front', 15, cam([-1.36, 0.80, -1.52], PIN_C, 28), {'tracks': pin_tracks, 'candies': True}),
        ('look_shoulder', 15, cam([-0.62, 1.36, -0.74], PIN_C, 37), {'tracks': pin_tracks, 'candies': True, 'look': True}),
    ],
    'arrival': [
        ('a_c8_640', 449, {}, {'tracks': ARR, 'hidden': ['moog_marker', 'puddle']}),
        ('b_counter3d', 449, {**cam([0.95, 1.05, -0.55], [0.0, 0.55, -1.95], 40), **const(light__flat=0.6)}, {'tracks': ARR, 'hidden': ['moog_marker', 'puddle']}),
        ('c_fillhalf', 449, {}, {'tracks': {**ARR, **const(moog__fill=0.5, capfloor__fill=0.6, counter__lower=0.5)}, 'hidden': ['moog_marker', 'puddle']}),
        ('look_c8', 449, {}, {'tracks': ARR, 'hidden': ['moog_marker', 'puddle'], 'look': True}),
    ],
    # 보라 비율 분리 측정용: 새 자산(창구·패치·갓·스프라이트 + 창구 틀이 된 창틀)만 남기고 방·스파이크 마키는 숨김
    'isolate_arrival': [
        ('a_c8_assets_only', 449, {}, {'tracks': ARR, 'hidden': ['room_shell', 'wall_back', 'ceiling', 'outside', 'blinds', 'portal_neon', 'carpet', 'portal_glass',
                                                                  'lamp_housing', 'lamp_tube', 'desk', 'chair', 'bed', 'laundry', 'clock', 'ramen', 'envelopes', 'photo_frame',
                                                                  'receipts', 'phone', 'phone_screen', 'phone_reflect', 'bag', 'candy_pick', 'candy_b', 'candy_c',
                                                                  'moog_marker', 'puddle', 'hand', 'drops']}),
    ],
    'phone': [
        ('a_top', 120, cam([-1.30, 0.98, -0.98], PHONE, 30), {}),
        ('b_glance', 120, cam([-1.12, 0.84, -0.92], PHONE, 30), {}),
        ('c_glow', 60, cam([-1.30, 0.98, -0.98], PHONE, 30), {}),
        ('look_c2', 260, cam([-1.10, 0.90, -0.80], PHONE, 34), {'look': True}),
    ],
    'fold': [
        ('a_fold06', 100, const(fold__amount=0.6), {}),
        ('b_fold10', 100, const(fold__amount=1.0), {}),
        ('c_fold06_desk', 100, {**cam([-0.70, 1.20, -0.30], [-1.3, 0.80, -0.9], 40), **const(fold__amount=0.6)}, {}),
    ],
}


def run(names):
    os.makedirs(os.path.join(ROOT, VIEWS_DIR), exist_ok=True)
    rows = []
    with sync_playwright() as p:
        for asset in names:
            for vname, frame, camtracks, opt in ASSETS[asset]:
                patch = {'tracks': {**camtracks, **opt.get('tracks', {})}}
                if opt.get('candies'):
                    patch['candies'] = pin_tl['candies']
                    patch['drips'] = []
                if opt.get('hidden'):
                    patch['hidden'] = opt['hidden']
                look = opt.get('look', False)
                if not look:
                    patch['lofi'] = {'default': 0, 'global': {'height': 0}}
                rel = f'{VIEWS_DIR}/{asset}_{vname}.json'
                json.dump(patch, open(os.path.join(ROOT, rel), 'w'))
                t = time.time()
                br, pg, logs = open_page(p, W, H, 1.0 if look else 1.5, f'&patch=/{rel}')
                r = pg.evaluate(GRAB, frame)
                png = base64.b64decode(r['url'].split(',', 1)[1])
                fp = os.path.join(ROOT, OUT, f'{asset}_{vname}.png')
                open(fp, 'wb').write(png)
                bad = [l for l in logs if 'error' in l.lower()]
                br.close()
                rows.append({'asset': asset, 'view': vname, 'frame': frame, 'look': look, 'sec': round(time.time() - t, 1), 'errors': bad[:3]})
                print(json.dumps(rows[-1], ensure_ascii=False), flush=True)
    return rows


if __name__ == '__main__':
    names = sys.argv[1:] or list(ASSETS)
    rows = run(names)
    json.dump(rows, open(os.path.join(ROOT, OUT, 'stills_log.json'), 'w'), indent=1, ensure_ascii=False)
