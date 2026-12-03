"""Y-up exhibit models. Run with Python or Blender 4.5's background Python."""
import sys
from pathlib import Path
from math import sin, cos, pi, atan2, hypot

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g3_earth_sea_models import ROOT, SHAPES, lens, revolve, write_glb
from build_g4_1_a_models import Exhibit


def ball(s, color, pos, size, parent=None, name=None):
    return s.part('ball', color, pos, size, parent, name)


def pad(s, name, x, z, width=.30, depth=.22, y=.11):
    s.group(name, (x, y, z))
    s.box(None,(0,-.015,0),(width,.03,depth),'trim',name)


def homes(s, names):
    # Mix the specimens on the front rail so their places must be identified.
    for i, name in enumerate(names):
        index = (len(names)-1-i+len(names)//2) % len(names)
        x = (index-(len(names)-1)/2)*min(.70,2.52/max(1,len(names)-1))
        yield s.group(name,(x,.18,.47))


def pin(s,g,color):
    s.part('tube','wood',(0,.02,0),(.014,.14,.014),g)
    ball(s,color,(0,.10,0),(.064,.048,.05),g)


def surface(s):
    s.part('tube','sand',(0,.10,-.22),(1.17,.044,.40))
    s.group('Mare',(-.54,.145,-.22))
    ball(s,'rock',(0,-.012,0),(.40,.018,.23),'Mare')
    SHAPES['impact']=revolve([(0,0),(1,0),(.82,.60),(.68,1),(.55,.76),(.40,.28),(0,.12)],40)
    s.group('Crater',(.49,.15,-.22))
    s.part('impact','white',(0,-.026,0),(.32,.095,.23),'Crater')
    for i in range(9):
        x=-.87+i*.21
        s.part('impact','white',(x,.123,-.43+.035*sin(i)),(.061,.025,.048))
    for g in homes(s,['DarkPin','RoundPin']):
        pin(s,g,'sea' if g=='DarkPin' else 'red')
    lens(s,'Lens',(1.12,.22,.42))


def phase(s, parent, angle, r):
    # Split a sphere on the terminator. Tilt the display towards the observer.
    if 'brightHalf' not in SHAPES:
        SHAPES['brightHalf']=revolve([(sin(i*pi/32),-cos(i*pi/32)) for i in range(17)],36)
    group=s.part(None,None,(0,0,0),(1,1,1),parent,name=parent+'Tilt',angle=.65,axis=(1,0,0))
    globe=s.part(None,None,(0,0,0),(1,1,1),group,name=parent+'Rotor',angle=angle,axis=(0,0,1))
    s.part('brightHalf','white',(0,0,0),(r,r,r),globe)
    s.part('brightHalf','navy',(0,0,0),(r,r,r),globe,angle=pi,axis=(1,0,0))


def calendar(s):
    names=['Crescent','First','Full','Last','Waning','Plan']
    for i,g in enumerate(homes(s,names)):
        pad(s,'Day'+str(i) if i<5 else 'Next',(i-2.5)*.45,-.12,.39)
        if i<5:
            phase(s,g,[2,7.375,14.75,22.125,27][i]*2*pi/29.5,.087)
        else:
            s.box(None,(0,0,0),(.24,.04,.16),'white',g)
            for j in range(3):
                s.box(None,(0,.021,(j-1)*.036),(.17,.005,.012),'sea',g)
    s.group('Display',(0,.39,-.54))
    s.part('tube','gold',(0,.19,-.54),(.066,.20,.066))
    phase(s,'Display',0,.17)


def planets(s):
    names=['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune']
    colors=['rock','sand','sea','red','wood','gold','water','navy']
    sun_x=-.47
    ball(s,'gold',(sun_x,.19,-.24),(.09,.09,.09))
    SHAPES['orbit']=revolve([(1+.009*cos(i*pi/4),.009*sin(i*pi/4)) for i in range(8,-1,-1)],72)
    for i,g in enumerate(homes(s,names)):
        r=.15+i*.108
        s.part('orbit','sand',(sun_x,.098,-.24),(r,.18,.32*r))
        side=(-1)**i
        pad(s,'Orbit'+str(i+1),sun_x+side*r,-.24,.104,.112)
        radius=[.051,.062,.065,.054,.095,.083,.071,.070][i]
        ball(s,colors[i],(0,0,0),(radius,)*3,g)
        if i==5:
            s.part('ring','sand',(0,0,0),(.12,.02,.12),g,angle=.24,axis=(0,0,1))
    s.group('Comparison',(1.02,.11,-.29))
    s.box(None,(0,0,0),(.75,.05,.32),'wood','Comparison')
    for x,r,col in [(-.25,.018,'sea'),(.06,.018*139820/12742,'wood')]:
        ball(s,col,(x,.025+r,0),(r,)*3,'Comparison')
    for i in range(12):
        s.box(None,(-.138+i*.036,.028,.14),(.006,.008,.033),'white','Comparison')


def line(s,a,b,color='sand',parent=None,y=.14):
    dx,dz=b[0]-a[0],b[1]-a[1]
    s.part('box',color,((a[0]+b[0])/2,y,(a[1]+b[1])/2),
           (hypot(dx,dz),.009,.012),parent,angle=-atan2(dz,dx))


def polaris(s):
    ball(s,'navy',(-.37,.09,-.22),(1.03,.06,.45))
    stars=[(-1.23,-.10),(-1.06,-.17),(-.92,-.12),(-.79,-.22),(-.81,-.39),(-.62,-.36),(-.46,-.32)]
    for i,(x,z) in enumerate(stars):
        ball(s,'white',(x,.162,z),(.027,)*3,name='Dipper'+str(i))
        if i: line(s,stars[i-1],stars[i],y=.155)
    line(s,stars[6],stars[3],y=.155)
    x,z=stars[-1]
    for i in range(1,6):
        ball(s,'gold',(x+.16*i,.161,z+.04*i),(.014,)*3)
    s.group('North',(x+.8,.162,z+.20))
    ball(s,'white',(0,0,0),(.033,)*3,'North')
    for i in range(12):
        ball(s,'white',(-.99+i*.12,.152,-.51+.033*cos(i)),(.014,)*3)
    for i,g in enumerate(homes(s,['SunBlock','VenusBlock','NorthPin'])):
        if i==2: pin(s,g,'red')
        else:
            pad(s,['Star','Planet'][i],1.04,-.42+i*.47,.48)
            s.box(None,(0,-.03,0),(.19,.05,.14),'wood',g)
            ball(s,['gold','sand'][i],(0,.027,0),(.06,)*3,g)
def specimen(s,g,kind):
    if kind in ('Grass','Reed'):
        for j in range(7):
            x=(j-3)*.018
            s.part('peak','land',(x,.047,.025*cos(j)),(.02,.16,.017),g,angle=-x*7,axis=(0,0,1))
            if kind=='Reed' and j%2:
                ball(s,'wood',(x*1.5,.14,.025*cos(j)),(.012,.043,.012),g)
    elif kind=='Water':
        s.part('cup','glass',(0,-.06,0),(.077,.14,.077),g)
        s.part('tube','sea',(0,-.002,0),(.066,.103,.066),g)
    elif kind=='Stone':
        s.part('stone','rock',(0,0,0),(.105,.063,.081),g)
    elif kind=='Frog':
        ball(s,'land',(0,0,0),(.078,.056,.081),g)
        for side in [-1,1]:
            ball(s,'trim',(side*.071,-.031,-.015),(.041,.026,.077),g)
            ball(s,'gold',(side*.042,.047,.045),(.025,)*3,g)
            ball(s,'dark',(side*.042,.049,.064),(.012,)*3,g)
    elif kind=='Snail':
        ball(s,'sand',(0,-.036,0),(.108,.034,.044),g)
        ball(s,'wood',(-.021,.026,0),(.068,.069,.049),g)
        for side in [-1,1]:
            s.part('tube','wood',(.08,.012,side*.022),(.006,.066,.006),g)
            ball(s,'dark',(.08,.045,side*.022),(.011,)*3,g)
    elif kind=='Fungus':
        s.part('tube','sand',(0,.008,0),(.035,.124,.035),g)
        ball(s,'red',(0,.076,0),(.102,.053,.102),g)
        for j in range(5):
            ball(s,'white',(.054*cos(j*1.26),.119,.054*sin(j*1.26)),(.012,.007,.012),g)
    elif kind=='Insect':
        ball(s,'land',(0,0,0),(.091,.032,.030),g)
        for side in [-1,1]:
            for j in range(3):
                ball(s,'wood',((j-1)*.044,-.022,side*.037),(.011,.012,.043),g)
    elif kind=='Snake':
        for j in range(11):
            ball(s,'trim',((j-5)*.022,0,.036*sin(j*.65)),(.034,.028,.029),g)
    else:
        s.box(None,(0,0,0),(.16,.035,.035),'gold',g)
        s.part('peak','gold',(.083,0,0),(.052,.085,.052),g,angle=-pi/2,axis=(0,0,1))


def pond(s):
    ball(s,'sea',(0,.092,-.31),(1.32,.027,.36),name='Pool')
    for i in range(13):
        s.part('stone','sand',(-1.2+i*.20,.106,-.60+.054*cos(i)),(.088,.033,.057))


def bins(s,names):
    for i,name in enumerate(names):
        x=(i-(len(names)-1)/2)*.87
        pad(s,name,x,-.20,.70,.38,.142)
        for side in [-1,1]:
            s.box(None,(side*.34,.036,0),(.02,.08,.38),'wood',name)
        s.box(None,(0,.037,-.18),(.67,.08,.02),'wood',name)


def components(s):
    pond(s)
    bins(s,['Abiotic','Biotic'])
    ball(s,'gold',(-1.19,.38,-.48),(.085,)*3)
    for g in homes(s,['Water','Stone','Grass','Frog']):
        specimen(s,g,g)
    for name,x in [('Grass',.89),('Frog',1.13),('Stone',-.93)]:
        g=s.group('Wild'+name,(x,.15,-.41))
        specimen(s,g,name)


def roles(s):
    pond(s)
    bins(s,['Producer','Consumer','Decomposer'])
    for g in homes(s,['Reed','Snail','Fungus']):
        specimen(s,g,g)


def food(s):
    for i in range(4):
        pad(s,'Stage'+str(i),(i-1.5)*.73,-.15,.39)
        if i<3: pad(s,'Link'+str(i),(i-1)*.73,-.15,.21,.13)
    g=s.group('Branch',(0,0,0))
    for a,b in [((-1.095,-.15),(-.36,-.56)),((-.36,-.56),(.365,-.15))]:
        line(s,a,b,'gold',g)
        dx,dz=b[0]-a[0],b[1]-a[1]
        angle=atan2(dz,dx)
        tip=(a[0]+dx*.70,a[1]+dz*.70)
        for side in (-1,1):
            line(s,tip,(tip[0]-.08*cos(angle+side*.5),tip[1]-.08*sin(angle+side*.5)),'gold',g)
    for side in [-1,1]:
        ball(s,'pink',(-.36+side*.047,.153,-.56),(.053,.018,.063),g)
    for g in homes(s,['Grass','Insect','Frog','Snake','Arrow0','Arrow1','Arrow2']):
        specimen(s,g,g)


def protection(s):
    pond(s)
    for i,name in enumerate(['Bank','Drain','Gate']):
        pad(s,name,(i-1)*.91,-.22,.56,.31,.15)
    reeds=s.group('BankReeds',(-.91,.15,-.41))
    specimen(s,reeds,'Reed')
    for i in range(6):
        ball(s,'mud',(-1.14+.08*i,.155,-.28+.05*cos(i)),(.038,.009,.06))
    g=s.group('Litter',(0,.16,-.40))
    for i in range(7):
        s.box(None,((i-3)*.063,.025*sin(i)**2,.044*cos(i)),(.065,.037,.048),['red','white'][i%2],g,tilt=i*.27)
    for g in homes(s,['Deck','Bin','Sign']):
        if g=='Deck':
            for j in range(6):
                s.box(None,((j-2.5)*.052,0,0),(.049,.054,.16),'wood',g)
        elif g=='Sign':
            s.box(None,(0,.062,0),(.029,.21,.034),'wood',g)
            s.box(None,(0,.16,0),(.22,.11,.028),'gold',g)
            s.box(None,(0,.16,.017),(.13,.022,.009),'trim',g)
        else:
            for i,color in enumerate(['trim','sea']):
                s.part('cup',color,((i-.5)*.12,-.036,0),(.058,.15,.055),g)


EXHIBITS={
    'sky-moon-surface':surface,'sky-moon-calendar':calendar,'sky-planet-map':planets,
    'sky-polaris-route':polaris,'eco-pond-components':components,'eco-pond-roles':roles,
    'eco-pond-food-web':food,'eco-pond-protection':protection,
}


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
