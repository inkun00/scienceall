"""Build the five Y-up climate exhibits with Python or Blender 4.5."""
import sys
from math import pi
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_g4_2_a_models import Exhibit, ROOT, ball, homes, pad, write_glb


def trays(s, names):
    for x, name in zip((-.67, .67), names):
        pad(s, name, x, -.03, 1.16, .32, .13)
        for side in (-1, 1):
            s.box(None, (side*.57, .035, 0), (.02, .07, .32), 'wood', name)
        s.box(None, (0, .035, -.15), (1.16, .07, .02), 'wood', name)


def tile(s, g, color='white'):
    s.box(None, (0, 0, 0), (.28, .036, .18), color, g)


def records(s):
    trays(s, ['Weather', 'Climate'])
    for i, g in enumerate(homes(s, ['Diary', 'Early', 'Middle', 'Late'])):
        tile(s, g)
        if i == 0:
            ball(s, 'rock', (0, .04, -.02), (.08, .035, .038), g)
            for j in range(3):
                s.box(None, ((j-1)*.04, .021, .05), (.009, .007, .03), 'sea', g)
        else:
            for j in range(10):
                year = 10*(i-1)+j
                temp = 12.6+.05*year+[0, .24, -.12, .08, -.2][year % 5]
                height = (temp-12)*.12
                s.box(None, ((j-4.5)*.026, .018+height/2, 0),
                      (.022, height, .09), ['sea', 'gold', 'red'][i-1], g)


def vehicle(s, g, bus=False):
    width = .25 if bus else .21
    s.box(None, (0, .063, 0), (width, .068, .11), 'gold' if bus else 'red', g)
    s.box(None, (0, .12, 0), (width*(.95 if bus else .63), .055, .098), 'sea', g)
    for x in (-.07, .07):
        for z in (-.055, .055):
            s.part('tube', 'dark', (x, .039, z), (.034, .021, .034), g, angle=pi/2, axis=(1, 0, 0))


def industry(s, g, kind):
    if kind == 'Car':
        vehicle(s, g)
    elif kind == 'Plant':
        s.box(None, (0, .073, 0), (.21, .11, .14), 'rock', g)
        for x in (-.068, .052):
            s.part('tube', 'wood', (x, .18, 0), (.027, .16, .027), g)
            s.part('tube', 'white', (x, .236, 0), (.028, .025, .028), g)
    else:
        for x, z in [(-.075, .02), (0, -.04), (.078, .025)]:
            s.part('tube', 'wood', (x, .07, z), (.014, .10, .014), g)
            s.part('peak', 'land', (x, .105, z), (.055, .14, .055), g)


def activities(s):
    trays(s, ['Increase', 'Decrease'])
    for i, g in enumerate(homes(s, ['Car', 'Forest', 'Plant'])):
        tile(s, g)
        industry(s, g, g)
        site = s.group('Site'+g, ((i-1)*.82, .10, -.49))
        s.box(None, (0, 0, 0), (.54, .036, .34), 'land' if g == 'Forest' else 'sand', site)
        industry(s, site, g)
    probe = s.group('Probe', (-1.22, .16, .19))
    s.box(None, (0, .02, 0), (.14, .066, .18), 'gold', probe)
    s.box(None, (0, .056, 0), (.095, .012, .09), 'navy', probe)
    s.box(None, (0, .02, -.145), (.024, .024, .12), 'rock', probe)


def building(s, g, z, roof):
    s.box(None, (0, .086, z), (.25, .17, .16), 'white', g)
    s.box(None, (0, .18, z), (.29, .034, .20), roof, g)
    s.box(None, (0, .053, z+.082), (.053, .105, .009), 'wood', g)
    for x in (-.083, .083):
        s.box(None, (x, .11, z+.082), (.044, .047, .01), 'sea', g)


def sea(s):
    for i, (name, cm) in enumerate([('Walk', 3), ('House', 7), ('Hall', 12)]):
        height = .025*cm
        g = s.group(name, ((i-1)*.80, .08+height, -.19))
        s.box(None, (0, -height/2, -.05), (.72, height, .54), ['sand', 'wood', 'land'][i], g)
        if i:
            building(s, g, -.19, 'red' if i == 1 else 'trim')
        else:
            for j in range(8):
                s.box(None, ((j-3.5)*.077, .009, -.17), (.073, .018, .14), 'wood', g)
    s.box('Water', (0, .081, -.22), (2.68, .002, .81), 'water')
    for x in (-1.35, 1.35):
        s.box(None, (x, .26, -.22), (.012, .36, .83), 'glass')
    s.box(None, (0, .26, -.63), (2.70, .36, .012), 'glass')
    s.box(None, (0, .26, .19), (2.70, .36, .012), 'air')
    s.box(None, (0, .105, .283), (1.12, .027, .035), 'rock')
    slider = s.group('Slider', (-.54, .14, .283))
    s.box(None, (0, 0, 0), (.105, .065, .08), 'gold', slider)
    glacier = s.group('Glacier', (-1.14, .17, -.43))
    for j in range(3):
        s.part('peak', 'white', (j*.06, 0, 0), (.065, .16+j*.024, .07), glacier)
    for i, g in enumerate(homes(s, ['First', 'Second', 'Third'])):
        s.part('tube', 'wood', (0, .10, 0), (.012, .25, .012), g)
        s.box(None, (.055, .19, 0), (.11, .075, .018), ['sea', 'gold', 'red'][i], g)
        for j in range(i+1):
            s.box(None, (.024+j*.029, .19, .01), (.012, .043, .004), 'white', g)


def impacts(s):
    for i, name in enumerate(['Pond', 'Roof', 'Field']):
        pad(s, name, (i-1)*.88, -.10, .73, .40, .13)
        if name == 'Pond':
            ball(s, 'mud', (0, .02, -.21), (.28, .035, .13), name)
            ball(s, 'water', (-.05, .052, -.21), (.115, .009, .063), name)
        elif name == 'Roof':
            building(s, name, -.22, 'red')
        else:
            for j in range(7):
                x = (j-3)*.079
                s.box(None, (x, .058, -.20), (.016, .115, .016), 'wood', name, tilt=.28)
                ball(s, 'sand', (x+.025, .096, -.2), (.041, .015, .024), name)
    for g in homes(s, ['Harvest', 'Habitat', 'Health']):
        tile(s, g)
        if g == 'Health':
            for size in [(.13, .014, .034), (.034, .014, .13)]:
                s.box(None, (0, .027, 0), size, 'red', g)
        elif g == 'Habitat':
            ball(s, 'sea', (0, .051, 0), (.08, .034, .04), g)
            s.part('peak', 'trim', (-.074, .054, 0), (.037, .054, .035), g, angle=-pi/2, axis=(0,0,1))
        else:
            for j in range(4):
                ball(s, 'gold', ((j-1.5)*.048, .046, 0), (.022, .028, .048), g)


def plan(s):
    trays(s, ['Energy', 'Heat'])
    for g in homes(s, ['Bus', 'Shade', 'Power', 'Shelter']):
        tile(s, g)
        if g == 'Bus':
            vehicle(s, g, True)
        elif g == 'Shelter':
            building(s, g, 0, 'trim')
        elif g == 'Shade':
            s.part('tube', 'wood', (0, .105, 0), (.014, .17, .014), g)
            s.part('peak', 'gold', (0, .18, 0), (.135, .057, .088), g)
        else:
            s.part('tube', 'rock', (0, .05, 0), (.035, .065, .035), g)
            ball(s, 'gold', (0, .115, 0), (.055, .061, .055), g)


def build():
    try:
        import bpy
    except ModuleNotFoundError:
        bpy = None
    for key, make in [('records', records), ('human-activities', activities),
                      ('rising-sea', sea), ('impacts', impacts), ('plan', plan)]:
        scene = Exhibit()
        scene.box('Tray', (0, .047, 0), (2.98, .062, 1.50), 'navy')
        make(scene)
        path = ROOT/'public'/'models'/f'g4-climate-{key}.glb'
        write_glb(scene, path)
        if bpy:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path))
            bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True)


if __name__ == '__main__':
    build()
