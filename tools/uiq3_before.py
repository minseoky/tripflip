"""UIQ3 before 캡처 = UIQ0 가 같은 틱·같은 시나리오로 찍은 out/uiq0 원본 사본(작업 트리 변경 전 상태).
이미 out/uiq3/before_* 가 있으면(이전 반복의 캡처가 이름만 before 로 남은 경우) iter1_* 로 옮겨 둔다.
usage: python3 tools/uiq3_before.py
"""
import glob
import os
import shutil

PAIRS = [
    ('battle_a1_boss_entry_t20', 'before_boss_entry_t20'),
    ('battle_a1_boss_entry_t60', 'before_boss_entry_t60'),
    ('battle_a2_boss_attack_t90', 'before_boss_attack_t90'),
    ('battle_a1_boss_kill_t50', 'before_boss_kill_t50'),
    ('battle_a1_boss_kill_t90', 'before_boss_kill_t90'),
    ('battle_a1_normal_toss_land', 'before_toss_land'),
    ('result_defeat_main', 'before_result_defeat_main'),
    ('battle_a1_elite_entry_t30', 'before_elite_entry_t30'),
]
os.makedirs('out/uiq3', exist_ok=True)
for f in glob.glob('out/uiq3/before_*.png'):
    os.replace(f, f.replace('/before_', '/iter1_'))
for a, b in PAIRS:
    for res in ('1280x720', '844x390'):
        src = f'out/uiq0/{a}_{res}.png'
        if os.path.exists(src):
            shutil.copy(src, f'out/uiq3/{b}_{res}.png')
print(sorted(os.listdir('out/uiq3')))
