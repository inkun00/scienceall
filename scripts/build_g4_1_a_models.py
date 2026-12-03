"""Build the Y-up exhibits in plain Python or Blender 4.5."""
from math import cos, sin, pi
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g3_earth_sea_models import ROOT, Scene, write_glb


class Exhibit(Scene):
    def box(self, name, pos, size, color, parent=None, tilt=0):
        return self.part('box',color,pos,size,parent,name,tilt,(0,0,1))

    def bar(self,name,x,z,marked=True):
        p=self.group(name,(x,.15,z))
        for side,color in [(-1,'sea'),(1,'red')]:
            self.box(None,(side*.11,0,0),(.22,.08,.11),color if marked else 'rock',p)

    def clip(self,name,x,z):
        p=self.group(name,(x,.11,z))
        for dx,r in [(0,1),(.015,.66)]:
            self.part('ring','rock',(dx,0,0),(.07*r,.05,.035*r),p)

    def vessel(self,name,x,y,z,r,h,color='glass',fill=0):
        p=self.group(name,(x,y,z))
        self.part('cup',color,(0,0,0),(r,h,r),p)
        if fill:
            self.part('tube','water',(0,.01+fill/2,0),(.87*r,fill,.87*r),p,name=name+'Fill')
        return p

    def probe(self):
        p=self.group('Probe',(0,.14,.48))
        self.box(None,(0,0,0),(.11,.085,.18),'gold',p)
        self.box(None,(0,0,-.12),(.024,.03,.09),'rock',p)


def metals(s):
    s.bar('Magnet',-.69,.46)
    s.box('Paper',(-.40,.20,-.06),(1.55,.25,.009),'white')
    s.clip('Clip',-.87,-.26)
    p=s.group('Screw',(-.51,.12,-.28))
    for dx,r,h in [(0,.024,.14),(-.07,.045,.018)]:
        s.part('tube','rock',(dx,0,0),(r,h,r),p,angle=pi/2,axis=(0,0,1))
    for i in range(5):
        s.part('ring','rock',(-.054+i*.024,0,0),(.03,.03,.03),p,angle=pi/2,axis=(0,0,1))
    s.part('tube','rock',(-.10,.18,-.28),(.08,.20,.08),name='Can')
    s.part('ring','white',(-.10,.281,-.28),(.067,.03,.067))
    s.part('tube','pink',(.24,.10,-.28),(.08,.028,.08),name='Button')
    for dx in [-.022,.022]:
        s.part('tube','dark',(.24+dx,.115,-.28),(.01,.003,.01))
    s.box('Wood',(.57,.12,-.28),(.19,.08,.11),'wood')
    p=s.group('Basket',(1,.085,.31))
    s.box(None,(0,0,0),(.57,.03,.40),'trim',p)
    for sign in [-1,1]:
        s.box(None,(sign*.27,.06,0),(.027,.12,.40),'trim',p)
        s.box(None,(0,.06,sign*.185),(.54,.12,.026),'trim',p)


def poles(s):
    s.bar('Magnet',0,0,False)
    for i in range(8):
        s.clip(f'Clip{i}',(i%4-1.5)*.35,-.4 if i<4 else .38)
    for i in range(2):
        s.part('tube','gold',(-1+2*i,.10,.36),(.072,.018,.072),name=f'Mark{i}')


def compass(s):
    s.bar('BarA',-.86,.22)
    s.bar('BarB',.86,.22)
    p=s.group('Compass',(0,.10,-.25))
    for y,r,h,c in [(0,.24,.043,'gold'),(.03,.214,.02,'white')]:
        s.part('tube',c,(0,y,0),(r,h,r),p)
    for i in range(16):
        a=i*pi/8
        s.part('box','navy',(.19*sin(a),.046,.19*cos(a)),(.009,.008,.027),p,angle=a)
    q=s.group('Needle',(0,.064,0),p)
    for sign,color in [(-1,'red'),(1,'sea')]:
        s.part('stone',color,(0,0,sign*.079),(.032,.019,.09),q)


def latch(s):
    for x in [-.55,.35]:
        s.box(None,(x,.45,-.22),(.065,.74,.09),'wood')
    s.box(None,(-.10,.82,-.22),(.96,.065,.09),'wood')
    p=s.group('Door',(-.52,.09,-.22))
    s.box('Panel',(.42,.34,0),(.84,.68,.06),'sand',p)
    for y in [.12,.56]:
        s.part('tube','rock',(0,y,.03),(.035,.10,.035),p)
    s.part('ball','gold',(.73,.34,.067),(.05,.05,.05),p,name='Handle')
    s.box('Strike',(.34,.43,-.154),(.09,.16,.025),'rock')
    s.box('Keeper',(.34,.55,-.154),(.09,.07,.025),'red')
    p=s.group('Fan',(-1,.40,.03))
    s.part('tube','rock',(-1,.22,.03),(.025,.29,.025))
    for i in range(4):
        a=i*pi/2
        s.part('ball','sea',(.11*cos(a),.11*sin(a),0),(.115,.046,.019),p,angle=a+.32,axis=(0,0,1))
    for i,(name,c) in enumerate([('Magnet','red'),('Plate','rock'),('Wood','wood'),('Rubber','dark')]):
        s.box(name,((i-1.5)*.54,.12,.45),(.19,.065,.13),c)


def forms(s):
    for x in [-1.3,1.3]:
        s.box(None,(x,.45,-.54),(.035,.75,.035),'trim')
    s.box(None,(0,.83,-.54),(2.64,.04,.04),'trim')
    for x,name in [(-.84,'Solid'),(0,'Liquid'),(.84,'Gas')]:
        s.box(name,(x,.091,-.22),(.62,.036,.45),'trim')
    s.box('Ice',(.77,.18,.40),(.20,.19,.20),'glass')
    s.vessel('Beaker',-.75,.08,.40,.13,.26,fill=.17)
    p=s.group('Kettle',(0,.08,.40))
    s.part('ball','rock',(0,.14,0),(.16,.15,.13),p)
    s.part('ring','wood',(0,.29,0),(.11,.11,.11),p,angle=pi/2,axis=(1,0,0))
    s.part('tube','rock',(.14,.22,0),(.039,.18,.039),p,angle=-.65,axis=(0,0,1))


def freezing(s):
    for x,name in [(-.79,'Reference'),(.76,'Sample')]:
        p=s.vessel(name,x,.085,.05,.145,.49,fill=.34)
        for i in range(13):
            s.box(None,(.04,.012+i*.034,.135),(.086 if i%5==0 else .04,.005,.008),'navy',p)
    s.box('Scale',(0,.13,-.16),(.56,.10,.45),'navy')
    s.part('tube','rock',(0,.194,-.16),(.205,.035,.205))
    s.box('Switch',(.97,.115,.42),(.17,.07,.09),'sea')


def vapor(s):
    s.box('Heater',(-.72,.13,-.19),(.49,.11,.43),'navy')
    s.vessel('Beaker',-.72,.19,-.19,.17,.35,fill=.24)
    for dx in [-.25,.25]:
        s.box(None,(.72+dx,.32,-.19),(.028,.48,.03),'wood')
    s.box(None,(.72,.55,-.19),(.58,.035,.035),'wood')
    s.box('Cloth',(.72,.40,-.17),(.42,.30,.037),'sea')
    s.part('ball','gold',(1.1,.78,-.44),(.11,.11,.11))
    s.probe()


def condensation(s):
    p=s.vessel('Cold',-.69,.08,-.20,.20,.43,'rock')
    for i in range(3):
        s.box(None,((i-1)*.095,.40,.04*sin(i)),(.10,.10,.09),'glass',p)
    s.vessel('Warm',.70,.08,-.20,.27,.24,fill=.18)
    s.probe()


def collector(s):
    s.vessel('Dish',-.19,.08,-.20,.30,.12,fill=.075)
    s.vessel('Cup',.31,.08,-.20,.134,.24,fill=.16)
    for x in [-.53,.34]:
        s.box(None,(x,.31,-.44),(.035,.46,.035),'trim')
    for i,name in enumerate(['Flat','Slope','Hole']):
        p=s.group(name,((i-1)*.9,.18,.43))
        if name=='Hole':
            for sign in [-1,1]:
                s.box(None,(sign*.181,0,0),(.285,.035,.34),'sea',p)
                s.box(None,(0,0,sign*.11),(.08,.035,.12),'sea',p)
        else:
            s.box(None,(0,0,0),(.65,.036,.34),'sea' if i else 'rock',p,-.28 if i else 0)


EXHIBITS={'mag-metal-sort':metals,'mag-pole-inspection':poles,'mag-compass-bench':compass,
          'mag-magnetic-latch':latch,'water-water-forms':forms,'water-freezing-measurement':freezing,
          'water-vapor-route':vapor,'water-condensation-trail':condensation,'water-collector-design':collector}


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    for key, make in EXHIBITS.items():
        scene=Exhibit()
        scene.box('Tray',(0,.047,0),(2.98,.062,1.50),'navy')
        make(scene)
        path=ROOT/'public'/'models'/f'g4-{key}.glb'
        path.parent.mkdir(parents=True,exist_ok=True)
        write_glb(scene,path)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
