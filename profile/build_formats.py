"""Сборка profile/formats.json из шаблонов Фабрики (конструктор/шаблоны_фабрики/<формат>/).
Запуск:  python -I profile/build_formats.py   (нужен Pillow: читает PSD).
Откуда что берётся:
  - размеры разворота и обложек в мм, загибы, таблица «развороты → корешок» — из `Photobook <формат>.csv`;
  - размеры в пикселях — из заголовков PSD (ширина/высота файла);
  - линия риска (красная) — по пикселям композита PSD: первый красный пиксель от края.
Общие для всех форматов поля (dpi, имена файлов, допуск) заданы здесь, в SHARED (раньше лежали в старом профиле fabrika.json, он удалён)."""
import csv, glob, json, os, re, struct, sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

HERE = os.path.dirname(os.path.abspath(__file__))
SHARED = json.loads(r'''{
 "dpi": 300,
 "output": "jpg",
 "colorProfile": "sRGB IEC61966-2.1",
 "toleranceMm": 3,
 "names": {
  "cover": "{name}_обложка.jpg",
  "spread": "{name}_{n}.jpg",
  "zip": "{name}.zip",
  "pad": 3,
  "translit": false,
  "note": "Шаблоны имён временные: Фабрика их не подтверждала (вопрос H). {name} — имя проекта после очистки, {n} — номер разворота. translit: true — латиница вместо кириллицы"
 },
 "cover": {
  "spineSafeMm": 2,
  "minSpineTextMm": 10
 }
}''')
SRC = os.path.join(HERE, '..', 'шаблоны_фабрики')
K = 25.4 / 300            # мм на пиксель при 300 dpi
ORDER = ['30x20', '30x30', '25x25', '21x30', '20x20']
TRIM = {'30x20': [300, 200], '30x30': [300, 300], '25x25': [250, 250], '21x30': [210, 300], '20x20': [200, 200]}  # номинал «ширина страницы × высота», мм
LAYERS = ['none', '1mm', '2mm']
# Штрихкод: границы чёрных полос на картинке шаблона (мм от левого края) ±5 мм запаса; по вертикали у всех 18…35 мм от нижнего края (оценка, вопрос J).
BARCODE_X = {'30x20': [38, 80], '30x30': [40, 81], '25x25': [27, 77], '21x30': [23, 65], '20x20': [27, 69]}

def num(s):
    s = (s or '').strip().replace(',', '.').replace(' мм', '').replace('мм', '').strip()
    return float(s) if s else None

def psd_size(path):
    with open(path, 'rb') as f:
        d = f.read(26)
    h, w = struct.unpack('>II', d[14:22])
    return w, h

def is_red(p): return p[0] > 240 and p[1] < 40 and p[2] < 60
def is_yellow(p): return p[0] > 240 and 200 < p[1] < 245 and p[2] < 40

def first_red(get, n):
    for i in range(min(n, 900)):
        if is_red(get(i)): return i
    return None

def measure(path, spread):
    """Расстояния от края файла до красной линии, мм: (слева, справа, сверху, снизу)."""
    im = Image.open(path).convert('RGB'); W, H = im.size
    cx = int(W * 0.37) if not spread else W // 2 + 37
    L = first_red(lambda i: im.getpixel((i, H // 2)), W)
    R = first_red(lambda i: im.getpixel((W - 1 - i, H // 2)), W)
    T = first_red(lambda i: im.getpixel((cx, i)), H)
    B = first_red(lambda i: im.getpixel((cx, H - 1 - i)), H)
    return [round(v * K, 1) for v in (L, R, T, B)]

def read_csv(path):
    rows = list(csv.reader(open(path, encoding='utf-8-sig')))
    cover = {}; spread = None; table = {}
    mode = None
    for r in rows:
        if not r: continue
        if r[0].startswith('Корешок (мм)') and len(r) > 3 and r[1].startswith('Ширина макета') and r[2].startswith('Высота'):
            mode = 'cover'; continue
        if r[0].startswith('Кол-во разворотов'):
            mode = 'table'; continue
        if mode == 'cover':
            if r[0].startswith('Разворот'):
                spread = dict(w=num(r[1]), h=num(r[2]), bx=num(r[3]), by=num(r[4])); mode = None
            elif re.match(r'^\d+$', r[0].strip()):
                cover[int(r[0])] = dict(w=num(r[1]), h=num(r[2]), fx=num(r[3]), fy=num(r[4]))
        elif mode == 'table' and re.match(r'^\d+$', r[0].strip()):
            n = int(r[0])
            for k, L in enumerate(LAYERS):
                v = num(r[1 + k]) if len(r) > 1 + k else None
                if v is not None: table.setdefault(L, {})[str(n)] = int(v)
    return cover, spread, table

# Линия риска обложки берётся с шаблона на 12 мм (как в профиле 30×20). У 20×20 в шаблоне на 24 мм она на 1,3 мм дальше остальных — выброс, вопрос в Фабрику.

def build(fid, shared):
    d = os.path.join(SRC, fid)
    cover, spread, table = read_csv(os.path.join(d, f'Photobook {fid}.csv'))
    sp_file = glob.glob(os.path.join(d, 'razvorot_*.psd'))[0]
    sw, sh = psd_size(sp_file)
    sr = measure(sp_file, True)
    spread_o = {
        'px': [sw, sh], 'mm': [spread['w'], spread['h']],
        'bleedMm': [spread['bx'], spread['by']],
        'riskMm': [min(sr[0], sr[1]), min(sr[2], sr[3])],
        'foldXpx': sw / 2,
    }
    spread_o['safeMm'] = [round(spread_o['riskMm'][0] + 3, 1), round(spread_o['riskMm'][1] + 3, 1)]
    covers = {}; hs = set()
    for f in sorted(glob.glob(os.path.join(d, 'oblozhka*_*.psd'))):
        s = int(re.search(r'_(\d+)\.psd$', f).group(1))
        w, h = psd_size(f)
        c = cover[s]
        rk = measure(f, False)
        assert w == round(c['w'] * 300 / 25.4), ('ширина px не сходится с мм', fid, s, w, c['w'])
        covers[str(s)] = {'widthPx': w, 'widthMm': c['w'], 'flap': [c['fx'], c['fy']],
                          'risk': [round(min(rk[0], rk[1]), 1), round(min(rk[2], rk[3]), 1)]}
        hs.add(h)
    spines = sorted(int(k) for k in covers)
    base = {covers[str(s)]['widthMm'] - s for s in spines}
    assert len(base) == 1, ('baseMm не постоянна', fid, base)
    assert len(hs) == 1, ('высота px не постоянна', fid, hs)
    heights = {cover[s]['h'] for s in cover}
    assert len(heights) == 1, ('высота обложки не постоянна', fid, heights)
    spine_max = {}
    mn = {}
    for L in LAYERS:
        t = table.get(L)
        if not t: continue
        ks = sorted(int(k) for k in t)
        spine_max[L] = ks[-1]; mn[L] = ks[0]
    return {
        'id': 'fabrika', 'version': 1, 'title': 'Фабрика фотокниги', 'format': fid, 'label': fid.replace('x', '×'),
        'trimMm': TRIM[fid],
        'spread': spread_o,
        'cover': {'heightMm': heights.pop(), 'heightPx': hs.pop(), 'baseMm': base.pop(),
                  'widthPxBySpineMm': {s: c['widthPx'] for s, c in covers.items()},
                  'flapBySpineMm': {s: c['flap'] for s, c in covers.items()},
                  'riskSidesMm': covers['12']['risk'][0],
                  'riskTopBottomMm': covers['12']['risk'][1],
                  'spineSafeMm': shared['cover']['spineSafeMm'], 'minSpineTextMm': shared['cover']['minSpineTextMm']},
        'spineMmByPages': {'minSpreads': min(mn.values()), 'maxSpreads': spine_max, 'table': table, 'minSpreadsFromCsv': mn},
        'barcode': {'approx': True, 'xMm': BARCODE_X[fid], 'fromBottomMm': [18, 35],
                    'origin': 'левый нижний угол файла обложки, вылет включён',
                    'source': 'оценка по картинке шаблона: штрихкод слева внизу тыльной стороны у всех форматов; границы по чёрным полосам ±5 мм; точное — по слою PSD (вопрос J)'},
    }

def main():
    shared = SHARED
    out = {
        'id': 'fabrika', 'version': 2,   # версия файла-набора; у каждого формата своя версия размеров (version)
         'title': 'Фабрика фотокниги',
        'dpi': shared['dpi'], 'output': shared['output'], 'colorProfile': shared['colorProfile'],
        'toleranceMm': shared['toleranceMm'], 'names': shared['names'],
        'defaultFormat': '30x20',
        'source': 'Photobook <формат>.csv; razvorot_<формат>.psd; oblozhka_<формат>_<корешок>.psd (шаблоны Фабрики, скачаны 26–27.10.2026); сборка: profile/build_formats.py',
        'formats': {},
    }
    for fid in ORDER:
        out['formats'][fid] = build(fid, shared)
        print(fid, 'ok', file=sys.stderr)
    with open(os.path.join(HERE, 'formats.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
if __name__ == '__main__':
    main()
