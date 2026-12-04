"""Build nine Y-up exhibits with regular Python or Blender 4.5."""
from math import cos, sin, pi
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g6_2_a_models import Exhibit, ROOT, ball, tube, disk, station, write_glb


def cell(s, g):
    s.box(None, (0,.035,0), (.57,.07,.25), 'dark', g)
    tube(s,'sea',(-.22,.14,0),(.15,.14,0),.10,g)
    tube(s,'gold',(.15,.14,0),(.22,.14,0),.10,g)
    tube(s,'red',(.22,.14,0),(.255,.14,0),.045,g)
    for x in (-.27,.27):
        s.box(None,(x,.11,0),(.025,.19,.19),'rock',g)


def lamp(s,x,z,name='Bulb'):
    disk(s,None,x,.14,z,.19,.12,'trim')
    for j in range(4):
        disk(s,None,x,.21+.035*j,z,.095,.03,'rock')
    ball(s,'white',(x,.46,z),(.17,.19,.17),name=name)


def circuit(s,q):
    cell(s,s.group('Holder',(-.85,.08,-.47)))
    lamp(s,.65,-.47)
    if q=='closed-loop':
        for i,(x,y) in enumerate(((.32,.27),(.98,.15))):
            tube(s,'gold',(.65,y,-.47),(x,y,-.15),.027)
            station(s,i,x,y,-.15,.13)
        for i,(name,col) in enumerate((('Red','red'),('Black','dark'))):
            g=s.group(name,(-.48+.8*i,.085,.60))
            s.box(None,(0,.046,.04),(.10,.09,.23),col,g)
            for side in (-1,1):
                tube(s,'rock',(side*.035,.045,0),(side*.014,.04,-.14),.018,g)
        return
    # The empty slot breaks the return lead between holder and bulb.
    for points,col in [([(-.58,.12,-.47),(-.58,.12,-.78),(.65,.12,-.78),(.65,.12,-.47)],'red'),
                       ([(-1.12,.12,-.47),(-1.12,.12,0),(-.21,.12,0)],'dark'),
                       ([(.21,.12,0),(.65,.12,0),(.65,.12,-.47)],'dark')]:
        for a,b in zip(points,points[1:]):
            tube(s,col,a,b,.022)
    station(s,0,0,.15,0)
    for x in (-.21,.21):
        s.box(None,(x,.143,0),(.06,.10,.16),'gold')
    ids=('Copper','Graphite','Plastic') if q=='conductor' else ('Bridge','Cell')
    for i,name in enumerate(ids):
        g=s.group(name,((i-(len(ids)-1)/2)*.72,.084,.61))
        if name=='Cell':
            cell(s,g)
        else:
            s.box(None,(0,.045,0),(.46,.09,.15),dict(Copper='wood',Graphite='dark',Plastic='pink',Bridge='rock')[name],g)


def magnet(s):
    tube(s,'trim',(0,.08,-.61),(0,.85,-.61),.06)
    tube(s,'trim',(0,.80,-.61),(0,.80,-.17),.055)
    disk(s,'Core',0,.59,-.17,.10,.44,'rock')
    extra=s.group('ExtraWinding',(0,0,0))
    for i in range(30):
        s.part('ring','gold',(0,.435+.011*i,-.17),(.128,.09,.128),extra)
        s.part('ring','wood',(0,.43+.011*i,-.17),(.12,.13,.12))
    for i,x in enumerate((-.65,.65)):
        s.box(None,(x,.12,-.35),(.32,.085,.24),'rock')
        s.box(('Power','Turns')[i],(x,.19,-.35),(.24,.09,.18),('red','gold')[i])
    for i,x in enumerate((-.16,0,.36)):
        g=s.group('Iron'+str(i),(x,.08,.025+i*.035))
        s.box(None,(0,.035,0),(.095,.07,.095),'rock',g)


def meter(s,name):
    g=s.group(name,(0,.08,.58))
    s.box(None,(0,.11,0),(.16,.22,.085),'trim',g)
    s.box(None,(0,.14,.046),(.115,.08,.012),'glass',g)
    tube(s,'rock',(0,.033,-.03),(0,.025,-.19),.024,g)


def efficient(s):
    for i,x in enumerate((-.86,0,.86)):
        station(s,i,x,.12,.02,.15)
        if i<2:
            lamp(s,x,-.38,'Light'+str(i))
        else:
            s.box(None,(x,.40,-.40),(.61,.41,.08),'dark')
            s.box(None,(x,.40,-.354),(.55,.34,.012),'navy')
            disk(s,None,x,.15,-.40,.14,.14,'rock')
            s.box('Plug',(1.21,.12,-.32),(.14,.08,.10),'white')
    meter(s,'Meter')


def terrain(s,jobs=False):
    for i,x in enumerate((-.87,0,.87)):
        color=(('sand','land','water') if jobs else ('land','land','dark'))[i]
        s.box(None,(x,.12,-.26),(.79,.08,.69),color)
        station(s,i,x,.175,-.12,.13)
        if jobs and i==0:
            for j in range(4):
                s.box(None,(x-.23+.13*j,.175+j*.025,-.45),(.13,.045+j*.05,.25),'sand')
        elif jobs and i==1:
            for j in range(5):
                ball(s,'wood',(x-.22+.10*j,.168,-.41+.042*(-1)**j),(.035,.009,.052))
        elif not jobs and i==0:
            tube(s,'wood',(x-.20,.15,-.43),(x-.20,.55,-.43),.065)
            ball(s,'land',(x-.20,.62,-.43),(.28,.23,.25))
        elif not jobs and i==2:
            for j in range(3):
                s.box(None,(x-.25+j*.25,.163,-.46),(.13,.006,.03),'white')
    if not jobs:
        meter(s,'Thermometer')
        return
    for i,id_ in enumerate(('Survey','Lens','Tester')):
        g=s.group(id_,((i-1)*.78,.08,.58))
        if i==0:
            for j in range(3):
                tube(s,'gold',(.13*cos(2*pi*j/3),0,.13*sin(2*pi*j/3)),(0,.27,0),.015,g)
            tube(s,'trim',(0,.28,-.12),(0,.28,.12),.05,g)
        elif i==1:
            s.part('ring','gold',(0,.04,0),(.13,.12,.13),g)
            ball(s,'glass',(0,.04,0),(.12,.014,.12),g)
            tube(s,'wood',(.12,.04,0),(.27,.04,0),.03,g)
        else:
            disk(s,None,0,.16,0,.05,.28,'sea',g)
            disk(s,None,0,.025,0,.025,.05,'rock',g)


def rain(s):
    station(s,0,0,.36,-.18,.31)
    tube(s,'trim',(0,.08,-.66),(0,.99,-.66),.05)
    tube(s,'trim',(0,.99,-.66),(0,.99,-.18),.045)
    disk(s,None,0,.94,-.18,.17,.08,'rock')
    s.vessel('Tank',.76,.08,-.18,.20,.36,'air')
    tube(s,'rock',(.26,.33,-.18),(.68,.28,-.18),.04)
    disk(s,'Runoff',.76,.10,-.18,.17,.02,'water')
    for i in range(13):
        ball(s,'water',(.16*cos(i*2.4),.60,-.18+.16*sin(i*2.4)),(.012,.032,.012),name='Drop'+str(i))
    for i,id_ in enumerate(('Garden','Paving')):
        g=s.group(id_,(-.47+i*.94,.08,.56))
        s.box(None,(0,.06,0),(.49,.12,.38),'wood' if not i else 'rock',g)
        if not i:
            s.box(None,(0,.13,0),(.48,.04,.37),'land',g)
            for j in range(5):
                ball(s,'land',(.16*cos(j),.17,.11*sin(j)),(.044,.064,.04),g)


def plan(s):
    s.box(None,(0,.115,-.42),(2.71,.07,.50),'wood')
    for i,ids in enumerate((('Temp','Gauge','Camera'),('Map','Volume','Tracks'),('Climate','Engineer','Biologist'))):
        x=(i-1)*.86
        station(s,i,x,.17,-.41,.18)
        for j,id_ in enumerate(ids):
            g=s.group(id_,(x,.08,-.005+j*.37))
            col=('sea','gold','land')[i]
            s.box(None,(0,.045,0),(.44,.09,.19),col,g)
            for k in range(j+1):
                disk(s,None,-.07*k+.035*j,.098,0,.021,.016,'white',g)


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    for prefix, exhibits in [('elec',{'closed-loop':circuit,'conductor':circuit,'series':circuit,
                                      'electromagnet':magnet,'efficient':efficient}),
                             ('career',{'heat-survey':terrain,'rain-design':rain,
                                        'job-tools':lambda s: terrain(s,True),'career-plan':plan})]:
        for quest, make in exhibits.items():
            s=Exhibit()
            s.box('Tray',(0,.046,0),(2.96,.064,2.24),'navy')
            if make is circuit:
                make(s,quest)
            else:
                make(s)
            path=ROOT/'public'/'models'/f'g6-{prefix}-{quest}.glb'
            write_glb(s,path)
            if bpy:
                bpy.ops.wm.read_factory_settings(use_empty=True)
                bpy.ops.import_scene.gltf(filepath=str(path))
                bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
