#!/usr/bin/env python3
"""SLOP2 조사용 페이지 수집: URL 을 받아 본문 텍스트(+링크 목록)를 파일로 저장한다.
사용: python3 -I tools/slop_review/research_fetch.py <url> <out.txt>
표준 라이브러리만 쓴다. 외부 접속은 조사 출처 확인에만(브리프: 필요한 최소)."""
import re
import sys
import urllib.parse
import urllib.request
from html.parser import HTMLParser


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.links = []
        self.skip = 0
        self.href = None

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'noscript'):
            self.skip += 1
        if tag in ('p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'tr', 'br', 'section'):
            self.parts.append('\n')
        if tag == 'a':
            d = dict(attrs)
            self.href = d.get('href')

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'noscript') and self.skip:
            self.skip -= 1
        if tag == 'a' and self.href:
            self.links.append(self.href)
            self.href = None

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def main():
    url, out = sys.argv[1], sys.argv[2]
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) tripflip-slop-review/1.0'})
    raw = urllib.request.urlopen(req, timeout=40).read().decode('utf-8', 'replace')
    p = Text()
    p.feed(raw)
    text = re.sub(r'[ \t ]+', ' ', ''.join(p.parts))
    text = re.sub(r'\n\s*\n+', '\n', text).strip()
    links = []
    for h in p.links:
        if 'uddg=' in h:  # duckduckgo redirect
            q = urllib.parse.parse_qs(urllib.parse.urlparse(h).query)
            h = q.get('uddg', [h])[0]
        if h.startswith('http') and h not in links:
            links.append(h)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(f'# {url}\n\n{text[:120000]}\n\n## links\n' + '\n'.join(links[:80]) + '\n')
    print(f'{url} -> {out} ({len(text)} chars, {len(links)} links)')


if __name__ == '__main__':
    main()
