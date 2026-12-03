"""Blender 4.5: blender -b -P scripts/build_g3_earth_sea_models.py
Plain Python exports identical Y-up geometry for machines without Blender.
"""
from math import sin, cos, pi, sqrt, radians
from pathlib import Path
import json
import struct

ROOT = Path(__file__).resolve().parents[1]
COLORS = dict(navy=(.035,.11,.16), trim=(.12,.36,.35), sea=(.04,.44,.66),
              land=(.25,.56,.24), sand=(.85,.64,.36), rock=(.34,.37,.34),
              white=(.95,.95,.86), red=(.84,.20,.11), gold=(.96,.62,.11),
              wood=(.48,.29,.14), mud=(.47,.32,.21), dark=(.10,.085,.07),
              air=(.52,.85,.95,.16), glass=(.66,.91,.97,.28),
              water=(.11,.61,.80,.72), pink=(.88,.44,.37))
GRID = ['0000000000','0111000110','0111101100','0011001100','0001000110',
        '0001100010','0001100010','0001000110','0000000010','0000000001']


def revolve(profile, sides):
    rings = [[(r*cos(i*2*pi/sides),y,r*sin(i*2*pi/sides)) for i in range(sides)] for r,y in profile]
    faces = []
    for a,b in zip(rings,rings[1:]):
        for i in range(sides):
            j = (i+1)%sides
            faces.extend([(a[i],b[i],b[j]),(a[i],b[j],a[j])])
    return faces


def sphere(sides, levels):
    return revolve([(sin(i*pi/levels),-cos(i*pi/levels)) for i in range(levels+1)],sides)


corners = [(x,y,z) for x in (-.5,.5) for y in (-.5,.5) for z in (-.5,.5)]
quads = [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
SHAPES = dict(box=[tuple(corners[q[i]] for i in tri) for q in quads for tri in [(0,1,2),(0,2,3)]],
              ball=sphere(28,16),stone=sphere(9,5), tube=revolve([(0,-.5),(1,-.5),(1,.5),(0,.5)],32),
              peak=revolve([(0,-.5),(1,-.5),(0,.5)],7),
              cup=revolve([(0,0),(.86,0),(1,1),(.95,1),(.81,.06),(0,.06)],40),
              ring=revolve([(1+.10*cos(i*pi/5),.10*sin(i*pi/5)) for i in range(10,-1,-1)],40))


class Scene:
    def __init__(self):
        self.nodes = []

    def group(self,name,pos,parent=None):
        return self.part(None,None,pos,(1,1,1),parent,name)

    def part(self,shape,color,pos,size,parent=None,name=None,angle=0,axis=(0,1,0)):
        name = name or f'Detail{len(self.nodes)}'
        self.nodes.append((name,pos,size,shape,color,parent,angle,axis))
        return name


def globe(s,x,r):
    g = s.group('Globe',(x,r+.10,-.22))
    s.part('tube','trim',(x,.05,-.22),(r*.55,.10,r*.55))
    s.part('ball','sea',(0,0,0),(r,r,r),g)
    caps = [(-101,44,39,27),(-60,-17,19,37),(18,6,24,36),(77,47,62,26),
            (134,-25,20,13),(-42,73,14,12),(12,-81,155,7)]
    for idx,(lon,lat,w,h) in enumerate(caps):
        def point(i,f):
            t = i*pi/18
            edge = 1+.15*sin(3*t+idx)+.09*cos(5*t)
            a,b = radians(lon+f*w*edge*cos(t)),radians(lat+f*h*edge*sin(t))
            return tuple(r*1.018*v for v in (cos(b)*sin(a),sin(b),cos(b)*cos(a)))
        faces = []
        for j in range(9):
            for i in range(36):
                a,b,c,d = point(i,j/9),point(i,(j+1)/9),point(i+1,(j+1)/9),point(i+1,j/9)
                faces.extend([(a,b,c),(a,c,d)])
        key = f'Continent{idx}'
        SHAPES[key] = faces
        s.part(key,'white' if idx==6 else 'land',(0,0,0),(1,1,1),g)
    for i in range(6):
        a,b = .16+i*.048,.28+i*.038
        s.part('peak','rock',(r*a,r*b,r*sqrt(1-a*a-b*b)),(.048,.09,.048),g,angle=1.2,axis=(1,0,0))
    return g


def lens(s,name,pos):
    p = s.group(name,pos)
    s.part('ring','gold',(0,0,0),(.14,.14,.14),p)
    s.part('ball','glass',(0,0,0),(.14,.022,.14),p)
    s.part('box','trim',(0,0,.21),(.064,.053,.19),p)


def surface(s):
    g = globe(s,0,.52)
    s.part('ball','air',(0,0,0),(.56,.56,.56),g)
    for name,x,color in [('Land',-.87,'land'),('Sea',.87,'sea')]:
        s.part('tube',color,(x,.04,-.10),(.32,.08,.32),name='Site'+name)
        p = s.group('Probe'+name,(x,.002,.50))
        s.part('tube',color,(0,.025,0),(.09,.050,.09),p)
        s.part('tube','wood',(0,.17,0),(.022,.34,.022),p)
        rotor = s.group('Rotor'+name,(0,.33,0),p)
        for j in range(4):
            a = j*pi/2+.4
            s.part('ball','gold' if j%2 else 'red',(.08*cos(a),.08*sin(a),0),
                   (.093,.039,.02),rotor,angle=a+.28,axis=(0,0,1))
        s.part('ball','white',(0,.33,.027),(.026,.026,.026),p)
    for x in [-.87,0,.87]:
        top = 1.23 if x==0 else .34
        s.part('box','wood',(x,top/2,-.60),(.036,top,.04))
        s.part('box','navy',(x,top,-.60),(.42,.17,.035))


def area(s):
    globe(s,-.95,.34)
    for row,line in enumerate(GRID):
        for col,bit in enumerate(line):
            s.part('box','land' if bit=='1' else 'sea',(.28+(col-4.5)*.12,.058,(row-4.5)*.12),
                   (.113,.048,.113),name=f'Tile{row*10+col}')
    # A layer represents ten equal tiles; the last layer is only partly filled.
    for i,(name,color,count) in enumerate([('Land','land',29),('Sea','sea',71)]):
        stack = s.group('Block'+name,(-1.18+i*.4,.003,.46))
        for layer in range((count+9)//10):
            width = .26*min(10,count-layer*10)/10
            s.part('box',color,((width-.26)/2,.023+layer*.049,0),(width,.046,.26),stack)
    lens(s,'Scanner',(1.16,.17,.36))


def salt(s):
    for i,name in enumerate(['Fresh','Salt']):
        x = -.64+i*1.28
        s.part('cup','glass',(x,0,-.27),(.29,.56,.29),name='Cup'+name)
        s.part('tube','water',(x,.215,-.27),(.25,.42,.25),name='Source'+name)
        s.part('ball','white',(x,.30,-.27),(.077,.10,.077),name='Egg'+name)
        meter = s.group('Meter'+name,(x+.16,.30,-.29))
        s.part('ball','gold',(0,0,0),(.04,.065,.04),meter)
        s.part('tube','white',(0,.175,0),(.012,.22,.012),meter)
        for j in range(7):
            s.part('tube','red' if j%2 else 'navy',(0,.09+j*.026,0),(.013,.007,.013),meter)
        s.part('box','navy',(x,.055,.47),(.74,.11,.55))
        s.part('tube','red',(x,.122,.47),(.25,.026,.25))
        s.part('cup','white',(x,.135,.47),(.226,.095,.226),name='Dish'+name)
        s.part('tube','trim',(x,.145,.47),(.195,.012,.195))
        s.part('tube','water',(x,.181,.47),(.20,.06,.20),name='Puddle'+name)
    c = s.group('Crystals',(.64,.15,.47))
    for i in range(17):
        a = i*2.4
        s.part('box','white',(.035*sqrt(i)*cos(a),.016,.035*sqrt(i)*sin(a)),
               (.034,.030+i%3*.009,.034),c,angle=a)
    p = s.group('Dropper',(0,.16,.27))
    s.part('tube','glass',(0,.09,0),(.026,.25,.026),p)
    s.part('ball','red',(0,.24,0),(.064,.084,.064),p)
    s.part('tube','sea',(0,.074,0),(.018,.18,.018),p,name='PipetteLiquid')
    s.part('tube','water',(0,0,0),(.012,.12,.012),name='PourStream')


def coast(s):
    s.part('box','sea',(0,.034,0),(2.85,.068,1.40))
    wave_faces = []
    def corner(i,j):
        x,z = (i/32-.5)*2.85,(j/12-.5)*1.40
        return (x,.083+.011*sin(14*z+1.5*x),z)
    for i in range(32):
        for j in range(12):
            a,b,c,d = corner(i,j),corner(i,j+1),corner(i+1,j+1),corner(i+1,j)
            wave_faces.extend([(a,b,c),(a,c,d)])
    SHAPES['surf'] = wave_faces
    s.part('surf','sea',(0,0,0),(1,1,1),name='Surf')
    for i,(name,x) in enumerate([('Cliff',-.97),('Beach',-.32),('Rocks',.35),('Pier',1.02)]):
        p = s.group('Site'+name,(x,0,-.25))
        if i==0:
            for j in range(5):
                s.part('stone','rock',((j%3-1)*.13,.22,j//3*.18),(.19,.30+j%3*.05,.22),p)
        elif i==1:
            s.part('ball','sand',(0,.07,0),(.39,.13,.38),p)
        elif i==2:
            for j in range(6):
                s.part('stone','rock',((j%2-.5)*.17,.08,(j//2-1)*.16),(.13,.11,.15),p)
        else:
            for j in range(5):
                s.part('box','rock',(0,.12,j*.11-.16),(.24,.18,.105),p,angle=.1*(j%2))
        pin = s.group('Pin'+name,(x,.16,.58))
        s.part('tube','wood',(0,0,0),(.018,.25,.018),pin)
        s.part('ball',['red','gold','land','white'][i],(0,.14,0),(.065,.065,.065),pin)
    s.part('ball','mud',(-.92,.088,.26),(.34,.049,.17),name='SiteFlat')
    for i in range(8):
        s.part('ball','white',(-1.2+i*.34,.076,.20+.045*sin(i)),(.13,.011,.017),name=f'Wave{i}')
    p = s.group('Drone',(0,.57,.22))
    s.part('box','gold',(0,0,0),(.23,.10,.16),p)
    s.part('ball','navy',(0,-.05,.04),(.067,.067,.07),p)
    for x in [-.14,.14]:
        for z in [-.12,.12]:
            s.part('box','rock',(x*.55,.02,z*.55),(.14,.025,.10),p)
            s.part('ball','trim',(x,.046,z),(.10,.014,.034),p)


def tides(s):
    s.part('box','water',(0,.08,0),(2.85,.16,1.40),name='Water')
    s.part('box','wood',(-.12,.44,-.28),(.10,.88,.10))
    for i in range(1,9):
        s.part('box','white',(-.12,i*.1,-.224),(.09 if i%2==0 else .055,.012,.01))
    for i in range(6):
        h = .11*(i+1)
        s.part('box','sand',(-1.22+i*.16,h/2,-.18),(.16,h,.60))
    s.part('stone','rock',(.94,.16,-.32),(.26,.29,.22))
    p = s.group('Boat',(.48,.16,.34))
    s.part('ball','red',(0,0,0),(.29,.085,.135),p)
    s.part('box','white',(0,.057,0),(.40,.04,.17),p)
    s.part('box','gold',(-.03,.13,0),(.18,.11,.14),p)
    s.part('box','navy',(-.03,.14,.073),(.11,.05,.009),p)


def mudflat(s):
    s.part('box','mud',(0,.025,0),(2.85,.05,1.4))
    s.part('box','water',(0,.057,-.60),(2.85,.016,.19))
    for i,name in enumerate(['Clam','Crab','Worm']):
        site = s.group('Site'+name,(-.99+i*.57,.058,-.18))
        s.part('ball','dark',(.09,.003,-.07),(.064,.013,.049),site)
        if i==0:
            for j in range(6):
                s.part('ball','sand',((j-2.5)*.017,.026,0),(.025,.044,.078),site,angle=(2.5-j)*.15)
        elif i==1:
            s.part('ball','red',(0,.046,0),(.093,.04,.068),site)
            for sign in [-1,1]:
                for j in range(4):
                    s.part('box','pink',(sign*.085,.025,(j-1.5)*.036),(.091,.014,.016),site,angle=sign*(j-1.5)*.28)
                s.part('stone','red',(sign*.105,.05,.08),(.037,.032,.046),site)
        else:
            for j in range(11):
                s.part('ball','pink',((j-5)*.018,.021,.035*sin(j*.5)),(.023,.017,.018),site)
    bird = s.group('Bird',(.58,.07,-.39))
    for x in [-.035,.035]:
        s.part('tube','wood',(x,.064,0),(.009,.14,.009),bird)
    s.part('ball','white',(0,.16,0),(.081,.068,.14),bird)
    s.part('ball','white',(0,.25,.085),(.048,.075,.049),bird)
    s.part('stone','gold',(0,.25,.15),(.018,.014,.052),bird)
    for i in range(3):
        s.part(['tube','box','stone'][i],['red','gold','white'][i],(-1+i*.46,.14,.4),
               [(.057,.14,.057),(.15,.082,.12),(.078,.074,.074)][i],name=f'Litter{i}')
    p = s.group('Bin',(1.03,.05,.28))
    for x,z,w,d in [(0,0,.48,.46),(-.225,0,.03,.46),(.225,0,.03,.46),(0,-.215,.42,.03),(0,.215,.42,.03)]:
        floor = x==z==0
        s.part('box','trim',(x,.015 if floor else .12,z),(w,.03 if floor else .24,d),p)
    lens(s,'Loupe',(.28,.14,.45))
    s.part('box','wood',(1,.22,-.41),(.043,.40,.043))
    s.part('box','navy',(1,.43,-.41),(.62,.22,.04))


def write_glb(scene,path):
    data = bytearray()
    doc = dict(asset={'version':'2.0','generator':'Earth Sea exhibits'},scene=0,
               scenes=[{'nodes':[]}],nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[])
    for name,color in COLORS.items():
        rgba = list(color) if len(color)==4 else [*color,1]
        doc['materials'].append(dict(name=name,doubleSided=True,alphaMode='BLEND' if rgba[3]<1 else 'OPAQUE',
            pbrMetallicRoughness=dict(baseColorFactor=rgba,metallicFactor=.12,roughnessFactor=.64)))

    def accessor(values):
        start = len(data)
        for v in values:
            data.extend(struct.pack('<3f',*v))
        idx = len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=len(data)-start,target=34962))
        doc['accessors'].append(dict(bufferView=idx,componentType=5126,count=len(values),type='VEC3',
            min=list(map(min,zip(*values))),max=list(map(max,zip(*values)))))
        return idx

    geometry,meshes,names = {},{},{}
    for name,pos,size,shape,color,parent,angle,axis in scene.nodes:
        node = dict(name=name,translation=pos,scale=size)
        if angle:
            node['rotation'] = [*(a*sin(angle/2) for a in axis),cos(angle/2)]
        if shape:
            if shape not in geometry:
                points,normals = [],[]
                for a,b,c in SHAPES[shape]:
                    u,v = [b[i]-a[i] for i in range(3)],[c[i]-a[i] for i in range(3)]
                    n = [u[(i+1)%3]*v[(i+2)%3]-u[(i+2)%3]*v[(i+1)%3] for i in range(3)]
                    length = sqrt(sum(k*k for k in n))
                    if length>1e-10:
                        points.extend((a,b,c))
                        normals.extend([tuple(k/length for k in n)]*3)
                geometry[shape] = (accessor(points),accessor(normals))
            key = (shape,color)
            if key not in meshes:
                p,n = geometry[shape]
                meshes[key] = len(doc['meshes'])
                doc['meshes'].append(dict(primitives=[dict(attributes=dict(POSITION=p,NORMAL=n),
                                                           material=list(COLORS).index(color))]))
            node['mesh'] = meshes[key]
        idx = len(doc['nodes'])
        names[name] = idx
        if parent:
            doc['nodes'][names[parent]].setdefault('children',[]).append(idx)
        else:
            doc['scenes'][0]['nodes'].append(idx)
        doc['nodes'].append(node)
    doc['buffers'] = [dict(byteLength=len(data))]
    header = json.dumps(doc,separators=(',',':')).encode()
    header += b' '*(-len(header)%4)
    path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(header)+len(data))+
                     struct.pack('<I4s',len(header),b'JSON')+header+
                     struct.pack('<I4s',len(data),b'BIN\x00')+data)


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy = None
    for make in (surface,area,salt,coast,tides,mudflat):
        s = Scene()
        s.part('box','navy',(0,-.045,0),(2.94,.09,1.48),name='Tray')
        make(s)
        stem = 'g3-earth-'+make.__name__
        path = ROOT/'public'/'models'/(stem+'.glb')
        path.parent.mkdir(parents=True,exist_ok=True)
        write_glb(s,path)
        if bpy:
            from mathutils import Vector
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            scene = bpy.context.scene
            scene.render.engine = 'BLENDER_EEVEE_NEXT'
            bpy.ops.object.camera_add(location=(.32,-4.05,2.63))
            cam = bpy.context.object
            cam.rotation_euler = (Vector((0,0,.32))-cam.location).to_track_quat('-Z','Y').to_euler()
            cam.data.type = 'ORTHO'
            cam.data.ortho_scale = 3.65
            scene.camera = cam
            for pos,energy in [((2,-3,4),340),((-2,1,3),190)]:
                bpy.ops.object.light_add(type='AREA',location=pos)
                lamp = bpy.context.object
                lamp.rotation_euler = (-lamp.location).to_track_quat('-Z','Y').to_euler()
                lamp.data.energy,lamp.data.shape,lamp.data.size = energy,'DISK',3
            scene.world = bpy.data.worlds.new('Daylight')
            scene.world.color = (.38,.46,.51)
            scene.render.resolution_x,scene.render.resolution_y = 840,500
            previews = ROOT/'models'/'previews'
            previews.mkdir(parents=True,exist_ok=True)
            scene.render.filepath = str(previews/(stem+'.png'))
            bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'models'/(stem+'.blend')))
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
                                      export_cameras=False,export_lights=False)
            bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    build()
