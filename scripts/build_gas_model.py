"""Generate the editable Blender model and its browser-ready GLB.

Run with Blender's Python API: blender -b --python scripts/build_gas_model.py
The saved rig uses Blender Z up. The GLB exporter converts it to Y up.
"""

from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "models" / "gas-rig.blend"
ASSET = ROOT / "public" / "models" / "gas-rig.glb"
CHAMBER_FLOOR = -0.95
CHAMBER_SPAN = 2.04
REFERENCE_VOLUME = 80


def material(name, color, metallic=0.0, roughness=0.45, alpha=1.0):
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, alpha)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1.0)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        result.surface_render_method = "BLENDED"
    return result


def configure(obj, name, finish, parent):
    obj.name = name
    obj.data.materials.append(finish)
    obj.parent = parent
    return obj


def cylinder(name, radius, height, center, finish, parent, segments=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius, depth=height, location=center)
    obj = configure(bpy.context.object, name, finish, parent)
    for polygon in obj.data.polygons:
        polygon.use_smooth = len(polygon.vertices) == 4
    return obj


def tube(name, outer, inner, bottom, top, finish, parent, segments=64):
    vertices = [
        (radius * cos(step * 2 * pi / segments), radius * sin(step * 2 * pi / segments), z)
        for radius, z in ((outer, bottom), (outer, top), (inner, top), (inner, bottom))
        for step in range(segments)
    ]
    faces = []
    for ring in range(4):
        lower = ring * segments
        upper = (ring + 1) % 4 * segments
        for step in range(segments):
            following = (step + 1) % segments
            faces.append((lower + step, lower + following, upper + following, upper + step))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for polygon in mesh.polygons:
        polygon.use_smooth = polygon.index // segments % 2 == 0
    return configure(obj, name, finish, parent)


def block(name, size, center, finish, parent, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = configure(bpy.context.object, name, finish, parent)
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        edges = obj.modifiers.new("Rounded machined edges", "BEVEL")
        edges.width = bevel
        edges.segments = 2
        obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return obj


def group(name, parent=None, z=0.0):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location.z = z
    obj.empty_display_size = 0.12
    return obj


def join_parts(name, parts):
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = name


def add_preview():
    bpy.ops.object.camera_add(location=(4.2, -6.8, 3.0))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((0, 0, 0.3)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 60
    bpy.context.scene.camera = camera
    for name, location, power, size in (
        ("Key softbox", (-4, -4, 5), 600, 5),
        ("Rim softbox", (4, 2, 4), 500, 4),
    ):
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.name = name
        light.rotation_euler = (-light.location).to_track_quat("-Z", "Y").to_euler()
        light.data.energy = power
        light.data.shape = "DISK"
        light.data.size = size


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    rig = group("GasRig")
    rig["description"] = "Original educational gas cylinder, modeled in Blender"
    rig["chamber_floor"] = CHAMBER_FLOOR
    rig["chamber_span"] = CHAMBER_SPAN

    steel = material("Ink-blue anodized aluminum", (0.045, 0.095, 0.18), 0.48, 0.35)
    mid_steel = material("Blue enamel", (0.11, 0.23, 0.36), 0.38, 0.32)
    silver = material("Brushed stainless hardware", (0.43, 0.58, 0.67), 0.56, 0.3)
    enamel = material("Ivory scale markings", (0.81, 0.91, 0.89), 0.08, 0.39)
    seal = material("Graphite seal", (0.021, 0.034, 0.043), 0.0, 0.82)
    gold = material("Ochre piston", (0.88, 0.39, 0.10), 0.32, 0.33)
    glass = material("Transparent blue cylinder", (0.40, 0.72, 0.82), 0.03, 0.28, 0.15)
    gas = material("Purple gas volume indicator", (0.35, 0.23, 0.80), 0.0, 0.48, 0.53)
    water = material("Temperature bath water", (0.1, 0.52, 0.82), 0.0, 0.27, 0.65)
    bath_enamel = material("Bath ceramic", (0.28, 0.55, 0.58), 0.14, 0.38)

    cylinder("Base foot", .94, .104, (0, 0, -1.23), seal, rig)
    cylinder("Instrument plinth", .90, .20, (0, 0, -1.11), steel, rig)
    cylinder("Base deck", .84, .075, (0, 0, -.974), mid_steel, rig)
    tube("Lower chamber collar", .73, .56, -1.015, -.905, silver, rig)
    tube("Upper chamber collar", .72, .621, 1.073, 1.142, steel, rig)
    tube("GlassShell", .681, .637, -.95, 1.12, glass, rig)

    bolts = []
    for index in range(8):
        theta = index * pi / 4 + pi / 8
        center = (.78 * cos(theta), .78 * sin(theta), -.927)
        bolts.append(cylinder(f"Deck fastener {index + 1}", .041, .023, center, silver, rig, segments=6))
    join_parts("Deck fasteners", bolts)

    ribs = []
    for x in (-.62, .62):
        block("Rear support rail", (.094, .11, 2.065), (x, .39, .06), mid_steel, rig, bevel=.013)
        for index in range(12):
            z = -.89 + .169 * index
            ribs.append(block("Rail tooling mark", (.10, .117, .025), (x, .39, z), silver, rig))
    join_parts("Patterned rail marks", ribs)
    block("Front ruler rail", (.15, .057, 2.075), (-.607, -.435, .075), steel, rig, bevel=.012)
    ticks = []
    for index in range(21):
        z = CHAMBER_FLOOR + CHAMBER_SPAN * index / 20
        width = .104 if index % 5 == 0 else .063
        ticks.append(block("Graduation", (width, .01, .015), (-.655 + width / 2, -.467, z), enamel, rig))
    join_parts("Front graduations", ticks)

    chamber = cylinder("GasChamber", .628, 1.0, (0, 0, 0), gas, rig, segments=64)
    piston = group("Piston", rig)
    cylinder("Piston face", .624, .065, (0, 0, .027), gold, piston)
    cylinder("Piston gasket", .629, .032, (0, 0, -.012), seal, piston)
    cylinder("Stem bushing", .153, .061, (0, 0, .074), mid_steel, piston)
    cylinder("Piston stem", .065, .44, (0, 0, .31), silver, piston, segments=26)
    cylinder("Weight tray", .234, .046, (0, 0, .538), gold, piston, segments=40)

    fill = CHAMBER_SPAN * REFERENCE_VOLUME / 100
    chamber.scale.z = fill
    chamber.location.z = CHAMBER_FLOOR + fill / 2
    piston.location.z = CHAMBER_FLOOR + fill

    for index in range(3):
        weight = group(f"Weight{index + 1}", rig, piston.location.z + .61 + .115 * index)
        cylinder("Load steel", .192, .084, (0, 0, 0), steel, weight, segments=28)
        cylinder("Load identification cap", .198, .022, (0, 0, .043), gold, weight, segments=28)
        block("Load grip", (.13, .072, .021), (0, 0, .061), silver, weight, bevel=.009)

    bath = group("ThermalBath", rig)
    cylinder("Bath basin floor", 1.11, .082, (0, 0, -1.267), bath_enamel, bath)
    tube("Bath basin side", 1.11, 1.025, -1.263, -.65, bath_enamel, bath)
    tube("Bath lip", 1.135, 1.008, -.682, -.626, silver, bath)
    tube("BathWater", 1.026, .688, -.96, -.735, water, bath)
    for x in (-1.17, 1.17):
        block("Bath handle", (.29, .26, .063), (x, 0, -.74), steel, bath, bevel=.029)

    tray = group("PressureTray", rig)
    tray.location.x = 1.41
    tray.location.y = -.13
    block("Weight tray base", (1.34, .64, .105), (0, 0, -1.225), steel, tray, bevel=.037)
    for x in (-.41, 0, .41):
        cylinder("Weight parking plate", .205, .028, (x, 0, -1.159), mid_steel, tray, segments=28)
        tube("Weight seat marking", .212, .196, -1.155, -1.14, silver, tray, segments=28).location.x = x

    add_preview()
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    SOURCE.parent.mkdir(exist_ok=True)
    ASSET.parent.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)

    # Keep the authored source visibly assembled while exporting neutral gas dimensions.
    chamber.scale.z = 1
    chamber.location.z = 0
    bpy.ops.export_scene.gltf(
        filepath=str(ASSET),
        export_format="GLB",
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_apply=True,
    )


if __name__ == "__main__":
    build()
