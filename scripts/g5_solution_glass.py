"""Original low-form glassware and digital balance, in bench coordinates (Y up)."""
from math import atan2, cos, sin, pi
from random import Random

from build_g3_earth_sea_models import SHAPES, revolve

MATERIALS = dict(
    Borosilicate=(.64,.89,.96,.067,.05,.12),
    PolishedEdge=(.40,.77,.86,.36,.16,.16),
    GlassGlint=(.94,.99,1,.41,.05,.10),
    ClearRod=(.55,.90,1,.44,.09,.10),
    Graduation=(.016,.10,.15,1,0,.42),
    Solution=(.045,.60,.81,.24,.04,.16),
    Meniscus=(.24,.87,.98,.51,.10,.11),
    Crystals=(.95,.94,.88,1,0,.68),
    SaltPrint=(.01,.28,.42,1,0,.48),
    SugarPrint=(.80,.29,.03,1,0,.48),
    Housing=(.73,.82,.88,1,.08,.38),
    Rubber=(.016,.045,.072,1,.09,.61),
    WeighPan=(.51,.62,.67,1,.44,.28),
    LCD=(.36,.76,.66,1,.01,.38),
)
O = (0,0,0)
UNIT = (1,1,1)


def bridge(rings):
    faces = []
    for a,b in zip(rings,rings[1:]):
        for i in range(len(a)):
            j = (i+1)%len(a)
            faces.extend([(a[i],b[i],b[j]),(a[i],b[j],a[j])])
    return faces


def band(r, a, b, bottom, top, segments=6):
    """Curved enamel strokes on the outside surface."""
    def point(i,y):
        t = a+(b-a)*i/segments
        return (r*sin(t),y,r*cos(t))
    faces = []
    for i in range(segments):
        p,q,u,v = point(i,bottom),point(i+1,bottom),point(i,top),point(i+1,top)
        faces.extend([(p,q,u),(q,v,u)])
    return faces


def glass(s, parent, beaker):
    r,h,t = (.279,.51,.014) if beaker else (.150,.21,.008)
    steps = 64 if beaker else 40
    def profile(points):
        def vertex(i,radius,y):
            a = i*2*pi/steps
            # Draw the lip out to the left over a short arc. Keep the lower
            # walls straight so that the liquid and collider stay concentric.
            flare = max(0,1-abs(a-pi)/.36)**1.3 * max(0,1-(h-y)/.07) if beaker else 0
            return ((radius+.057*flare)*cos(a),y-.012*flare,(radius+.057*flare)*sin(a))
        return bridge([[vertex(i,*p) for i in range(steps)] for p in points])

    def add(name,color,faces):
        shape = ('Griffin' if beaker else 'Cup')+name
        SHAPES[shape] = faces
        s.part(shape,color,O,UNIT,parent,parent+name)

    floor = .020 if beaker else .016
    add('Wall','Borosilicate',profile([
        (0,0),(r-.014,0),(r,.014),(r,h-.07),(r,h-.010),
        (r-t,h-.01),(r-t,h-.07),(r-t,floor),(0,floor)]))
    add('Lip','PolishedEdge',profile([
        (r,h-.01),(r+.004,h-.008),(r+.004,h-.003),(r,h),
        (r-t,h),(r-t-.002,h-.004),(r-t,h-.01)]))
    add('Heel','PolishedEdge',profile([(r-.013,0),(r+.001,.014),(r+.001,.019)]))
    glints = []
    for a,w in ((1.0,.08),(.90,.018),(-1.25,.041),(2.36,.064)):
        glints.extend(band(r+.0005,a,a+w,.031,h-.029,2))
    add('Highlights','GlassGlint',glints)
    ticks = []
    for j in range(1,18 if beaker else 8):
        y = .027*j if beaker else .026*j
        major = j%5==0 if beaker else j%2==0
        start = -.83 if beaker else -1.18
        ticks.extend(band(r+.001,start,start+(.39 if major else .19),y-.002,y+.002))
    add('Graduations','Graduation',ticks)


def beaker(s,i,x,base,level):
    g = s.group('Beaker'+str(i),(x,base,-.2))
    glass(s,g,True)
    SHAPES['fluid'] = revolve([(0,-.5),(1,-.5),(1,.5),(0,.5)],64)
    SHAPES['meniscus'] = revolve([(.264,-.003),(.264,.004),(.259,.001),(.255,0)],64)
    s.part('fluid','Solution',(0,(level+.02)/2,0),(.264,level-.02,.264),g,'Liquid'+str(i))
    s.part('meniscus','Meniscus',(0,level,0),UNIT,g,'Surface'+str(i))
    return g


def solute_cup(s,name,x):
    g = s.group(name,(x,.08,.43))
    glass(s,g,False)
    SHAPES['label'] = band(.152,-.68,.68,.060,.146,16)
    s.part('label',name+'Print',O,UNIT,g,name+'Label')
    # Uneven facets on a gently heaped surface. The fill scales from its base.
    rng = Random(8)
    rings = [[(0,-.5,0)]*40]
    for j in range(10,-1,-1):
        ring = []
        for i in range(40):
            a = i*pi/20
            r = min(j/9,1)
            y = -.5 if j==10 else .57-.23*r*r + (rng.uniform(-.036,.036) if j else 0)
            ring.append((r*cos(a),y,r*sin(a)))
        rings.append(ring)
    SHAPES['mound'] = bridge(rings)
    s.part('mound','Crystals',(0,.086,0),(.141,.14,.141),g,name+'Fill')


def stirrer(s,pair):
    g = s.group('Rod',(0 if pair else .9,.10,.48))
    # Rounded ends on the same axis as the cylinder used by Rapier.
    axis = s.part(None,None,(0,.025,-.015),UNIT,g,'RodAxis',atan2(.41,.05),(1,0,0))
    profile = [(.022*cos(a*pi/6),y+.022*sin(a*pi/6))
               for y,indices in ((-.184,range(-3,1)),(.184,range(4))) for a in indices]
    SHAPES['rod'] = revolve(profile,24)
    s.part('rod','ClearRod',O,UNIT,axis,'GlassRod')
    SHAPES['rodGlint'] = band(.0222,2.75,3.1,-.18,.18)+band(.0222,.01,.25,-.17,.17)
    s.part('rodGlint','GlassGlint',O,UNIT,axis,'RodHighlight')


def balance(s):
    g = s.group('Balance',O)
    def outline(width,back,front,y):
        r = .065
        corners = [(width-r,front-r),(-width+r,front-r),(-width+r,back+r),(width-r,back+r)]
        return [(x+r*cos((i+j/5)*pi/2),y,z+r*sin((i+j/5)*pi/2))
                for i,(x,z) in enumerate(corners) for j in range(6)]
    shell = [outline(.438,-.58,.247,.093),outline(.45,-.595,.255,.104),
             outline(.45,-.595,.14,.176),outline(.444,-.589,.133,.179)]
    SHAPES['balance'] = bridge([[(0,.093,0)]*24,*shell,[(0,.179,0)]*24])
    s.part('balance','Housing',O,UNIT,g,'BalanceHousing')
    for x in (-.32,.32):
        for z in (-.46,.09):
            s.part('tube','Rubber',(x,.086,z),(.058,.016,.058),g)
    s.part('tube','Rubber',(0,.184,-.2),(.319,.011,.319),g)
    SHAPES['pan'] = revolve([(0,.188),(.335,.188),(.34,.191),(.34,.2),(.336,.203),(0,.203)],64)
    s.part('pan','WeighPan',(0,0,-.2),UNIT,g,'WeighPan')
    face = s.part(None,None,(0,.14,.1975),UNIT,g,'BalanceFace',-atan2(.115,.072),(1,0,0))
    s.box('BalancePanel',(0,0,.002),(.72,.118,.006),'Rubber',face)
    s.box('BalanceDisplay',(0,0,.006),(.416,.093,.004),'LCD',face)
    for x,c in ((-.29,'SaltPrint'),(.29,'Housing')):
        s.part('tube',c,(x,0,.009),(.034,.009,.034),face,angle=pi/2,axis=(1,0,0))
