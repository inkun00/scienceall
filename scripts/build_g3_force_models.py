"""Generate high-detail Blender (.blend) and browser-ready GLB models
for Grade 3 Term 1 Unit 1 (힘과 우리 생활 · 산마루 기지의 고장 난 화물길).

Run with Blender 4.5+:
  blender -b --python scripts/build_g3_force_models.py

Blender uses Z-up; export_yup=True converts each exported GLB cleanly to Three.js Y-up
(Blender X -> Three X, Blender Z -> Three Y, Blender -Y -> Three Z).
"""

from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
MODELS_DIR = ROOT / "models"
PUBLIC_MODELS = ROOT / "public" / "models"


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, metallic=0.0, roughness=0.5, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, alpha)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 1.0:
        mat.surface_render_method = "BLENDED"
    return mat


def empty_node(name, parent=None, loc=(0.0, 0.0, 0.0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = loc
    obj.empty_display_size = 0.1
    return obj


def add_box(name, size, loc, mat, parent, bevel=0.012, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel, min(size) * 0.35)
        mod.segments = 2
        obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def add_cyl(name, radius, depth, loc, mat, parent, segments=32, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    for poly in obj.data.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def add_cone(name, r1, r2, depth, loc, mat, parent, segments=32, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cone_add(vertices=segments, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    for poly in obj.data.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def add_wedge(name, width, depth, height, loc, mat, parent):
    """Triangular prism fulcrum centered at X=0, Y=0, base at Z=0..height."""
    hw, hd = width / 2, depth / 2
    verts = [
        (-hw, -hd, 0.0), (hw, -hd, 0.0), (0.0, -hd, height),
        (-hw,  hd, 0.0), (hw,  hd, 0.0), (0.0,  hd, height),
    ]
    faces = [
        (0, 1, 2),
        (5, 4, 3),
        (0, 3, 4, 1),
        (1, 4, 5, 2),
        (2, 5, 3, 0),
    ]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = 0.012
    mod.segments = 2
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def save_and_export(stem):
    MODELS_DIR.mkdir(exist_ok=True)
    PUBLIC_MODELS.mkdir(exist_ok=True)
    blend_path = MODELS_DIR / f"{stem}.blend"
    glb_path = PUBLIC_MODELS / f"{stem}.glb"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path), compress=True)
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_apply=True,
    )
    print(f"Exported {glb_path.name} ({glb_path.stat().st_size} bytes)")


# ---------------------------------------------------------------------------
# 1. g3-force-warehouse.glb (g3-1-force/move: 상자를 출발시켜)
# ---------------------------------------------------------------------------
def build_warehouse():
    reset_scene()
    root = empty_node("WarehouseRoot")

    cab_body = make_mat("CabinetSteel", (0.20, 0.36, 0.43), metallic=0.18, roughness=0.48)
    cab_dark = make_mat("CabinetInside", (0.10, 0.18, 0.22), metallic=0.05, roughness=0.82)
    cab_top = make_mat("CabinetTop", (0.62, 0.72, 0.76), metallic=0.25, roughness=0.40)
    door_wood = make_mat("DoorOak", (0.76, 0.52, 0.30), metallic=0.02, roughness=0.52)
    door_panel = make_mat("DoorPanel", (0.66, 0.43, 0.23), metallic=0.02, roughness=0.58)
    drawer_front = make_mat("DrawerTeal", (0.37, 0.56, 0.63), metallic=0.16, roughness=0.45)
    drawer_wood = make_mat("DrawerPine", (0.72, 0.55, 0.36), metallic=0.02, roughness=0.65)
    brass = make_mat("Brass", (0.85, 0.62, 0.26), metallic=0.72, roughness=0.28)
    steel = make_mat("Steel", (0.74, 0.81, 0.83), metallic=0.65, roughness=0.28)
    dark_steel = make_mat("DarkSteel", (0.28, 0.36, 0.40), metallic=0.55, roughness=0.38)
    crate_light = make_mat("CratePine", (0.84, 0.65, 0.42), metallic=0.02, roughness=0.62)
    crate_heavy = make_mat("CrateCedar", (0.76, 0.53, 0.30), metallic=0.02, roughness=0.62)
    page_cream = make_mat("BookPages", (0.95, 0.92, 0.84), metallic=0.0, roughness=0.85)
    book_mats = [
        make_mat("BookBlue", (0.20, 0.40, 0.55), roughness=0.48),
        make_mat("BookCrimson", (0.68, 0.28, 0.22), roughness=0.48),
        make_mat("BookForest", (0.24, 0.49, 0.34), roughness=0.48),
        make_mat("BookOchre", (0.82, 0.58, 0.19), roughness=0.48),
        make_mat("BookPlum", (0.40, 0.30, 0.52), roughness=0.48),
    ]

    # Cabinet (centered at origin in local space; placed at CABINET.x, 0, CABINET.z in Three.js)
    cab = empty_node("CabinetBody", root)
    cw, cd, ch = 1.44, 0.92, 1.56
    # Back (+Y in Blender -> -Z in Three)
    add_box("CabBack", (cw, 0.07, ch), (0, cd / 2 - 0.035, ch / 2), cab_body, cab, bevel=0.01)
    add_box("CabLeft", (0.08, cd, ch), (-cw / 2 + 0.04, 0, ch / 2), cab_body, cab, bevel=0.012)
    add_box("CabRight", (0.08, cd, ch), (cw / 2 - 0.04, 0, ch / 2), cab_body, cab, bevel=0.012)
    add_box("CabTop", (cw + 0.08, cd + 0.08, 0.08), (0, -0.02, ch + 0.02), cab_top, cab, bevel=0.018)
    add_box("CabMid", (cw - 0.08, cd - 0.06, 0.06), (0, 0, 0.58), cab_body, cab, bevel=0.008)
    add_box("CabBase", (cw - 0.08, cd - 0.06, 0.06), (0, 0, 0.03), cab_body, cab, bevel=0.008)
    add_box("CabInterior", (cw - 0.18, 0.04, 0.90), (0, cd / 2 - 0.09, 1.07), cab_dark, cab, bevel=0.0)
    add_box("CabShelf", (cw - 0.20, cd - 0.24, 0.04), (0, 0.05, 1.02), drawer_wood, cab, bevel=0.006)
    add_cyl("CabCanister", 0.10, 0.26, (0.22, 0.12, 1.17), make_mat("TealCan", (0.42, 0.72, 0.69), 0.28, 0.32), cab)
    add_box("CabParcel", (0.26, 0.22, 0.20), (-0.20, 0.14, 1.14), make_mat("ParcelTan", (0.84, 0.55, 0.28), 0.04, 0.55), cab, bevel=0.014)

    # Hinged door pivoted at left front edge (-cw/2 + 0.09, -cd/2 + 0.02, 1.07)
    door_w, door_h = cw - 0.18, 0.92
    door = empty_node("DoorHinge", cab, (-cw / 2 + 0.09, -cd / 2 + 0.02, 1.07))
    add_box("DoorSlab", (door_w, 0.06, door_h), (door_w / 2, 0, 0), door_wood, door, bevel=0.014)
    add_box("DoorInset", (door_w - 0.24, 0.025, door_h - 0.24), (door_w / 2, -0.028, 0), door_panel, door, bevel=0.008)
    add_box("DoorPushPlate", (0.16, 0.018, 0.30), (door_w - 0.18, -0.036, 0), brass, door, bevel=0.005)
    add_cyl("DoorHandlePost", 0.022, 0.065, (door_w - 0.18, -0.065, 0), steel, door, rot=(pi / 2, 0, 0))
    add_box("DoorHandleBar", (0.038, 0.038, 0.22), (door_w - 0.18, -0.092, 0), steel, door, bevel=0.012)
    for hz in (-0.28, 0.28):
        add_cyl(f"Hinge_{hz}", 0.024, 0.11, (0, -0.025, hz), dark_steel, door)

    # Sliding drawer (local origin at center of lower bay)
    drw_w, drw_d, drw_h = cw - 0.20, cd - 0.14, 0.44
    drawer = empty_node("DrawerSlide", cab, (0, -0.03, 0.31))
    add_box("DrawerFace", (drw_w, 0.06, drw_h), (0, -drw_d / 2, 0), drawer_front, drawer, bevel=0.016)
    add_box("DrawerHandle", (0.38, 0.042, 0.044), (0, -drw_d / 2 - 0.068, 0.04), steel, drawer, bevel=0.014)
    for sx in (-0.15, 0.15):
        add_cyl(f"DrawerPost_{sx}", 0.018, 0.055, (sx, -drw_d / 2 - 0.035, 0.04), dark_steel, drawer, rot=(pi / 2, 0, 0))
    add_box("DrawerBottom", (drw_w - 0.04, drw_d - 0.04, 0.04), (0, 0.02, -drw_h / 2 + 0.03), drawer_wood, drawer, bevel=0.006)
    add_box("DrawerSideL", (0.04, drw_d - 0.04, drw_h - 0.08), (-drw_w / 2 + 0.03, 0.02, -0.02), drawer_wood, drawer, bevel=0.006)
    add_box("DrawerSideR", (0.04, drw_d - 0.04, drw_h - 0.08), (drw_w / 2 - 0.03, 0.02, -0.02), drawer_wood, drawer, bevel=0.006)
    add_box("DrawerBack", (drw_w - 0.08, 0.04, drw_h - 0.08), (0, drw_d / 2 - 0.02, -0.02), drawer_wood, drawer, bevel=0.006)
    add_cyl("TapeRoll", 0.088, 0.06, (-0.22, -0.04, -0.13), make_mat("TapeGold", (0.89, 0.74, 0.33), 0.06, 0.45), drawer)
    add_box("Clipboard", (0.28, 0.34, 0.035), (0.18, -0.02, -0.14), page_cream, drawer, bevel=0.006)

    # Identical slatted wooden crates (centered at origin in local space; height 0.68 -> z in [-0.34, 0.34])
    def make_crate(node_name, wood_mat, has_books):
        crate = empty_node(node_name, root)
        w, d, h, t = 0.84, 0.84, 0.68, 0.048
        add_box(f"{node_name}_Floor", (w - 0.02, d - 0.02, 0.052), (0, 0, -h / 2 + 0.026), wood_mat, crate, bevel=0.008)
        # 3 horizontal timber slats per side for unmistakable wooden crate detail
        for si, sz in enumerate((-0.20, 0.0, 0.20)):
            add_box(f"{node_name}_Front_{si}", (w, t, 0.175), (0, -d / 2 + t / 2, sz), wood_mat, crate, bevel=0.009)
            add_box(f"{node_name}_Back_{si}", (w, t, 0.175), (0, d / 2 - t / 2, sz), wood_mat, crate, bevel=0.009)
            add_box(f"{node_name}_Left_{si}", (t, d - t * 2, 0.175), (-w / 2 + t / 2, 0, sz), wood_mat, crate, bevel=0.009)
            add_box(f"{node_name}_Right_{si}", (t, d - t * 2, 0.175), (w / 2 - t / 2, 0, sz), wood_mat, crate, bevel=0.009)
        # Corner steel vertical angle brackets + rivets
        for sx in (-1, 1):
            for sy in (-1, 1):
                add_box(f"{node_name}_Corner_{sx}_{sy}", (0.072, 0.072, h + 0.015),
                        (sx * (w / 2 - 0.025), sy * (d / 2 - 0.025), 0), dark_steel, crate, bevel=0.009)
        # Bottom hardwood runner skids (same contact surface on BOTH crates!)
        for sy in (-0.28, 0.28):
            add_box(f"{node_name}_Skid_{sy}", (w - 0.06, 0.08, 0.024), (0, sy, -h / 2 + 0.012), door_panel, crate, bevel=0.005)
        if has_books:
            for row in range(2):
                for i in range(6):
                    bx = -0.28 + i * 0.112
                    by = -0.175 if row == 0 else 0.175
                    bh = 0.45 + ((i + row) % 3) * 0.055
                    bmat = book_mats[(i + row * 3) % len(book_mats)]
                    add_box(f"Book_{row}_{i}", (0.086, 0.29, bh), (bx, by, -h / 2 + 0.055 + bh / 2), bmat, crate, bevel=0.01)
                    add_box(f"Pages_{row}_{i}", (0.062, 0.26, bh - 0.03), (bx, by, -h / 2 + 0.055 + bh / 2 + 0.015), page_cream, crate, bevel=0.004)
        return crate

    make_crate("EmptyCrate", crate_light, False)
    make_crate("HeavyCrate", crate_heavy, True)
    save_and_export("g3-force-warehouse")


# ---------------------------------------------------------------------------
# 2. g3-force-balance.glb (g3-1-force/level: 흔들리는 무게 검사대)
# ---------------------------------------------------------------------------
def build_balance():
    reset_scene()
    root = empty_node("BalanceRoot")

    iron = make_mat("CastIron", (0.20, 0.28, 0.34), metallic=0.55, roughness=0.42)
    steel = make_mat("MachinedSteel", (0.76, 0.82, 0.84), metallic=0.68, roughness=0.25)
    brass = make_mat("BrassWeight", (0.86, 0.65, 0.27), metallic=0.78, roughness=0.24)
    brass_dark = make_mat("BrassDark", (0.72, 0.50, 0.18), metallic=0.75, roughness=0.30)
    copper = make_mat("CopperAccent", (0.78, 0.42, 0.24), metallic=0.68, roughness=0.30)

    # Stand
    stand = empty_node("BalanceStand", root)
    add_box("StandFoot", (1.35, 0.72, 0.11), (0, 0, 0.055), iron, stand, bevel=0.025)
    add_box("StandStep", (0.88, 0.48, 0.06), (0, 0, 0.13), iron, stand, bevel=0.016)
    add_cone("StandPillar", 0.11, 0.062, 1.38, (0, 0, 0.84), iron, stand)
    add_box("PivotCradle", (0.22, 0.18, 0.12), (0, 0, 1.54), brass, stand, bevel=0.014)
    # Zero reference dial plate at base
    add_box("ZeroPlate", (0.44, 0.03, 0.22), (0, -0.22, 0.26), steel, stand, bevel=0.008)

    # Beam (pivots at 0, 0, 1.60 in Blender -> 0, 1.60, 0 in Three)
    beam = empty_node("BalanceBeam", root, (0, 0, 1.60))
    add_box("BeamMain", (3.24, 0.09, 0.10), (0, 0, 0), iron, beam, bevel=0.016)
    add_cyl("PivotPin", 0.055, 0.16, (0, 0, 0), brass, beam, rot=(pi / 2, 0, 0))
    add_cone("PointerNeedle", 0.03, 0.006, 0.96, (0, -0.055, -0.52), copper, beam, rot=(pi, 0, 0))
    # Distance notch pegs at 4 positions on each arm (0.38, 0.76, 1.14, 1.52 m)
    for side in (-1, 1):
        for step in (1, 2, 3, 4):
            nx = side * step * 0.38
            add_cyl(f"Notch_{side}_{step}", 0.026, 0.14, (nx, 0, 0.045), brass, beam)

    # Hanging pans (centered at top suspension ring = local 0,0,0)
    def make_pan(name):
        pan = empty_node(name, root)
        add_cyl(f"{name}_Ring", 0.045, 0.04, (0, 0, -0.02), brass, pan, rot=(pi / 2, 0, 0))
        for ang in (0, 2 * pi / 3, 4 * pi / 3):
            rx, ry = 0.28 * cos(ang), 0.28 * sin(ang)
            add_cyl(f"{name}_Rod_{ang:.1f}", 0.012, 0.76, (rx * 0.5, ry * 0.5, -0.39), steel, pan,
                    rot=(-ry * 0.65, rx * 0.65, 0))
        add_cone(f"{name}_Dish", 0.35, 0.42, 0.075, (0, 0, -0.78), steel, pan)
        add_cyl(f"{name}_Rim", 0.42, 0.025, (0, 0, -0.745), brass, pan)
        return pan

    make_pan("LeftPan")
    make_pan("RightPan")

    # 3 machined calibration weights (base at z = 0)
    def make_weight(name, r, h, mat):
        w = empty_node(name, root)
        add_cyl(f"{name}_Body", r, h, (0, 0, h / 2), mat, w)
        add_cyl(f"{name}_Neck", r * 0.42, 0.045, (0, 0, h + 0.022), mat, w)
        add_cyl(f"{name}_Knob", r * 0.58, 0.055, (0, 0, h + 0.068), brass, w)
        return w

    make_weight("Weight1A", 0.13, 0.20, brass)
    make_weight("Weight2", 0.165, 0.31, brass_dark)
    make_weight("Weight1B", 0.13, 0.20, brass)

    save_and_export("g3-force-balance")


# ---------------------------------------------------------------------------
# 3. g3-force-spring.glb (g3-1-force/spring: 수상한 두 꾸러미)
# ---------------------------------------------------------------------------
def build_spring():
    reset_scene()
    root = empty_node("SpringRoot")

    iron = make_mat("StandIron", (0.20, 0.28, 0.35), metallic=0.55, roughness=0.40)
    steel = make_mat("ScaleSteel", (0.76, 0.83, 0.86), metallic=0.68, roughness=0.25)
    enamel = make_mat("ScaleTeal", (0.19, 0.48, 0.53), metallic=0.20, roughness=0.42)
    brass = make_mat("BrassHook", (0.86, 0.64, 0.26), metallic=0.76, roughness=0.26)
    glass = make_mat("ScaleTube", (0.85, 0.95, 0.98), metallic=0.05, roughness=0.12, alpha=0.35)
    cloth = make_mat("ClothLinen", (0.88, 0.78, 0.62), metallic=0.0, roughness=0.88)
    twine = make_mat("ClothTwine", (0.58, 0.38, 0.22), metallic=0.02, roughness=0.78)
    iron_blk = make_mat("IronParcel", (0.28, 0.33, 0.38), metallic=0.72, roughness=0.35)
    band = make_mat("IronBand", (0.78, 0.55, 0.24), metallic=0.62, roughness=0.32)

    # Stand
    stand = empty_node("SpringStand", root)
    add_box("BasePlate", (1.28, 0.92, 0.09), (0, 0, 0.045), iron, stand, bevel=0.022)
    add_cyl("StandRod", 0.045, 2.38, (-0.42, 0, 1.24), steel, stand)
    add_box("TopBracket", (0.76, 0.14, 0.10), (-0.08, 0, 2.38), iron, stand, bevel=0.016)
    add_cyl("TopRing", 0.055, 0.08, (0.22, 0, 2.30), brass, stand)

    # Scale housing (hung under TopRing at 0.22, 0, 2.24)
    body = empty_node("ScaleBody", root, (0.22, 0, 2.24))
    add_cyl("HousingCapTop", 0.14, 0.09, (0, 0, -0.045), enamel, body)
    add_cyl("AcrylicTube", 0.125, 0.92, (0, 0, -0.55), glass, body)
    add_box("BackScalePlate", (0.16, 0.02, 0.88), (0, 0.07, -0.55), make_mat("ScalePaper", (0.97, 0.96, 0.91), 0, 0.75), body, bevel=0.004)
    add_cyl("HousingCapBot", 0.135, 0.08, (0, 0, -1.03), enamel, body)

    # Movable lower hook assembly (slides down with spring extension)
    hook = empty_node("SpringHook", root)
    add_cyl("PointerDisc", 0.105, 0.032, (0, 0, 0.34), make_mat("PointerRed", (0.84, 0.26, 0.20), 0.15, 0.42), hook)
    add_cyl("HookStem", 0.024, 0.42, (0, 0, 0.14), brass, hook)
    add_box("HookBottom", (0.14, 0.035, 0.035), (0.04, 0, -0.07), brass, hook, bevel=0.014)
    add_box("HookTip", (0.035, 0.035, 0.10), (0.10, 0, -0.03), brass, hook, bevel=0.014)

    # Large light Cloth Parcel (big visual volume, small weight -> 2 cm)
    cloth_p = empty_node("ClothParcel", root)
    add_box("ClothBody", (0.64, 0.48, 0.42), (0, 0, 0.21), cloth, cloth_p, bevel=0.085)
    add_box("TwineX", (0.66, 0.045, 0.44), (0, 0, 0.21), twine, cloth_p, bevel=0.01)
    add_box("TwineY", (0.045, 0.50, 0.44), (0, 0, 0.21), twine, cloth_p, bevel=0.01)
    add_cyl("ClothLoop", 0.055, 0.028, (0, 0, 0.45), brass, cloth_p, rot=(pi / 2, 0, 0))

    # Small dense Iron Parcel (compact visual volume, heavy weight -> 5 cm)
    iron_p = empty_node("IronParcel", root)
    add_box("IronBody", (0.34, 0.30, 0.28), (0, 0, 0.14), iron_blk, iron_p, bevel=0.022)
    add_box("IronStrap", (0.36, 0.06, 0.30), (0, 0, 0.14), band, iron_p, bevel=0.008)
    add_cyl("IronLoop", 0.05, 0.028, (0, 0, 0.32), brass, iron_p, rot=(pi / 2, 0, 0))

    save_and_export("g3-force-spring")


# ---------------------------------------------------------------------------
# 4. g3-force-lever.glb (g3-1-force/lever: 끼인 뚜껑 들어 올리기)
# ---------------------------------------------------------------------------
def build_lever():
    reset_scene()
    root = empty_node("LeverRoot")

    steel = make_mat("HatchSteel", (0.36, 0.45, 0.52), metallic=0.58, roughness=0.38)
    lid_mat = make_mat("HatchLidIron", (0.48, 0.56, 0.62), metallic=0.62, roughness=0.34)
    warn = make_mat("WarnYellow", (0.90, 0.68, 0.20), metallic=0.1, roughness=0.45)
    hardwood = make_mat("FulcrumOak", (0.64, 0.42, 0.22), metallic=0.04, roughness=0.55)
    bar_steel = make_mat("LeverSteel", (0.78, 0.42, 0.20), metallic=0.45, roughness=0.35)
    grip_rub = make_mat("LeverGrip", (0.18, 0.23, 0.25), metallic=0.04, roughness=0.84)

    # Recessed floor inspection hatch frame (right side)
    hatch = empty_node("HatchBase", root)
    add_box("HatchOuter", (1.28, 1.18, 0.42), (0, 0, 0.21), steel, hatch, bevel=0.02)
    add_box("HatchCavity", (1.02, 0.92, 0.06), (0, 0, 0.41), make_mat("PitDark", (0.09, 0.13, 0.16), 0.1, 0.85), hatch, bevel=0.0)

    # Heavy lid (pivots at right back edge +0.54, 0, 0.42)
    lid = empty_node("HatchLid", root)
    add_box("LidSlab", (1.14, 1.04, 0.11), (-0.57, 0, 0.055), lid_mat, lid, bevel=0.018)
    add_box("LidTrim", (0.94, 0.84, 0.03), (-0.57, 0, 0.115), warn, lid, bevel=0.008)
    for rx in (-0.98, -0.18):
        for ry in (-0.38, 0.38):
            add_cyl(f"Rivet_{rx}_{ry}", 0.028, 0.04, (rx, ry, 0.12), steel, lid)

    # Movable triangular fulcrum wedge
    fulcrum = empty_node("FulcrumBlock", root)
    add_wedge("FulcrumWedge", 0.34, 0.56, 0.34, (0, 0, 0), hardwood, fulcrum)
    add_cyl("FulcrumCap", 0.026, 0.58, (0, 0, 0.34), steel, fulcrum, rot=(pi / 2, 0, 0))

    # Long lever beam (centered at local origin, length 2.5 m along X)
    bar = empty_node("LeverBar", root)
    add_box("BarShaft", (2.50, 0.10, 0.065), (0, 0, 0), bar_steel, bar, bevel=0.014)
    add_box("BarTip", (0.24, 0.12, 0.032), (1.28, 0, -0.015), steel, bar, bevel=0.008)
    add_box("BarGrip", (0.46, 0.125, 0.088), (-1.05, 0, 0), grip_rub, bar, bevel=0.022)

    save_and_export("g3-force-lever")


# ---------------------------------------------------------------------------
# 5. g3-force-ramp.glb (g3-1-force/ramp: 경사로 놓기)
# ---------------------------------------------------------------------------
def build_ramp():
    reset_scene()
    root = empty_node("RampRoot")

    stone = make_mat("DockStone", (0.42, 0.50, 0.58), metallic=0.14, roughness=0.62)
    steel = make_mat("DockSteel", (0.28, 0.36, 0.44), metallic=0.52, roughness=0.38)
    door_bg = make_mat("DoorInterior", (0.14, 0.21, 0.27), metallic=0.05, roughness=0.82)
    trim = make_mat("DoorTrim", (0.91, 0.89, 0.76), metallic=0.04, roughness=0.58)
    cart_blue = make_mat("CartSteel", (0.22, 0.34, 0.50), metallic=0.45, roughness=0.38)
    crate_wood = make_mat("CartCrate", (0.88, 0.62, 0.28), metallic=0.03, roughness=0.58)
    rubber = make_mat("WheelRubber", (0.15, 0.19, 0.23), metallic=0.05, roughness=0.86)
    hub = make_mat("WheelHub", (0.76, 0.82, 0.84), metallic=0.65, roughness=0.28)

    # Elevated loading dock platform (height = 1.0 m -> top at Z = 1.0)
    dock = empty_node("LoadingDock", root)
    add_box("DockBlock", (1.45, 1.55, 1.0), (0, 0, 0.50), stone, dock, bevel=0.025)
    add_box("DockLip", (1.50, 1.60, 0.07), (0, 0, 0.99), steel, dock, bevel=0.015)
    # Cargo doorway on top of dock
    add_box("DoorFrame", (0.18, 1.12, 1.06), (0.28, 0, 1.55), trim, dock, bevel=0.018)
    add_box("DoorOpening", (0.12, 0.88, 0.92), (0.23, 0, 1.49), door_bg, dock, bevel=0.0)

    # 4-wheeled Cargo Hand-Cart (bottom of wheels at Z = 0)
    cart = empty_node("CargoCart", root)
    add_box("CartDeck", (0.68, 0.54, 0.075), (0, 0, 0.18), cart_blue, cart, bevel=0.014)
    add_box("CartCrate", (0.50, 0.44, 0.42), (0.04, 0, 0.42), crate_wood, cart, bevel=0.016)
    add_box("CartStrap", (0.52, 0.06, 0.44), (0.04, 0, 0.42), steel, cart, bevel=0.008)
    # Push handlebar at rear (-X)
    for sy in (-0.21, 0.21):
        add_cyl(f"HandlePost_{sy}", 0.018, 0.54, (-0.31, sy, 0.45), steel, cart)
    add_cyl("HandleCross", 0.022, 0.46, (-0.31, 0, 0.71), rubber, cart, rot=(pi / 2, 0, 0))
    # 4 wheels
    for sx in (-0.22, 0.22):
        for sy in (-0.28, 0.28):
            add_cyl(f"Wheel_{sx}_{sy}", 0.11, 0.065, (sx, sy, 0.11), rubber, cart, rot=(pi / 2, 0, 0))
            add_cyl(f"Hub_{sx}_{sy}", 0.048, 0.072, (sx, sy, 0.11), hub, cart, rot=(pi / 2, 0, 0))

    save_and_export("g3-force-ramp")


if __name__ == "__main__":
    build_warehouse()
    build_balance()
    build_spring()
    build_lever()
    build_ramp()
