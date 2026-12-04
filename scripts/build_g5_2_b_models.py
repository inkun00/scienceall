"""Build Y-up heat and resource exhibits with Python or Blender 4.5."""
from math import pi, cos, sin
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g5_2_a_models import Exhibit, ROOT, ball, disk, tube, write_glb
from build_g3_earth_sea_models import COLORS, SHAPES, revolve

Z = -.24


def scale(s, name, pos, parent=None):
    g = s.group(name, pos, parent)
    s.box(None, (0,.265,0), (.108,.52,.034), 'white', g)
    ball(s,'red',(-.02,.036,.025),(.024,.035,.02),g)
    disk(s,name+'Column',-.02,.17,.025,.009,.24,'red',g)
    for i in range(15):
        s.box(None,(.015,.052+i*.030,.022),(.046 if i%2==0 else .026,.004,.009),'dark',g)


def cup(s,name,x,r=.24):
    return s.vessel(name,x,.08,Z,r,.40,'air',.31)


def thermometer(s):
    for i,x in enumerate((-.94,0,.94)):
        cup(s,'Bath'+str(i),x)
        s.part('ring',('sea','trim','red')[i],(x,.46,Z),(.24,.085,.24))
    scale(s,'Thermo',(0,.085,.50))


def cups(s, insulated):
    for i,x in enumerate((-.65,.65)):
        if insulated:
            g=cup(s,'Bare' if i==0 else 'Other',x)
            s.part('ring','red',(0,.38,0),(.237,.11,.237),g)
        else:
            g=s.group('Hot' if i==0 else 'Other',(x,.08,Z))
            col='red' if i==0 else 'sea'
            s.box(None,(0,.012,0),(.48,.024,.46),col,g)
            for side in (-1,1):
                s.box(None,(side*.233,.21,0),(.014,.40,.46),'air',g)
                s.box(None,(0,.21,side*.224),(.45,.40,.012),'air',g)
                s.box(None,(0,.404,side*.224),(.48,.016,.016),col,g)
            s.box(None,(0,.168,0),(.45,.29,.43),'water',g)
        scale(s,'Gauge'+str(i),(0,.12,-.14),g)
    if insulated:
        g=s.group('Wrap',(-.58,.083,.49))
        s.part('sleeve','sand',(0,0,0),(.252,.28,.252),g)
        for y in (.035,.24):
            s.part('ring','wood',(0,y,0),(.25,.08,.25),g)
        g=s.group('Lid',(.59,.094,.49))
        disk(s,None,0,0,0,.249,.028,'trim',g)
        ball(s,'wood',(0,.045,0),(.052,.045,.052),g)


def conduction(s):
    for row,z in enumerate((-.42,.07)):
        for x in (-.82,.82):
            s.box(None,(x,.16,z),(.12,.16,.19),'trim')
        for side in (-1,1):
            s.box(None,(0,.231,z+side*.082),(.10,.014,.038),'gold')
        for i in range(15):
            s.box('Rod%d_%d'%(row,i),(-.98+i*.14,.27,z),(.141,.075,.12),
                  'copper' if row==0 else 'wood')
    g=s.group('Clamp',(-.64,.11,.52))
    s.box(None,(-.08,.05,0),(.26,.09,.095),'red',g)
    for dz in (-.07,.07):
        s.box(None,(.06,.05,dz),(.15,.048,.035),'rock',g)
    s.probe()


def paths(s):
    s.vessel('Tank',-.65,.20,Z,.37,.48,'air',.38)
    for dx in (-.26,.26):
        s.box(None,(-.65+dx,.139,Z),(.085,.122,.45),'rock')
    g=s.group('Heater',(-.72,.08,.49))
    disk(s,None,0,.036,0,.218,.072,'rock',g)
    s.part('ring','red',(0,.077,0),(.165,.08,.165),g)
    s.box('Absorber',(.65,.125,Z),(.60,.09,.48),'dark')
    tube(s,'trim',(.98,.08,-.49),(.98,.94,-.49),.028)
    tube(s,'trim',(.98,.94,-.49),(.65,.94,Z),.028)
    disk(s,None,.65,.88,Z,.17,.11,'gold')
    ball(s,'white',(.65,.80,Z),(.10,.075,.10))
    g=s.group('Shield',(.64,.09,.50))
    s.box(None,(0,.025,0),(.56,.048,.38),'navy',g)
    s.box(None,(.32,.025,0),(.15,.038,.08),'wood',g)


def panel(s,name,pos):
    g=s.group(name,pos)
    s.box(None,(0,0,0),(.22,.028,.19),'trim',g)
    tube(s,'rock',(0,.01,0),(0,.19,0),.027,g)
    frame=s.part(None,None,(0,.195,0),(1,1,1),g,angle=.38,axis=(1,0,0))
    s.box(None,(0,0,0),(.37,.027,.26),'white',frame)
    for i in range(4):
        for j in range(3):
            s.box(None,((i-1.5)*.087,.018,(j-1)*.082),(.08,.012,.076),'navy',frame)


def bulb(s,name,pos,col):
    g=s.group(name,pos)
    for i in range(4):
        disk(s,None,0,.016+.024*i,0,.067-i%2*.008,.024,'rock',g)
    disk(s,None,0,.117,0,.077,.05,col,g)
    ball(s,col,(0,.207,0),(.112,.119,.112),g,name=name+'Globe')


def stocks(s):
    s.box(None,(-.76,.24,-.38),(.58,.32,.32),'rock')
    disk(s,None,-.92,.52,-.40,.055,.25,'dark')
    s.box('FuelGauge',(-.76,.26,-.208),(.39,.064,.018),'gold')
    panel(s,'Source',(.76,.095,-.40))
    for x in (-.76,.76):
        disk(s,None,x,.105,.01,.106,.05,'trim')
        disk(s,None,x,.14,.01,.060,.021,'dark')
    bulb(s,'Load',(0,.08,-.32),'white')
    g=s.group('Plug',(0,.09,.49))
    disk(s,None,0,.064,0,.063,.10,'red',g)
    disk(s,None,0,.017,0,.032,.034,'gold',g)


def site(s):
    for i,(x,h,col) in enumerate(((-.94,.16,'sand'),(0,.29,'land'),(.94,.135,'land'))):
        s.box(None,(x,(h+.078)/2,Z),(.83,h-.078,.54),col)
        if i==1:
            ball(s,'water',(x,.096,-.54),(.42,.025,.14))
            for j in range(3):
                ball(s,'rock',(x+(j-1)*.24,.16,-.49),(.16,.13,.12))
        if i==2:
            for dx in (-.27,.24):
                tube(s,'wood',(x+dx,h,-.48),(x+dx,.38,-.48),.026)
                ball(s,'land',(x+dx,.43,-.48),(.13,.16,.12))
    panel(s,'Solar',(-.60,.094,.49))
    g=s.group('Wind',(.65,.094,.49))
    disk(s,None,0,0,0,.092,.028,'trim',g)
    tube(s,'white',(0,.014,0),(0,.39,0),.025,g)
    rotor=s.group('Rotor',(0,.38,.05),g)
    for j in range(3):
        angle=j*2*pi/3
        s.part('ball','white',(.101*cos(angle),.101*sin(angle),0),
               (.117,.025,.015),rotor,angle=angle,axis=(0,0,1))
    ball(s,'gold',(0,0,.02),(.036,)*3,rotor)


def reuse(s):
    s.box(None,(0,.14,Z),(2.44,.12,.49),'rock')
    for j in range(15):
        s.box(None,(-1.13+j*.16,.211,Z),(.115,.025,.47),'trim')
    s.vessel('Intake',-.83,.22,Z,.25,.24,'sand')
    for j in range(10):
        s.box('Box'+str(j),(-.39+j%5*.26,.32+(j//5)*.19,Z),(.24,.19,.21),'wood')
    s.box('WoodGauge',(0,.14,.016),(1.80,.043,.023),'gold')
    for name,x,col in [('Timber',-.64,'wood'),('Used',.64,'land')]:
        g=s.vessel(name,x,.08,.49,.195,.19,'trim')
        for j in range(3):
            s.box(None,((j-1)*.077,.19,0),(.062,.16+j%2*.06,.17),col,g)


def efficient(s):
    for x in (-.65,.65):
        disk(s,None,x,.122,Z,.19,.088,'trim')
        disk(s,None,x,.185,Z,.10,.066,'rock')
        disk(s,None,x,.22,Z,.067,.01,'dark')
        s.box(None,(x,.134,.08),(.29,.10,.14),'white')
        s.box(None,(x,.191,.08),(.23,.015,.10),'navy')
    disk(s,None,0,.13,Z,.11,.10,'rock')
    ball(s,'white',(0,.185,Z),(.07,.056,.07))
    bulb(s,'LED',(-.65,.08,.47),'white')
    bulb(s,'Filament',(.65,.08,.47),'gold')


EXHIBITS={'heat-thermometer':thermometer,'heat-contact':lambda s:cups(s,False),
          'heat-conduction':conduction,'heat-paths':paths,'heat-insulation':lambda s:cups(s,True),
          'res-stocks':stocks,'res-site':site,'res-reuse':reuse,'res-efficient':efficient}


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    COLORS['copper']=(.69,.32,.15)
    SHAPES['sleeve']=revolve([(.97,0),(1,0),(1,1),(.97,1),(.97,0)],48)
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
