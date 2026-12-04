"""Build nine Y-up science exhibits with regular Python or Blender 4.5."""
from pathlib import Path
from math import sin, cos, hypot, atan
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent))
from build_g5_2_a_models import Exhibit, ROOT, ball, tube, disk, write_glb


def chemistry(s,q):
    xs = {'indicator':[-.9,0,.9],'mixing':[0]}.get(q,[-.68,.68])
    for i,x in enumerate(xs):
        if q=='daily-use':
            s.box(None,(x,.12,-.2),(.84,.08,.59),'white')
            g=s.group('Stain'+str(i),(x,.167,-.2))
            for j in range(16):
                ball(s,'sand' if i==0 else 'wood',(.17*cos(j*2.4),0,.12*sin(j*2.4)),(.094,.012,.056),g)
            g=s.group('Cleaner'+str(i),(x,.085,.51))
            disk(s,None,0,.11,0,.10,.22,'gold' if i==0 else 'sea',g)
            disk(s,None,0,.24,0,.05,.05,'white',g)
            s.box(None,(.03,.28,0),(.14,.04,.05),'rock',g)
            continue
        lake=q=='acidification'
        r,h=(.42,.21) if lake else (.26,.40)
        g=s.vessel('Cup'+str(i),x,.08,-.2,r,h,'air')
        disk(s,'Liquid'+str(i),0,h*.39,0,r*.89,h*.68,'water',g)
        for j in range(1,5):
            s.box(None,(.04,h*j/6,r*.96),(.08,.007,.009),'trim',g)
        if lake:
            g=s.group('Fish'+str(i),(x,.23,-.2))
            ball(s,'gold',(0,0,0),(.085,.036,.039),g)
            ball(s,'red',(-.088,0,0),(.036,.046,.013),g)
        if q=='carbonate':
            g=s.group('Chalk'+str(i),(x,.16,.48))
            s.part('stone','white',(0,0,0),(.10,.075,.084),g)
    if q=='indicator':
        g=s.group('Dropper',(0,.10,.49))
        disk(s,None,0,.15,0,.025,.30,'glass',g)
        ball(s,'trim',(0,.36,0),(.07,.11,.07),g)
    if q=='mixing':
        for i,x in enumerate((-.83,.83)):
            col=('gold','sea')[i]
            s.vessel('Barrel'+str(i),x,.23,-.2,.14,.44,'air')
            tube(s,col,(x,.24,-.2),(x*.30,.24,-.2),.031)
            g=s.group('Piston'+str(i),(x,.68,-.2))
            disk(s,None,0,-.08,0,.04,.18,'rock',g)
            disk(s,None,0,-.17,0,.126,.032,col,g)
            disk(s,None,0,.03,0,.17,.054,col,g)
    if q=='acidification':
        g=s.group('Inlet',(0,.10,.48))
        tube(s,'wood',(-.13,.02,0),(-.13,.31,0),.05,g)
        tube(s,'wood',(-.13,.31,0),(0,.31,0),.05,g)
        tube(s,'wood',(0,.31,0),(0,.17,0),.05,g)
        g=s.group('Probe',(.89,.10,.50))
        disk(s,None,0,.13,0,.022,.26,'rock',g)
        s.box(None,(0,.32,0),(.14,.16,.063),'trim',g)
        s.box(None,(0,.34,.034),(.10,.06,.01),'white',g)


def cart(s,name,x,y,z,col):
    g=s.group(name,(x,y,z))
    s.box(None,(0,.086,0),(.29,.074,.19),col,g)
    s.box(None,(.015,.148,0),(.15,.060,.14),'white',g)
    for dx in (-.092,.092):
        for dz in (-.101,.101):
            tube(s,'dark',(dx,.044,dz-.015),(dx,.044,dz+.015),.044,g)


def gate(s,name,x,z,span=.18):
    g=s.group(name,(x,.17,z))
    for side in (-1,1):
        s.box(None,(0,.19,side*span),(.06,.38,.045),'trim',g)
    s.box(None,(0,.39,0),(.08,.055,2*span+.05),'gold',g)


def motion(s,q):
    if q=='braking':
        s.box(None,(.45,.125,-.2),(1.8,.09,.60),'rock')
        for h,z in ((.14,-.36),(.32,-.04)):
            s.part('box','sand',(-.85,.15+h/2,z),(hypot(.8,h),.04,.29),
                   angle=-atan(h/.8),axis=(0,0,1))
            s.box(None,(-1.24,.12+h/2,z),(.075,h+.08,.25),'wood')
        for i in range(15):
            s.box(None,(-.41+i*.12,.171,-.2),(.018,.003,.58),'trim')
        cart(s,'Cart',-1.25,.31,-.36,'red')
        g=s.group('Line',(.52,.177,-.2))
        s.box(None,(0,0,0),(.04,.011,.62),'white',g)
        s.box(None,(0,.15,.32),(.025,.3,.025),'rock',g)
        s.box(None,(0,.33,.32),(.17,.10,.028),'gold',g)
        return
    lanes=[-.41,.15] if q=='compare' else [-.2]
    for i,z in enumerate(lanes):
        s.box(None,(0,.125,z),(2.74,.09,.39),'rock')
        for j in range(51):
            s.box(None,(-1.2+j*.048,.172,z+.16),(.008,.006,.065 if j%5==0 else .031),'white')
        cart(s,'CartB' if i else 'Cart',-1.2,.17,z,'gold' if i else 'sea')
    if q=='compare':
        gate(s,'Barrier',-1.02,-.13,.49)
        s.box(None,(0,.13,0),(.042,.12,.98),'red','Barrier')
    if q=='speed-gates':
        for i,x in enumerate((-.51,.68)):
            gate(s,'Gate'+str(i),x,.48)
    if q=='position-time':
        for i in range(24):
            s.box('Mark'+str(i),(0,.18,-.02),(.018,.035,.055),'gold')


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy=None
    for prefix,quests,make in [('acid','indicator carbonate mixing daily-use acidification',chemistry),
                              ('motion','position-time speed-gates compare braking',motion)]:
        for q in quests.split():
            s=Exhibit()
            s.box('Tray',(0,.047,0),(2.98,.062,1.50),'navy')
            make(s,q)
            path=ROOT/'public'/'models'/f'g6-{prefix}-{q}.glb'
            write_glb(s,path)
            if bpy:
                bpy.ops.wm.read_factory_settings(use_empty=True)
                bpy.ops.import_scene.gltf(filepath=str(path))
                bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)


if __name__=='__main__':
    build()
