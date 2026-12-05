"""Needleless 40 mL syringe and sealed indicator for the dilution station."""
from math import cos, dist, hypot, pi, sin
from build_g3_earth_sea_models import SHAPES, revolve
from g5_solution_glass import band, bridge, O, UNIT


SYRINGE_MATERIALS = {
    'polypropylene': (.66, .84, .93, .16, 0, .18),
    'cleanWater': (.034, .59, .81, .56, 0, .18),
    'porcelain': (.78, .84, .85, 1, .06, .29),
    'lagoonGrip': (.003, .33, .44, 1, .02, .39),
    'syringeInk': (.006, .025, .037, 1, 0, .62),
    'rubber': (.025, .039, .05, 1, 0, .65),
    'indicator': (.97, .094, .014, 1, 0, .21),
    'clearHose': (.34, .74, .87, .41, .06, .16),
    'sourceWater': (.043, .56, .85, .29, .02, .16),
}


def markings():
    """Wrap 2 mL ticks and 10 mL numerals onto the curved barrel."""
    faces = []

    def point(x, h):
        a = .62 + h/.084
        return x, .084*sin(a), .084*cos(a)

    def stroke(x, h, width, height):
        # Subdivide to keep long vertical strokes outside the barrel.
        steps = 1 + int(height/.010)
        for i in range(steps):
            lo, hi = h+height*i/steps, h+height*(i+1)/steps
            a, b = point(x,lo), point(x+width,lo)
            c, d = point(x+width,hi), point(x,hi)
            faces.extend(((a,b,c), (a,c,d)))

    segments = [
        (0,.021,.016,.004), (.012,.012,.004,.010), (.012,0,.004,.012),
        (0,0,.016,.004), (0,0,.004,.012), (0,.012,.004,.010), (0,.011,.016,.004)
    ]
    digits = ('012345','12','01643','01623','5612')
    for ml in range(0,41,2):
        x = .237 + .42*ml/40
        major = ml%10 == 0
        w = .005 if major else .003
        stroke(x-w/2, -.036, w, .043 if major else .024)
        if major and ml:
            # Keep the final numeral clear of the barrel flange and seal.
            for j, digit in enumerate(str(ml)):
                for n in digits[int(digit)]:
                    dx,dy,width,height = segments[int(n)]
                    stroke(x-.040+j*.021+dx, .014+dy, width, height)
    # mL, above the first interval
    for x in (.248,.257,.266):
        stroke(x, .014, .0035, .016)
    stroke(.248, .027, .021, .0035)
    stroke(.274, .014, .0035, .024)
    stroke(.274, .014, .012, .0035)
    return faces


def source_beaker(s):
    g = s.group('SourceBeaker',(-.95,.085,-.395))
    # Reuse the receiving beaker's glass, with marks measured from the
    # inner floor so the full 160 mL and each remaining dose align.
    for name,mat in [('Wall','Borosilicate'),('Lip','PolishedEdge'),
                     ('Heel','PolishedEdge'),('Highlights','GlassGlint')]:
        s.part('Griffin'+name,mat,O,UNIT,g,g+name)
    SHAPES['sourceWater'] = revolve([(0,0),(.264,0),(.264,.412),(0,.412)],64)
    s.part('sourceWater','sourceWater',(0,.020,0),UNIT,g,'SourceWater')
    ticks = []

    def ink(x,y,w,h):
        ticks.extend(band(.280,x/.280,(x+w)/.280,y,y+h,1+int(w/.012)))

    segments = [(0,2,1,0),(1,1,0,1),(1,0,0,1),(0,0,1,0),
                (0,0,0,1),(0,1,0,1),(0,1,1,0)]
    digits = {'0':'012345','1':'12','2':'01643','4':'5612','6':'056432','8':'0123456'}
    for ml in range(10,161,10):
        y = .020 + .412*ml/160
        major = ml%40 == 0
        ink(-.095,y-.002,.071 if major else .034,.004)
        if major:
            for i,digit in enumerate(str(ml)):
                for n in digits[digit]:
                    x,h,w,l = segments[int(n)]
                    ink(-.012+i*.027+x*.016,y-.018+h*.016,.004+w*.016,.004+l*.016)
    # mL beside the full mark.
    for x in (.080,.092,.104):
        ink(x,.414,.004,.023)
    ink(.080,.433,.028,.004)
    ink(.116,.414,.004,.035)
    ink(.116,.414,.020,.004)
    SHAPES['sourceScale'] = ticks
    s.part('sourceScale','Graduation',O,UNIT,g,g+'Graduations')


def hose(s,name,points):
    """Round the waypoints and sweep one continuous open tube around them."""
    def mix(a,b,t):
        return tuple(x+(y-x)*t for x,y in zip(a,b))

    def unit(v):
        length = hypot(*v)
        return tuple(x/length for x in v)

    def cross(a,b):
        return tuple(a[i-2]*b[i-1]-a[i-1]*b[i-2] for i in range(3))

    path = [points[0]]
    for a,b,c in zip(points,points[1:],points[2:]):
        reach = min(.44*dist(a,b),(.95 if c == points[-1] else .44)*dist(b,c))
        start,end = mix(b,a,reach/dist(a,b)),mix(b,c,reach/dist(b,c))
        for i in range(9):
            t = i/8
            path.append(mix(mix(start,b,t),mix(b,end,t),t))
    path.append(points[-1])
    rings = []
    side = (0,0,1)
    circle = [(.015*cos(i*pi/6),.015*sin(i*pi/6)) for i in range(12)]
    for a,p,b in zip([path[0]]+path,path,path[1:]+[path[-1]]):
        tangent = unit([y-x for x,y in zip(a,b)])
        up = unit(cross(side,tangent))
        side = cross(tangent,up)
        rings.append([tuple(c+x*u+y*v for c,u,v in zip(p,side,up)) for x,y in circle])
    SHAPES[name] = bridge(rings)
    s.part(name,'clearHose',O,UNIT,name=name)


def plumbing(s):
    source_beaker(s)
    valve = s.group('CheckValve',(.066,.20,.27))
    # Clear T with two check inserts, pointing in from the supply and
    # up to the outlet. The common port connects directly to the Luer tip.
    SHAPES['checkPort'] = revolve([(.016,0),(.027,0),(.027,.039),(.031,.045),
                                  (.031,.067),(.023,.074),(.023,.084),(.016,.084),
                                  (.016,0)],20)
    SHAPES['checkInsert'] = revolve([(.016,-.014),(.005,.014),(.002,.014),
                                    (.013,-.014),(.016,-.014)],20)
    s.part('ball','polypropylene',O,(.029,.029,.029),valve)
    for name,angle in [('SupplyPort',pi/2),('DeliveryPort',0),('SyringePort',-pi/2)]:
        s.part('checkPort','polypropylene',O,UNIT,valve,name,angle,(0,0,1))
    for name,pos,angle in [('SupplyCheck',(-.054,0,0),-pi/2),('DeliveryCheck',(0,.054,0),0)]:
        s.part('checkInsert','lagoonGrip',pos,UNIT,valve,name,angle,(0,0,1))
    pickup = (-.78,.106,-.285)
    outlet = (.17,.620,-.09)
    s.group('SourceInlet',pickup)
    s.group('HoseInlet',(.15,.20,.27))
    s.group('HoseOutlet',outlet)
    hose(s,'InletTube',[pickup,(-.78,.657,-.285),(-.565,.657,-.285),
                        (-.54,.17,-.14),(-.40,.20,.27),(-.010,.20,.27)])
    hose(s,'OutletTube',[(.066,.276,.27),(.066,.365,.27),(.409,.45,.073),
                         (.409,.652,-.09),(.17,.652,-.09),outlet])


def syringe(s):
    fixed = s.group('Syringe', (0,.20,.27))
    piston = s.group('Piston',(1.20,.20,.27))

    def axial(name, profile, mat, parent=fixed, depth=1):
        SHAPES[name] = revolve(profile,32)
        s.part(name,mat,(0,0,0),(1,1,depth),parent,name,-pi/2,(0,0,1))

    def disc(a,b,r,mat,parent=fixed,name=None):
        s.part('tube',mat,((a+b)/2,0,0),(r,b-a,r),parent,name,-pi/2,(0,0,1))

    # The stopper's leading face is .543 behind the thumb, so its entire
    # .42 stroke fits the bore. The neck is hollow and tapers to the hose.
    axial('Barrel',[(.016,.164),(.023,.164),(.028,.205),(.071,.218),
                    (.083,.228),(.083,.708),(.075,.708),(.075,.237),
                    (.016,.222),(.016,.164)],'polypropylene')
    axial('FingerFlange',[(.082,.699),(.093,.699),(.098,.704),(.098,.711),
                          (.093,.715),(.082,.715),(.082,.699)],'porcelain')
    for z in (-.12,.12):
        s.part('tube','porcelain',(.707,0,z),(.046,.016,.044),fixed,angle=-pi/2,axis=(0,0,1))
    disc(.237,.657,.074,'cleanWater',name='SyringeWater')
    s.group('ZeroVolume',(.237,0,0),fixed)
    s.group('SealFace',(-.543,0,0),piston)
    SHAPES['markedVolume'] = markings()
    s.part('markedVolume','syringeInk',(0,0,0),(1,1,1),fixed,'VolumeScale')

    axial('Stopper',[(0,-.543),(.074,-.543),(.074,-.535),(.070,-.531),
                     (.070,-.516),(.074,-.513),(.074,-.507),(0,-.507)],'rubber',piston)
    for w,h in [(.094,.014),(.014,.094)]:
        s.box(None,(-.263,0,0),(.49,h,w),'porcelain',piston)
    axial('Thumb',[(0,-.025),(.099,-.025),(.107,-.019),(.107,.017),
                   (.101,.024),(.080,.024),(.072,.019),(0,.019)],'lagoonGrip',piston)
    disc(.019,.021,.07,'porcelain',piston)

    # Two saddle straps on a low base leave the scale and shaft exposed.
    s.box('SyringeFoot',(.457,-.110,0),(.48,.024,.165),'porcelain',fixed)
    for i,x in enumerate((.230,.687)):
        axial('Cradle'+str(i),[(.083,x-.006),(.098,x-.006),(.098,x+.006),
                               (.083,x+.006),(.083,x-.006)],'lagoonGrip')
        s.box(None,(x,-.094,0),(.020,.022,.10),'lagoonGrip',fixed)
    axial('LuerConnector',[(.013,.144),(.024,.144),(.031,.163),(.031,.182),
                           (.025,.182),(.023,.164),(.013,.164),(.013,.144)],'lagoonGrip')
    plumbing(s)
    # Rim clip grips both sides of the glass and supports the return bend.
    for x in (.220,.287):
        s.box(None,(x,.59,-.09),(.012,.078,.032),'lagoonGrip')
    s.box('RimClip',(.253,.628,-.09),(.079,.018,.032),'lagoonGrip')
    s.part('ring','lagoonGrip',(.253,.652,-.09),(.018,.11,.018),
           angle=-pi/2,axis=(0,0,1))

    # Closed ends and a contrasting welded waist. Outer dimensions match
    # the existing .14 by .068 density indicator in the physics world.
    bead = s.group('Bead',(-.08,.36,-.20))
    SHAPES['sealedBead'] = revolve([(0,-.07),(.022,-.07),(.031,-.065),(.033,-.058),
                                   (.033,.058),(.031,.065),(.022,.07),(0,.07)],24)
    s.part('sealedBead','indicator',(0,0,0),(1,1,1),bead,'DensityBead')
    s.part('tube','porcelain',(0,.013,0),(.034,.014,.034),bead)
