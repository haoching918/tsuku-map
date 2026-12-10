"""Convert the supplied 3A release without modifying or re-solving source routes."""
import argparse
import copy
import csv
import hashlib
import json
import math
from pathlib import Path
import shutil
import struct
import tempfile
from datetime import date
import shapefile

FILES = ['places.geojson','nodes.geojson','rooms.geojson','edges.geojson','routes.json','route-segments.geojson','directions.json']

def number(value):
    result = float(value)
    if not math.isfinite(result) or result < 0:
        raise ValueError(f'Invalid numeric cost: {value}')
    return result

def distance_m(a,b):
    return math.hypot((a[0]-b[0])*111320*math.cos(math.radians((a[1]+b[1])/2)),(a[1]-b[1])*111320)

def csv_rows(path):
    with path.open(encoding='utf-8-sig',newline='') as file:
        return list(csv.DictReader(file))

def fc(features):
    return {'type':'FeatureCollection','features':features}

def feature(geometry,properties):
    return {'type':'Feature','geometry':geometry,'properties':properties}

def dbf_warnings(path):
    data=path.read_bytes(); count=struct.unpack_from('<I',data,4)[0]; header,length=struct.unpack_from('<HH',data,8)
    fields=[]; pos=32
    while data[pos]!=13:
        block=data[pos:pos+32];fields.append((block[:11].split(b'\0')[0].decode('cp932'),block[16]));pos+=32
    warnings=[]
    for i in range(count):
        record=data[header+i*length:header+(i+1)*length];offset=1
        for field,width in fields:
            raw=record[offset:offset+width];offset+=width
            try: raw.decode('cp932')
            except UnicodeDecodeError:
                if field!='STATUS':raise ValueError(f'Invalid CP932 {path.name} row {i} field {field}')
                warnings.append({'record':i,'field':field,'rawHex':raw.hex(),'message':'元の状態文が途中で切れています'})
    return warnings

def read_sources(root):
    root=Path(root); converted=root/'network-data/3A座標変換済み'; tables=root/'network-data/deliverables_3A/deliverables_3A/tables'
    result={'points':{},'edges':[],'rooms':[],'encodingWarnings':[],'sourceFiles':{}}
    definitions=[('nodes','3A_nodes'),('places','3A_rooms'),('rooms','3A_room_polygons'),('edges','3A_edge全体')]
    for target,stem in definitions:
        base=converted/stem/stem
        for suffix in ['.shp','.shx','.dbf','.prj']:
            path=base.with_suffix(suffix)
            result['sourceFiles'][str(path.relative_to(root))]=hashlib.sha256(path.read_bytes()).hexdigest()
        if 'WGS_1984' not in base.with_suffix('.prj').read_text():raise ValueError(f'Expected WGS84: {stem}')
        result['encodingWarnings']+=dbf_warnings(base.with_suffix('.dbf'))
        reader=shapefile.Reader(str(base),encoding='cp932',encodingErrors='replace')
        for sr in reader.iterShapeRecords():
            row=sr.record.as_dict();geometry=sr.shape.__geo_interface__
            props={'buildingId':'3A','floorId':row['FLOOR'],'verification':'unknown'}
            if target in ['nodes','places']:
                props.update(id=row['ID'],name=row['NAME'],kind=row.get('TYPE','room'),vlink=row.get('VLINK',''),sourceConfidence=row['CONF'])
                xy=list(geometry['coordinates'])
                if not (139<xy[0]<141 and 35<xy[1]<37):raise ValueError('Unexpected geographic geometry')
                if props['id'] in result['points']:raise ValueError('Duplicate point ID')
                result['points'][props['id']]={**props,'coordinates':xy,'layer':target}
            elif target=='rooms':
                props.update(id=row['ID'],name=row['NAME'],status=row['STATUS'],boundaryCheck=row['STATUS']!='OK',areaM2=number(row['AREA_M2']))
                result['rooms'].append(feature(geometry,props))
            else:
                props.update(id=f"{row['FROM_ID']}:{row['TO_ID']}:{row['KIND']}",fromId=row['FROM_ID'],toId=row['TO_ID'],kind=row['KIND'],sourceConfidence=row['CONF'],sourceTimeSeconds=number(row['SEC']),lengthM=number(row['LEN_M']),note=row['NOTE'])
                result['edges'].append(feature(geometry,props))
    for name in ['routes_3A.csv','3A_vertical_links.csv','3A_graph.json']:
        path=tables/name;result['sourceFiles'][str(path.relative_to(root))]=hashlib.sha256(path.read_bytes()).hexdigest()
    result['routes']=csv_rows(tables/'routes_3A.csv');result['vertical']=csv_rows(tables/'3A_vertical_links.csv');result['graph']=json.loads((tables/'3A_graph.json').read_text())
    result['readme']=(tables.parent/'README.txt').read_text()
    validate_sources(result)
    return result

def validate_sources(data):
    ids=set(data['points'])
    for edge in data['edges']:
        p=edge['properties']
        if p['fromId'] not in ids or p['toId'] not in ids:raise ValueError('Unresolved edge ID')
    for v in data['vertical']:
        if v['from'] not in ids or v['to'] not in ids:raise ValueError('Unresolved vertical ID')
    if {n['id'] for n in data['graph']['nodes']}!=ids:raise ValueError('Graph point IDs disagree')
    return {'pointCount':len(ids),'edgeCount':len(data['edges']),'verticalCount':len(data['vertical'])}

def convert_layers(data):
    out={}
    for layer in ['places','nodes']:
        features=[]
        for p in data['points'].values():
            if p['layer']==layer:
                features.append(feature({'type':'Point','coordinates':p['coordinates']},{k:v for k,v in p.items() if k not in ['coordinates','layer']}))
        out[f'{layer}.geojson']=fc(features)
    out['rooms.geojson']=fc(data['rooms']);out['edges.geojson']=fc(data['edges'])
    return out

def compile_routes(data):
    points=data['points']; planar={};vertical={}; graph={};routes=[];segments=[];steps=[];seen=set()
    for edge in data['edges']:
        p=edge['properties'];key=frozenset((p['fromId'],p['toId']))
        if key in planar:raise ValueError('Ambiguous parallel edge')
        planar[key]=edge
    for v in data['vertical']:vertical[frozenset((v['from'],v['to']))]=v
    for e in data['graph']['edges']:graph[frozenset((e['a'],e['b']))]=e
    source_keys={(r['from_id'],r['to_id'],r['rank']) for r in data['routes']}
    rows=[dict(r, assumed_symmetric=False) for r in data['routes']]
    for original in data['routes']:
        if (original['to_id'],original['from_id'],original['rank']) not in source_keys:
            reverse=dict(original)
            reverse['from_id'],reverse['to_id']=original['to_id'],original['from_id']
            reverse['path']=' > '.join(reversed([x.strip() for x in original['path'].split('>')]))
            reverse['assumed_symmetric']=True
            rows.append(reverse)
    for row in rows:
        path=[x.strip() for x in row['path'].split('>')]
        if path[0]!=row['from_id'] or path[-1]!=row['to_id']:raise ValueError('Path endpoint mismatch')
        if any(x not in points for x in path):raise ValueError('unknown path ID')
        rank=int(row['rank']);rid=f"3a-walk:{row['from_id']}:{row['to_id']}:r{rank}"
        if rid in seen:raise ValueError('Duplicate route')
        seen.add(rid);sec=number(row['sec']);length=number(row['len_m']);cost=0;low=0;segment_ids=[];step_ids=[]
        for i,(a,b) in enumerate(zip(path,path[1:])):
            key=frozenset((a,b));pa,pb=points[a],points[b];sid=f'{rid}:s{i:03d}'
            common={'id':sid,'routeId':rid,'sequence':i,'fromId':a,'toId':b,'fromFloor':pa['floorId'],'toFloor':pb['floorId']}
            if key in planar:
                edge=planar[key];ep=edge['properties'];geometry=copy.deepcopy(edge['geometry'])
                if geometry['type']!='LineString':raise ValueError('Multipart edge requires explicit preparation')
                coords=geometry['coordinates']
                if distance_m(coords[-1],pa['coordinates'])<distance_m(coords[0],pa['coordinates']):coords.reverse()
                if distance_m(coords[0],pa['coordinates'])>=.5 or distance_m(coords[-1],pb['coordinates'])>=.5:raise ValueError(f'Edge endpoint mismatch {a} {b}')
                if pa['floorId']!=pb['floorId']:raise ValueError('Planar edge crosses floors')
                common.update(kind='path',edgeId=ep['id'],sourceConfidence=ep['sourceConfidence'],linkKind=ep['kind'])
                text=(f"屋外通路を通り、{pb['name']}へ" if ep['kind']=='屋外' else f"{pb['name']}を経由")
            elif key in vertical:
                v=vertical[key]
                if pa['floorId']==pb['floorId']:raise ValueError('Vertical link has identical floors')
                geometry={'type':'Point','coordinates':pa['coordinates']};common.update(kind='transition',edgeId=f"vertical:{v['vlink']}:{a}:{b}",sourceConfidence=v['conf'],linkKind=v['kind'],arrivalCoordinates=pb['coordinates'])
                text=f"{v['kind']}で{pa['floorId']}から{pb['floorId']}へ"
            else:raise ValueError(f'Unknown step {a} {b}')
            if key not in graph:raise ValueError('Graph edge missing')
            cost+=number(graph[key]['sec']);low+=common['sourceConfidence']=='low'
            segments.append(feature(geometry,common));segment_ids.append(sid)
            stepid=f'{rid}:step{i:03d}';step_ids.append(stepid)
            steps.append({'id':stepid,'routeId':rid,'sequence':i,'kind':common['kind'],'text':text,'fromFloor':pa['floorId'],'toFloor':pb['floorId'],'segmentIds':[sid],'nodeId':b})
        if abs(cost-sec)>.501:raise ValueError(f'Route cost mismatch {rid}')
        routes.append({'id':rid,'originId':path[0],'destinationId':path[-1],'mode':'walk','rank':rank,'assumedSymmetric':row['assumed_symmetric'],'sourceTimeSeconds':sec,'sourceLengthM':length,'pathIds':path,'segmentIds':segment_ids,'stepIds':step_ids,'lowConfidenceCount':low,'floorChanges':int(row['floors']),'stairsCount':int(row['stairs']),'elevatorCount':int(row['ev'])})
    return {'routes':routes,'segments':fc(segments),'steps':steps}

def write_dataset(output,layers,routes,report,source_files):
    output=Path(output);output.parent.mkdir(parents=True,exist_ok=True)
    payload={**layers,'routes.json':routes['routes'],'route-segments.geojson':routes['segments'],'directions.json':routes['steps']}
    version=hashlib.sha256(json.dumps({'sources':source_files,'reversePolicy':'assumed_symmetric'},sort_keys=True).encode()).hexdigest()[:12]
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        stage=Path(temp);hashes={}
        for name,value in payload.items():
            raw=json.dumps(value,ensure_ascii=False,separators=(',',':')).encode();(stage/name).write_bytes(raw);hashes[name]=hashlib.sha256(raw).hexdigest()
        manifest={'schemaVersion':1,'datasetId':'3a-indoor','datasetVersion':version,'generatedAt':date.today().isoformat(),'verifiedAt':None,'files':hashes,'sources':source_files,'coverage':{'buildingIds':['3A'],'floors':['1F','2F','3F','4F','5F'],'modes':['walk'],'partialFloors':['5F']},'costModel':{'walkSpeedMps':1.2,'stairsSecondsPerFloor':25,'elevatorSecondsPerFloor':40},'reversePolicy':'assumed_symmetric','provisional':True,'counts':report}
        (stage/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
        output.mkdir(exist_ok=True)
        for name in [*FILES,'manifest.json']:shutil.copyfile(stage/name,output/name)
    return manifest

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--root',type=Path,default=Path('.'));parser.add_argument('--out',type=Path,default=Path('public/data/3a'));args=parser.parse_args()
    data=read_sources(args.root);layers=convert_layers(data);compiled=compile_routes(data)
    report={**validate_sources(data),'routeCount':len(compiled['routes']),'encodingWarnings':data['encodingWarnings'],'lowConfidenceRank1':sum(r['rank']==1 and r['lowConfidenceCount']>0 for r in compiled['routes'])}
    manifest=write_dataset(args.out,layers,compiled,report,data['sourceFiles'])
    (args.root/'reports').mkdir(exist_ok=True);(args.root/'reports/data-validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print(f"Prepared {len(compiled['routes'])} routes, version {manifest['datasetVersion']} → {args.out}")
