"""Build the Y-up health exhibits with Python or Blender 4.5 in background mode."""
from math import cos, pi, sin
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g3_earth_sea_models import ROOT, Scene, write_glb


def station(s, name, x):
    p = s.group(name, (x, .08, -.16))
    s.part('box', 'white', (0, -.012, -.12), (.65, .024, .70), p)
    return p


def tool(s, name, x, color):
    p = s.group(name, (x, .10, .50))
    s.part('tube', color, (0, -.015, 0), (.125, .03, .105), p)
    return p


def person(s, p, x, z, color):
    s.part('ball', color, (x, .14, z), (.070, .10, .055), p)
    s.part('ball', 'sand', (x, .28, z), (.065, .066, .062), p)
    for dx in (-.029, .029):
        s.part('box', 'navy', (x+dx, .04, z), (.035, .08, .046), p)


def mask(s, p, y):
    s.part('ball', 'sea', (0, y, 0), (.087, .056, .045), p)
    for dx in (-.1, .1):
        s.part('ring', 'white', (dx, y, 0), (.036, .036, .036), p, angle=pi/2, axis=(1,0,0))


def infection(s):
    for name, x, color in [('Infectious', -.78, 'sea'), ('Other', .78, 'land')]:
        p = station(s, name, x)
        for dx in (-.30, .30):
            s.part('box', color, (dx, .085, 0), (.035, .17, .42), p)
        for dz in (-.21, .21):
            s.part('box', color, (0, .045, dz), (.63, .09, .025), p)
    virus = tool(s, 'Flu', .65, 'trim')
    s.part('ball', 'red', (0,.10,0), (.086,.086,.086), virus)
    for j in range(12):
        a = j*pi/6
        s.part('ball', 'pink', (.099*cos(a),.10+.084*sin(a),.038),
               (.025,.025,.024), virus)
    flower = tool(s, 'Allergy', -.65, 'land')
    for j in range(6):
        a = j*pi/3
        s.part('ball','gold',(.062*cos(a),.105+.062*sin(a),0),(.045,.043,.025), flower)
    s.part('ball','wood',(0,.105,.024),(.035,.035,.018),flower)
    for y,r,h,color in [(.16,.052,.15,'sea'),(.255,.026,.07,'white'),
                         (.30,.075,.025,'trim'),(.071,.012,.04,'rock')]:
        s.part('tube',color,(-.14,y,-.44),(r,h,r))
    shield = s.group('Shield', (.16,.25,-.41))
    s.part('ball','gold',(0,0,0),(.14,.17,.04),shield)
    for w,h in [(.14,.031),(.032,.12)]:
        s.part('box','trim',(0,0,.04),(w,h,.017),shield)


def community(s):
    for name,x,color in [('Rest',-.92,'sea'),('Pump',0,'land'),('Booth',.92,'gold')]:
        p = station(s,name,x)
        for dx in (-.23,.23):
            s.part('box','wood',(dx,.22,-.28),(.033,.44,.04),p)
        for j in range(5):
            s.part('box',color if j%2==0 else 'white',((j-2)*.108,.45,-.28),(.108,.046,.30),p)
        s.part('box','wood',(0,.11,-.27),(.46,.045,.18),p)
        person(s,p,-.20,-.10,'pink')
        if name == 'Pump':
            s.part('box','sea',(0,.21,-.27),(.095,.16,.08),p)
            s.part('box','white',(.022,.30,-.27),(.10,.024,.035),p)
        if name == 'Booth':
            for j in range(3):
                s.part('box','sea',(.06,.145+j*.019,-.25),(.16,.014,.09),p)
        if name == 'Rest':
            for w,h in [(.15,.035),(.036,.14)]:
                s.part('box','red',(0,.40,-.12),(w,h,.018),p)
    for name,x,color in [('Share',-.92,'gold'),('Help',0,'sea'),('Clean',.92,'land')]:
        p = tool(s,name,x,color)
        s.part('box','wood',(0,.12,0),(.036,.24,.04),p)
        s.part('box',color,(0,.23,0),(.36,.13,.035),p)


def routes(s):
    for name,x in [('Breath',-1.08),('Touch',-.36),('Food',.36),('Insect',1.08)]:
        p = station(s,name,x)
        if name == 'Breath':
            person(s,p,-.14,-.30,'sea')
            for i in range(6):
                s.part('ball','water',(-.06+i*.044,.25-.012*i,-.27+.017*(i%2)),(.019,.016,.016),p)
        elif name == 'Touch':
            s.part('box','wood',(0,.20,-.34),(.39,.40,.06),p)
            s.part('ball','gold',(.10,.20,-.27),(.055,.05,.06),p)
        elif name == 'Food':
            s.part('tube','water',(.12,.10,-.28),(.06,.18,.06),p)
            s.part('ball','sand',(-.11,.07,-.28),(.10,.063,.08),p)
            for i in range(3):
                s.part('ball','land',(-.16+i*.04,.115,-.26),(.024,.02,.02),p)
        else:
            s.part('ball','dark',(0,.24,-.29),(.035,.038,.11),p)
            for side in (-1,1):
                s.part('ball','glass',(side*.09,.26,-.29),(.10,.023,.055),p)
                for j in range(3):
                    s.part('box','rock',(side*.05,.18,-.35+j*.05),(.012,.15,.012),p,angle=side*.6,axis=(0,0,1))
    for name,x in [('Net',-1.08),('Mask',-.36),('SafeWater',.36),('Soap',1.08)]:
        p = tool(s,name,x,'trim')
        if name == 'Mask':
            mask(s,p,.085)
        elif name == 'Soap':
            s.part('ball','pink',(0,.065,0),(.12,.057,.08),p)
        elif name == 'Net':
            s.part('ball','glass',(0,.04,0),(.12,.17,.09),p)
            for j in range(-2,3):
                s.part('box','white',(j*.04,.08,0),(.008,.14-.025*abs(j),.012),p)
            for j in range(3):
                s.part('box','white',(0,.04+j*.04,0),(.20-j*.027,.007,.012),p)
        else:
            s.part('tube','sea',(0,.075,0),(.073,.15,.073),p)
            s.part('tube','white',(0,.158,0),(.064,.017,.064),p)


def habits(s):
    sink = station(s,'Sink',-.92)
    s.part('ball','sea',(0,.038,0),(.29,.06,.21),sink)
    s.part('ball','water',(0,.078,0),(.26,.039,.18),sink)
    s.part('tube','rock',(0,.23,-.23),(.028,.46,.028),sink)
    s.part('box','rock',(0,.45,-.14),(.055,.046,.20),sink)
    s.part('tube','water',(0,.29,-.053),(.02,.29,.02),sink,name='Stream')
    s.part('ball','sand',(0,.195,0),(.14,.047,.095),sink)
    for i in range(4):
        s.part('ball','sand',((i-1.5)*.066,.19,-.096),(.034,.034,.089-.009*abs(i-1)),sink)
    s.part('ball','sand',(.134,.19,.044),(.075,.036,.036),sink)
    for i in range(24):
        a = i*2.4
        r = ((i+.5)/24)**.5
        x,z = .122*r*cos(a), .080*r*sin(a)
        s.part('ball','gold',(-.92+x,.28+.045*(1-r*r)**.5,-.16+z),
               (.012,.012,.012),name=f'Germ{i}')
    cough = station(s,'Cough',0)
    person(s,cough,0,-.25,'land')
    shelf = station(s,'Shelf',.92)
    s.part('box','wood',(0,.10,-.27),(.45,.055,.19),shelf)
    s.part('tube','sea',(0,.20,-.28),(.06,.15,.06),shelf)
    s.part('box','gold',(0,.33,-.28),(.025,.23,.022),shelf)
    s.part('box','white',(0,.425,-.262),(.038,.078,.022),shelf)
    for name,x in [('Towel',-.92),('Soap',0),('Sleeve',.92)]:
        p = tool(s,name,x,'trim')
        if name == 'Soap':
            s.part('ball','pink',(0,.037,0),(.12,.05,.076),p)
        elif name == 'Towel':
            for i in range(3):
                s.part('box','sea' if i%2 else 'white',(0,.02+.025*i,0),(.21,.025,.14),p)
        else:
            for xoff,angle in [(-.047,-.65),(.047,.65)]:
                s.part('box','land',(xoff,.088,0),(.077,.15,.08),p,angle=angle,axis=(0,0,1))


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy = None
    for key, make in [('infection',infection),('community-impact',community),('routes',routes),('habits',habits)]:
        scene = Scene()
        scene.part('box','navy',(0,.046,0),(2.98,.052,1.50),name='Tray')
        make(scene)
        path = ROOT/'public'/'models'/f'g3-health-{key}.glb'
        path.parent.mkdir(parents=True,exist_ok=True)
        write_glb(scene,path)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)


if __name__ == '__main__':
    build()
