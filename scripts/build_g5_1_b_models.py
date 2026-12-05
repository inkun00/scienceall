"""Build Y-up exhibits. Select lessons with --solutions or --body muscles excretion."""
import json
import struct
from math import acos, cos, dist, hypot, pi, sin
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g4_2_a_models import Exhibit, ROOT, ball, write_glb
from build_g3_earth_sea_models import SHAPES, COLORS, revolve


# Linear RGB, opacity, metalness and roughness.
SOL_MATERIALS = {}


def write_solution(s, out):
    # Keep the shared triangle exporter and its default material palette intact.
    used = sorted({color for _,_,_,shape,color,*_ in s.nodes if shape})
    palette = COLORS.copy()
    class Buffer:
        def write_bytes(self, data):
            self.data = data
    buf = Buffer()
    try:
        COLORS.clear()
        for key in used:
            COLORS[key] = SOL_MATERIALS[key][:4] if key in SOL_MATERIALS else palette[key]
        write_glb(s, buf)
    finally:
        COLORS.clear()
        COLORS.update(palette)
    end = 20 + struct.unpack_from('<I', buf.data, 12)[0]
    doc = json.loads(buf.data[20:end])
    doc['asset']['generator'] = 'ScienceAll solution apparatus'
    for mat in doc['materials']:
        if mat['name'] in SOL_MATERIALS:
            metal, rough = SOL_MATERIALS[mat['name']][4:]
            mat['pbrMetallicRoughness'].update(metallicFactor=metal, roughnessFactor=rough)
    header = json.dumps(doc,separators=(',',':')).encode()
    header += b' '*(-len(header)%4)
    tail = buf.data[end:]
    out.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 20+len(header)+len(tail),
                                len(header), b'JSON') + header + tail)


def tube(s, color, a, b, r, parent=None, name=None):
    x, y, z = (v-u for u, v in zip(a, b))
    length = dist(a, b)
    lateral = hypot(x, z)
    axis = (z/lateral, 0, -x/lateral) if lateral else (1, 0, 0)
    mid = tuple((u+v)/2 for u, v in zip(a, b))
    return s.part('tube', color, mid, (r, length, r), parent, name,
                  acos(max(-1, min(1, y/length))), axis)


def path(s, points, col, r, parent=None):
    for a, b in zip(points, points[1:]):
        tube(s, col, a, b, r, parent)
    for p in points[1:-1]:
        ball(s, col, p, (r, r, r), parent)


def rail(s, name, x, z, travel):
    s.box(None, (x+travel/2,.11,z), (travel+.16,.05,.12), 'rock')
    for i in range(7):
        s.box(None,(x+travel*i/6,.143,z-.04),(.009,.01,.04),'white')
    s.box(name,(x,.18,z),(.13,.09,.14),'gold')


def solutions(s, q):
    from g5_solution_glass import MATERIALS, beaker, solute_cup, stirrer, balance
    SOL_MATERIALS.clear()
    SOL_MATERIALS.update(MATERIALS)
    pair = q in ('solute-type','compare')
    base = .203 if q in ('dissolve','temperature') else .085
    if q=='dissolve':
        balance(s)
    for i, x in enumerate((-.65,.65) if pair else (0,)):
        h = .49-base if q=='compare' else .27
        g = beaker(s,i,x,base,h)
        if q!='compare':
            for j in range(30):
                a, r = j*2.4,.146*((j+.5)/30)**.5
                s.part('stone','Crystals',(r*cos(a),.033,.064+r*sin(a)),(.021,.013,.018),g,f'Grain{i}_{j}',a)
    if q!='compare':
        cups = [('Salt',-.90),('Sugar',.90)] if pair else [('Salt' if q=='concentration' else 'Sugar',-.94)]
        for name,x in cups:
            solute_cup(s,name,x)
    if q in ('dissolve','solute-type'):
        stirrer(s,pair)
    if q=='temperature':
        from g5_solution_heater import HEATER_MATERIALS, hotplate, thermometer
        SOL_MATERIALS.update(HEATER_MATERIALS)
        hotplate(s)
        thermometer(s)
    if q=='concentration':
        from g5_solution_syringe import syringe, SYRINGE_MATERIALS
        SOL_MATERIALS.update(SYRINGE_MATERIALS)
        syringe(s)
    if q=='compare':
        straw_hydrometer(s)


def straw_hydrometer(s):
    # A sealed length of clear straw with a rolled paper scale and steel
    # ballast held by modelling clay. Keep the displaced cylinder identical
    # to the physics body. Measure every mark from the *bottom* of the plug.
    SOL_MATERIALS.update({
        'strawWall': (.78,.90,.97,.19,0,.16),
        'ballast': (.12,.16,.20,1,.42,.28),
        'clay': (.85,.073,.022,1,0,.64),
        'metricInk': (.012,.036,.055,1,0,.58),
    })
    g=s.group('Float',(0,.30,.43))
    SHAPES['strawShell']=revolve([(.044,-.21),(.047,-.21),(.047,.21),
                                  (.044,.21),(.044,-.21)],32)
    s.part('strawShell','strawWall',(0,0,0),(1,1,1),g,'Straw')
    s.part('tube','clay',(0,-.201,0),(.044,.018,.044),g,'BottomPlug')
    s.part('tube','clay',(0,.205,0),(.044,.010,.044),g,'TopPlug')
    for j in range(4):
        s.part('tube','ballast',(0,-.184+j*.016,0),(.037,.015,.037),g,'Weight'+str(j))
    s.part('tube','white',(0,.04,0),(.041,.316,.041),g,'PaperScale')
    for cm in range(10,41,5):
        s.part('tube','clay',(0,cm*.01-.21,0),(.043,.004,.043),g,'Mark'+str(cm))
    # Short divisions leave space for the numbers on the paper.
    SHAPES['strawTicks']=[face for face in revolve([(.042,-.001),(.042,.001)],32)
                          if all(x < -.009 and z > 0 for x,_,z in face)]
    for cm in range(11,40):
        if cm%5:
            s.part('strawTicks','metricInk',(0,cm*.01-.21,0),(1,1,1),g)


def muscles(s):
    # Opposed cords wind around a drum fixed to the forearm.
    r=.32/(110*pi/180)
    tube(s,'white',(-.50,.22,-.38),(.44,.22,-.38),.071)
    ball(s,'white',(-.50,.22,-.38),(.09,.095,.095))
    g=s.group('Forearm',(.44,.22,-.38))
    s.part('tube','sand',(0,.045,0),(r-.019,.18,r-.019),g)
    s.part('tube','gold',(0,.137,0),(.050,.035,.050),g)
    for z in (-.051,.051):
        tube(s,'white',(0,0,z),(.77,0,z*1.26),.040,g)
        ball(s,'white',(.78,0,z*1.26),(.052,.047,.051),g)
    ball(s,'sand',(.90,0,0),(.12,.061,.108),g)
    ball(s,'sand',(.86,0,.10),(.067,.047,.052),g)
    for name,col,x,side,pin in [('Flex','red',-.64,1,-40),('Extend','sea',-1.19,-1,-90)]:
        t=pin*pi/180
        ball(s,col,(r*cos(t),.10,r*sin(t)),(.030,.030,.030),g,name+'Pin')
        z=-.38+side*r
        h=s.group(name,(x,.32,.095))
        tube(s,col,(-.15,0,0),(.15,0,0),.076,h)
        for dx in (-.15,.15):
            ball(s,col,(dx,0,0),(.062,.077,.077),h)
        tube(s,col,(x,.32,.095),(x,.32,z),.026,name=name+'Cord')
        s.part('tube','gold',(x,.20,z),(.050,.245,.050))
        tube(s,col,(x,.32,z),(-.465,.32,z),.026)
        ball(s,col,(-.18,.32,z),(.31,.067,.067),name=name+'Band')
        tube(s,col,(.13,.32,z),(.44,.32,z),.023,name=name+'Tendon')
        for i in range(12):
            s.part('tube',col,(.44,.32,z),(.023,.025,.023),name=name+'Wrap'+str(i))


def digestion(s):
    centers=[(i-1.5)*.67 for i in range(4)]
    for i,x in enumerate(centers):
        g=s.group('Organ'+str(i),(x,.18,-.20))
        if i==0:
            for z in (-.063,.063):
                ball(s,'pink',(0,0,z),(.19,.067,.059),g)
                for j in range(5):
                    ball(s,'white',((j-2)*.056,.041,z*.68),(.025,.022,.024),g)
        elif i==1:
            ball(s,'pink',(0,.02,0),(.17,.105,.14),g)
            tube(s,'pink',(-.12,0,0),(-.16,.12,-.09),.052,g)
        else:
            pts=[(-.18+k*.018,.04,.12*sin(k*.70)) for k in range(21)] if i==2 else [
                (-.15,0,.13),(-.15,0,-.13),(.15,0,-.13),(.15,0,.13),(.03,0,.16)]
            path(s,pts,'sand' if i==2 else 'pink',.034 if i==2 else .065,g)
        if i<3:
            tube(s,'pink',(x+.13,.16,-.20),(x+.54,.16,-.20),.034)
        s.part('tube','glass',(x,.322,-.20),(.20,.016,.20))
    ball(s,'wood',(-1.16,.17,.46),(.078,)*3,name='Food')


def breathing(s):
    g=s.group('Chamber',(0,.68,-.12))
    s.part('cup','air',(0,.30,0),(.42,.60,.42),g,angle=pi,axis=(1,0,0))
    tube(s,'white',(0,.81,-.12),(0,1.08,-.12),.047)
    for i,sign in enumerate((-1,1)):
        tube(s,'white',(0,.83,-.12),(sign*.16,.73,-.12),.035)
        g=s.group('Lung'+str(i),(sign*.16,.74,-.12))
        ball(s,'pink',(0,-.11,0),(.105,.145,.115),g)
    s.part('cup','red',(0,.30,-.12),(.40,.08,.40),name='RubberSkirt')
    g=s.group('Membrane',(0,.37,-.12))
    ball(s,'red',(0,0,0),(.40,.031,.40),g)
    tube(s,'gold',(0,-.11,0),(0,0,0),.06,g)
    for x in (-.46,.46):
        tube(s,'trim',(x,.08,-.12),(x,.95,-.12),.027)


def circulation(s):
    ball(s,'red',(0,.26,-.1),(.16,.15,.13),name='Heart')
    g=s.group('Lungs',(-.85,.24,-.10))
    for sign in (-1,1):
        ball(s,'pink',(sign*.085,0,0),(.078,.14,.16),g)
    ball(s,'sand',(.86,.22,-.10),(.16,.12,.19))
    points=[(0,.32,-.10),(-.42,.32,-.42),(-.85,.32,-.10),(-.42,.32,.16),
            (0,.32,-.10),(.42,.32,-.42),(.86,.32,-.10),(.42,.32,.16)]
    for i,a in enumerate(points):
        s.group('Route'+str(i),a)
        tube(s,'sea' if i in (0,1,6,7) else 'red',a,points[(i+1)%8],.031)
    for i in range(8):
        ball(s,'white',points[i],(.027,)*3,name='Cell'+str(i))
    rail(s,'Load',-.52,.48,1.04)


def excretion(s):
    # Bend the two poles toward the vessels and indent the medial edge.
    def bean(x,y,z):
        return (x-.45*z*z+.38*min(x,0)**2*(1-z*z)**8, y, z)
    SHAPES['bean']=[tuple(bean(*p) for p in tri) for tri in SHAPES['ball']]
    vessel=s.group('RenalVein',(0,0,0))
    s.group('RenalVeinAim',(0,.22,-.49),vessel)
    path(s,[(0,.22,-.35),(0,.22,-.63)],'sea',.095,vessel)
    for side,label in ((-1,'A'),(1,'B')):
        x=.87*side
        s.part('bean','red',(x,.22,-.29),(.235,.13,.30),name='Kidney'+label,angle=pi if side<0 else 0)
        path(s,[(x,.22,-.35),(0,.22,-.35)],'sea',.082,vessel)
        ureter=s.group('Ureter'+label,(0,0,0))
        s.group('Ureter'+label+'Aim',(.555*side,.20,.04),ureter)
        path(s,[(x,.20,-.18),(.60*side,.20,-.12),(.51*side,.20,.20),
                (.41*side,.20,.29),(.14*side,.20,.35)],'gold',.070,ureter)
    ball(s,'pink',(0,.22,.36),(.285,.14,.22),name='Bladder')
    # The white tip is at the group origin. The grip sits clear of the organs.
    p=s.group('Probe',(1.08,.09,.22))
    tube(s,'white',(0,0,0),(0,.08,.23),.024,p)
    s.box('ProbeGrip',(0,.105,.32),(.46,.145,.33),'trim',p)
    s.box(None,(0,.18,.31),(.19,.016,.05),'white',p)


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    exhibits={f'sol-{q}':lambda s,q=q:solutions(s,q) for q in
              ('dissolve','solute-type','temperature','concentration','compare')}
    for make in (muscles,digestion,breathing,circulation,excretion):
        exhibits['body-'+make.__name__]=make
    for flag, prefix in (('--solutions','sol-'),('--body','body-')):
        if flag not in sys.argv:
            continue
        requested = sys.argv[sys.argv.index(flag)+1:]
        exhibits = {k:f for k,f in exhibits.items() if k.startswith(prefix)}
        if requested:
            exhibits = {prefix+q:exhibits[prefix+q] for q in requested}
        break
    for key,make in exhibits.items():
        s=Exhibit()
        s.box('Tray',(0,.047,0),(2.98,.062,1.50),'navy')
        make(s)
        out=ROOT/'public'/'models'/f'g5-{key}.glb'
        if key.startswith('sol-'):
            write_solution(s,out)
            continue
        write_glb(s,out)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(out))
            bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
