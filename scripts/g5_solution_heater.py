"""Ceramic laboratory hotplate, with a rotary control on the sloped apron."""
from math import sin, cos, pi
from build_g3_earth_sea_models import SHAPES, revolve

HEATER_MATERIALS = {
    'enamel': (.036,.183,.32,1,.24,.35),
    'ceramic': (.77,.73,.66,1,.06,.39),
    'phenolic': (.014,.023,.033,1,.04,.41),
    'nickel': (.53,.62,.65,1,.43,.23),
    'scaleRed': (.90,.065,.026,1,.04,.37),
    'scaleBlue': (.019,.49,.83,1,.04,.37),
}


def casing():
    """Rounded horizontal sections with a rising rear and sloped front."""
    rings, faces = [], []
    for y,front,inset in [(.089,.383,.008),(.097,.391,0),(.105,.391,0),
                          (.176,.196,0),(.180,.185,.006)]:
        loop = []
        for i,(sx,sz) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for k in range(7):
                a = (i+k/6)*pi/2
                x = sx*(.41-inset)+.04*cos(a)
                z = (front-.04 if sz>0 else -.55+inset)+.04*sin(a)
                loop.append((x,y,z))
        rings.append(loop)
    for a,b in zip(rings,rings[1:]):
        for i in range(len(a)):
            faces.extend([(a[i-1],b[i-1],b[i]),(a[i-1],b[i],a[i])])
    for loop in [rings[0],rings[-1][::-1]]:
        for i in range(1,len(loop)-1):
            faces.append((loop[0],loop[i],loop[i+1]))
    return faces


def hotplate(s):
    SHAPES['heaterCase'] = casing()
    SHAPES['ceramicDisc'] = revolve([(0,0),(.347,0),(.35,.003),(.35,.014),
                                     (.347,.017),(0,.017)],64)
    SHAPES['knob'] = revolve([(0,0),(.052,0),(.052,.009),(.073,.009),
                              (.077,.014),(.077,.058),(.069,.065),(0,.065)],48)
    bezel = revolve([(.082,0),(.133,0),(.131,.031),(.127,.036),(.082,.036),(.082,0)],48)
    SHAPES['dialBezel'] = [tuple((x,y,min(z,.086)) for x,y,z in tri) for tri in bezel]
    unit = (1,1,1)
    for x in (-.36,.36):
        for z in (-.48,.29):
            s.part('tube','phenolic',(x,.084,z),(.042,.012,.042))
    s.part('heaterCase','enamel',(0,0,0),unit,name='Hotplate')
    s.part('tube','phenolic',(0,.182,-.2),(.359,.008,.359))
    s.part('ceramicDisc','ceramic',(0,.186,-.2),unit,name='HeatingSurface')
    for x in (-.45,.45):
        for i in range(8):
            s.box(None,(x,.134,-.41+i*.044),(.003,.039,.012),'phenolic')

    # Fixed scale and rotating grip share the same spindle.
    pivot = (.20,.143,.312)
    pitch = pi/9
    apron = s.part(None,None,pivot,unit,name='HeatPanel',angle=pitch,axis=(1,0,0))
    s.box(None,(-.20,-.005,-.022),(.806,.009,.206),'phenolic',apron)
    s.box('HeatDisplay',(-.368,.000,-.022),(.35,.006,.139),'nickel',apron)
    scale = s.part('dialBezel','phenolic',(0,0,0),unit,apron,'HeatScale')
    for i in range(13):
        a = pi*i/12
        col = 'scaleBlue' if i==0 else 'scaleRed' if i==12 else 'ceramic'
        size = (.032,.002,.014) if i in (0,12) else (.023 if i%2==0 else .013,.002,.006)
        s.part('box',col,(-.111*cos(a),.0365,-.111*sin(a)),size,scale,angle=-a)
    knob = s.part(None,None,pivot,unit,name='Heat',angle=pitch,axis=(1,0,0))
    s.part('knob','phenolic',(0,0,0),unit,knob)
    for i in range(16):
        a = 2*pi*i/16
        s.part('box','phenolic',(.076*cos(a),.037,.076*sin(a)),(.009,.043,.014),knob,angle=-a)
    s.part('tube','nickel',(0,.065,0),(.062,.003,.062),knob)
    s.box('DialIndex',(-.04,.067,0),(.048,.002,.015),'scaleRed',knob)


def thermometer(s):
    g = s.group('Thermometer',(.208,0,-.012),'Beaker0')
    s.part('tube','glass',(0,.397,0),(.025,.652,.025),g)
    s.box(None,(0,.407,-.011),(.034,.623,.006),'ceramic',g)
    s.part('ball','scaleRed',(0,.083,0),(.015,.021,.015),g)
    s.part('tube','scaleRed',(0,.22,0),(.007,.28,.007),g,'Mercury')
    for i in range(13):
        s.box(None,(.014,.36+.025*i,.009),(.019 if i%2==0 else .009,.003,.002),'phenolic',g)
    s.part('tube','scaleRed',(0,.725,0),(.026,.018,.026),g)
    # Rim clip holds the bulb in the water as the beaker moves.
    s.box(None,(.052,.523,0),(.114,.014,.021),'nickel',g)
    s.box(None,(.103,.495,0),(.012,.064,.021),'nickel',g)
