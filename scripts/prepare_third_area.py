"""Digitize the remaining Third Area plans. Pixel coordinates are measured on
1250px-high renders of printed pp. 31–35 and a 950px render of p. 36.
Rooms are approximate plan rectangles with an inferred corridor-facing door.
"""
import json
import math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
A = ROOT / "public/data/3a"
B = json.loads((ROOT / "src/data/3b/network.json").read_text())
out = {k: [] for k in B}
points = {}
for layer in ("places", "nodes"):
    for p in json.loads((A / (layer+".geojson")).read_text())["features"] + B[layer]:
        points[p["properties"]["id"]] = p
polys = {p["properties"]["id"]: p["geometry"]["coordinates"][0]
         for p in json.loads((A/"rooms.geojson").read_text())["features"]}
anchors = {1:("3A102",574,673),2:("3A201",623,696),3:("3A301",651,669),4:("3A402",491,656)}
angle = math.atan2(.000027369*110970, .000070641*90030)


def offset(origin, x, y, scale, theta=angle):
    return [round(origin[0]+(x*math.cos(theta)+y*math.sin(theta))/(scale*90030),9),
            round(origin[1]+(x*math.sin(theta)-y*math.cos(theta))/(scale*110970),9)]


def xy(uid):
    return points[uid]["geometry"]["coordinates"]


# Register overview to the north and east 3A doors. These are also identifiable
# on p. 32. The L and K plans are detached insets; anchor them independently.
north, east = xy("3A_1F_E01"), xy("3A_1F_E05")
overview_angle = math.atan2((east[1]-north[1])*110970,(east[0]-north[0])*90030) + math.atan2(171,60)


def overview(x,y):
    return offset(north,x-651,y-679,2.78,overview_angle)


inset = {
    "3L": (overview(457,462), [(170,535),(196,527),(238,633),(222,769),(692,618)]),
    "3K": (overview(665,447), [(515,310),(553,323),(588,299),(433,281)]),
}


def coords(b,f,x,y):
    if b in inset:
        origin, controls = inset[b]
        cx, cy = controls[f-1]
        return offset(origin,x-cx,y-cy,5.3)
    if b == "体育館":
        return offset(overview(559,416), x-334, y-551, 14.2)
    if b == "屋外":
        return overview(x,y)
    room, cx, cy = anchors[f]
    return offset(polys[room][0],x-cx,y-cy,5.3)


def feature(shape, coordinates, props):
    return dict(type="Feature", geometry=dict(type=shape,coordinates=coordinates),properties=props)


def put(b,f,uid,name,x,y,kind="通路",place=False,page=None):
    if uid in points:
        raise ValueError(uid)
    p = dict(id=uid,name=name,buildingId=b,floorId=f"{f}F",kind=kind,
             sourcePage=page or (36 if b=="体育館" else 31 if b=="屋外" else 31+min(f,4)),
             sourceConfidence="low",verification="unknown")
    row = feature("Point",coords(b,f,x,y),p)
    out["places" if place else "nodes"].append(row)
    points[uid]=row
    return uid


def edge(a,b,kind="廊下",page=None):
    pa,pb = [points[k]["properties"] for k in (a,b)]
    x,y=xy(a); u,v=xy(b)
    vertical=pa["floorId"]!=pb["floorId"]
    length=0 if vertical else round(math.hypot((x-u)*90030,(y-v)*110970),2)
    cost=(40 if kind=="エレベーター" else 25) if vertical else round(length/1.2,3)
    props=dict(id=a+"~"+b,fromId=a,toId=b,kind=kind,floorId=pa["floorId"],toFloor=pb["floorId"],
               sourcePage=page or pa.get("sourcePage",pb.get("sourcePage")),sourceConfidence="low",lengthM=length,sourceTimeSeconds=cost)
    out["vertical" if vertical else "edges"].append(feature("LineString",[xy(a),xy(b)],props))


# A straight corridor with room rows on each side. Each row describes the
# two walls across the rooms and the successive partitions along the corridor.
stations=defaultdict(dict)
def tap(b,f,axis,center,t):
    branch=stations[b,f,axis,center]
    if t not in branch:
        x,y=(center,t) if axis=="v" else (t,center)
        branch[t]=put(b,f,f"{b}_{f}_{axis}{center}_{t}",b+"棟 廊下",x,y)
    return branch[t]


def row(b,f,axis,center,lo,hi,start,rooms):
    for uid,end in rooms:
        if uid:
            name = uid if isinstance(uid,str) else str(uid)
            rid=b+name
            mid=(start+end)/2
            face=hi if hi<center else lo
            x,y=(face,mid) if axis=="v" else (mid,face)
            place=put(b,f,rid,"教室・施設 "+rid,x,y,"room",True)
            edge(tap(b,f,axis,center,mid),place,"扉")
            corners=[(lo,start),(hi,start),(hi,end),(lo,end),(lo,start)]
            if axis=="h":
                corners=[(v,u) for u,v in corners]
            ring=[coords(b,f,u,v) for u,v in corners]
            out["rooms"].append(feature("Polygon",[ring],dict(points[place]["properties"],boundaryCheck=True,status="平面図から概略を作成")))
        start=end


def cross(b,f,v,h):
    # An L/T junction on the two traced corridor axes.
    edge(tap(b,f,"v",v,h),tap(b,f,"h",h,v))


def landing(b,f,axis,center,t,x,y,key,kind):
    uid=put(b,f,f"{b}_{f}_{key}",b+"棟 "+kind,x,y,kind)
    edge(tap(b,f,axis,center,t),uid)
    if f>1:
        edge(f"{b}_{f-1}_{key}",uid,kind)
    return uid


# 3C. The longitudinal passage meets the east-west corridor on floors 1–3.
for f,v,h in [(1,305,963),(2,345,975),(3,382,948)]:
    cross("3C",f,v,h)
row("3C",1,"v",305,260,297,698,[(115,718),(114,773),(None,795),(113,877)])
row("3C",1,"v",305,311,351,698,[(101,718),(102,795),(103,835),(104,913)])
row("3C",1,"h",963,970,1007,237,[(110,312),(109,349),(108,387),(107,422)])
row("3C",1,"h",963,914,954,237,[(111,273)])
row("3C",2,"v",345,299,338,732,[(213,808),(212,847),(211,887)])
row("3C",2,"v",345,352,388,758,[(201,808),(202,849),(203,926)])
row("3C",2,"h",975,982,1019,274,[(208,352),(207,388),(206,465)])
row("3C",2,"h",975,927,967,274,[(209,310),(None,370),(204,388),(205,465)])
row("3C",3,"v",382,337,374,705,[(317,743),(316,783),(315,821),(314,859)])
row("3C",3,"v",382,389,425,705,[(301,783),(302,802),(303,820),(304,903)])
row("3C",3,"h",948,956,995,317,[(310,389),(309,426),(308,464),(307,501)])
row("3C",3,"h",948,903,939,389,[(None,409),(305,426),(306,501)])
row("3C",4,"h",937,944,985,154,[(405,228),(404,265),(403,340)])
row("3C",4,"h",937,891,930,154,[(407,202),(None,249),(401,267),(402,340)])
for f,h,x,y in [(1,963,325,948),(2,975,364,962),(3,948,402,934),(4,937,239,923)]:
    landing("3C",f,"h",h,x,x,y,"EV","エレベーター")
    # Access the stairs from the longitudinal hall, then the shared lobby.
    vx=[305,345,382,223][f-1]
    if f == 4:
        cross("3C",f,vx,h)
    landing("3C",f,"v",vx,y-16,x,y-16,"S","階段")

# 3D. A northern transverse wing joins the longitudinal hall on floors 1–3.
for f,v,h in [(1,307,417),(2,343,416),(3,382,392)]:
    cross("3D",f,v,h)
row("3D",1,"v",307,314,350,462,[(104,538),(103,556),(102,575),(101,657)])
row("3D",1,"v",307,237,300,498,[(114,576),(115,618)])
row("3D",1,"v",307,260,300,618,[(116,656),(117,680)])
row("3D",1,"h",417,372,412,237,[(111,331),(110,352),(109,426),(108,464)])
row("3D",1,"h",417,422,461,237,[(112,275),(None,330),(106,350),(107,425)])
row("3D",2,"v",343,298,335,498,[(214,576),(215,596),(216,617),(217,652),(218,679)])
row("3D",2,"v",343,350,388,462,[(204,537),(203,559),(202,577),(201,653)])
row("3D",2,"h",416,373,409,277,[(211,311),(210,388),(209,407),(208,428),(207,507)])
row("3D",2,"h",416,422,461,277,[(212,311),(None,371),(205,388),(206,466)])
row("3D",3,"v",382,337,374,473,[(314,514),(315,549),(316,589),(317,628),(318,665)])
row("3D",3,"v",382,389,425,438,[(304,514),(303,531),(302,549),(301,626)])
row("3D",3,"h",392,346,383,316,[(311,351),(310,425),(309,446),(308,465),(307,539)])
row("3D",3,"h",392,400,437,316,[(312,351),(None,406),(305,425),(306,499)])
row("3D",4,"h",370,323,362,158,[(409,193),(408,265),(407,288),(406,308),(405,381)])
row("3D",4,"h",370,380,414,158,[(410,194),(None,249),(401,265),(402,295),(403,321),(404,340)])
for f,h,x,y in [(1,417,325,428),(2,416,364,427),(3,392,400,405),(4,370,244,383)]:
    landing("3D",f,"h",h,x,x,y,"EV","エレベーター")

for f,v,y,x in [(1,307,655,331),(2,343,652,371),(3,382,626,409)]:
    landing("3D",f,"v",v,y,x,y+4,"S","階段")

# 3K. Both stairs are identifiable on the four partial plans.
for f,v,ends in [(1,516,(204,298)),(2,555,(219,311)),(3,593,(194,290)),(4,435,(176,270))]:
    landing("3K",f,"v",v,ends[0],v+14,ends[0],"N","階段")
    landing("3K",f,"v",v,ends[1],v-17,ends[1],"S","階段")
row("3K",1,"v",516,519,543,210,[(102,252),(101,282)])
row("3K",1,"v",516,488,512,210,[(103,225),(104,251)])
row("3K",2,"v",555,560,608,224,[(203,268),(202,296),(201,323)])
row("3K",2,"v",555,530,551,224,[(204,239),(205,266)])
row("3K",3,"v",593,598,636,198,[(303,242),(302,269),(301,299)])
row("3K",3,"v",593,562,587,193,[(304,211),(305,242)])
row("3K",4,"v",435,441,478,185,[(404,225),(403,238),(402,260),("401-2",270),("401-1",281)])
row("3K",4,"v",435,403,427,181,[(405,198),(406,225)])

# 3L. Align each inset at the south core, including the separate 5F inset.
for f,v,y in [(1,150,532),(2,178,515),(3,220,624),(4,204,756),(5,678,605)]:
    landing("3L",f,"v",v,y,v-10,y,"EV","エレベーター")
    landing("3L",f,"v",v,y+6,v-22,y+6,"S","階段")
row("3L",1,"v",150,111,144,321,[(103,380),(102,425),(101,502)])
row("3L",1,"v",150,156,190,335,[(104,366),(105,401),(106,424),(None,440),(107,461),(108,517)])
row("3L",2,"v",178,141,172,307,[(203,366),(202,425),(201,486)])
row("3L",2,"v",178,183,216,322,[(204,380),(205,411),(None,427),(206,471),(207,517)])
row("3L",3,"v",220,181,213,415,[(303,476),("302-2",503),("302-1",534),("301-2",563),("301-1",594)])
row("3L",3,"v",220,227,257,429,[("304-1",455),("304-2",488),(305,503),(306,517),(None,534),(307,594),("308-1",622),("308-2",653)])
row("3L",4,"v",204,167,197,545,[(403,605),(402,665),(401,726)])
row("3L",4,"v",204,210,242,559,[(404,620),(405,650),(None,666),(406,726),("407-1",757),("407-2",789)])
row("3L",5,"v",678,642,672,485,[(503,502),(502,548),(501,577)])
row("3L",5,"v",678,686,722,485,[(505,502)])
top=put("3L",5,"3L504","プログラミング演習室",678,484,"room",True)
edge(tap("3L",5,"v",678,486),top,"扉")
ring=[coords("3L",5,x,y) for x,y in [(642,410),(722,410),(722,484),(642,484),(642,410)]]
out["rooms"].append(feature("Polygon",[ring],dict(points[top]["properties"],boundaryCheck=True,status="平面図から概略を作成")))

# Literal opening symbols on p. 32 and continuous upper-floor passages.
def entrance(b,key,x,y,anchor,label):
    uid=put(b,1,key,label,x,y,"出入口",True)
    edge(anchor,uid)
    return uid

ce=entrance("3C","3C-E",422,964,tap("3C",1,"h",963,417),"3C棟 東出入口")
cn=entrance("3C","3C-N",304,698,tap("3C",1,"v",305,704),"3C棟 北出入口")
cw=entrance("3C","3C-W",237,964,tap("3C",1,"h",963,243),"3C棟 西出入口")
ds=entrance("3D","3D-S",307,657,tap("3D",1,"v",307,650),"3D棟 南出入口")
de=entrance("3D","3G-E",464,417,tap("3D",1,"h",417,458),"3G棟側 出入口（3D棟東端）")
edge(ce,"3A_1F_E04","屋外",32)
edge(cn,ds,"屋外",32)
for f,h,x in [(2,975,575),(3,948,605),(4,937,452)]:
    edge(tap("3C",f,"h",h,x),f"3A_{f}F_n"+("12" if f==2 else "11"),"棟間連絡通路")
edge(tap("3C",3,"v",382,705),tap("3D",3,"v",382,641),"棟間連絡通路")
for f,h,x,bnode in [(2,416,574,"3B_2F_h258"),(3,392,606,"3B_3F_h201"),(4,370,450,"3B_4F_h177")]:
    edge(tap("3D",f,"h",h,x),bnode,"棟間連絡通路")
ke=entrance("3K","3K-S",515,310,tap("3K",1,"v",516,303),"3K棟 南出入口")
le=entrance("3L","3L-S",170,535,tap("3L",1,"v",150,530),"3L棟 南出入口")
lw=entrance("3L","3L-W",111,557,tap("3L",1,"v",150,555),"3L棟 西出入口")
be=put("3B",1,"3B-E","3B棟 東出入口",542,407,"出入口",True)
# Bend at the main corridor opposite the east entrance instead of cutting a room.
corner=put("3B",1,"3B_east_turn","3B棟 エントランス",534,407)
edge("3B_1F_h223",corner)
edge(corner,be)

# On the overview, follow perimeter walks and open approaches around the
# building footprints and bicycle parking. Do not infer indoor room layouts
# for the contextual buildings that have only an overview symbol.
def outdoor(uid,name,x,y,place=False):
    return put("屋外",1,uid,name,x,y,"屋外",place,31)


def chain(*ids):
    for a,b in zip(ids,ids[1:]):
        edge(a,b,"屋外",31)

m=outdoor("M-E","M棟 東出入口前",408,447,True)
e=outdoor("E-OUT","工学系E棟 南東側屋外通路",487,878,True)
fwest=outdoor("F-OUT","工学系F棟 北側屋外通路",360,644,True)
p1=outdoor("area_ne","3B棟 北東通路",704,480)
p2=outdoor("area_k","3K棟 南側通路",665,472)
p3=outdoor("area_gym","第3体育館 南側通路",559,471)
p4=outdoor("area_gym_w","第3体育館 南西側通路",500,471)
p5=outdoor("area_l","3L棟 南東側通路",487,471)
p6=outdoor("area_l_gate","3L棟 南側通路",457,460)
chain(be,p1,p2,ke)
chain(p2,p3,p4,p5,p6,le)
chain(lw,m)
# West and south perimeter paths are explicitly drawn on p. 31.
nw=outdoor("area_nw","北側通路 西端",293,244)
nt=outdoor("area_n","北側通路",493,252)
w=outdoor("area_w","西側通路",281,644)
sw=outdoor("area_sw","南西側通路",271,918)
se=outdoor("area_se","3C棟 南側通路",487,924)
sa=outdoor("area_sa","3A棟 西側通路",616,929)
chain(p5,nt,nw,w,sw,se,sa,"3A_1F_E04")
chain(w,fwest)
chain(se,e)

# Gym entrance, lobby, changing rooms and south court from printed p. 36.
gym=put("体育館",1,"GYM3-S","第3体育館 南出入口",334,551,"出入口",True)
gymwest=outdoor("gym_bike_w","体育館前 駐輪場西側",504,458)
gymnorth=outdoor("gym_bike_n","体育館前 通路",504,415)
chain(p4,gymwest,gymnorth,gym)
lobby=put("体育館",1,"GYM3-LOBBY","第3体育館 エントランスホール",334,512,"ホール",True)
edge(gym,lobby)
for uid,name,x,y in [("COURT","競技場",334,479),("W","女子更衣室",310,525),("M","男子更衣室",358,525),
                     ("WC-W","女子便所",310,503),("WC-M","男子便所",358,503)]:
    target=put("体育館",1,"GYM3-"+uid,"第3体育館 "+name,x,y,"施設",True)
    edge(lobby,target,"扉")

for branch in stations.values():
    ids=[branch[v] for v in sorted(branch)]
    for a,b in zip(ids,ids[1:]):
        edge(a,b)
# Descriptive labels from the published plan. Keep the room number as the
# searchable identifier where the scanned use label is illegible.
uses = {
    "講義室":"3K102 3K202 3K302 3K404 3L201 3L202",
    "機械室":"3K103 3L101",
    "電気室":"3K104 3D111",
    "資料室":"3K204 3K304",
    "教員・技術職員室":"3K205",
    "サテライト":"3K203 3K303 3D207",
    "研究室":"3K405 3K406 3L404 3L405",
    "学生実験室":"3L304-2",
    "実験室":"3L301-1 3L301-2 3L302-1 3L302-2 3L303 3D107 3D109 3D114 3D115 3D201 3D210 3D214 3D301 3D307 3D310 3D314 3D405 3D408",
    "準備室":"3D102 3D110 3D116 3D203 3D208 3D209 3D215 3D303 3D305 3D308 3D309 3D315 3D407 3C101 3C114 3C302 3C303 3C317 3C407",
    "ゼミ室":"3C104 3C201 3C308 3C310 3C403 3C405",
    "社会工学実習室":"3C102 3C107 3C108 3C109 3C110 3C208",
    "計算機室":"3C113 3C205 3L502",
    "ハードウェア実験室":"3C203 3C301 3C304",
    "空調機械室":"3L503 3L505",
    "計算機準備室":"3L501",
    "倉庫":"3D117 3C202",
    "ワークショップ":"3D402 3D404 3L304-1",
}
labels={uid:label for label,ids in uses.items() for uid in ids.split()}
for record in out["places"] + out["rooms"]:
    props=record["properties"]
    if props["kind"]=="room" and props["name"].startswith("教室・施設"):
        props["name"]=labels.get(props["id"],"教室・施設")
outpath=ROOT/"src/data/third-area/network.json"
outpath.write_text(json.dumps(out,ensure_ascii=False,separators=(",",":"))+"\n")
