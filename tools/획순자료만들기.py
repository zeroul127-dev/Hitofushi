"""KanjiVG의 main.zip에서 획 모양과 번호 위치만 뽑아 strokes.json을 만든다.

사용법: python tools/획순자료만들기.py kanjivg-날짜-main.zip strokes.json
자료: https://github.com/KanjiVG/kanjivg/releases

결과: { "約": [[획 모양, 번호 x, 번호 y], ...], ... }   좌표는 109 x 109 칸 기준
"""
import json, re, sys, unicodedata, zipfile

src, out = sys.argv[1:]
data, skipped = {}, []
with zipfile.ZipFile(src) as z:
    for name in sorted(z.namelist()):
        m = re.fullmatch(r'kanji/([0-9a-f]{5})\.svg', name)
        if not m:
            continue
        char = chr(int(m[1], 16))
        if 'CJK' not in unicodedata.name(char, '') or 'IDEOGRAPH' not in unicodedata.name(char, ''):
            continue
        svg = z.read(name).decode('utf-8')
        paths = re.findall(r'<path\b[^>]*?\sd="([MmCcSsLlQqHhVvZz0-9eE.,\s+-]+)"', svg)
        numbers = re.findall(r'<text transform="matrix\(1 0 0 1 ([-\d.]+) ([-\d.]+)\)">(\d+)</text>', svg)
        if not paths or [int(n[2]) for n in numbers] != list(range(1, len(paths) + 1)) or svg.count('<path') != len(paths):
            skipped.append(m[1])
            continue
        data[char] = [[d, float(n[0]), float(n[1])] for d, n in zip(paths, numbers)]
with open(out, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print(len(data), 'characters, skipped:', skipped)
