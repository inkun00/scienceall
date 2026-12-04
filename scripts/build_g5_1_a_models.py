"""Build the ten Y-up apparatus models using Python or Blender 4.5."""
import sys
from math import sin, cos, pi
from pathlib import Path
from random import Random

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g4_2_a_models import Exhibit, ROOT, ball, lens, write_glb


def tank(s, x, z, w, d, h):
    s.box(None, (x,.10,z), (w,.04,d), 'trim')
    for sign in (-1,1):
        s.box(None,(x+sign*w/2,.12+h/2,z),(.012,h,d),'glass')
        s.box(None,(x,.12+h/2,z+sign*d/2),(w,h,.012),'air')


def deposition(s):
    tank(s,0,-.22,1.26,.60,.48)
    s.box('Water',(0,.34,-.22),(1.23,.44,.57),'air')
    for i,col in enumerate(('rock','sand','mud')):
        g=s.vessel('Cup'+str(i),(i-1)*.75,.08,.45,.14,.23)
        s.part('tube',col,(0,.10,0),(.121,.17,.121),g,'Fill'+str(i))
        s.box('Bed'+str(i),(0,.12,-.22),(1.23,.01,.57),col)
    g=s.group('Press',(0,.71,-.22))
    s.box(None,(0,0,0),(1.15,.035,.52),'glass',g)
    s.box(None,(0,.07,0),(.20,.12,.08),'gold',g)


def layers(s):
    y=.08
    for h,col in zip((.12,.22,.15,.19),('rock','sand','mud','wood')):
        s.box(None,(0,y+h/2,-.17),(1.82,h,.59),col)
        y+=h
    g=s.group('Ruler',(.67,.63,.18))
    s.box(None,(0,0,0),(.13,.32,.035),'gold',g)
    for i in range(-6,7):
        s.box(None,(-.03,i*.023,.02),(.062 if i%2==0 else .035,.004,.006),'dark',g)
    s.box(None,(-.14,0,0),(.18,.012,.04),'red',g)


def grains(s):
    rng=Random(51)
    for i,col in enumerate(('mud','sand','wood')):
        x=(i-1)*.84
        g=s.group('Rock'+str(i),(x,.16,-.25))
        ball(s,col,(0,0,0),(.30,.085,.19),g)
        size=(.004,.014,.046)[i]
        for j in range((48,65,15)[i]):
            a,r=rng.random()*2*pi,rng.random()**.5
            ball(s,('rock','sand','white')[j%3],(.26*r*cos(a),.084*(1-.74*r*r)**.5,.16*r*sin(a)),
                 (size,size*.52,size*.78),g)
        s.box('Slot'+str(i),(x,.10,.045),(.45,.035,.17),'trim')
        s.box('Tag'+str(i),(((i+1)%3-1)*.84,.13,.48),(.42,.06,.17),'gold')
    lens(s,'Lens',(1.22,.27,-.30))


def shell(s,g,col):
    for i in range(-4,5):
        a=i*.18
        s.part('ball',col,(.10*sin(a),0,-.10*cos(a)),(.023,.035,.135),g,angle=-a)


def mold(s):
    tank(s,0,-.20,1.06,.74,.14)
    s.box('Clay',(0,.18,-.20),(1.02,.14,.70),'mud')
    shell(s,s.group('Imprint',(0,.238,-.12)),'wood')
    shell(s,s.group('Shell',(-.94,.14,.32)),'white')
    s.box('Cover',(.94,.13,.31),(.90,.08,.60),'sand')


def clues(s):
    for i in range(3):
        x=(i-1)*.89
        g=s.group('Fossil'+str(i),(x,.19,-.20))
        s.box(None,(0,-.042,0),(.67,.14,.53),'rock',g)
        face=s.group('Pattern'+str(i),(0,.042,.06),g)
        if i==0:
            shell(s,face,'sand')
        elif i==1:
            s.box(None,(0,0,0),(.014,.012,.32),'wood',face)
            for j in range(6):
                for sign in (-1,1):
                    s.part('ball','land',(sign*.045,.008,-.13+j*.047),(.026,.012,.075),face,angle=-sign*.65)
        else:
            ball(s,'mud',(0,0,.02),(.083,.014,.08),face)
            for j in (-1,0,1):
                s.part('ball','mud',(j*.067,0,-.06),(.031,.016,.097),face,angle=-j*.4)
        s.box('Dust'+str(i),(x,.297,-.20),(.67,.063,.53),'sand')
    g=s.group('Brush',(0,.13,.48))
    s.box(None,(0,.04,.08),(.059,.062,.24),'wood',g)
    for j in range(9):
        s.box(None,((j-4)*.019,0,-.07),(.017,.073,.12),'gold',g)


def lamp(s,name,pos):
    g=s.group(name,pos)
    for x,r,h,col in [(0,.089,.24,'trim'),(.12,.105,.045,'gold'),(.146,.081,.009,'white')]:
        s.part('tube',col,(x,0,0),(r,h,r),g,angle=pi/2,axis=(0,0,1))


def visibility(s):
    s.box(None,(.78,.32,-.55),(.98,.48,.04),'dark')
    s.box(None,(1.27,.32,-.18),(.04,.48,.76),'dark')
    s.box(None,(.78,.10,-.18),(1,.04,.78),'dark')
    s.part('stone','gold',(.86,.32,0),(.15,.16,.13),name='Sample')
    lamp(s,'Lamp',(-1.10,.32,.38))
    s.box('Block',(-.10,.33,-.40),(.05,.48,.35),'wood')


def straight(s):
    lamp(s,'Lamp',(-1.23,.48,0))
    for i,h in enumerate((.35,.59,.39)):
        x=(i-1)*.60
        g=s.group('Gate'+str(i),(x,h,0))
        for side in (-1,1):
            s.box(None,(0,side*.135,0),(.043,.19,.47),'trim',g)
            s.box(None,(0,0,side*.138),(.043,.08,.194),'trim',g)
        s.box(None,(x,.35,-.28),(.036,.54,.042),'gold')
    s.box('Screen',(1.24,.48,0),(.04,.55,.56),'white')


def angles(s,water):
    s.part('tube','sand',(0,.10,0),(.70,.035,.68))
    for i in range(-80,81,5):
        a=i*pi/180
        s.part('box','dark',(.62*sin(a),.123,.62*cos(a)),(.009,.008,.064 if i%10==0 else .03),angle=a)
    s.box(None,(0,.127,0),(.012,.01,1.22),'dark')
    if water:
        tank(s,0,-.32,1.48,.64,.24)
        s.box(None,(0,.23,-.32),(1.45,.21,.62),'water')
    else:
        s.box('Mirror',(0,.30,-.017),(.95,.37,.034),'glass')
        s.box(None,(0,.30,-.04),(.97,.38,.012),'rock')
        s.box('Target',(.55,.30,.56),(.17,.22,.027),'gold')
    lamp(s,'Laser',(-.23,.30,.54))


def optics(s):
    for z in (-.24,.24):
        s.box(None,(0,.13,z),(2.60,.06,.04),'rock')
    lamp(s,'Emitter',(-1.16,.42,0))
    s.box(None,(-1.01,.42,0),(.04,.40,.40),'white')
    ball(s,'glass',(0,.42,0),(.065,.24,.24))
    s.box(None,(0,.18,0),(.06,.18,.06),'trim')
    s.box('Screen',(.36,.42,0),(.042,.53,.54),'white')


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    exhibits={'strata-deposition':deposition,'strata-layers':layers,'strata-grains':grains,
              'strata-mold':mold,'strata-clues':clues,'light-visibility':visibility,
              'light-straight':straight,'light-reflection':lambda s:angles(s,False),
              'light-refraction':lambda s:angles(s,True),'light-lens':optics}
    for key,make in exhibits.items():
        s=Exhibit()
        s.box('Tray',(0,.047,0),(2.98,.062,1.50),'navy')
        make(s)
        path=ROOT/'public'/'models'/f'g5-{key}.glb'
        write_glb(s,path)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
