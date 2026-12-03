"""Grade four earth science and biology exhibits. Coordinates are Y-up metres."""
from math import atan, cos, pi, sin, sqrt
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g3_earth_sea_models import ROOT, SHAPES, lens, revolve, write_glb
from build_g4_1_a_models import Exhibit


def zones(s, names):
    for i, name in enumerate(names):
        x = (i-(len(names)-1)/2)*(.92 if len(names)==3 else 1.38)
        g = s.group(name, (x,.085,-.23))
        s.box(None,(0,.009,0),(.71,.018,.48),'trim',g)
        for side in [-1,1]:
            s.box(None,(side*.345,.05,0),(.02,.10,.48),'wood',g)
        s.box(None,(0,.06,-.23),(.70,.12,.02),'wood',g)


def pieces(s, names, pin=False):
    for i, name in enumerate(names):
        x = (i-(len(names)-1)/2)*min(.78,2.23/(len(names)-1))
        g = s.group(name,(x,.14,.40))
        if pin:
            s.part('tube','wood',(0,.06,0),(.017,.15,.017),g)
            s.part('stone',['red','rock','sea'][i%3],(0,.15,0),(.074,.07,.042),g)
        else:
            s.box(None,(0,0,0),(.23,.067,.15),['gold','sea','pink'][i%3],g)
        yield g


def river(s):
    slope = atan(.25)
    s.box('Channel',(-.32,.078+.92*.25-.045,-.16),(1.84/cos(slope),.09,.62),'mud',tilt=-slope)
    for z in [-.48,.16]:
        s.box(None,(-.32,.34,z),(1.89,.11,.055),'sand',tilt=-slope)
    s.box('Basin',(.98,.081,-.16),(.76,.006,.66),'sand')
    g=s.group('Can',(0,.20,.43))
    s.part('cup','sea',(0,-.08,0),(.14,.22,.14),g)
    s.part('tube','sea',(-.15,.045,0),(.038,.26,.038),g,angle=.85,axis=(0,0,1))
    s.part('ring','gold',(.13,.05,0),(.095,.095,.09),g,angle=pi/2,axis=(1,0,0))


def volcano(s):
    zones(s,['Lava','Ash','Gas'])
    SHAPES['crater']=revolve([(0,0),(1,0),(.32,.83),(.18,1),(.115,.93),(.12,.68),(0,.68)],28)
    s.part('crater','mud',(0,.10,-.32),(.43,.52,.38))
    # Transparent cutaway beside the cone shows the underground reservoir and vent.
    s.part('ball','glass',(-.38,.20,-.28),(.17,.12,.12))
    s.part('ball','red',(-.38,.18,-.26),(.13,.071,.09))
    s.box(None,(-.23,.32,-.27),(.036,.34,.04),'red',tilt=-.72)
    s.part('tube','red',(0,.49,-.32),(.058,.17,.058),name='Magma')
    s.part('tube','red',(1.18,.14,.16),(.095,.08,.095),name='Switch')
    list(pieces(s,['Melt','Dust','Steam'],True))


def rocks(s):
    zones(s,['Basalt','Granite'])
    for i,name in enumerate('ABCD'):
        g=s.group(name,((i-1.5)*.55,.158,.35))
        light=name in 'BC'
        s.part('stone','sand' if light else 'rock',(0,0,0),(.135,.081,.10),g)
        for j in range(25):
            a=j*2.4
            r=.88*sqrt((j+.5)/25)
            size=.019 if light else .008
            s.part('stone',['white','pink','rock'][j%3] if light else 'dark',
                   (.126*r*cos(a),.079*sqrt(1-r*r),.095*r*sin(a)),(size,size*.55,size),g)
    lens(s,'Lens',(1.19,.19,.28))


def alert(s):
    zones(s,['Exit','Desk','Ashfall'])
    g=s.group('Classroom',(0,.11,-.28))
    s.box(None,(0,.025,0),(.63,.05,.34),'sand',g)
    s.box(None,(0,.19,-.15),(.63,.30,.035),'white',g)
    s.box(None,(-.07,.23,-.123),(.32,.12,.015),'trim',g)
    for x in [-.17,.12]:
        s.box(None,(x,.16,.02),(.22,.026,.13),'wood',g)
        for dx in [-.08,.08]:
            s.box(None,(x+dx,.10,.02),(.023,.12,.08),'rock',g)
    for x in [-1.04,-.82]:
        s.box(None,(x,.20,-.34),(.035,.24,.045),'trim')
    s.box(None,(-.93,.32,-.34),(.26,.036,.045),'trim')
    s.part('peak','mud',(.96,.20,-.36),(.16,.24,.12))
    for j in range(15):
        s.part('stone','rock',(.78+.025*j,.11,-.18+.045*sin(j)),(.018,.009,.014))
    s.box('Book',(.12,.301,-.26),(.11,.026,.073),'red')
    list(pieces(s,['Cover','Leave','Shelter']))


def fungi(s):
    zones(s,['Forest','MushroomBin','MoldBin'])
    for x in [-.17,0,.18]:
        s.part('tube','wood',(x,.10,-.13),(.022,.13,.022),'Forest')
        s.part('peak','land',(x,.22,-.13),(.10,.23,.08),'Forest')
    for i,name in enumerate(['Cap','BreadMold','Damp']):
        g=s.group(name,((i-1)*.72,.14,.37))
        if i==0:
            s.part('tube','sand',(0,.044,0),(.037,.13,.037),g)
            s.part('ball','red',(0,.12,0),(.126,.067,.126),g)
        elif i==1:
            s.box(None,(0,0,0),(.25,.065,.16),'sand',g)
            for j in range(32):
                a=j*2.4
                s.part('ball','trim' if j%3 else 'white',(.013*sqrt(j)*cos(a),.04,.012*sqrt(j)*sin(a)),(.024,.019,.024),g)
        else:
            s.box(None,(0,0,0),(.23,.045,.16),'sea',g)
    s.box('Dry',(.99,.13,.02),(.20,.04,.12),'sand')
    lens(s,'Lens',(1.19,.19,.30))


def pond(s):
    g=s.group('Scope',(0,.082,-.20))
    s.box(None,(0,.035,0),(.57,.07,.40),'navy',g)
    s.box(None,(-.23,.28,-.09),(.07,.51,.10),'trim',g)
    s.box(None,(-.10,.52,-.09),(.32,.07,.10),'trim',g)
    s.part('tube','rock',(.025,.48,-.09),(.066,.22,.066),g)
    s.part('tube','dark',(.025,.60,-.09),(.05,.05,.05),g)
    s.box('Stage',(0,.34,-.19),(.48,.035,.25),'rock')
    s.box('Screen',(0,.86,-.43),(.74,.39,.045),'navy')
    for i,name in enumerate(['Algae','Ciliate']):
        g=s.group(name,((i-.5)*1.25,.13,.36))
        s.box(None,(0,0,0),(.28,.032,.13),'glass',g)
        s.part('ball','land' if i==0 else 'sand',(0,.02,0),(.060,.007,.037),g)


def bakery(s,parent):
    s.part('ball','sand',(0,.095,-.07),(.17,.082,.095),parent,name='Dough')


def milk(s,parent):
    for i in range(2):
        s.part('cup','glass',((i-.5)*.24,.025,-.07),(.09,.16,.09),parent)
        s.part('tube','white' if i==0 else 'gold',((i-.5)*.24,.098,-.07),(.08,.14,.08),parent)


def sink(s,parent):
    s.part('cup','white',(0,.036,-.06),(.18,.09,.10),parent)
    s.part('tube','rock',(0,.13,-.16),(.025,.20,.025),parent)
    s.box(None,(0,.23,-.11),(.05,.04,.12),'rock',parent)


def bacteria(s):
    zones(s,['Food','Soil','Sink'])
    milk(s,'Food')
    s.part('cup','red',(.22,.03,0),(.075,.09,.075),'Food')
    for i in range(7):
        s.part('stone','wood',(.052*(i-3),.065,-.06+.04*cos(i)),(.07,.022,.041),'Soil',angle=i)
    sink(s,'Sink')
    list(pieces(s,['Decay','Wash','Ferment']))


def impacts(s):
    zones(s,['Bakery','Sea','Dairy'])
    s.box(None,(0,.13,-.16),(.47,.22,.06),'wood','Bakery')
    s.box(None,(0,.13,-.12),(.36,.15,.018),'dark','Bakery')
    bakery(s,'Bakery')
    milk(s,'Dairy')
    for j in range(7):
        s.part('stone','sand',(.12+.04*cos(j),.17,-.07+.04*sin(j)),(.017,.014,.017),'Dairy')
    s.part('ball','sea',(0,.05,-.05),(.25,.035,.14),'Sea')
    s.part('stone','gold',(.10,.13,-.06),(.092,.052,.04),'Sea',name='Fish')
    for i in range(6):
        s.part('ball','land',(-.16+.022*i,.09+.016*sin(i),-.04),(.014,.014,.014),'Sea')
    list(pieces(s,['Milk','Yeast','Plankton'],True))


def exhibit(s):
    zones(s,['Bread','Filter','Hygiene'])
    for name in ['Bread','Filter','Hygiene']:
        s.box(None,(0,.17,-.21),(.64,.30,.024),'sand',name)
        s.box(None,(0,.34,-.18),(.70,.048,.16),'trim',name)
    for g in pieces(s,['Breakdown','Bubbles','Study','Soap','Loaf','Tank']):
        if g=='Tank':
            s.part('cup','glass',(0,.034,0),(.068,.11,.06),g)
        elif g in ['Soap','Loaf']:
            s.part('ball','white' if g=='Soap' else 'wood',(0,.06,0),(.085,.046,.058),g)
        else:
            s.box(None,(0,.10,0),(.19,.15,.02),'white',g)


EXHIBITS={'land-river-trail':river,'land-volcano-model':volcano,'land-rock-samples':rocks,
          'land-ground-alert':alert,'bio-fungi-cabinet':fungi,'bio-pond-slide':pond,
          'bio-bacteria-cards':bacteria,'bio-microbe-impacts':impacts,'bio-science-exhibit':exhibit}


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    for key,make in EXHIBITS.items():
        scene=Exhibit()
        scene.box('Tray',(0,.047,0),(2.98,.062,1.50),'navy')
        make(scene)
        path=ROOT/'public'/'models'/f'g4-{key}.glb'
        write_glb(scene,path)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
