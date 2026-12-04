"""Generate Y-up sixth-grade exhibits with Python or Blender 4.5."""
from math import cos, sin, pi, radians
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g6_1_b_models import Exhibit, ROOT, ball, disk, tube, sun, write_glb


def station(s, i, x, y, z, radius=.23):
    # The named origin is the contact plane used by Rapier.
    g = s.group('Station'+str(i), (x,y,z))
    disk(s,None,0,-.015,0,radius,.03,'trim',g)
    s.part('ring','gold',(0,-.003,0),(radius,.05,radius),g)


def shadow(s):
    sun(s)
    for i in range(15):
        r = .05*i
        s.box(None,(r-.35,.102,-.12),(.008,.003,.034 if i%2 else .055),'trim')
    for i in range(24):
        a = i*pi/12
        s.part('box','trim',(.70*sin(a),.103,.70*cos(a)),(.012,.004,.064),angle=a)


def globe(s,name,x,z,tilt):
    g = s.group(name,(x,.08,z))
    disk(s,None,0,.02,0,.14,.04,'rock',g)
    frame = s.part(None,None,(0,.28,0),(1,1,1),g,name+'Frame',-radians(tilt),(0,0,1))
    ball(s,'sea',(0,0,0),(.185,)*3,frame)
    tube(s,'gold',(0,-.24,0),(0,.25,0),.016,frame)
    ball(s,'red',(0,.25,0),(.026,)*3,frame)
    for i in range(12):
        a,b = i*2.4,.8*sin(i*1.73)
        ball(s,'land',(.178*cos(b)*cos(a),.178*sin(b),.178*cos(b)*sin(a)),(.049,.036,.043),frame)


def orbit(s,axis=False):
    s.part('ring','rock',(0,.09,-.12),(.82,.08,.65))
    disk(s,None,0,.17,-.12,.05,.18,'trim')
    ball(s,'gold',(0,.34,-.12),(.16,)*3,name='Sun')
    pts = [(-.82,-.12),(.82,-.12)] if axis else [(0,-.77),(-.82,-.12),(0,.53),(.82,-.12)]
    for i,(x,z) in enumerate(pts):
        station(s,i,x,.15,z)
    globe(s,'Tilted' if axis else 'Earth',-.83,.67,23.5)
    if axis:
        globe(s,'Straight',.83,.67,0)
    else:
        for i,x in enumerate((.82,1.03)):
            s.box(None,(x,.36,-.81),(.11,.54,.07),'dark')
            s.box(('Altitude','Daylight')[i],(x,.36,-.765),(.064,.5,.02),('gold','sea')[i])


def heating(s):
    s.box('Sand',(0,.15,-.22),(1.0,.14,.63),'sand')
    ball(s,'gold',(0,.225,-.22),(.15,.008,.15),name='Footprint')
    for i,(angle,side) in enumerate(((75,-1),(30,1))):
        a = radians(angle)
        x,y = side*.90*cos(a), .22+.90*sin(a)
        tube(s,'rock',(x,.08,-.48),(x,y-.02,-.48),.024)
        tube(s,'rock',(x,y-.02,-.48),(x,y-.02,-.22),.021)
        station(s,i,x,y,-.22,.105)
    g = s.group('Lamp',(-.84,.10,.55))
    disk(s,None,0,.07,0,.11,.14,'trim',g)
    disk(s,None,0,.008,0,.102,.014,'gold',g)
    tube(s,'glass',(1.11,.11,-.1),(1.11,.78,-.1),.049)
    disk(s,'Mercury',1.11,.28,-.1,.027,.34,'red')
    for i in range(9):
        s.box(None,(1.18,.17+i*.065,-.1),(.06,.009,.02),'white')


def change(s):
    for i,x in enumerate((-.66,.66)):
        s.box(None,(x,.12,-.16),(.82,.08,.48),'sand')
        g = s.group('Station'+str(i),(x,.34,-.16))
        s.part('ring','trim',(0,-.012,0),(.21,.14,.21),g)
        for dx in (-.23,.23):
            tube(s,'rock',(x+dx,.16,-.16),(x+dx,.33,-.16),.014)
    s.box(None,(-.86,.23,-.13),(.15,.14,.14),'glass')
    ball(s,'water',(-.46,.18,-.13),(.125,.021,.09))
    tube(s,'rock',(.40,.20,-.14),(.58,.20,-.14),.035)
    tube(s,'wood',(.72,.20,-.14),(.92,.20,-.14),.037)
    s.box(None,(.47,.17,.02),(.14,.013,.09),'white')
    for i in range(7):
        ball(s,'dark',(.80+.06*cos(i),.18,.02+.035*sin(i)),(.03,.019,.023))
    g = s.group('Lens',(0,.10,.60))
    s.part('ring','gold',(0,.02,0),(.20,.15,.20),g)
    ball(s,'glass',(0,.02,0),(.19,.013,.19),g)
    tube(s,'wood',(.18,.02,0),(.38,.02,0),.035,g)
    s.box('Monitor',(0,.77,-.88),(1.48,.51,.08),'trim')


def oxygen(s):
    station(s,0,.38,.12,-.18,.32)
    disk(s,None,.38,.27,-.18,.085,.3,'white')
    tube(s,'dark',(.38,.42,-.18),(.38,.46,-.18),.012)
    ball(s,'gold',(.38,.52,-.18),(.046,.083,.046),name='Flame')
    g = s.group('Cover',(-.72,.08,.36))
    s.part('cup','air',(0,.59,0),(.27,.59,.27),g,angle=pi,axis=(1,0,0))
    s.part('ring','rock',(0,.009,0),(.27,.10,.27),g)
    ball(s,'trim',(0,.62,0),(.068,.05,.068),g)
    s.box(None,(1.03,.42,-.23),(.15,.68,.09),'dark')
    s.box('Oxygen',(1.03,.42,-.17),(.09,.63,.025),'sea')


def products(s):
    for i,x in enumerate((-.65,.65)):
        s.vessel('Bottle'+str(i),x,.08,-.18,.23,.42,'air')
        station(s,i,x,.51,-.18,.13)
    g = s.group('Probe',(0,.22,.57))
    tube(s,'rock',(0,-.12,0),(0,.18,0),.024,g)
    s.box(None,(0,.21,0),(.18,.13,.11),'trim',g)
    s.box(None,(0,.23,.058),(.12,.056,.012),'sea',g)
    s.vessel('Reagent',1.15,.08,.39,.13,.25,'air')
    disk(s,'Cloud',1.15,.18,.39,.113,.16,'white')
    for j in range(9):
        a=j*2.4
        ball(s,'water',(.65+.196*cos(a),.17+.027*j,-.18+.196*sin(a)),(.025,.035,.024),name='Drop'+str(j))


def impact(s):
    for i,x in enumerate((-.55,.55)):
        station(s,i,x,.14,-.18)
    for i,(name,x) in enumerate(zip(('Fossil','Solar','Wind'),(-.80,0,.80))):
        g=s.group(name,(x,.08,.57))
        s.box(None,(0,.05,0),(.37,.10,.30),'trim',g)
        if i==0:
            s.box(None,(0,.15,0),(.27,.17,.21),'wood',g)
            disk(s,None,.09,.31,0,.039,.19,'rock',g)
        elif i==1:
            s.box(None,(0,.14,0),(.32,.06,.25),'sea',g)
            for j in range(5):
                s.box(None,((j-2)*.061,.172,0),(.006,.005,.24),'white',g)
        else:
            tube(s,'rock',(0,.10,0),(0,.39,0),.022,g)
            for j in range(3):
                a=j*2*pi/3
                tube(s,'white',(0,.39,.03),(.135*sin(a),.39+.135*cos(a),.03),.018,g)
    for i in range(5):
        x=(i-2)*.34
        s.box(None,(x,.19,-.78),(.25,.22,.23),'sand')
        s.box(None,(x,.32,-.78),(.28,.05,.25),'wood')
        s.box('Window'+str(i),(x,.20,-.655),(.12,.094,.012),'gold')


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    exhibits={'season-solar-shadow':shadow,'season-daylength':orbit,'season-heating-angle':heating,
              'season-axis-tilt':lambda s: orbit(s,True),'comb-material-change':change,
              'comb-oxygen-cover':oxygen,'comb-products':products,'comb-air-impact':impact}
    for name, make in exhibits.items():
        s=Exhibit()
        s.box('Tray',(0,.046,0),(2.96,.064,2.20),'navy')
        make(s)
        path=ROOT/'public'/'models'/f'g6-{name}.glb'
        write_glb(s,path)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
