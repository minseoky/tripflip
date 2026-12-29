"""UIQ2: UIQ0 캡처(작업 전 상태)를 out/uiq2/before_<이름>.png 로 복사한다. after_ 와 이름이 맞게 normal 은 _r2 를 붙인다."""
import os
import shutil

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src, dst = os.path.join(root, "out", "uiq0"), os.path.join(root, "out", "uiq2")
R = "_1280x720.png"
pairs = [("hub_idle", "hub_idle")]
pairs += [("map_act1_s4", "map_act1_s4"), ("map_act2_s3", "map_act2_s3"), ("map_act3_s5", "map_act3_s5"), ("map_act4_s2", "map_act4_s2")]
pairs += [("battle_a%d_normal_heat0" % a, "battle_a%d_normal_r2_heat0" % a) for a in (1, 2, 3)]
pairs += [("battle_a%d_boss_heat0" % a, "battle_a%d_boss_heat0" % a) for a in (1, 2, 3, 4)]
pairs += [("battle_a%d_elite_heat0" % a, "battle_a%d_elite_heat0" % a) for a in (1, 3)]
pairs += [("rest_hurt", "rest_idle")]
for s, d in pairs:
    shutil.copy(os.path.join(src, s + R), os.path.join(dst, "before_" + d + R))
print(len(pairs), "copied")
