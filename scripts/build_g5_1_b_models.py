"""Build ten Y-up exhibits with ordinary Python or Blender 4.5."""
from math import acos, cos, dist, hypot, pi, sin
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g4_2_a_models import Exhibit, ROOT, ball, write_glb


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
    pair = q in ('solute-type','compare')
    base = .20 if q in ('dissolve','temperature') else .085
    if base == .20:
        s.box(None,(0,.138,-.17),(.90,.12,.85),'rock')
        s.part('tube','trim',(0,.193,-.2),(.35,.02,.35))
    for i, x in enumerate((-.65,.65) if pair else (0,)):
        g = s.vessel('Beaker'+str(i),x,base,-.2,.285,.51,'air')
        h = .49-base if q=='compare' else .27
        s.part('tube','water',(0,h/2,0),(.251,h,.251),g,'Liquid'+str(i))
        for j in range(1,10):
            s.box(None,(-.08,j*.047,.245+j*.002),(.06 if j%2 else .10,.005,.012),'trim',g)
        if q not in ('compare','concentration'):
            for j in range(30):
                a, r = j*2.4,.195*((j+.5)/30)**.5
                s.part('stone','white',(r*cos(a),.039+.01*sin(j)**2,r*sin(a)),(.024,.019,.022),g,f'Grain{i}_{j}')
    if q!='compare':
        cups = [('Salt',-.90),('Sugar',.90)] if pair else [('Salt' if q=='concentration' else 'Sugar',-.94)]
        for name,x in cups:
            g=s.vessel(name,x,.08,.43,.154,.21,'glass')
            s.part('tube','white',(0,.086,0),(.132,.14,.132),g,name+'Fill')
            s.box(None,(0,.11,.145),(.12,.05,.009),'sea' if name=='Salt' else 'gold',g)
    if q in ('dissolve','solute-type'):
        g=s.group('Rod',(0 if pair else .90,.10,.48))
        tube(s,'glass',(0,0,-.22),(0,.05,.19),.022,g)
        tube(s,'trim',(0,.05,.16),(0,.065,.27),.035,g)
    if q=='temperature':
        rail(s,'Heat',-.35,.44,.70)
        tube(s,'glass',(.20,.28,-.22),(.20,.88,-.22),.035)
        s.part('tube','red',(.2,.48,-.22),(.014,.40,.014),name='Mercury')
        for j in range(7):
            s.box(None,(.23,.56+j*.05,-.22),(.045,.007,.015),'dark')
    if q=='concentration':
        tube(s,'glass',(.44,.20,.27),(.89,.20,.27),.085)
        tube(s,'trim',(.27,.20,.27),(.46,.20,.27),.027)
        g=s.group('Piston',(1.20,.20,.27))
        tube(s,'white',(-.42,0,0),(0,0,0),.038,g)
        tube(s,'gold',(-.03,0,0),(.03,0,0),.109,g)
    if q=='compare':
        g=s.group('Float',(0,.30,.43))
        s.part('tube','sand',(0,0,0),(.047,.42,.047),g)
        for j in range(21):
            s.part('tube','red' if j%5==0 else 'trim',(0,-.20+j*.02,0),(.048,.006,.048),g)


def muscles(s):
    tube(s,'white',(-.92,.28,-.20),(-.12,.28,-.20),.075)
    ball(s,'sand',(-.12,.28,-.20),(.115,.108,.115))
    g=s.group('Forearm',(-.12,.28,-.20))
    for z in (-.045,.045):
        tube(s,'white',(0,0,z),(.78,0,z*1.4),.039,g)
        ball(s,'white',(.79,0,z*1.4),(.07,.05,.05),g)
    for name,col,x in [('Flex','red',-.85),('Extend','sea',-.44)]:
        g=s.group(name,(x,.16,.27))
        s.part('ring',col,(0,0,0),(.10,.18,.10),g)
        ball(s,col,(0,.015,-.085),(.07,.035,.04),g)
        ball(s,col,(-.48,.30,-.20),(.30,.04,.04),name=name+'Band')
        tube(s,col,(-.30,.30,-.20),(-.12,.30,-.20),.024,name=name+'Tendon')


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
    for x in (-.94,-.60):
        g=s.group('Kidney'+str(abs(round(x*100))),(x,.22,-.22))
        for j in (-1,0,1):
            ball(s,'red',(.026*abs(j),.012,.072*j),(.105,.095,.077),g)
    path(s,[(-.75,.23,-.23),(-.38,.26,-.41),(0,.25,-.22),(.26,.23,-.38)],'sea',.054)
    for x in (-.94,-.6):
        path(s,[(x,.18,-.18),(x+.08,.14,.05),(.50,.14,.07),(.84,.20,-.18)],'gold',.022)
    ball(s,'pink',(.84,.21,-.20),(.19,.12,.145))
    s.probe()


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    exhibits={f'sol-{q}':lambda s,q=q:solutions(s,q) for q in
              ('dissolve','solute-type','temperature','concentration','compare')}
    for make in (muscles,digestion,breathing,circulation,excretion):
        exhibits['body-'+make.__name__]=make
    for key,make in exhibits.items():
        s=Exhibit()
        s.box('Tray',(0,.047,0),(2.98,.062,1.50),'navy')
        make(s)
        out=ROOT/'public'/'models'/f'g5-{key}.glb'
        write_glb(s,out)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(out))
            bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
