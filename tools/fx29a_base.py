"""FX29a 캡처: 일반/상세 툴팁. usage: docker run ... python3 tools/fx29a_base.py [BASE] [tag] [touch]"""
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import c1_lib
from c1_lib import C1
from playwright.sync_api import sync_playwright

c1_lib.BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8302')
args = [a for a in sys.argv[1:] if not a.startswith('http')]
TAG = args[0] if args else 'base'
OUT = '/w/out/fx29a' if os.path.isdir('/w') else os.path.abspath('out/fx29a')
os.makedirs(OUT, exist_ok=True)
c1_lib.OUT = OUT

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    c = C1(page)
    c.boot()
    c.start_battle()
    time.sleep(1.0)
    c.move(285, 312)
    time.sleep(0.5)
    c.shot(TAG + '_01_normal')
    time.sleep(1.2)
    c.shot(TAG + '_02_detail_long')
    c.move(330, 262)
    time.sleep(0.3)
    c.move(325, 312)
    time.sleep(0.5)
    page.keyboard.down('Shift')
    time.sleep(0.4)
    c.shot(TAG + '_03_detail_shift')
    page.keyboard.up('Shift')
    print('errors', c.errors[:3])
    br.close()
