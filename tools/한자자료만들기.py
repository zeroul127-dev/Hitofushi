"""네 가지 공개 자료를 합쳐 단어 화면의 한자 카드에 쓰는 kanji.json을 만든다.

사용법: python tools/한자자료만들기.py joyo2010.txt kanjidic2-en.json kanjivg-main.zip hanja.txt Unihan_Variants.txt kanji.json

자료
- joyo2010.txt  상용한자표 음훈: https://github.com/cjkvi/cjkvi-tables
- kanjidic2-en-*.json  KANJIDIC2 (부수, 획수, 상용한자가 아닌 글자의 음훈): https://github.com/scriptin/jmdict-simplified/releases
- kanjivg-*-main.zip  KanjiVG (글자를 이루는 부품): https://github.com/KanjiVG/kanjivg/releases
- hanja.txt  libhangul 한자 사전 (부품의 한국 훈음): https://github.com/libhangul/libhangul/blob/main/data/hanja/hanja.txt
- Unihan_Variants.txt  Unihan (일본 신자체 恋를 한국 사전의 戀로 찾기): https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip

결과: { "警": { "on": ["ケイ"], "kun": ["いまし.める"], "more": [...], "rad": "言", "n": 19, "parts": [["敬", "공경할 경"], ["言", "말씀 언"]], "hun": "경계할 경" } }
  kun의 . 뒤는 한자 뒤에 붙는 히라가나(送り仮名). more는 상용한자표에 없는 읽기 (가타카나는 음, 히라가나는 훈)
"""
import json, re, sys, unicodedata, zipfile
import xml.etree.ElementTree as ET

joyo_src, kanjidic_src, kanjivg_src, hanja_src, variants_src, out = sys.argv[1:]

# 부수 모양은 한자 훈음보다 부수 이름으로 부르는 게 익숙하다
RADICAL_NAMES = {
    '亻': '사람인변', '彳': '두인변', '氵': '삼수변', '冫': '이수변', '扌': '재방변', '忄': '심방변', '犭': '개사슴록변',
    '礻': '보일시변', '衤': '옷의변', '飠': '밥식변', '牜': '소우변', '𧾷': '발족변', '歹': '죽을사변', '耒': '쟁기뢰변',
    '刂': '선칼도방', '卩': '병부절', '攵': '등글월문', '殳': '갖은등글월문', '欠': '하품흠방', '隹': '새추', '頁': '머리혈',
    '艹': '초두머리', '宀': '갓머리', '冖': '민갓머리', '亠': '돼지해머리', '癶': '필발머리', '爫': '손톱조머리',
    '罒': '그물망머리', '⺮': '대죽머리', '⺌': '작을소머리', '耂': '늙을로엄', '广': '엄호', '厂': '민엄호',
    '疒': '병질엄', '尸': '주검시엄', '虍': '범호엄', '辶': '책받침', '廴': '민책받침', '灬': '연화발', '儿': '어진사람인발',
    '囗': '큰입구몸', '勹': '쌀포몸', '匚': '터진입구몸', '匸': '감출혜몸', '冂': '멀경몸', '凵': '위튼입구몸', '彡': '터럭삼방',
    '丶': '점', '丿': '삐침', '亅': '갈고리궐', '丨': '뚫을곤', '夂': '뒤져올치', '夊': '천천히걸을쇠발', '彐': '튼가로왈',
    '彑': '튼가로왈', '氺': '물수발', '⺗': '마음심발', '⻌': '책받침', '⻍': '책받침', '𠂉': '사람인', '龴': '사사사', '⺈': '칼도',
}
VARIANT_NAMES = {  # (모양, 원래 글자): 이름
    ('月', '肉'): '육달월', ('⺼', '肉'): '육달월', ('王', '玉'): '구슬옥변', ('阝', '阜'): '좌부변', ('阝', '邑'): '우부방',
    ('⻖', '阜'): '좌부변', ('⻏', '邑'): '우부방', ('糸', '糸'): '실사변', ('言', '言'): '말씀언변', ('金', '金'): '쇠금변',
    ('竹', '竹'): '대죽머리', ('雨', '雨'): '비우머리', ('示', '示'): '보일시변', ('水', '水'): '물수발', ('火', '火'): '불화변',
}

def kana_only(text):
    return re.sub(r'[（）()]', '', text)

# 1. 상용한자표
joyo = {}
for row in open(joyo_src, encoding='utf-8'):
    if row.startswith('#') or not row.strip():
        continue
    char, old, strokes, grade, year, readings = row.rstrip('\n').split('\t')
    on, kun = [], []
    for r in readings.split('、'):
        r = kana_only(r).replace('-', '.')
        (on if re.match(r'[ァ-ヺ]', r) else kun).append(r)
    joyo[char] = (on, kun)

# 2. 한국 훈음: 첫 뜻 하나만 쓴다. "가는 실 사"처럼 음이 붙은 것을 고른다.
hanja = {}
for row in open(hanja_src, encoding='utf-8'):
    parts = row.rstrip('\n').split(':')
    if len(parts) != 3 or len(parts[1]) != 1 or not parts[2]:
        continue
    hun = parts[2].split(',')[0].strip()
    if parts[1] not in hanja or (' ' in hun and ' ' not in hanja[parts[1]]):
        hanja[parts[1]] = hun

# 일본에서 모양을 바꾼 글자(恋)는 한국 사전에 옛 모양(戀)으로 있다
VARIANT_TYPES = ['kJapaneseOldVariant', 'kTraditionalVariant', 'kZVariant', 'kCompatibilityVariant', 'kSemanticVariant']
variants = {}
for row in open(variants_src, encoding='utf-8'):
    if row.startswith('#') or not row.strip():
        continue
    code, kind, values = row.rstrip('\n').split('\t')
    if kind in VARIANT_TYPES:
        variants.setdefault(chr(int(code[2:], 16)), []).append((VARIANT_TYPES.index(kind), [chr(int(v[2:].split('<')[0], 16)) for v in values.split()]))

# Unihan에 이어져 있지 않은 일본 신자체
for new, old in ['青靑', '清淸', '尚尙', '既旣', '閲閱', '舎舍', '闘鬪', '姫姬', '毀毁', '舗鋪', '卆卒', '尭堯', '尓爾']:
    variants.setdefault(new, []).append((-1, [old]))
reverse = {}  # 반대 방향도 찾는다
for code, kind_list in variants.items():
    for _, chars in kind_list:
        for v in chars:
            reverse.setdefault(v, []).append(code)
for v, codes in reverse.items():
    variants.setdefault(v, []).append((len(VARIANT_TYPES), codes))

def korean(char):
    if char in hanja:
        return hanja[char]
    for _, chars in sorted(variants.get(char, [])):
        for v in chars:
            if v in hanja:
                return hanja[v]
    return ''

def hun_of(char, original=''):
    if (char, original) in VARIANT_NAMES:
        return VARIANT_NAMES[(char, original)]
    if char in RADICAL_NAMES:
        return RADICAL_NAMES[char]
    if original and original != char:
        base = korean(original)
        return f'{original} {base}의 변형' if base else f'{original}의 변형'
    return korean(char)

# 3. KanjiVG: 글자를 바로 이루는 부품
NS = '{http://kanjivg.tagaini.net}'
def parts_of(svg):
    root = ET.fromstring(svg)
    top = next((g for g in root.iter('{http://www.w3.org/2000/svg}g') if g.get('id', '').startswith('kvg:') and g.get(NS + 'element')), None)
    if top is None:
        return [], {}
    # 부수가 글자 안에서 바뀐 모양 (人 → 亻)
    shapes = {g.get(NS + 'original'): g.get(NS + 'element') for g in top.iter('{http://www.w3.org/2000/svg}g')
              if g.get(NS + 'radical') in ('general', 'tradit') and g.get(NS + 'original')}
    parts = []
    for g in top.findall('{http://www.w3.org/2000/svg}g'):
        el = g.get(NS + 'element')
        if g.get(NS + 'part', '1') != '1':  # 둘로 나뉜 부품의 뒷부분 (束의 木)
            continue
        if not el:
            return [], shapes  # 이름 없는 부품이 섞이면 정확히 나눌 수 없으니 보여주지 않는다
        original = g.get(NS + 'original', '')
        if g.get(NS + 'radical') and el in ('阝', '⻖', '⻏') and not original:
            original = '阜' if g.get(NS + 'position') == 'left' else '邑'
        parts.append([el, hun_of(el, original)])
    return (parts if len(parts) > 1 else []), shapes

vg = {}
with zipfile.ZipFile(kanjivg_src) as z:
    for name in z.namelist():
        m = re.fullmatch(r'kanji/([0-9a-f]{5})\.svg', name)
        if m:
            vg[chr(int(m[1], 16))] = parts_of(z.read(name).decode('utf-8'))

# 4. KANJIDIC2
data = {}
for c in json.load(open(kanjidic_src, encoding='utf-8'))['characters']:
    char = c['literal']
    rad = next((r['value'] for r in c['radicals'] if r['type'] == 'classical'), None)
    entry = {}
    readings = [r for g in (c['readingMeaning'] or {}).get('groups', []) for r in g['readings']]
    on = [r['value'] for r in readings if r['type'] == 'ja_on']
    kun = [r['value'] for r in readings if r['type'] == 'ja_kun']
    if char in joyo:
        entry['on'], entry['kun'] = joyo[char]
        # 상용한자표에 없는 읽기는 단어에 쓰였을 때만 보여준다 (止む의 や.む)
        more = [r for r in on + kun if r not in entry['on'] + entry['kun']]
        if more:
            entry['more'] = more
    else:
        entry['on'], entry['kun'] = on, kun
    parts, shapes = vg.get(char, ([], {}))
    if not entry['on'] and not entry['kun'] and not parts:
        continue
    if rad:
        rad = unicodedata.normalize('NFKC', chr(0x2F00 + rad - 1))
        entry['rad'] = shapes.get(rad) or {'辵': '辶', '靑': '青'}.get(rad, rad)
    if c['misc']['strokeCounts']:
        entry['n'] = c['misc']['strokeCounts'][0]
    if parts:
        entry['parts'] = parts
    if korean(char):
        entry['hun'] = korean(char)
    data[char] = entry

data['_'] = ('상용한자표 음훈: 文化庁 常用漢字表 (cjkvi-tables). '
             'KANJIDIC2: Electronic Dictionary Research and Development Group, CC BY-SA 4.0. '
             'KanjiVG: Copyright (C) 2009-2011 Ulrich Apel, CC BY-SA 3.0. '
             'libhangul hanja.txt: Copyright (c) 2005,2006 Choe Hwanjin, BSD 3-Clause. '
             'Unihan: Unicode, Inc., Unicode License v3.')
with open(out, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print(len(data) - 1, 'characters')
