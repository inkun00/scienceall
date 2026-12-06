"""Y-up plant and astronomy exhibits for Python and Blender 4.5."""
from math import sin, cos, pi
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g6_1_a_models import Exhibit, ROOT, ball, disk, tube, write_glb


def slider(s, name):
    s.box(None,(0,.105,.78),(1.75,.05,.09),'trim')
    for i in range(13):
        s.box(None,((i-6)*.13,.133,.78),(.009,.005,.07),'white')
    s.box(name,(-.78,.17,.78),(.13,.085,.14),'gold')


def plant(s,g,leaves=True):
    tube(s,'land',(0,.10,0),(0,.57,0),.024,g)
    for i in range(4):
        side=(-1)**i
        y=.25+i*.074
        tube(s,'trim',(0,y,0),(side*.12,y+.07,0),.012,g)
        if leaves:
            s.part('ball','land',(side*.13,y+.075,0),(.11,.039,.057),g,angle=side*.45,axis=(0,0,1))


def microscope(s):
    disk(s,None,0,.12,-.18,.32,.08,'trim')
    tube(s,'rock',(0,.15,-.42),(0,.72,-.42),.055)
    tube(s,'rock',(0,.71,-.42),(0,.71,-.18),.045)
    disk(s,None,0,.66,-.18,.075,.21,'trim')
    disk(s,None,0,.55,-.18,.041,.075,'dark')
    s.box('Stage',(0,.38,-.18),(.49,.06,.36),'rock')
    s.box('Monitor',(0,.98,-.44),(.90,.48,.07),'trim')
    for i,x in enumerate((-.84,.84)):
        g=s.group('Slide'+str(i),(x,.095,.22))
        s.box(None,(0,0,0),(.31,.023,.15),'glass',g)
        s.box(None,(0,.014,0),(.11,.009,.10),('sand','land')[i],g)
    slider(s,'Focus')


def cups(s):
    for i,x in enumerate((-.62,.62)):
        cup=s.vessel('Cup'+str(i),x,.08,-.22,.25,.4,'air')
        disk(s,'Water'+str(i),0,.17,0,.21,.30,'water',cup)
        for j in range(1,8):
            s.box(None,(0,.04*j,.23),(.09 if j%2==0 else .05,.007,.01),'navy',cup)
        g=s.group('Plant'+str(i),(x,.09,.48))
        plant(s,g)
        for k in range(7):
            tube(s,'sand',(0,.16,0),(.069*cos(k),.015,.069*sin(k)),.012,g)
        if i:
            ball(s,'rock',(0,.085,0),(.085,.08,.085),g)


def stems(s):
    s.vessel('Beaker',0,.08,-.22,.27,.35,'air')
    disk(s,None,0,.20,-.22,.226,.21,'red')
    g=s.group('Stem',(-.84,.09,.40))
    disk(s,None,0,.30,0,.083,.60,'glass',g)
    for j in range(6):
        disk(s,'Dye'+str(j),.053*cos(j*pi/3),.005,.053*sin(j*pi/3),.012,.01,'red',g)
    g=s.group('Lens',(.84,.115,.40))
    s.part('ring','trim',(0,.02,0),(.17,.19,.17),g)
    ball(s,'glass',(0,.02,0),(.16,.018,.16),g)
    tube(s,'wood',(.15,.02,0),(.34,.02,0),.033,g)


def leaves(s):
    for i,x in enumerate((-.62,.62)):
        disk(s,None,x,.18,-.38,.17,.20,'wood')
        plant(s,s.group('Branch'+str(i),(x,.19,-.38)),i==0)
        g=s.group('Cover'+str(i),(x,.09,.47))
        s.part('cup','air',(0,.76,0),(.29,.76,.29),g,angle=pi,axis=(1,0,0))
        s.part('ring','trim',(0,.015,0),(.29,.15,.29),g)


def flower(s):
    disk(s,'Stage',0,.21,-.27,.32,.26,'trim')
    for i,x in enumerate((-.85,0,.85)):
        g=s.group('Specimen'+str(i),(x,.09,.48))
        disk(s,None,0,.014,0,.18,.028,'white',g)
        if i==0:
            for k in range(6):
                ball(s,'pink',(.09*cos(k*pi/3),.09,.09*sin(k*pi/3)),(.075,.045,.075),g)
        r=(.064,.114,.15)[i]
        ball(s,('land','land','red')[i],(0,.06+r,0),(r,r,r),g)


def sun(s):
    disk(s,None,0,.09,0,.76,.02,'sand')
    disk(s,None,0,.25,0,.024,.30,'wood')
    # Two meridians outline the transparent sky dome above the compass.
    for bearing in (0,pi/2):
        arc=[]
        for j in range(33):
            a=pi*j/32
            arc.append((.95*cos(a)*cos(bearing),.10+.95*sin(a),.95*cos(a)*sin(bearing)))
        for a,b in zip(arc,arc[1:]):
            tube(s,'air',a,b,.011)
    points=[]
    for j in range(41):
        hour_angle=(-60+3*j)*pi/180
        latitude=37*pi/180
        points.append((-.95*sin(hour_angle),.10+.95*cos(latitude)*cos(hour_angle),
                       .95*sin(latitude)*cos(hour_angle)))
    for a,b in zip(points,points[1:]):
        tube(s,'trim',a,b,.014)
    ball(s,'gold',points[0],(.094,)*3,name='Sun')
    s.box('Shadow',(0,.106,0),(.036,.009,1),'dark')
    slider(s,'Time')


def stars(s):
    s.part('tube','navy',(0,.82,-.32),(.72,.055,.72),angle=pi/2,axis=(1,0,0))
    ball(s,'gold',(0,.82,-.25),(.037,)*3,name='Polaris')
    g=s.group('Sky',(0,.82,-.25))
    patterns=[[(-.55,.21),(-.43,.26),(-.33,.22),(-.24,.16),(-.10,.22),(-.08,.36),(-.23,.34),(-.24,.16)],
              [(.16,-.30),(.27,-.42),(.33,-.24),(.43,-.34),(.50,-.15)]]
    for pattern in patterns:
        pts=[(x,y,0) for x,y in pattern]
        for p in pts:
            ball(s,'white',p,(.024,)*3,g)
        for a,b in zip(pts,pts[1:]):
            tube(s,'sea',a,b,.009,g)
    slider(s,'Time')


def globe(s,g,r):
    ball(s,'sea',(0,0,0),(r,)*3,g,'Ocean')
    for j in range(13):
        lon=j*2.4
        lat=.85*sin(j*1.9)
        p=(r*.97*cos(lat)*cos(lon),r*.97*sin(lat),r*.97*cos(lat)*sin(lon))
        ball(s,'land',p,(r*.20,r*.17,r*.14),g)


def day_night(s):
    for x in (-.78,.48):
        disk(s,None,x,.12,-.18,.23,.08,'trim')
        disk(s,None,x,.33,-.18,.036,.41,'rock')
    ball(s,'gold',(-.78,.64,-.18),(.18,)*3,name='Lamp')
    g=s.group('Globe',(.48,.64,-.18))
    globe(s,g,.34)
    ball(s,'red',(-.35,0,0),(.043,)*3,g,'Village')


def orbit(s):
    s.part('ring','trim',(0,.103,0),(.65,.08,.65))
    ball(s,'gold',(0,.245,0),(.14,)*3)
    patterns=[[(-.12,-.04),(-.04,.06),(.04,.03),(.09,.08),(.13,.03)],
              [(0,-.12),(0,0),(-.11,-.02),(0,0),(.11,.04),(0,0),(0,.10)],
              [(-.08,.08),(.08,.07),(.09,-.08),(-.08,-.07),(-.08,.08)],
              [(-.08,.10),(-.04,0),(.07,.11),(.03,-.01),(-.08,-.10),(.07,-.09)]]
    for i,pattern in enumerate(patterns):
        x,z=cos(i*pi/2),-sin(i*pi/2)
        disk(s,'Station'+str(i),.65*x,.11,.65*z,.135,.04,'sand')
        g=s.group('Chart'+str(i),(1.02*x,.14,1.02*z))
        s.box(None,(0,0,0),(.35,.035,.32),'navy',g)
        pts=[(u,.028,v) for u,v in pattern]
        for p in pts:
            ball(s,'white',p,(.013,)*3,g)
        for a,b in zip(pts,pts[1:]):
            tube(s,'sea',a,b,.006,g)
    globe(s,s.group('Earth',(-1.07,.21,.54)),.085)


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    exhibits={'plant-cells':microscope,'plant-roots':cups,'plant-stems':stems,
              'plant-leaves':leaves,'plant-flower-fruit':flower,'earth-sun-path':sun,
              'earth-star-path':stars,'earth-day-night':day_night,'earth-orbit':orbit}
    for name,make in exhibits.items():
        s=Exhibit()
        s.box('Tray',(0,.046,0),(2.96,.064,2.52 if name=='earth-orbit' else 1.94),'navy')
        make(s)
        path=ROOT/'public'/'models'/f'g6-{name}.glb'
        write_glb(s,path)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
