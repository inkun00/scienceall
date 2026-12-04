"""Nine Y-up exhibits for regular Python and Blender 4.5."""
import sys
from pathlib import Path
from math import sin, cos, pi
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g5_1_b_models import Exhibit, ROOT, ball, tube, write_glb
from build_g3_earth_sea_models import SHAPES, revolve


def disk(s,name,x,y,z,r,h,color,parent=None):
    return s.part('tube',color,(x,y,z),(r,h,r),parent,name)


def fill(s,name,cup,r,h,color):
    disk(s,name,0,.013+h/2,0,r,h,color,cup)


def stand(s,h):
    disk(s,None,-.39,.11,-.35,.12,.06,'rock')
    tube(s,'trim',(-.39,.11,-.35),(-.39,h,-.35),.025)
    tube(s,'trim',(-.39,h,-.35),(0,h,-.20),.02)
    s.part('ring','rock',(0,h,-.20),(.27,.14,.27))


def sieve(s):
    stand(s,.46)
    s.vessel('Receiver',0,.08,-.20,.36,.09)
    for name,x,step in [('Fine',-.94,.05),('Coarse',.94,.10)]:
        g=s.group(name,(x,.12,-.20))
        for j in range(-round(.3/step),round(.3/step)+1):
            s.box(None,(j*step,0,0),(.012,.014,.60),'rock',g)
            s.box(None,(0,0,j*step),(.60,.014,.012),'rock',g)
        for sign in (-1,1):
            s.box(None,(sign*.3,.04,0),(.022,.09,.62),'trim',g)
            s.box(None,(0,.04,sign*.3),(.60,.09,.022),'trim',g)
        s.box(None,(0,0,.39),(.075,.035,.19),'wood',g)
    g=s.vessel('Sample',0,.08,.46,.18,.22)
    for j in range(24):
        r=.13*(j/24)**.5
        ball(s,'sand' if j%4 else 'rock',(r*cos(j*2.4),.15,r*sin(j*2.4)),(.031,)*3,g)


def magnet(s):
    s.bar('Magnet',0,.49)
    s.vessel('Bin',.99,.08,-.20,.28,.17,'air')
    for j in range(4):
        for name,z,col in [('Iron',-.31,'rock'),('Plastic',.04,'red')]:
            g=s.group(name+str(j),(-1.09+.36*j,.13,z+.055*sin(j)))
            s.box(None,(0,0,0),(.11,.058,.087),col,g)
            disk(s,None,0,.032,0,.03,.015,'trim' if name=='Iron' else 'gold',g)


def funnel(s,name,x,y,z,col):
    g=s.group(name,(x,y,z))
    s.part('funnel',col,(0,0,0),(.29,.42,.29),g)
    return g


def layers(s):
    stand(s,.72)
    funnel(s,'Funnel',0,.40,-.2,'air')
    disk(s,'Water',0,.64,-.20,.167,.16,'water')
    disk(s,'Oil',0,.774,-.20,.234,.108,'gold')
    g=s.group('Valve',(0,.41,-.20))
    s.box(None,(.105,0,0),(.29,.055,.08),'red',g)
    for i,x in enumerate((-.87,.87)):
        g=s.vessel('Cup'+str(i),x,.08,.23,.19,.25)
        fill(s,'Catch'+str(i),g,.16,.18,'water' if i==0 else 'gold')


def salt_sand(s):
    g=s.vessel('Sample',-.76,.08,-.20,.20,.26)
    fill(s,'SampleFill',g,.17,.16,'sand')
    s.vessel('Bottle',-.97,.08,.47,.14,.36,fill=.28)
    g=funnel(s,'Paper',0,.36,-.20,'white')
    disk(s,'Residue',0,.31,0,.19,.036,'sand',g)
    g=s.vessel('Dish',0,.08,-.20,.30,.105)
    fill(s,'Brine',g,.26,.074,'water')
    c=s.group('Crystals',(0,.045,0),g)
    for j in range(22):
        r=.21*(j/22)**.5
        s.box(None,(r*cos(j*2.4),.01,r*sin(j*2.4)),(.034,.026,.035),'white',c,tilt=j)
    s.box('Heater',(.95,.125,-.2),(.65,.09,.59),'rock')
    s.part('ring','red',(.95,.175,-.2),(.25,.06,.25))


def clean(s):
    stand(s,.60)
    s.vessel('Column',0,.39,-.20,.29,.45,'air')
    g=s.vessel('Beaker',0,.08,-.20,.22,.26)
    fill(s,'Filtrate',g,.19,.18,'water')
    g=s.vessel('Mud',1.07,.08,.40,.17,.26)
    fill(s,'MudFill',g,.15,.19,'mud')
    for i,(name,col) in enumerate([('Gravel','rock'),('Sand','sand'),('Cloth','white')]):
        g=s.group(name,(-1.05+.60*i,.13,.45))
        disk(s,None,0,0,0,.22,.055,col,g)
        for j in range(17):
            r=.18*(j/17)**.5
            ball(s,col,(r*cos(j*2.4),.029,r*sin(j*2.4)),(.03,.013,.03),g)


def meter(s,name,x):
    g=s.group(name,(x,.085,.49))
    disk(s,None,0,.024,0,.09,.048,'trim',g)
    if name=='Rain':
        s.part('cup','air',(0,.044,0),(.098,.26,.098),g)
        for j in range(6):
            s.box(None,(0,.09+.03*j,.089),(.04,.006,.012),'trim',g)
    elif name=='Wind':
        disk(s,None,0,.15,0,.019,.28,'rock',g)
        for j in range(3):
            end=(.13*cos(2*pi*j/3),.29,.13*sin(2*pi*j/3))
            tube(s,'rock',(0,.29,0),end,.01,g)
            ball(s,'gold',end,(.049,.032,.049),g)
    else:
        s.box(None,(0,.15,0),(.16,.24,.073),'white',g)
        s.box(None,(0,.19,.040),(.115,.087,.012),'sea',g)
        for j in range(3):
            s.box(None,((j-1)*.041,.088,.041),(.02,.019,.01),'rock',g)


def station(s):
    for i,col in enumerate(('land','sand','water')):
        x=(i-1)*.91
        s.box(None,(x,.113,-.20),(.84,.067,.69),col)
        meter(s,['Thermo','Wind','Rain'][i],x)
    tube(s,'wood',(-1.10,.14,-.39),(-1.10,.43,-.39),.043)
    ball(s,'land',(-1.10,.48,-.39),(.19,.18,.18))
    for sign in (-1,1):
        s.box(None,(sign*.26,.15,-.20),(.012,.009,.44),'white')


def dew(s):
    for i,(col,y) in enumerate([('rock',.14),('land',.16),('air',.68)]):
        s.box(None,((i-1)*.91,y,-.20),(.70,.057,.49),col)
    tube(s,'trim',(.91,.08,-.42),(.91,.68,-.42),.022)
    g=s.group('Parcel',(0,.20,.49))
    ball(s,'air',(0,.045,0),(.15,.125,.14),g)
    for j in range(9):
        ball(s,'sea',(.09*cos(j),.05+.055*sin(2*j),.09*sin(j)),(.017,)*3,g)


def breeze(s):
    for i,(x,col) in enumerate([(-.65,'sand'),(.65,'water')]):
        g=s.vessel('Basin'+str(i),x,.08,-.20,.34,.17)
        fill(s,None,g,.30,.14,col)
        tube(s,'white',(.21,.14,-.09),(.21,.48,-.09),.03,g)
        disk(s,'Mercury'+str(i),.21,.25,-.061,.012,.19,'red',g)
    tube(s,'rock',(0,.08,-.55),(0,1.04,-.55),.029)
    tube(s,'rock',(0,1.04,-.55),(0,1.04,-.20),.029)
    ball(s,'gold',(0,.96,-.20),(.16,.12,.16),name='Lamp')
    s.box('Shade',(1.01,.74,.25),(.61,.04,.43),'navy')
    g=s.group('Arrow',(0,.35,.14))
    s.box(None,(0,0,0),(.42,.03,.035),'white',g)
    s.part('peak','gold',(.22,0,0),(.07,.14,.07),g,angle=-pi/2,axis=(0,0,1))


def pressure(s):
    for i,x in enumerate((-.73,.73)):
        ball(s,'land',(x,.116,-.20),(.61,.086,.40))
        for j in range(3):
            xx=x+(j-1)*.19
            s.box(None,(xx,.24,-.27),(.14,.12,.13),'sand')
            s.part('peak','red',(xx,.34,-.27),(.12,.12,.12))
        for j in range(8 if i==0 else 1):
            ball(s,'white',(x+(j%4-1.5)*.10,.58+.05*cos(j),-.36+.09*(j//4)),(.12,.069,.084))
    meter(s,'Barometer',0)


EXHIBITS={'mix-sieve':sieve,'mix-magnet-sort':magnet,'mix-layers':layers,
          'mix-salt-sand':salt_sand,'mix-clean-water':clean,'wx-station':station,
          'wx-dew-fog-cloud':dew,'wx-sea-breeze':breeze,'wx-pressure-map':pressure}


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    SHAPES['funnel']=revolve([(.10,0),(.10,.22),(.96,.93),(1,1),(.94,1),(.06,.25),(.06,0)],48)
    for key,make in EXHIBITS.items():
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
