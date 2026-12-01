"""Build the editable air lift and its browser model with Blender's Python API."""

from math import pi
from pathlib import Path

import bpy
from mathutils import Vector

from build_gas_model import block, cylinder, group, join_parts, material, tube


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "models" / "gas-lift.blend"
ASSET = ROOT / "public" / "models" / "gas-lift.glb"
LEFT = -1.39
RIGHT = 1.39
FLOOR = .30
INPUT_START = 1.46
OUTPUT_START = .52
OUTPUT_TRAVEL = .78
PLATFORM_OFFSET = .94
TARGET = OUTPUT_START + OUTPUT_TRAVEL * .75 + PLATFORM_OFFSET


def pipe(name, start, end, radius, finish, parent, segments=28):
    start, end = Vector(start), Vector(end)
    part = cylinder(name, radius, (end - start).length, (start + end) / 2, finish, parent, segments)
    part.rotation_euler = (end - start).to_track_quat("Z", "Y").to_euler()
    return part


def hardware(finish, dark, root):
    parts = []
    for x in (-2.23, 2.23):
        for y in (-.82, .82):
            cylinder("Rubber foot", .16, .13, (x, y, -.185), dark, root, 24)
            parts.append(cylinder("Base hex fastener", .054, .033, (x, y, .075), finish, root, 6))
    join_parts("Base fasteners", parts)


def column(name, x, outer, floor, top, housing, rim, bolts, glass, root):
    cylinder(f"{name} billet", outer + .19, .17, (x, 0, .16), housing, root)
    for begin, end, radius in ((floor - .04, floor + .04, outer + .05), (top - .055, top + .025, outer + .05)):
        ring = tube(f"{name} end cap", radius, outer - .012, begin, end, rim, root, 42)
        ring.location.x = x
    wall = tube(f"{name}Glass", outer, outer - .02, floor, top, glass, root, 48)
    wall.location.x = x
    for side in (-1, 1):
        block(f"{name} external rib", (.078, .10, top - floor), (x + side * outer, .33, (top + floor) / 2), housing, root, .017)
    for side in (-1, 1):
        cylinder(f"{name} mounting bolt", .054, .047, (x + side * (outer + .09), -.32, .26), bolts, root, 6)


def ticks(name, x, z0, z1, count, rail, marks, root):
    block(f"{name} ruler", (.14, .09, z1 - z0 + .10), (x, -.31, (z0 + z1) / 2), rail, root, .012)
    pieces = []
    for i in range(count + 1):
        z = z0 + (z1 - z0) * i / count
        length = .102 if i % 3 == 0 else .061
        pieces.append(block("Machined graduation", (length, .013, .012), (x, -.362, z), marks, root))
    join_parts(f"{name} graduations", pieces)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    root = group("Education air lift")
    root["design"] = "Connected air columns, springless syringe input, load platform and repairable union"
    ink = material("Obsidian powder-coated aluminum", (.032, .055, .092), .3)
    body = material("Midnight anodized deck", (.071, .126, .206), .36)
    silver = material("Brushed alloy", (.53, .65, .72), .49, .30)
    dark = material("Graphite rubber", (.025, .029, .037), .02, .78)
    amber = material("Golden inlet paint", (.97, .45, .077), .24, .37)
    orange = material("Orange fault detector", (.92, .098, .035), .13)
    cyan = material("Turquoise outlet paint", (.059, .55, .53), .24)
    chart = material("Pale enamel", (.83, .93, .87), .1)
    glass = material("Transparent cool glass", (.56, .78, .91), .05, .15, .15)
    air = material("Air tint", (.25, .68, .90), 0, .42, .28)
    brass = material("Copper pipe alloy", (.68, .36, .16), .55, .31)
    yellow = material("Yellow freight paint", (.98, .66, .15), .10, .43)
    lime = material("Target and seal indicator", (.50, .88, .27), .08, .38)
    leak = material("Escaping air visualization", (.39, .83, 1), .04, .25)

    block("Deck", (5.15, 2.05, .18), (0, 0, -.038), ink, root, .09)
    block("Anodized face", (4.98, 1.88, .083), (0, 0, .055), body, root, .06)
    block("Front identification band", (4.58, .026, .04), (0, -1.035, -.035), cyan, root, .009)
    hardware(silver, dark, root)
    column("Inlet", LEFT, .481, FLOOR, 1.64, body, amber, silver, glass, root)
    column("Outlet", RIGHT, .379, FLOOR, 1.38, body, cyan, silver, glass, root)
    ticks("Inlet", LEFT - .64, .34, 1.5, 12, body, chart, root)
    ticks("Outlet", RIGHT + .56, .34, 1.26, 10, body, chart, root)

    inlet_air = cylinder("InletAir", .446, 1, (LEFT, 0, 0), air, root, 42)
    outlet_air = cylinder("OutletAir", .350, 1, (RIGHT, 0, 0), air, root, 42)
    inlet = group("InputPiston", root, INPUT_START)
    inlet.location.x = LEFT
    cylinder("Inlet piston", .449, .074, (0, 0, .026), amber, inlet)
    cylinder("Inlet gasket", .455, .044, (0, 0, -.015), dark, inlet)
    cylinder("Inlet shaft", .065, 1.14, (0, 0, .59), silver, inlet, 30)
    block("T push grip", (.80, .36, .135), (0, 0, 1.19), amber, inlet, .055)
    block("Fluted grip top", (.61, .25, .022), (0, 0, 1.265), dark, inlet, .021)
    grip_grooves = [block("Grip inset", (.035, .185, .019), (index * .075, 0, 1.281), silver, inlet, .005) for index in range(-3, 4)]
    join_parts("Input grip insets", grip_grooves)

    outlet = group("OutputPiston", root, OUTPUT_START)
    outlet.location.x = RIGHT
    cylinder("Outlet piston", .352, .071, (0, 0, .02), cyan, outlet)
    cylinder("Outlet gasket", .357, .036, (0, 0, -.015), dark, outlet)
    cylinder("Outlet shaft", .063, .86, (0, 0, .45), silver, outlet, 30)
    block("Freight platform", (1.25, .92, .106), (0, -.007, PLATFORM_OFFSET), cyan, outlet, .06)
    for x in (-.53, .53):
        block("Raised platform edge", (.075, .86, .061), (x, 0, PLATFORM_OFFSET + .072), body, outlet, .015)
    crate = group("FreightCrate", outlet, PLATFORM_OFFSET + .073)
    block("Lidded freight case", (.82, .60, .47), (0, 0, .24), yellow, crate, .049)
    block("Freight case lid", (.84, .62, .084), (0, 0, .465), amber, crate, .025)
    for x in (-.24, .24):
        block("Cargo tie-down", (.075, .635, .12), (x, 0, .478), dark, crate, .017)
    block("Cargo grip", (.20, .095, .065), (0, -.30, .28), body, crate, .025)
    extra = group("HeavyLoad", crate)
    block("Second load", (.61, .47, .186), (0, 0, .605), body, extra, .038)
    block("Load indicator stripe", (.52, .016, .049), (0, -.24, .606), orange, extra, .008)

    block("Receiving bay support", (.13, .38, TARGET), (2.25, .33, TARGET / 2), body, root, .022)
    block("Receiving bay target", (.49, .79, .075), (2.18, .21, TARGET), lime, root, .036)
    block("Target line lamp", (.37, .036, .033), (2.18, -.187, TARGET), chart, root, .006)

    for x, sign in ((LEFT, -1), (RIGHT, 1)):
        end = -.148 if sign < 0 else .146
        pipe("Tube elbow from cylinder", (x, -.18, .245), (x, -.72, .245), .087, brass, root)
        pipe("Air supply tube", (x, -.72, .245), (end, -.72, .245), .087, brass, root)
        pipe("Elbow collar", (x, -.635, .245), (x, -.79, .245), .106, silver, root)
        pipe("Pipe coupling rim", (end - sign * .03, -.72, .245), (end + sign * .038, -.72, .245), .112, silver, root)
        block("Tube mount", (.18, .20, .08), (x - sign * .38, -.72, .132), body, root, .026)

    union = group("TubeUnion", root, .245)
    union.location.y = -.72
    pipe("Sliding tube union", (-.19, 0, 0), (.19, 0, 0), .145, body, union, 12)
    pipe("Machined grip ring", (-.095, 0, 0), (.095, 0, 0), .156, silver, union, 12)
    pipe("Seal band", (-.024, 0, 0), (.024, 0, 0), .160, lime, union)
    breach = group("LeakTrail", root)
    for index, (x, y, z) in enumerate(((-.035, -.72, .40), (-.044, -.69, .52), (.020, -.65, .64), (-.065, -.60, .76))):
        cylinder(f"Escaping air marker {index + 1}", .024 - index * .003, .07, (x, y, z), leak, breach, 18)
    fault = group("FaultMarker", root)
    block("Fault label corner", (.13, .033, .104), (-.197, -.814, .27), orange, fault, .019)

    def set_fill(fill, top):
        fill.scale.z = top - FLOOR
        fill.location.z = (FLOOR + top) / 2

    set_fill(inlet_air, INPUT_START)
    set_fill(outlet_air, OUTPUT_START)
    bpy.ops.object.camera_add(location=(3.7, -8.4, 4.2))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((0, 0, 1.05)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 6.1
    bpy.context.scene.camera = camera
    for name, location, energy, size in (
        ("Large workshop softbox", (-3, -4, 7), 860, 6),
        ("Rim light", (4, 3, 5), 680, 4),
    ):
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.name = name
        light.rotation_euler = (-light.location).to_track_quat("-Z", "Y").to_euler()
        light.data.energy = energy
        light.data.size = size

    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)

    inlet_air.scale.z = outlet_air.scale.z = 1
    inlet_air.location.z = outlet_air.location.z = 0
    bpy.ops.export_scene.gltf(
        filepath=str(ASSET), export_format="GLB", export_yup=True,
        export_cameras=False, export_lights=False, export_apply=True,
    )


if __name__ == "__main__":
    build()
