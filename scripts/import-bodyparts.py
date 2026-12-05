"""python scripts/import-bodyparts.py CACHE_DIR (Python 3 + numpy).
Downloads only the pinned public data, never extracts or executes archive files.
"""
from pathlib import Path
import hashlib, json, re, struct, sys, urllib.request, zipfile
import numpy as np

base = 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/'
pins = {
    '20110915/BodyParts3D_3.0_obj_99.zip': '2125f6d761b14ead4ee64f71713f56f3f0f29982693ff20aac63474470cb92f4',
    '20110915/parts_list_e.txt': '824a34ed939a53375037d0d68b88ad2b63b1f0ae15a585632af2a63c2ab2e4af',
    'LATEST/isa_BP3D_4.0_obj_99.zip': 'ac7d9ab0b3d75b4c75445f0f39e3782f309bbb321d2191f449773107ae504793',
    'LATEST/partof_BP3D_4.0_obj_99.zip': '1fba9424c85fafa28ccebf939fd4a6b36cce216f51ae5936f790b0419cccee11',
}
cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)
out = Path(__file__).resolve().parents[1]/'public/models/bodyparts'
out.mkdir(exist_ok=True)
credit = 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International'
files = {}
for url, digest in pins.items():
    path = cache / url.split('/')[-1]
    if not path.exists():
        urllib.request.urlretrieve(base+url, path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(path)
    if path.suffix == '.zip':
        z = zipfile.ZipFile(path)
        files.update({Path(f).stem:(url,z,f) for f in z.namelist() if f.endswith('.obj')})
    else:
        names = dict(line.split('\t')[:2] for line in path.read_text().splitlines() if '\t' in line)

groups = {
 'digestion': dict(mouth=[1252,1253,2761], teeth=range(1254,1282),
    throat=[2740,2747,2742,2754,2759,2752,2563], stomach=[2564], liver=['FMA7197'],
    small=range(2573,2629), large=[2566,2567,2572,2571]),
 'circulation': dict(heart=[2428,2438,2439], aorta=[3413,3411,1931],
    cava=[3645,3441], pulmonary=[2966,2924,3019], veins=[2925,2933,2944,2950,2955,3020,3040]),
 'breathing': dict(airway=['FMA7394','FMA7409'], right=['FMA7333','FMA7383','FMA7337'],
    left=['FMA7370','FMA7371'], diaphragm=['FMA13295']),
 'muscles': dict(humerus=[3368], forearm=[3391,3349], biceps=[1512,1478], triceps=[1480,1477,1479]),
 'excretion': dict(right=[3147],left=[3145],ureters=[3146,3144],bladder=[3149]),
}
# Cluster only dense surfaces. All elements retain the shared anatomical origin.
grid = {'FMA13295':2.5,'FMA7409':1.3,'FJ2428':1.3,'FJ2439':1,'FJ2438':1}
grid.update({'FJ'+str(i):0.9 for i in groups['digestion']['throat'][:-1]})
manifest = dict(credit=credit, license='https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
    note='3.0 OBJ headers carry the former CC BY-SA 2.1 Japan notice. Archive license updated 2025-02-27.',
    base=base, sha256=pins, transform='(x,z,-y) / 1000, mm to m. No per-part offsets. Runtime smooth normals and educational colors.',
    reduction='Official obj_99. Optional centroid vertex clustering in mm. Remove collapsed faces.',
    columns=['archive','OBJ','concept','English name','grid mm','input triangles','output triangles'], routes={})

def part(id, records):
    key = 'FJ'+str(id) if isinstance(id,int) else id
    url,z,f = files[key]
    src = z.read(f).decode()
    if key.startswith('FJ'):
        concept,name = [re.search(label+r' : (.*)',src)[1].strip() for label in ('Concept ID','English name')]
    else:
        concept,name = key,names[key]
    pts = np.array([line.split()[1:] for line in src.splitlines() if line.startswith('v ')],float)
    faces = np.array([[int(v.split('/')[0])-1 for v in line.split()[1:]] for line in src.splitlines() if line.startswith('f ')])
    count = len(faces)
    size = grid.get(key,0)
    if size:
        _,i,n = np.unique(np.round(pts/size),axis=0,return_inverse=True,return_counts=True)
        i=i.ravel()
        pts=np.column_stack([np.bincount(i,v)/n for v in pts.T])
        a,b,c = i[faces].T
        faces=i[faces][(a!=b)&(a!=c)&(c!=b)]
    records.append([url,key,concept,name,size,count,len(faces)])
    return pts[:,[0,2,1]]*[.001,.001,-.001],faces

def chunk(kind,b):
    return struct.pack('<I',len(b))+kind+b

for q, organs in groups.items():
    mapping=manifest['routes'][q]={}
    data=bytearray()
    doc=dict(asset=dict(version='2.0',copyright=credit),scene=0,scenes=[dict(nodes=list(range(len(organs))))],
             nodes=[],meshes=[],accessors=[],bufferViews=[])
    def accessor(arr,typ,component):
        idx=len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=arr.nbytes))
        data.extend(arr.tobytes())
        data.extend(bytes(-len(data)%4))
        doc['accessors'].append(dict(bufferView=idx,componentType=component,count=len(arr),type=typ,
            min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist()))
        return idx
    for organ, ids in organs.items():
        records=mapping[organ]=[]
        positions,triangles=[],[]
        offset=0
        for id in ids:
            v,t=part(id,records)
            triangles.append(t+offset)
            positions.append(v)
            offset+=len(v)
        assert offset<65535
        p=accessor(np.concatenate(positions).astype('<f4'),'VEC3',5126)
        i=accessor(np.concatenate(triangles).astype('<u2').reshape(-1,1),'SCALAR',5123)
        doc['nodes'].append(dict(name=organ,mesh=len(doc['meshes'])))
        doc['meshes'].append(dict(primitives=[dict(attributes=dict(POSITION=p),indices=i)]))
    doc['buffers']=[dict(byteLength=len(data))]
    header=json.dumps(doc,separators=(',',':')).encode()
    payload=chunk(b'JSON',header+b' '*(-len(header)%4))+chunk(b'BIN\0',data)
    print(q,len(payload)+12)
    (out/(q+'.glb')).write_bytes(struct.pack('<4sII',b'glTF',2,len(payload)+12)+payload)
(out/'sources.txt').write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n',encoding='utf8',newline='\n')
