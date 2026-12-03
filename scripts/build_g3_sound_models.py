"""Generate Y-up exhibits with plain Python or Blender 4.5 (-b -P)."""
from math import sin, cos, pi
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g3_earth_sea_models import ROOT, Scene, write_glb


def bars(s, x, z):
    s.part('box','wood',(x,.14,z),(.70,.16,.43))
    for i, color in enumerate(('red','gold','sea')):
        p = s.group(f'Bar{i}',(x+(i-1)*.22,.25,z))
        length = .35+i*.13
        s.part('box',color,(0,0,0),(.16,.05,length),p)
        for end in (-1,1):
            s.part('tube','white',(0,.03,end*.29*length),(.016,.012,.016),p)


def vibrate(s):
    x,z = -.91,-.16
    s.part('tube','red',(x,.25,z),(.36,.37,.36))
    for i in range(12):
        a = i*pi/6
        s.part('tube','gold',(x+.356*cos(a),.25,z+.356*sin(a)),(.012,.36,.012))
    s.part('ring','gold',(x,.43,z),(.35,.16,.35))
    s.part('tube','sand',(x,.44,z),(.34,.024,.34),name='Skin')
    for i in range(12):
        r = .065+.012*i
        s.part('ball','white',(x+r*cos(i*2.4),.47,z+r*sin(i*2.4)),(.026,.016,.018),name=f'Rice{i}')
    bars(s,0,z)
    s.part('box','wood',(.94,.19,z),(.72,.24,.48))
    s.part('tube','dark',(.94,.318,z),(.15,.012,.15))
    for i in range(3):
        s.part('ball','gold',(.94,.345,z+(i-1)*.115),(.34,.014,.012),name=f'String{i}')
    p = s.group('Mallet',(-.35,.145,.51))
    s.part('box','wood',(.20,0,0),(.43,.048,.048),p)
    s.part('ball','red',(0,0,0),(.085,.085,.085),p)


def ruler(s):
    s.part('box','wood',(-.76,.27,.08),(.84,.42,.51))
    s.part('box','trim',(-.52,.545,.08),(.31,.105,.40))
    s.part('tube','gold',(-.52,.645,.08),(.07,.10,.07))
    root = s.group('Ruler',(-.365,.50,.08))
    for i in range(12):
        p = s.group(f'Section{i}',((i+.5)/12,0,0),root)
        s.part('box','sea',(0,0,0),(1.003/12,.028,.21),p)
        s.part('box','white',(-.029,.016,-.061),(.008,.006,.08 if i%3==0 else .045),p)


def volume(s):
    ruler(s)
    s.part('box','navy',(1.09,.40,-.30),(.27,.68,.12))
    for i in range(8):
        s.part('box','land' if i<5 else 'gold',(1.09,.12+i*.077,-.224),(.18,.05,.025),name=f'Lamp{i}')
    for i in range(3):
        s.part('ring','sea',(.35,.091+i*.01,.08),(.20,.07,.20),name=f'Wave{i}')


def pitch(s):
    ruler(s)
    bars(s,.90,-.35)


def speaker(s,x,z):
    p = s.group(f'Speaker{len(s.nodes)}',(x,.30,z))
    s.part('box','navy',(0,0,0),(.32,.46,.20),p)
    for y,r in ((-.075,.103),(.12,.049)):
        s.part('ball','trim',(0,y,.108),(r,r,.025),p)
        s.part('ball','dark',(0,y,.13),(r*.45,r*.45,.022),p)


def medium(s):
    for i,key in enumerate(('Wood','Water','Air')):
        x = (i-1)*.90
        speaker(s,x,-.49)
        if i==0:
            for dx in (-.24,.24):
                s.part('box','wood',(x+dx,.17,.08),(.09,.22,.47))
            s.part('box','sand',(x,.32,.08),(.68,.10,.55))
        elif i==1:
            s.part('box','water',(x,.22,.08),(.59,.30,.50))
            for dx in (-.32,.32):
                s.part('box','glass',(x+dx,.28,.08),(.025,.44,.56))
            for dz in (-.27,.27):
                s.part('box','glass',(x,.28,.08+dz),(.63,.44,.02))
        else:
            for dz in (-.17,.06,.29):
                s.part('ring','sea',(x,.30,dz),(.23,.13,.23),angle=pi/2,axis=(1,0,0))
        s.group('Site'+key,(x,.37 if i<2 else .30,.08))
    p = s.group('Probe',(0,.14,.57))
    s.part('tube','trim',(0,0,0),(.083,.048,.083),p)
    s.part('box','gold',(.13,.045,0),(.25,.067,.08),p)
    s.part('box','navy',(.24,.07,0),(.13,.09,.12),p)


def noise(s):
    speaker(s,-.88,-.36)
    s.part('box','sand',(0,.38,-.68),(2.64,.64,.055))
    s.part('box','wood',(0,.075,-.30),(.21,.045,.56),name='Slot')
    for x in (-.085,.085):
        s.part('box','trim',(x,.113,-.30),(.035,.06,.56))
    s.part('box','navy',(.91,.35,-.34),(.30,.58,.16))
    s.part('box','land',(.91,.35,-.245),(.15,.49,.025),name='Meter')
    for i,(key,color) in enumerate(zip(('Empty','Foam','Mat','Curtain'),('sand','trim','rock','red'))):
        p = s.group('Panel'+key,((i-1.5)*.65,.35,.43))
        for end in (-1,1):
            s.part('box','wood',(0,end*.26,0),(.084,.036,.45),p)
            s.part('box','wood',(0,0,end*.21),(.084,.52,.032),p)
        if key!='Empty':
            s.part('box',color,(0,0,0),(.055,.49,.395),p)
            for j in range(6):
                s.part('ball',color,(.026,0,(j-2.5)*.065),(.03,.236,.029),p)


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy = None
    for make in (vibrate,volume,pitch,medium,noise):
        scene = Scene()
        scene.part('box','navy',(0,.035,0),(2.94,.05,1.48),name='Tray')
        make(scene)
        stem = 'g3-sound-'+make.__name__
        path = ROOT/'public'/'models'/(stem+'.glb')
        path.parent.mkdir(parents=True,exist_ok=True)
        write_glb(scene,path)
        if bpy:
            from mathutils import Vector
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True)
            preview = ROOT/'models'/'previews'
            preview.mkdir(parents=True,exist_ok=True)
            bpy.ops.object.camera_add(location=(1.2,-4.1,2.9))
            cam = bpy.context.object
            cam.rotation_euler = (Vector((0,0,.25))-cam.location).to_track_quat('-Z','Y').to_euler()
            cam.data.type,cam.data.ortho_scale = 'ORTHO',3.7
            render = bpy.context.scene
            render.camera = cam
            for loc in [(2,-3,4),(-2,1,3)]:
                bpy.ops.object.light_add(type='AREA',location=loc)
                lamp = bpy.context.object
                lamp.rotation_euler = (-lamp.location).to_track_quat('-Z','Y').to_euler()
                lamp.data.energy,lamp.data.size = 340,3
            render.render.resolution_x,render.render.resolution_y = 840,500
            render.render.filepath = str(preview/(stem+'.png'))
            bpy.ops.wm.save_as_mainfile(filepath=str(preview.parent/(stem+'.blend')))
            bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    build()
