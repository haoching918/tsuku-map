"""Trace printed pp. 32–35 of campusmap.pdf (MD5 b90c01463c774fd3f41bfeb19291cf63).

Coordinates below use a 2500px-high rendering, cropped at (620,550).
Each floor uses its own 3A room corner as origin. Scale from 10m bar,
orientation from existing 3A102 polygon. Room bounds/doors are approximate.
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'public/data/3a'
OUT = ROOT / 'src/data/3b/network.json'


def features(name):
    return json.loads((BASE / (name + '.geojson')).read_text())['features']


points = {f['properties']['id']: f for f in features('nodes') + features('places')}
polygons = {f['properties']['id']: f['geometry']['coordinates'][0] for f in features('rooms')}
anchors = {1: ('3A102', 528, 796), 2: ('3A201', 626, 842),
           3: ('3A301', 682, 788), 4: ('3A402', 362, 762)}
network = {k: [] for k in ('places', 'nodes', 'rooms', 'edges', 'vertical')}
angle = math.atan2(0.000027369 * 110970, 0.000070641 * 90030)


def coord(f, x, y):
    room, ox, oy = anchors[f]
    lon, lat = polygons[room][0]
    dx, dy = (x - ox) / 10.6, (y - oy) / 10.6
    return [round(lon + (dx * math.cos(angle) + dy * math.sin(angle)) / 90030, 9),
            round(lat + (dx * math.sin(angle) - dy * math.cos(angle)) / 110970, 9)]


def feature(kind, coords, props):
    return dict(type='Feature', geometry=dict(type=kind, coordinates=coords), properties=props)


def point(f, key, name, x, y, kind='通路', room=False):
    uid = '3B' + key if room else f'3B_{f}F_{key}'
    props = dict(id=uid, buildingId='3B', floorId=f'{f}F', name=name, kind=kind,
                 sourcePage=31 + f, sourceConfidence='low', verification='unknown')
    row = feature('Point', coord(f, x, y), props)
    assert uid not in points
    points[uid] = row
    network['places' if room else 'nodes'].append(row)
    return uid


def edge(a, b, kind='廊下', seconds=None):
    pa, pb = (points[i] for i in (a, b))
    ca, cb = (p['geometry']['coordinates'] for p in (pa, pb))
    length = round(math.hypot((ca[0]-cb[0])*90030, (ca[1]-cb[1])*110970), 2)
    vertical = pa['properties']['floorId'] != pb['properties']['floorId']
    props = dict(id=a+'~'+b, fromId=a, toId=b, kind=kind, floorId=pa['properties']['floorId'],
                 toFloor=pb['properties']['floorId'], sourceConfidence='low',
                 lengthM=0 if vertical else length,
                 sourceTimeSeconds=seconds if vertical else round(length / 1.2, 3))
    network['vertical' if vertical else 'edges'].append(feature('LineString', [ca, cb], props))


# Number, use and approximate bounds of spaces opening onto the mapped corridors.
# A room endpoint is placed at the inferred threshold on the corridor side.
rows = {
    1: [(101,'学生自習室',465,615,512,692),(102,'学生自習室',465,530,512,615),
        (103,'学生自習室',465,455,512,530),(104,'学生自習室',465,375,512,455),
        (105,'学生自習室',465,300,512,375),(107,'3B107',358,172,436,223),
        (108,'倉庫',358,376,432,455),(109,'倉庫',358,455,432,530)],
    2: [(201,'学生控室',543,608,615,689),(202,'講義室',543,492,615,608),
        (203,'講義室',543,375,615,492),(204,'講義室',543,294,615,375),
        (205,'研究交流室',543,223,615,294),(206,'教材コピー室',543,194,592,222),
        (207,'会議室',521,118,592,194),(209,'演習室',440,168,513,222),
        (210,'会議室',440,294,513,445),(211,'準備室',440,445,513,529)],
    3: [(301,'講義室',610,550,682,631),(302,'講義室',610,434,682,550),
        (303,'講義室',610,324,682,434),(304,'講義室',610,240,682,324),
        (305,'講義室',610,163,682,240),(306,'倉庫',610,137,650,163),
        (307,'倉庫',578,69,650,137),(309,'演習室',506,119,577,163),
        (310,'小会議室',506,250,577,324),(311,'講義室',506,324,577,477)],
    4: [(401,'講義室',295,530,365,612),(402,'講義室',295,372,365,530),
        (405,'講義室',295,215,365,372),(406,'講義室',295,139,365,215),
        (407,'創作エネルギー工房',192,39,340,137),(409,'マルチメディアセミナー室',192,209,265,371),
        (410,'会議室',192,372,250,442)]}
# South stair and EV are stacked in the four floor plans.
for f, rooms in rows.items():
    spine, stair, lift = {1:(449,(395,682),(400,643)),2:(528,(483,676),(483,646)),
                          3:(594,(548,618),(548,586)),4:(280,(229,593),(229,562))}[f]
    taps = {}

    def tap(y):
        if y not in taps:
            taps[y] = point(f, f'h{y}', '3B棟 廊下', spine, y)
        return taps[y]

    for num, name, left, top, right, bottom in rooms:
        # Rooms directly north of the corridor terminate at its head.
        north = num in (107,207,307,407)
        x = max(left+2, min(right-2, spine)) if north else (right if right < spine else left)
        y = bottom if north else (top+bottom)//2
        uid = point(f, str(num), name, x, y, 'room', room=True)
        props = dict(points[uid]['properties'], boundaryCheck=True, status='平面図から概略を作成')
        ring = [coord(f, x1, y1) for x1,y1 in [(left,top),(right,top),(right,bottom),(left,bottom),(left,top)]]
        network['rooms'].append(feature('Polygon', [ring], props))
        edge(tap(y), uid, '扉')

    # West wings branch off the entrance hall, along a separate east-west corridor.
    wings = {
        1: (624, [(111,'共通作業室',264,531,358,612),(112,'ダイバーシティ・マルチ利用室',246,531,264,612),
                  (113,'Quiet Room',205,531,246,612),(115,'倉庫',205,636,241,692),(116,'3B116',282,636,334,692)]),
        2: (655, [(213,'プレゼンルーム',286,530,413,633),(214,'ゲストルーム・非常勤講師控室',286,633,340,683)]),
        3: (565, [(313,'副学群長室・総合政策室',469,478,505,548),(314,'学類長室',432,478,469,548),
                  (315,'学類長室',395,478,432,548),(316,'学類長室',356,478,395,548),
                  (317,'理工学群長室',356,582,437,653),(318,'学群長・学類長事務室',437,582,488,653),
                  (319,'秘書室',488,582,505,628)]),
        4: (536, [(412,'学科長・学類長事務室',129,443,191,523),(413,'システム情報研究科長室',42,443,129,523),
                  (414,'システム情報系長室',42,548,128,622),(415,'学類長室',128,548,159,622),
                  (416,'学類長室',159,548,191,622)])
    }
    wy, west = wings[f]
    last = tap(wy)
    # Go around the EV and WC cores before entering the west corridor.
    bends = {1:[(449,652),(371,652),(371,624)],2:[],
             3:[(594,586),(519,586),(519,565)],4:[(280,562),(202,562),(202,536)]}
    if bends[f]:
        last = tap(bends[f][0][1])
        for i,(x,y) in enumerate(bends[f][1:]):
            bend = point(f,'westbend'+str(i),'3B棟 ホール',x,y)
            edge(last,bend)
            last = bend
    stops = []
    for num,name,left,top,right,bottom in west:
        # 2F room 214 opens at the west end of the hall.
        x = right if num==214 else (left+right)//2
        y = wy if num==214 else (bottom if bottom<wy else top)
        uid = point(f,str(num),name,x,y,'room',room=True)
        ring = [coord(f,u,v) for u,v in [(left,top),(right,top),(right,bottom),(left,bottom),(left,top)]]
        network['rooms'].append(feature('Polygon',[ring],dict(points[uid]['properties'],boundaryCheck=True,status='平面図から概略を作成')))
        stops.append((x,uid))
    for x in sorted({x for x,_ in stops},reverse=True):
        branch = point(f,'west'+str(x),'3B棟 西廊下',x,wy)
        edge(last,branch)
        for sx,uid in stops:
            if x==sx:
                edge(branch,uid,'扉')
        last = branch

    for key, name, (x,y) in [('st','階段',stair),('ev','エレベーター',lift)]:
        uid = point(f,key,'3B棟 '+name,x,y,name)
        edge(tap(y), uid)
        if f > 1:
            edge(f'3B_{f-1}F_{key}', uid, name, 25 if key=='st' else 40)

    if f == 1:
        entrance = point(f,'exit','3B棟 南出入口',449,692,'出入口')
        edge(tap(682), entrance)
        edge(entrance,'3A_1F_E01','屋外')
    if f in (3,4):
        start, end = (632,788) if f==3 else (612,762)
        mouth = point(f,'bridge','3A棟側 連絡通路',spine,end)
        edge(tap(start), mouth, '棟間連絡通路')
        edge(mouth,f'3A_{f}F_n05')
    ordered = [taps[y] for y in sorted(taps)]
    for a,b in zip(ordered,ordered[1:]):
        edge(a,b)

# The existing 3A node layer records the vertical shaft ID at each landing.
groups = {}
for uid,p in points.items():
    vlink = p['properties'].get('vlink')
    if vlink:
        groups.setdefault(vlink,[]).append(uid)
for group in groups.values():
    group.sort(key=lambda uid: points[uid]['properties']['floorId'])
    for a,b in zip(group,group[1:]):
        kind = points[a]['properties']['kind']
        edge(a,b,kind,40 if kind=='エレベーター' else 25)
        network['vertical'][-1]['properties']['sourceConfidence'] = points[a]['properties']['sourceConfidence']

OUT.write_text(json.dumps(network, ensure_ascii=False, separators=(',', ':'))+'\n')
