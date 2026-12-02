"""Generate high-detail Blender (.blend), browser-ready GLB models, and diagnostic
preview renders for Grade 3 Term 1 Unit 1 (힘과 우리 생활 · 산마루 기지의 고장 난 화물길).

Run with Blender 4.5+:
  blender -b --python scripts/build_g3_force_models.py

All dynamic 6-DOF objects have their local origin at their geometric center so
Rapier 3D colliders align 1:1 with the rendered Three.js meshes.
Blender Z-up is converted cleanly to Three.js Y-up on GLB export (export_yup=True).
"""

from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
MODELS_DIR = ROOT / "models"
PUBLIC_MODELS = ROOT / "public" / "models"
PREVIEW_DIR = Path(r"C:\Users\user\.gemini\antigravity\brain\ea838c2e-eb93-4f80-805f-aa56fb27f7cc\scratch\blender_previews")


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
    obj.empty_display_size = 0.08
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


def add_sphere(name, radius, loc, mat, parent, segs=24, scale=(1.0, 1.0, 1.0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=segs // 2, radius=radius, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for poly in obj.data.polygons:
        poly.use_smooth = True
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


def add_rod_between(name, p1, p2, radius, mat, parent, segments=16):
    """Exact cylinder connecting 3D point p1 to 3D point p2 with zero angular drift."""
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    length = diff.length
    mid = (v1 + v2) * 0.5
    quat = Vector((0.0, 0.0, 1.0)).rotation_difference(diff.normalized())
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius, depth=length, location=mid)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = quat
    for poly in obj.data.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def add_torus(name, major_r, minor_r, loc, mat, parent, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=32,
        minor_segments=14,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.object
    obj.name = name
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def add_wedge(name, width, depth, height, loc, mat, parent):
    """Triangular prism fulcrum centered at X=0, Y=0, Z in [-height/2, +height/2]."""
    hw, hd, hh = width / 2, depth / 2, height / 2
    verts = [
        (-hw, -hd, -hh), (hw, -hd, -hh), (0.0, -hd, hh),
        (-hw,  hd, -hh), (hw,  hd, -hh), (0.0,  hd, hh),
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


def add_capsule_segment(name, p1, p2, r1, r2, mat, parent):
    """Rounded organic finger/limb segment connecting p1 to p2."""
    add_rod_between(f"{name}_rod", p1, p2, (r1 + r2) * 0.5, mat, parent, segments=18)
    add_sphere(f"{name}_a", r1, p1, mat, parent, segs=16)
    add_sphere(f"{name}_b", r2, p2, mat, parent, segs=16)


def render_preview(stem, cam_loc, target_loc):
    """Render a fast Workbench/EEVEE diagnostic PNG so every Blender model is visually verified."""
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.eevee.taa_render_samples = 16
    scene.render.resolution_x = 640
    scene.render.resolution_y = 420
    scene.render.image_settings.file_format = "PNG"

    # Light background world
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.82, 0.88, 0.87, 1.0)
    bg.inputs[1].default_value = 0.9
    scene.world = world

    bpy.ops.object.camera_add(location=cam_loc)
    cam = bpy.context.object
    cam.rotation_euler = (Vector(target_loc) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 45
    scene.camera = cam

    bpy.ops.object.light_add(type="SUN", location=(4, -5, 7))
    sun = bpy.context.object
    sun.data.energy = 3.2
    sun.rotation_euler = (Vector(target_loc) - Vector((4, -5, 7))).to_track_quat("-Z", "Y").to_euler()

    out_png = PREVIEW_DIR / f"{stem}.png"
    scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)

    # Remove preview camera/light before saving clean GLB
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.objects.remove(sun, do_unlink=True)
    print(f"Rendered preview {out_png}")


def save_and_export(stem, preview_cam, preview_target):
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
    render_preview(stem, preview_cam, preview_target)


# ---------------------------------------------------------------------------
# 0. g3-force-hand.glb (3D Sculpted Push / Pull / Grab Experimenter Hands)
# ---------------------------------------------------------------------------
def build_hands():
    reset_scene()
    root = empty_node("HandRoot")

    skin = make_mat("HandSkin", (0.95, 0.77, 0.62), metallic=0.0, roughness=0.58)
    nail = make_mat("HandNail", (0.98, 0.87, 0.79), metallic=0.02, roughness=0.35)
    cuff = make_mat("SleeveTeal", (0.20, 0.43, 0.50), metallic=0.05, roughness=0.65)
    band = make_mat("CuffTrim", (0.92, 0.76, 0.34), metallic=0.1, roughness=0.45)

    # 1) HandPush: open flat palm pressed against +Y (Three.js -Z, pushing forward!)
    # Local origin (0,0,0) sits right on the palm contact face!
    push = empty_node("HandPush", root, (-0.55, 0, 0))
    add_box("PushPalm", (0.16, 0.052, 0.16), (0, -0.028, 0), skin, push, bevel=0.022)
    add_capsule_segment("PushWristJoin", (0, -0.032, -0.068), (0, -0.105, -0.145), 0.052, 0.054, skin, push)
    add_rod_between("PushCuff", (0, -0.105, -0.145), (0, -0.175, -0.215), 0.066, cuff, push, segments=24)
    add_rod_between("PushTrim", (0, -0.098, -0.138), (0, -0.114, -0.154), 0.070, band, push, segments=24)
    # 4 extended fingers pressed flat along contact plane y = -0.015
    for idx, (fx, flen, r) in enumerate(((-0.062, 0.125, 0.017), (-0.022, 0.145, 0.018), (0.020, 0.140, 0.018), (0.060, 0.112, 0.015))):
        add_capsule_segment(f"PushF_{idx}_a", (fx, -0.020, 0.070), (fx, -0.016, 0.070 + flen * 0.55), r, r * 0.92, skin, push)
        add_capsule_segment(f"PushF_{idx}_b", (fx, -0.016, 0.070 + flen * 0.55), (fx, -0.012, 0.070 + flen), r * 0.9, r * 0.78, skin, push)
        add_box(f"PushNail_{idx}", (r * 1.1, 0.006, r * 1.2), (fx, -0.024, 0.070 + flen - 0.008), nail, push, bevel=0.002)
    # Thumb splayed slightly to the side
    add_capsule_segment("PushThumb_a", (-0.078, -0.028, -0.020), (-0.125, -0.018, 0.032), 0.020, 0.018, skin, push)
    add_capsule_segment("PushThumb_b", (-0.125, -0.018, 0.032), (-0.142, -0.014, 0.072), 0.018, 0.015, skin, push)

    # 2) HandPull: curled hooking fingers wrapping around a bar/edge at (0,0,0), pulling toward -Y (Three.js +Z)!
    pull = empty_node("HandPull", root, (0.0, 0, 0))
    add_box("PullPalm", (0.16, 0.055, 0.135), (0, -0.078, -0.02), skin, pull, bevel=0.022)
    add_capsule_segment("PullWristJoin", (0, -0.095, -0.040), (0, -0.175, -0.078), 0.052, 0.054, skin, pull)
    add_rod_between("PullCuff", (0, -0.175, -0.078), (0, -0.265, -0.118), 0.066, cuff, pull, segments=24)
    add_rod_between("PullTrim", (0, -0.168, -0.074), (0, -0.184, -0.082), 0.070, band, pull, segments=24)
    # 4 hooked fingers curving forward over (y = +0.02) and curling back under around the handle at origin!
    for idx, (fx, r) in enumerate(((-0.058, 0.017), (-0.020, 0.018), (0.020, 0.018), (0.058, 0.015))):
        p0 = (fx, -0.052, 0.038)
        p1 = (fx,  0.012, 0.056)
        p2 = (fx,  0.044, 0.012)
        p3 = (fx,  0.008, -0.028)
        add_capsule_segment(f"PullF_{idx}_a", p0, p1, r, r * 0.94, skin, pull)
        add_capsule_segment(f"PullF_{idx}_b", p1, p2, r * 0.94, r * 0.86, skin, pull)
        add_capsule_segment(f"PullF_{idx}_c", p2, p3, r * 0.86, r * 0.76, skin, pull)
    # Opposing thumb bracing under handle
    add_capsule_segment("PullThumb_a", (-0.076, -0.065, -0.030), (-0.065, -0.010, -0.048), 0.020, 0.017, skin, pull)
    add_capsule_segment("PullThumb_b", (-0.065, -0.010, -0.048), (-0.025,  0.010, -0.038), 0.017, 0.015, skin, pull)

    # 3) HandGrab: overhead pinching/holding hand for weights & parcels
    grab = empty_node("HandGrab", root, (0.55, 0, 0))
    add_box("GrabPalm", (0.145, 0.11, 0.05), (0, 0, 0.075), skin, grab, bevel=0.02)
    add_cyl("GrabWrist", 0.052, 0.10, (0, 0.05, 0.15), skin, grab, rot=(-0.35, 0, 0))
    add_cyl("GrabCuff", 0.064, 0.08, (0, 0.08, 0.23), cuff, grab, rot=(-0.35, 0, 0))
    for idx, fx in enumerate((-0.048, -0.016, 0.016, 0.048)):
        add_capsule_segment(f"GrabF_{idx}_a", (fx, -0.048, 0.062), (fx, -0.062, 0.010), 0.016, 0.015, skin, grab)
        add_capsule_segment(f"GrabF_{idx}_b", (fx, -0.062, 0.010), (fx, -0.032, -0.025), 0.015, 0.013, skin, grab)
    add_capsule_segment("GrabThumb_a", (-0.052, 0.045, 0.055), (-0.042, 0.055, 0.005), 0.018, 0.015, skin, grab)
    add_capsule_segment("GrabThumb_b", (-0.042, 0.055, 0.005), (-0.018, 0.032, -0.022), 0.015, 0.013, skin, grab)

    # Reset children back to local origin (0,0,0) AFTER preview? Wait: render preview side-by-side then zero before GLB!
    render_preview("g3-force-hand", (0.0, -1.65, 0.65), (0.0, 0.0, 0.02))
    push.location = (0, 0, 0)
    pull.location = (0, 0, 0)
    grab.location = (0, 0, 0)
    MODELS_DIR.mkdir(exist_ok=True)
    PUBLIC_MODELS.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS_DIR / "g3-force-hand.blend"), compress=True)
    bpy.ops.export_scene.gltf(
        filepath=str(PUBLIC_MODELS / "g3-force-hand.glb"),
        export_format="GLB",
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_apply=True,
    )
    print("Exported g3-force-hand.glb")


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

    cab = empty_node("CabinetBody", root)
    cw, cd, ch = 1.44, 0.92, 1.56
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

    door_w, door_h = cw - 0.18, 0.92
    door = empty_node("DoorHinge", cab, (-cw / 2 + 0.09, -cd / 2 + 0.02, 1.07))
    add_box("DoorSlab", (door_w, 0.06, door_h), (door_w / 2, 0, 0), door_wood, door, bevel=0.014)
    add_box("DoorInset", (door_w - 0.24, 0.025, door_h - 0.24), (door_w / 2, -0.028, 0), door_panel, door, bevel=0.008)
    add_box("DoorPushPlate", (0.16, 0.018, 0.30), (door_w - 0.18, -0.036, 0), brass, door, bevel=0.005)
    add_cyl("DoorHandlePost", 0.022, 0.065, (door_w - 0.18, -0.065, 0), steel, door, rot=(pi / 2, 0, 0))
    add_box("DoorHandleBar", (0.038, 0.038, 0.22), (door_w - 0.18, -0.092, 0), steel, door, bevel=0.012)
    for hz in (-0.28, 0.28):
        add_cyl(f"Hinge_{hz}", 0.024, 0.11, (0, -0.025, hz), dark_steel, door)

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

    def make_crate(node_name, wood_mat, has_books):
        crate = empty_node(node_name, root)
        w, d, h, t = 0.84, 0.84, 0.68, 0.048
        add_box(f"{node_name}_Floor", (w - 0.02, d - 0.02, 0.052), (0, 0, -h / 2 + 0.026), wood_mat, crate, bevel=0.008)
        for si, sz in enumerate((-0.20, 0.0, 0.20)):
            add_box(f"{node_name}_Front_{si}", (w, t, 0.175), (0, -d / 2 + t / 2, sz), wood_mat, crate, bevel=0.009)
            add_box(f"{node_name}_Back_{si}", (w, t, 0.175), (0, d / 2 - t / 2, sz), wood_mat, crate, bevel=0.009)
            add_box(f"{node_name}_Left_{si}", (t, d - t * 2, 0.175), (-w / 2 + t / 2, 0, sz), wood_mat, crate, bevel=0.009)
            add_box(f"{node_name}_Right_{si}", (t, d - t * 2, 0.175), (w / 2 - t / 2, 0, sz), wood_mat, crate, bevel=0.009)
        for sx in (-1, 1):
            for sy in (-1, 1):
                add_box(f"{node_name}_Corner_{sx}_{sy}", (0.072, 0.072, h + 0.015),
                        (sx * (w / 2 - 0.025), sy * (d / 2 - 0.025), 0), dark_steel, crate, bevel=0.009)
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

    ec = make_crate("EmptyCrate", crate_light, False)
    hc = make_crate("HeavyCrate", crate_heavy, True)
    # Preview layout
    cab.location = (-1.75, 0.4, 0)
    ec.location = (0.35, 0.2, 0.34)
    hc.location = (1.55, 0.2, 0.34)
    render_preview("g3-force-warehouse", (0.2, -4.6, 2.2), (0.0, 0.2, 0.65))
    cab.location = (0, 0, 0)
    ec.location = (0, 0, 0)
    hc.location = (0, 0, 0)
    MODELS_DIR.mkdir(exist_ok=True)
    PUBLIC_MODELS.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS_DIR / "g3-force-warehouse.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(PUBLIC_MODELS / "g3-force-warehouse.glb"), export_format="GLB", export_yup=True, export_cameras=False, export_lights=False, export_apply=True)
    print("Exported g3-force-warehouse.glb")


# ---------------------------------------------------------------------------
# 2. g3-force-balance.glb (g3-1-force/level: 흔들리는 무게 검사대)
#    FIXED: exact converging suspension rods from brass stirrup ring to 3 pan rim lugs!
#    Centered dynamic weight origins for 1:1 6-DOF Rapier cylinder colliders.
# ---------------------------------------------------------------------------
def build_balance():
    reset_scene()
    root = empty_node("BalanceRoot")

    iron = make_mat("CastIron", (0.20, 0.28, 0.34), metallic=0.55, roughness=0.42)
    steel = make_mat("MachinedSteel", (0.76, 0.82, 0.84), metallic=0.68, roughness=0.25)
    brass = make_mat("BrassWeight", (0.86, 0.65, 0.27), metallic=0.78, roughness=0.24)
    brass_dark = make_mat("BrassDark", (0.72, 0.50, 0.18), metallic=0.75, roughness=0.30)
    copper = make_mat("CopperAccent", (0.78, 0.42, 0.24), metallic=0.68, roughness=0.30)

    stand = empty_node("BalanceStand", root)
    add_box("StandFoot", (1.35, 0.72, 0.10), (0, 0, 0.05), iron, stand, bevel=0.022)
    add_box("StandStep", (0.88, 0.48, 0.06), (0, 0, 0.13), iron, stand, bevel=0.015)
    add_cone("StandPillar", 0.105, 0.060, 1.42, (0, 0, 0.87), iron, stand)
    add_box("PivotCradle", (0.22, 0.18, 0.12), (0, 0, 1.58), brass, stand, bevel=0.014)
    add_box("ZeroPlate", (0.44, 0.03, 0.22), (0, -0.22, 0.27), steel, stand, bevel=0.008)

    # Beam pivots at (0, 0, 1.64) in Blender -> (0, 1.64, 0) in Three.js
    beam = empty_node("BalanceBeam", root, (0, 0, 1.64))
    add_box("BeamMain", (3.24, 0.085, 0.10), (0, 0, 0), iron, beam, bevel=0.015)
    add_cyl("PivotPin", 0.055, 0.16, (0, 0, 0), brass, beam, rot=(pi / 2, 0, 0))
    add_cone("PointerNeedle", 0.028, 0.006, 0.96, (0, -0.055, -0.52), copper, beam, rot=(pi, 0, 0))
    for side in (-1, 1):
        # End brass hook pin where pan stirrup hangs cleanly at x = +-1.52
        add_cyl(f"EndHook_{side}", 0.032, 0.12, (side * 1.52, 0, -0.04), brass, beam, rot=(pi / 2, 0, 0))
        for step in (1, 2, 3):
            add_cyl(f"Notch_{side}_{step}", 0.020, 0.09, (side * step * 0.38, 0, 0.04), brass, beam)

    # Hanging pan: local origin (0,0,0) = exact brass stirrup ring touching beam end hook!
    # Three precision rods converge cleanly from (0, 0, -0.07) down to 3 rim lugs at R = 0.37, Z = -0.74!
    def make_pan(name):
        pan = empty_node(name, root)
        # Stirrup U-hook & top gather ring
        add_torus(f"{name}_TopRing", 0.052, 0.014, (0, 0, 0.0), brass, pan, rot=(pi / 2, 0, 0))
        add_cyl(f"{name}_ApexStem", 0.016, 0.08, (0, 0, -0.055), brass, pan)
        add_sphere(f"{name}_ApexHub", 0.030, (0, 0, -0.095), brass, pan)
        top_pt = (0.0, 0.0, -0.095)
        rim_r = 0.37
        rim_z = -0.74
        for idx, ang in enumerate((pi / 6, pi / 6 + 2 * pi / 3, pi / 6 + 4 * pi / 3)):
            lug_pt = (rim_r * cos(ang), rim_r * sin(ang), rim_z + 0.02)
            add_rod_between(f"{name}_Rod_{idx}", top_pt, lug_pt, 0.011, steel, pan, segments=14)
            add_sphere(f"{name}_Lug_{idx}", 0.022, lug_pt, brass, pan)
        # Deep solid concave dish pan (bottom inner surface at Z = -0.78, raised rim to -0.72)
        pan_dish_mat = make_mat(f"{name}_DishPewter", (0.52, 0.58, 0.62), metallic=0.58, roughness=0.34)
        add_cone(f"{name}_BottomDish", 0.31, 0.38, 0.075, (0, 0, -0.775), pan_dish_mat, pan, segments=36)
        add_torus(f"{name}_RimRing", 0.378, 0.026, (0, 0, -0.738), brass, pan)
        return pan

    lp = make_pan("LeftPan")
    rp = make_pan("RightPan")

    # Machined brass weights with local origin at EXACT geometric center (Z in [-H/2, +H/2])!
    # Total height of cylinder body = h_body; total height incl. knob = h_body + 0.09.
    def make_weight(name, r, h_body, mat):
        w = empty_node(name, root)
        # Center of the main cylinder at Z = 0 so Rapier cylinder(h_body/2, r) sits flush on y = h_body/2!
        add_cyl(f"{name}_Body", r, h_body, (0, 0, 0), mat, w, segments=32)
        add_torus(f"{name}_ChamferTop", r - 0.01, 0.012, (0, 0, h_body / 2 - 0.008), mat, w)
        add_cyl(f"{name}_Neck", r * 0.38, 0.042, (0, 0, h_body / 2 + 0.020), mat, w)
        add_cyl(f"{name}_Knob", r * 0.56, 0.048, (0, 0, h_body / 2 + 0.060), brass, w)
        return w

    w0 = make_weight("Weight1A", 0.125, 0.20, brass)
    w1 = make_weight("Weight2", 0.160, 0.30, brass_dark)
    w2 = make_weight("Weight1B", 0.125, 0.20, brass)

    # Preview in assembled pose
    lp.location = (-1.52, 0, 1.60)
    rp.location = (1.52, 0, 1.60)
    w0.location = (-0.75, -0.75, 0.10)
    w1.location = (0.0, -0.75, 0.15)
    w2.location = (0.75, -0.75, 0.10)
    render_preview("g3-force-balance", (0.0, -4.4, 1.8), (0.0, 0.0, 0.85))
    for node in (lp, rp, w0, w1, w2):
        node.location = (0, 0, 0)
    MODELS_DIR.mkdir(exist_ok=True)
    PUBLIC_MODELS.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS_DIR / "g3-force-balance.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(PUBLIC_MODELS / "g3-force-balance.glb"), export_format="GLB", export_yup=True, export_cameras=False, export_lights=False, export_apply=True)
    print("Exported g3-force-balance.glb")


# ---------------------------------------------------------------------------
# 3. g3-force-spring.glb (g3-1-force/spring: 수상한 두 꾸러미)
#    Centered dynamic parcel origins for 1:1 6-DOF Rapier box colliders.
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

    stand = empty_node("SpringStand", root)
    add_box("BasePlate", (1.28, 0.92, 0.09), (0, 0, 0.045), iron, stand, bevel=0.022)
    add_cyl("StandRod", 0.045, 2.38, (-0.42, 0, 1.24), steel, stand)
    add_box("TopBracket", (0.76, 0.14, 0.10), (-0.08, 0, 2.38), iron, stand, bevel=0.016)
    add_cyl("TopRing", 0.055, 0.08, (0.22, 0, 2.30), brass, stand)

    body = empty_node("ScaleBody", root, (0.22, 0, 2.24))
    add_cyl("HousingCapTop", 0.14, 0.09, (0, 0, -0.045), enamel, body)
    add_cyl("AcrylicTube", 0.125, 0.92, (0, 0, -0.55), glass, body)
    add_box("BackScalePlate", (0.16, 0.02, 0.88), (0, 0.07, -0.55), make_mat("ScalePaper", (0.97, 0.96, 0.91), 0, 0.75), body, bevel=0.004)
    add_cyl("HousingCapBot", 0.135, 0.08, (0, 0, -1.03), enamel, body)

    hook = empty_node("SpringHook", root)
    add_cyl("PointerDisc", 0.105, 0.032, (0, 0, 0.34), make_mat("PointerRed", (0.84, 0.26, 0.20), 0.15, 0.42), hook)
    add_cyl("HookStem", 0.022, 0.42, (0, 0, 0.14), brass, hook)
    add_torus("HookCurve", 0.065, 0.017, (0.045, 0, -0.08), brass, hook, rot=(pi / 2, 0, 0))

    # Centered Cloth Parcel (0.64 x 0.48 x 0.42 -> Z in [-0.21, +0.21])
    cloth_p = empty_node("ClothParcel", root)
    add_box("ClothBody", (0.64, 0.48, 0.42), (0, 0, 0), cloth, cloth_p, bevel=0.085)
    add_box("TwineX", (0.652, 0.048, 0.432), (0, 0, 0), twine, cloth_p, bevel=0.055)
    add_box("TwineY", (0.048, 0.492, 0.432), (0, 0, 0), twine, cloth_p, bevel=0.055)
    add_torus("ClothLoop", 0.052, 0.013, (0, 0, 0.255), brass, cloth_p, rot=(pi / 2, 0, 0))

    # Centered Iron Parcel (0.34 x 0.30 x 0.28 -> Z in [-0.14, +0.14])
    iron_p = empty_node("IronParcel", root)
    add_box("IronBody", (0.34, 0.30, 0.28), (0, 0, 0), iron_blk, iron_p, bevel=0.022)
    add_box("IronStrap", (0.36, 0.06, 0.30), (0, 0, 0), band, iron_p, bevel=0.008)
    add_torus("IronLoop", 0.048, 0.013, (0, 0, 0.18), brass, iron_p, rot=(pi / 2, 0, 0))

    stand.location = (-0.75, 0, 0)
    body.location = (-0.53, 0, 2.24)
    hook.location = (-0.53, 0, 1.12)
    cloth_p.location = (0.72, -0.2, 0.21)
    iron_p.location = (1.56, -0.2, 0.14)
    render_preview("g3-force-spring", (0.2, -4.4, 1.8), (0.2, 0.0, 1.0))
    for n in (stand, body, hook, cloth_p, iron_p):
        n.location = (0, 0, 0)
    MODELS_DIR.mkdir(exist_ok=True)
    PUBLIC_MODELS.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS_DIR / "g3-force-spring.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(PUBLIC_MODELS / "g3-force-spring.glb"), export_format="GLB", export_yup=True, export_cameras=False, export_lights=False, export_apply=True)
    print("Exported g3-force-spring.glb")


# ---------------------------------------------------------------------------
# 4. g3-force-lever.glb (g3-1-force/lever: 끼인 뚜껑 들어 올리기)
#    Centered dynamic FulcrumBlock & LeverBar & HatchLid for zero-clipping Rapier 3D!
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

    # Hatch pit base with a genuine recessed pry slot on the left side (for zero clipping!)
    hatch = empty_node("HatchBase", root)
    add_box("HatchBack", (1.24, 0.14, 0.36), (0, 0.52, 0.18), steel, hatch, bevel=0.015)
    add_box("HatchFront", (1.24, 0.14, 0.36), (0, -0.52, 0.18), steel, hatch, bevel=0.015)
    add_box("HatchRight", (0.18, 0.92, 0.36), (0.53, 0, 0.18), steel, hatch, bevel=0.015)
    add_box("HatchLeftLow", (0.16, 0.92, 0.24), (-0.54, 0, 0.12), steel, hatch, bevel=0.012)
    add_box("HatchFloor", (1.00, 0.92, 0.06), (0, 0, 0.03), make_mat("PitDark", (0.09, 0.13, 0.16), 0.1, 0.85), hatch, bevel=0.0)

    # Centered Heavy Lid (1.14 x 1.00 x 0.10 -> Z in [-0.05, +0.05])
    lid = empty_node("HatchLid", root)
    add_box("LidSlab", (1.14, 1.00, 0.10), (0, 0, 0), lid_mat, lid, bevel=0.016)
    add_box("LidTrim", (0.94, 0.80, 0.025), (0, 0, 0.055), warn, lid, bevel=0.008)
    for rx in (-0.42, 0.42):
        for ry in (-0.36, 0.36):
            add_cyl(f"Rivet_{rx}_{ry}", 0.026, 0.035, (rx, ry, 0.06), steel, lid)

    # Centered Triangular Fulcrum Wedge (width=0.38, depth=0.58, height=0.30 -> Z in [-0.15, +0.15])
    fulcrum = empty_node("FulcrumBlock", root)
    add_wedge("FulcrumWedge", 0.38, 0.58, 0.30, (0, 0, 0), hardwood, fulcrum)
    add_cyl("FulcrumCap", 0.024, 0.60, (0, 0, 0.15), steel, fulcrum, rot=(pi / 2, 0, 0))

    # Centered Long Lever Bar (2.40 x 0.11 x 0.065 -> Z in [-0.0325, +0.0325])
    bar = empty_node("LeverBar", root)
    add_box("BarShaft", (2.40, 0.11, 0.065), (0, 0, 0), bar_steel, bar, bevel=0.014)
    add_box("BarTip", (0.24, 0.12, 0.032), (1.18, 0, -0.012), steel, bar, bevel=0.008)
    add_box("BarGrip", (0.44, 0.13, 0.088), (-0.98, 0, 0), grip_rub, bar, bevel=0.022)

    hatch.location = (1.42, 0, 0)
    lid.location = (1.42, 0, 0.41)
    fulcrum.location = (0.40, 0, 0.15)
    bar.location = (-0.20, 0, 0.34)
    render_preview("g3-force-lever", (0.1, -4.4, 1.7), (0.3, 0.0, 0.45))
    for n in (hatch, lid, fulcrum, bar):
        n.location = (0, 0, 0)
    MODELS_DIR.mkdir(exist_ok=True)
    PUBLIC_MODELS.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS_DIR / "g3-force-lever.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(PUBLIC_MODELS / "g3-force-lever.glb"), export_format="GLB", export_yup=True, export_cameras=False, export_lights=False, export_apply=True)
    print("Exported g3-force-lever.glb")


# ---------------------------------------------------------------------------
# 5. g3-force-ramp.glb (g3-1-force/ramp: 경사로 놓기)
#    Includes LoadingDock, centered 6-DOF CargoCart, and two draggable planks!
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
    steep_wood = make_mat("SteepPlank", (0.72, 0.38, 0.21), metallic=0.03, roughness=0.60)
    long_wood = make_mat("LongPlank", (0.28, 0.50, 0.38), metallic=0.03, roughness=0.60)
    rail_dark = make_mat("PlankRail", (0.36, 0.24, 0.15), metallic=0.05, roughness=0.65)

    dock = empty_node("LoadingDock", root)
    add_box("DockBlock", (1.60, 1.70, 1.00), (0, 0, 0.50), stone, dock, bevel=0.024)
    add_box("DockLip", (1.65, 1.74, 0.06), (0, 0, 0.98), steel, dock, bevel=0.014)
    add_box("DoorFrameL", (0.18, 0.14, 1.06), (0.45, -0.50, 1.53), trim, dock, bevel=0.014)
    add_box("DoorFrameR", (0.18, 0.14, 1.06), (0.45,  0.50, 1.53), trim, dock, bevel=0.014)
    add_box("DoorFrameT", (0.18, 1.14, 0.14), (0.45,  0.00, 2.02), trim, dock, bevel=0.014)
    add_box("DoorBacking", (0.08, 0.88, 0.94), (0.56, 0.00, 1.49), door_bg, dock, bevel=0.0)

    # Centered 6-DOF CargoCart (total height 0.64 -> wheel bottom at Z = -0.26, crate top at +0.38)
    cart = empty_node("CargoCart", root)
    add_box("CartDeck", (0.68, 0.52, 0.075), (0, 0, -0.08), cart_blue, cart, bevel=0.014)
    add_box("CartCrate", (0.48, 0.42, 0.40), (0.04, 0, 0.155), crate_wood, cart, bevel=0.016)
    add_box("CartStrap", (0.50, 0.06, 0.42), (0.04, 0, 0.155), steel, cart, bevel=0.008)
    for sy in (-0.20, 0.20):
        add_cyl(f"HandlePost_{sy}", 0.018, 0.48, (-0.31, sy, 0.16), steel, cart)
    add_cyl("HandleCross", 0.022, 0.44, (-0.31, 0, 0.40), rubber, cart, rot=(pi / 2, 0, 0))
    for sx in (-0.22, 0.22):
        for sy in (-0.27, 0.27):
            add_cyl(f"Wheel_{sx}_{sy}", 0.105, 0.065, (sx, sy, -0.155), rubber, cart, rot=(pi / 2, 0, 0))
            add_cyl(f"Hub_{sx}_{sy}", 0.046, 0.072, (sx, sy, -0.155), hub, cart, rot=(pi / 2, 0, 0))

    # Draggable Steep Ramp Plank (length 2.0 m, thickness 0.07 m, width 0.88 m)
    def make_plank(name, length, mat):
        p = empty_node(name, root)
        add_box(f"{name}_Deck", (length, 0.88, 0.07), (0, 0, 0), mat, p, bevel=0.012)
        for sy in (-0.42, 0.42):
            add_box(f"{name}_Rail_{sy}", (length, 0.045, 0.065), (0, sy, 0.055), rail_dark, p, bevel=0.008)
        return p

    sp = make_plank("SteepPlank", 2.02, steep_wood)
    lp = make_plank("GentlePlank", 3.92, long_wood)

    dock.location = (2.25, 0, 0)
    sp.location = (0.55, 0, 0.50)
    sp.rotation_euler = (0, -0.52, 0)
    lp.location = (-0.5, -1.15, 0.04)
    cart.location = (-1.1, 0, 0.26)
    render_preview("g3-force-ramp", (0.2, -5.8, 2.5), (0.2, 0.0, 0.7))
    for n in (dock, sp, lp, cart):
        n.location = (0, 0, 0)
        n.rotation_euler = (0, 0, 0)
    MODELS_DIR.mkdir(exist_ok=True)
    PUBLIC_MODELS.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS_DIR / "g3-force-ramp.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(PUBLIC_MODELS / "g3-force-ramp.glb"), export_format="GLB", export_yup=True, export_cameras=False, export_lights=False, export_apply=True)
    print("Exported g3-force-ramp.glb")


if __name__ == "__main__":
    build_hands()
    build_warehouse()
    build_balance()
    build_spring()
    build_lever()
    build_ramp()
