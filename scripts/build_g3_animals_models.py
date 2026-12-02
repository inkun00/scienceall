r"""
Blender 4.5.15 LTS headless generator for Grade 3 Term 1 Unit 2 (`g3-1-animals`, 동물의 생활).
Produces 5 studio-grade .blend + .glb pairs with clean centered dynamic origins
matching 1:1 Rapier 3D colliders, plus EEVEE Next PNG previews for visual verification:
  1. g3-animals-classify.glb  (관찰실 카드 나누기: 분류 트레이, 잠자리/달팽이/개구리, 3D 돋보기)
  2. g3-animals-land.glb      (흙길에서 끊긴 발자국: 숲길·땅속 단면 수조, 두더지/토끼/지렁이, 운동 추적기)
  3. g3-animals-water-air.glb (수면 위와 수면 아래: 유리 수조·수면·꽃가지, 물고기/오리/나비, 유속 센서)
  4. g3-animals-habitats.glb  (서식지에서 온 음성 쪽지: 사막/바위산/극지방 3D 디오라마, 사막여우/산양/북극여우)
  5. g3-animals-invention.glb (수영 장갑 새 도면: 투명 수조, 레일 썰매, 맨손/물갈퀴 장갑 패들)

Run:
  & "C:\Users\user\AppData\Local\Programs\Blender\blender-4.5.15-windows-x64\blender.exe" -b --python scripts/build_g3_animals_models.py
"""
import math
from math import pi, sin, cos
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT / "models"
PUBLIC_MODELS = ROOT / "public" / "models"
PREVIEW_DIR = Path(
    r"C:\Users\user\.gemini\antigravity\brain\ea838c2e-eb93-4f80-805f-aa56fb27f7cc\scratch\blender_previews"
)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def make_mat(name, color, metallic=0.05, roughness=0.55, alpha=1.0, emission=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.25
    return mat


def empty_node(name, parent=None, loc=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    if parent:
        obj.parent = parent
    return obj


def shade_smooth(obj):
    if obj.type != "MESH":
        return
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_box(name, size, loc, mat, parent=None, rot=(0, 0, 0), bevel=0.012):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel, min(size) * 0.28)
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, r, h, loc, mat, parent=None, rot=(0, 0, 0), segs=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=h, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cone(name, r1, r2, h, loc, mat, parent=None, rot=(0, 0, 0), segs=24):
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r1, radius2=r2, depth=h, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_sphere(name, r, loc, mat, parent=None, scale=(1, 1, 1), segs=20, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    if scale != (1, 1, 1):
        obj.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_torus(name, major, minor, loc, mat, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=28, minor_segments=14, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_rod_between(name, p1, p2, r, mat, parent=None, segs=12):
    v1, v2 = Vector(p1), Vector(p2)
    diff = v2 - v1
    length = diff.length
    if length < 1e-5:
        return None
    mid = (v1 + v2) * 0.5
    q = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=length, location=mid)
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = q
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_capsule_between(name, p1, p2, r, mat, parent=None):
    add_rod_between(name + "_Cyl", p1, p2, r, mat, parent)
    add_sphere(name + "_A", r, p1, mat, parent, segs=14, rings=10)
    add_sphere(name + "_B", r, p2, mat, parent, segs=14, rings=10)


def render_preview(name, cam_loc, target_loc):
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.filepath = str(PREVIEW_DIR / f"{name}.png")

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.76, 0.83, 0.80, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 42
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = Vector(cam_loc)
    direction = Vector(target_loc) - Vector(cam_loc)
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    key_data = bpy.data.lights.new("KeyLight", "SUN")
    key_data.energy = 2.8
    key_obj = bpy.data.objects.new("KeyLight", key_data)
    bpy.context.collection.objects.link(key_obj)
    key_obj.rotation_euler = (0.75, 0.25, 0.55)

    fill_data = bpy.data.lights.new("FillLight", "AREA")
    fill_data.energy = 140
    fill_data.size = 4.0
    fill_obj = bpy.data.objects.new("FillLight", fill_data)
    bpy.context.collection.objects.link(fill_obj)
    fill_obj.location = (cam_loc[0] - 2.0, cam_loc[1] - 1.0, cam_loc[2] + 2.5)

    bpy.ops.render.render(write_still=True)

    for obj in (cam_obj, key_obj, fill_obj):
        bpy.data.objects.remove(obj, do_unlink=True)


def save_and_export(stem):
    MODELS_DIR.mkdir(exist_ok=True)
    PUBLIC_MODELS.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS_DIR / f"{stem}.blend"), compress=True)
    bpy.ops.export_scene.gltf(
        filepath=str(PUBLIC_MODELS / f"{stem}.glb"),
        export_format="GLB",
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_apply=True,
    )
    print(f"Exported {stem}.glb")


# ---------------------------------------------------------------------------
# 1. g3-animals-classify.glb (관찰실 카드 나누기)
#    Two wooden sorting trays + sculpted 3D Dragonfly, Snail, Frog + 3D Magnifier
#    All dynamic items have centered origins (Z in [-h/2, +h/2]) for 1:1 Rapier 3D!
# ---------------------------------------------------------------------------
def build_classify():
    reset_scene()
    root = empty_node("ClassifyRoot")

    wood = make_mat("TrayOak", (0.74, 0.56, 0.36), metallic=0.02, roughness=0.62)
    felt_wing = make_mat("WingFelt", (0.20, 0.52, 0.58), metallic=0.02, roughness=0.88)
    felt_nowing = make_mat("NoWingFelt", (0.58, 0.44, 0.28), metallic=0.02, roughness=0.88)
    brass = make_mat("BrassRim", (0.86, 0.65, 0.26), metallic=0.78, roughness=0.26)
    glass = make_mat("LensGlass", (0.86, 0.96, 1.0), metallic=0.05, roughness=0.08, alpha=0.35)
    handle_wood = make_mat("HandleWalnut", (0.44, 0.26, 0.14), metallic=0.04, roughness=0.52)

    df_body = make_mat("DragonflyTeal", (0.14, 0.52, 0.46), metallic=0.22, roughness=0.32)
    df_eye = make_mat("DragonflyEye", (0.38, 0.68, 0.22), metallic=0.12, roughness=0.22)
    df_wing = make_mat("DragonflyWing", (0.78, 0.94, 0.96), metallic=0.15, roughness=0.14, alpha=0.55)
    df_leg = make_mat("DragonflyLeg", (0.16, 0.24, 0.22), metallic=0.1, roughness=0.55)

    snail_skin = make_mat("SnailBody", (0.82, 0.72, 0.52), metallic=0.0, roughness=0.55)
    snail_shell = make_mat("SnailShell", (0.74, 0.46, 0.24), metallic=0.05, roughness=0.42)
    snail_band = make_mat("SnailBand", (0.46, 0.26, 0.14), metallic=0.05, roughness=0.46)
    eye_dark = make_mat("EyeDark", (0.07, 0.08, 0.09), metallic=0.1, roughness=0.18)

    frog_green = make_mat("FrogGreen", (0.28, 0.58, 0.26), metallic=0.02, roughness=0.45)
    frog_belly = make_mat("FrogBelly", (0.84, 0.88, 0.66), metallic=0.0, roughness=0.62)
    frog_gold = make_mat("FrogEyeGold", (0.92, 0.74, 0.20), metallic=0.1, roughness=0.22)

    def make_tray(name, felt_mat):
        t = empty_node(name, root)
        # Base plate (1.50 x 1.05 x 0.04) -> Z in [0, 0.04], walls up to Z = 0.13
        add_box(name + "_Base", (1.50, 1.05, 0.04), (0, 0, 0.02), wood, t, bevel=0.01)
        add_box(name + "_Felt", (1.36, 0.91, 0.014), (0, 0, 0.044), felt_mat, t, bevel=0.004)
        add_box(name + "_Back", (1.50, 0.06, 0.11), (0, 0.495, 0.075), wood, t, bevel=0.01)
        add_box(name + "_Front", (1.50, 0.06, 0.09), (0, -0.495, 0.065), wood, t, bevel=0.01)
        add_box(name + "_Left", (0.06, 0.94, 0.11), (-0.72, 0, 0.075), wood, t, bevel=0.01)
        add_box(name + "_Right", (0.06, 0.94, 0.11), (0.72, 0, 0.075), wood, t, bevel=0.01)
        return t

    wing_tray = make_tray("WingTray", felt_wing)
    nowing_tray = make_tray("NoWingTray", felt_nowing)

    # Dragonfly specimen (centered around Z=0, bounding ~0.58 x 0.52 x 0.18 -> Z in [-0.09, 0.09])
    df = empty_node("DragonflyModel", root)
    add_sphere("DF_Thorax", 0.065, (0.04, 0, 0.01), df_body, df, scale=(1.35, 0.9, 0.92))
    add_sphere("DF_Head", 0.055, (0.145, 0, 0.015), df_body, df, scale=(0.9, 1.15, 1.0))
    for sy in (-1, 1):
        add_sphere(f"DF_Eye_{sy}", 0.036, (0.165, sy * 0.036, 0.025), df_eye, df)
    # Segmented tail abdomen
    for k in range(5):
        tx = -0.055 - k * 0.056
        add_cyl(f"DF_Abd_{k}", 0.028 - k * 0.0025, 0.052, (tx, 0, 0.005), df_body, df, rot=(0, pi / 2, 0))
    # Four translucent iridescent wings (2 pairs!)
    for sy in (-1, 1):
        add_box(
            f"DF_ForeWing_{sy}",
            (0.085, 0.25, 0.008),
            (0.065, sy * 0.155, 0.055),
            df_wing,
            df,
            rot=(sy * 0.12, 0, sy * -0.18),
            bevel=0.003,
        )
        add_box(
            f"DF_HindWing_{sy}",
            (0.075, 0.22, 0.008),
            (-0.015, sy * 0.140, 0.045),
            df_wing,
            df,
            rot=(sy * 0.08, 0, sy * 0.16),
            bevel=0.003,
        )
        # 3 slender legs on each side (6 total!)
        for li, lx in enumerate((0.08, 0.03, -0.02)):
            p0 = (lx, sy * 0.04, -0.02)
            p1 = (lx + 0.02, sy * 0.085, -0.055)
            p2 = (lx + 0.01, sy * 0.105, -0.088)
            add_rod_between(f"DF_LegU_{sy}_{li}", p0, p1, 0.009, df_leg, df)
            add_rod_between(f"DF_LegL_{sy}_{li}", p1, p2, 0.008, df_leg, df)

    # Snail specimen (centered around Z=0, bounding ~0.42 x 0.26 x 0.26 -> Z in [-0.13, 0.13])
    sn = empty_node("SnailModel", root)
    add_sphere("SN_Foot", 0.10, (0.02, 0, -0.085), snail_skin, sn, scale=(2.05, 0.72, 0.45))
    add_sphere("SN_Head", 0.055, (0.175, 0, -0.045), snail_skin, sn, scale=(1.1, 0.85, 0.9))
    # Spiral shell (layered flattened spheres + dark stripe ring)
    add_sphere("SN_ShellMain", 0.115, (-0.03, 0, 0.015), snail_shell, sn, scale=(1.05, 0.82, 1.05))
    add_torus("SN_ShellWhirl1", 0.078, 0.032, (-0.03, 0.028, 0.015), snail_band, sn, rot=(pi / 2, 0, 0))
    add_torus("SN_ShellWhirl2", 0.042, 0.022, (-0.03, 0.052, 0.015), snail_shell, sn, rot=(pi / 2, 0, 0))
    # Two eyestalks
    for sy in (-1, 1):
        p0 = (0.195, sy * 0.022, -0.015)
        p1 = (0.235, sy * 0.048, 0.075)
        add_rod_between(f"SN_Stalk_{sy}", p0, p1, 0.010, snail_skin, sn)
        add_sphere(f"SN_Eye_{sy}", 0.016, p1, eye_dark, sn)

    # Frog specimen (centered around Z=0, bounding ~0.38 x 0.34 x 0.24 -> Z in [-0.12, 0.12])
    fr = empty_node("FrogModel", root)
    add_sphere("FR_Body", 0.12, (-0.01, 0, -0.01), frog_green, fr, scale=(1.25, 1.0, 0.78))
    add_sphere("FR_Belly", 0.10, (0.01, 0, -0.045), frog_belly, fr, scale=(1.08, 0.88, 0.55))
    add_sphere("FR_Head", 0.085, (0.115, 0, 0.015), frog_green, fr, scale=(1.05, 1.12, 0.78))
    for sy in (-1, 1):
        add_sphere(f"FR_EyeBulge_{sy}", 0.035, (0.135, sy * 0.052, 0.072), frog_gold, fr)
        add_sphere(f"FR_Pupil_{sy}", 0.018, (0.158, sy * 0.058, 0.078), eye_dark, fr)
        # Front legs
        add_capsule_between(f"FR_Arm_{sy}", (0.08, sy * 0.07, -0.03), (0.11, sy * 0.11, -0.105), 0.020, frog_green, fr)
        add_box(f"FR_Hand_{sy}", (0.06, 0.055, 0.018), (0.13, sy * 0.115, -0.11), frog_green, fr, bevel=0.005)
        # Long folded jumping hind legs!
        p_hip = (-0.08, sy * 0.08, -0.03)
        p_knee = (0.01, sy * 0.155, -0.005)
        p_ankle = (-0.11, sy * 0.15, -0.095)
        add_capsule_between(f"FR_Thigh_{sy}", p_hip, p_knee, 0.034, frog_green, fr)
        add_capsule_between(f"FR_Calf_{sy}", p_knee, p_ankle, 0.026, frog_green, fr)
        add_box(f"FR_Foot_{sy}", (0.11, 0.065, 0.018), (-0.06, sy * 0.16, -0.11), frog_green, fr, bevel=0.005)

    # 3D Magnifying Glass (centered around Z=0, flat resting on table Z in [-0.035, 0.035])
    mag = empty_node("MagnifierTool", root)
    add_torus("MagRim", 0.19, 0.024, (0, 0.12, 0), brass, mag)
    add_cyl("MagLens", 0.175, 0.016, (0, 0.12, 0), glass, mag)
    add_cyl("MagCollar", 0.028, 0.055, (0, -0.085, 0), brass, mag, rot=(pi / 2, 0, 0))
    add_cyl("MagHandle", 0.026, 0.28, (0, -0.25, 0), handle_wood, mag, rot=(pi / 2, 0, 0))
    add_sphere("MagPommel", 0.029, (0, -0.39, 0), brass, mag)

    # Preview layout
    wing_tray.location = (-1.02, 0.42, 0)
    nowing_tray.location = (1.02, 0.42, 0)
    df.location = (-0.95, -0.58, 0.09)
    sn.location = (0.0, -0.58, 0.13)
    fr.location = (0.95, -0.58, 0.12)
    mag.location = (0.0, -0.12, 0.04)
    render_preview("g3-animals-classify", (0.0, -3.5, 2.25), (0.0, 0.0, 0.18))

    for n in (wing_tray, nowing_tray, df, sn, fr, mag):
        n.location = (0, 0, 0)
    save_and_export("g3-animals-classify")


# ---------------------------------------------------------------------------
# 2. g3-animals-land.glb (흙길에서 끊긴 발자국)
#    Forest path + underground cutaway soil terrarium + Mole, Rabbit, Earthworm + Motion Tracker
# ---------------------------------------------------------------------------
def build_land():
    reset_scene()
    root = empty_node("LandRoot")

    wood = make_mat("BoxOak", (0.58, 0.40, 0.24), metallic=0.04, roughness=0.60)
    soil_top = make_mat("SoilDark", (0.42, 0.27, 0.15), metallic=0.0, roughness=0.92)
    soil_deep = make_mat("SoilDeep", (0.26, 0.16, 0.09), metallic=0.0, roughness=0.95)
    grass = make_mat("ForestGrass", (0.22, 0.54, 0.20), metallic=0.0, roughness=0.82)
    stump_bark = make_mat("StumpBark", (0.40, 0.25, 0.14), metallic=0.0, roughness=0.84)
    stump_top = make_mat("StumpRing", (0.80, 0.68, 0.48), metallic=0.0, roughness=0.72)
    glass = make_mat("TerrariumGlass", (0.88, 0.96, 0.98), metallic=0.05, roughness=0.06, alpha=0.08)
    mole_fur = make_mat("MoleFur", (0.24, 0.20, 0.19), metallic=0.02, roughness=0.82)
    mole_pink = make_mat("MolePink", (0.86, 0.60, 0.56), metallic=0.02, roughness=0.52)
    rabbit_fur = make_mat("RabbitCream", (0.91, 0.86, 0.78), metallic=0.0, roughness=0.78)
    rabbit_ear = make_mat("RabbitInnerEar", (0.90, 0.68, 0.66), metallic=0.0, roughness=0.68)
    worm_skin = make_mat("WormBody", (0.76, 0.38, 0.34), metallic=0.04, roughness=0.42)
    worm_band = make_mat("WormBand", (0.88, 0.58, 0.48), metallic=0.04, roughness=0.40)
    eye_dark = make_mat("EyeDark", (0.06, 0.07, 0.08), metallic=0.1, roughness=0.18)
    tracker_teal = make_mat("TrackerTeal", (0.16, 0.48, 0.54), metallic=0.25, roughness=0.36)
    brass = make_mat("BrassAccent", (0.86, 0.65, 0.26), metallic=0.75, roughness=0.26)
    clod_mat = make_mat("DirtClod", (0.42, 0.29, 0.18), metallic=0.0, roughness=0.95)

    # Terrarium Soil Bed (4.20 wide x 1.25 deep x 0.72 soil height; surface at Z = 0.72!)
    bed = empty_node("SoilTerrarium", root)
    add_box("TerrariumBase", (4.34, 1.38, 0.08), (0, 0, 0.04), wood, bed, bevel=0.014)
    add_box("TerrariumBackWall", (4.34, 0.08, 0.78), (0, 0.65, 0.43), wood, bed, bevel=0.012)
    add_box("TerrariumLeftWall", (0.08, 1.30, 0.78), (-2.13, 0, 0.43), wood, bed, bevel=0.012)
    add_box("TerrariumRightWall", (0.08, 1.30, 0.78), (2.13, 0, 0.43), wood, bed, bevel=0.012)
    # Cutaway soil block (recessed behind front glass so underground tunnel is crystal clear!)
    add_box("DeepSoilBlock", (4.16, 0.92, 0.42), (0, 0.14, 0.29), soil_deep, bed, bevel=0.01)
    add_box("TopSoilBlock", (4.16, 0.96, 0.20), (0, 0.12, 0.60), soil_top, bed, bevel=0.01)
    add_box("GrassTurf", (4.16, 1.00, 0.045), (0, 0.10, 0.72), grass, bed, bevel=0.012)
    # Front glass panel & ruler frame
    add_box("FrontGlass", (4.18, 0.025, 0.72), (0, -0.63, 0.44), glass, bed, bevel=0.004)
    add_box("FrontLip", (4.34, 0.06, 0.05), (0, -0.64, 0.09), wood, bed, bevel=0.008)
    # Woodland tree stump hurdle on grass surface (for Rabbit jump!)
    add_cyl("WoodStump", 0.14, 0.22, (0.05, 0.08, 0.84), stump_bark, bed, segs=18)
    add_cyl("WoodStumpTop", 0.135, 0.015, (0.05, 0.08, 0.95), stump_top, bed, segs=18)
    # Decorative grass tufts along back edge
    for gx in (-1.6, -0.8, 0.75, 1.55):
        for b in (-0.06, 0, 0.06):
            add_cone(f"Tuft_{gx}_{b}", 0.025, 0.004, 0.16, (gx + b, 0.45, 0.81), grass, bed, rot=(0.15, b * 3.0, 0), segs=8)

    # Mole (두더지: articulated torso, probing head/snout, lateral-stroke spade forepaws, bracing hind feet!)
    mole = empty_node("MoleModel", root)
    mole_torso = empty_node("MoleTorso", mole)
    add_sphere("MoleBody", 0.12, (-0.02, 0, 0), mole_fur, mole_torso, scale=(1.55, 0.95, 0.85))
    add_cyl("MoleTail", 0.015, 0.08, (-0.21, 0, -0.03), mole_pink, mole_torso, rot=(0, 1.25, 0))
    mole_head = empty_node("MoleHeadPivot", mole_torso, (0.11, 0, -0.01))
    add_sphere("MoleHead", 0.085, (0.035, 0, 0), mole_fur, mole_head, scale=(1.2, 0.9, 0.82))
    add_cone("MoleSnout", 0.042, 0.015, 0.095, (0.135, 0, -0.006), mole_pink, mole_head, rot=(0, pi / 2, 0))
    for sy in (-1, 1):
        add_sphere(f"MoleEye_{sy}", 0.012, (0.075, sy * 0.048, 0.032), eye_dark, mole_head)
        # Broad outward-facing spade forepaw pivoted at shoulder for true lateral breaststroke digging!
        paw = empty_node(f"MolePaw_{sy}", mole_torso, (0.095, sy * 0.095, -0.035))
        add_capsule_between(f"MoleArm_{sy}", (0, 0, 0), (0.04, sy * 0.045, -0.025), 0.024, mole_fur, paw)
        add_box(f"MolePalm_{sy}", (0.105, 0.095, 0.028), (0.065, sy * 0.055, -0.025), mole_pink, paw, rot=(sy * 0.65, 0.25, sy * -0.35), bevel=0.008)
        for ci in (-1, 0, 1):
            add_cone(f"MoleClaw_{sy}_{ci}", 0.009, 0.002, 0.048, (0.125, sy * (0.065 + ci * 0.024), -0.028), brass, paw, rot=(0, pi / 2 + 0.22, sy * -0.35), segs=8)
        hind = empty_node(f"MoleHind_{sy}", mole_torso, (-0.11, sy * 0.08, -0.055))
        add_box(f"MoleHindFoot_{sy}", (0.075, 0.048, 0.024), (0.01, 0, -0.03), mole_pink, hind, bevel=0.006)

    # Rabbit (토끼: articulated torso/spine, head+ears, synchronized kicking hind legs, landing front paws!)
    rab = empty_node("RabbitModel", root)
    rab_torso = empty_node("RabTorso", rab)
    add_sphere("RabBody", 0.135, (-0.02, 0, -0.01), rabbit_fur, rab_torso, scale=(1.32, 0.92, 0.94))
    add_sphere("RabTail", 0.055, (-0.195, 0, 0.0), rabbit_fur, rab_torso)
    rab_head = empty_node("RabHeadPivot", rab_torso, (0.10, 0, 0.045))
    add_sphere("RabHead", 0.092, (0.048, 0, 0.025), rabbit_fur, rab_head, scale=(1.08, 0.92, 0.95))
    add_sphere("RabNose", 0.016, (0.145, 0, 0.025), rabbit_ear, rab_head)
    for sy in (-1, 1):
        add_sphere(f"RabEye_{sy}", 0.018, (0.098, sy * 0.055, 0.050), eye_dark, rab_head)
        ear = empty_node(f"RabEar_{sy}", rab_head, (0.015, sy * 0.042, 0.095))
        add_sphere(f"RabEarOuter_{sy}", 0.036, (0, 0, 0.085), rabbit_fur, ear, scale=(0.65, 0.55, 2.7))
        add_sphere(f"RabEarIn_{sy}", 0.022, (0.01, 0, 0.085), rabbit_ear, ear, scale=(0.45, 0.38, 2.2))
        # Powerful articulated hind leg pivoted at hip!
        hind = empty_node(f"RabHind_{sy}", rab_torso, (-0.095, sy * 0.092, -0.055))
        add_sphere(f"RabThigh_{sy}", 0.078, (0, 0, -0.02), rabbit_fur, hind, scale=(1.15, 0.72, 1.0))
        add_box(f"RabFoot_{sy}", (0.155, 0.052, 0.032), (0.055, 0, -0.088), rabbit_fur, hind, bevel=0.01)
        # Articulated front landing paw pivoted at shoulder!
        front = empty_node(f"RabFront_{sy}", rab_torso, (0.085, sy * 0.065, -0.04))
        add_capsule_between(f"RabArm_{sy}", (0, 0, 0), (0.022, 0, -0.105), 0.024, rabbit_fur, front)

    # Earthworm (지렁이: 14 densely overlapping ring segments for genuine hydrostatic peristalsis!)
    worm = empty_node("EarthwormModel", root)
    for k in range(14):
        seg = empty_node(f"WormSeg_{k}", worm, (-0.21 + k * 0.032, 0, 0))
        is_clitellum = k in (9, 10)
        is_tip = k in (0, 13)
        r_seg = 0.027 if is_clitellum else (0.015 if is_tip else 0.021)
        mat_s = worm_band if is_clitellum else worm_skin
        add_sphere(f"WormMesh_{k}", r_seg, (0, 0, 0), mat_s, seg, scale=(1.35, 0.96, 0.88))

    # Dirt clod prefab for real Rapier flying soil particles when Mole digs!
    clod = empty_node("DirtClodPrefab", root)
    add_sphere("ClodMesh", 0.038, (0, 0, 0), clod_mat, clod, scale=(1.2, 0.9, 0.85), segs=10, rings=8)

    # Draggable 3D Motion Tracker Instrument (운동 추적기, centered around Z=0, Z in [-0.09, 0.09])
    tracker = empty_node("MotionTrackerTool", root)
    add_box("TrackerBody", (0.22, 0.14, 0.15), (0, 0, 0), tracker_teal, tracker, bevel=0.02)
    add_cyl("TrackerLens", 0.048, 0.04, (0, -0.08, 0.01), brass, tracker, rot=(pi / 2, 0, 0))
    add_cyl("TrackerAntenna", 0.008, 0.12, (0.07, 0.03, 0.12), brass, tracker)
    add_sphere("TrackerTip", 0.018, (0.07, 0.03, 0.185), mole_pink, tracker)

    # Preview arrangement
    mole.location = (-1.35, -0.34, 0.34)
    rab.location = (-1.15, 0.05, 0.90)
    worm.location = (1.15, -0.30, 0.77)
    tracker.location = (-1.65, -0.95, 0.10)
    clod.location = (-1.60, -0.34, 0.32)
    render_preview("g3-animals-land", (0.0, -4.6, 1.95), (0.0, 0.0, 0.55))

    for n in (bed, mole, rab, worm, clod, tracker):
        n.location = (0, 0, 0)
    save_and_export("g3-animals-land")


# ---------------------------------------------------------------------------
# 3. g3-animals-water-air.glb (수면 위와 수면 아래)
#    Clear glass aquarium + water volume + flower branch + Fish, Duck, Butterfly + Flow Sensor
# ---------------------------------------------------------------------------
def build_water_air():
    reset_scene()
    root = empty_node("WaterAirRoot")

    frame_wood = make_mat("TankFrame", (0.24, 0.32, 0.38), metallic=0.45, roughness=0.42)
    glass = make_mat("TankGlass", (0.86, 0.96, 1.0), metallic=0.05, roughness=0.06, alpha=0.09)
    water = make_mat("WaterVol", (0.18, 0.72, 0.88), metallic=0.05, roughness=0.08, alpha=0.22)
    sand = make_mat("RiverSand", (0.78, 0.70, 0.52), metallic=0.0, roughness=0.88)
    weed = make_mat("AquaWeed", (0.22, 0.58, 0.34), metallic=0.0, roughness=0.72)

    fish_org = make_mat("FishOrange", (0.94, 0.48, 0.18), metallic=0.15, roughness=0.28)
    fish_fin = make_mat("FishFin", (0.98, 0.76, 0.36), metallic=0.08, roughness=0.35, alpha=0.82)
    duck_white = make_mat("DuckWhite", (0.96, 0.95, 0.91), metallic=0.0, roughness=0.62)
    duck_head = make_mat("DuckTeal", (0.16, 0.46, 0.36), metallic=0.14, roughness=0.38)
    duck_bill = make_mat("DuckOrange", (0.92, 0.54, 0.16), metallic=0.02, roughness=0.45)
    bf_wing = make_mat("ButterflyGold", (0.96, 0.76, 0.22), metallic=0.08, roughness=0.42)
    bf_trim = make_mat("ButterflyTrim", (0.20, 0.24, 0.30), metallic=0.05, roughness=0.50)
    eye_dark = make_mat("EyeDark", (0.06, 0.07, 0.08), metallic=0.1, roughness=0.18)
    sensor_steel = make_mat("SensorSteel", (0.72, 0.80, 0.84), metallic=0.72, roughness=0.25)
    brass = make_mat("BrassRing", (0.86, 0.65, 0.26), metallic=0.78, roughness=0.26)
    coral = make_mat("FlowerCoral", (0.92, 0.42, 0.48), metallic=0.02, roughness=0.58)

    # Glass Aquarium Tank (4.20 wide x 1.24 deep x 1.15 tall; water surface at Z = 1.02)
    tank = empty_node("AquariumTank", root)
    add_box("TankBottom", (4.30, 1.32, 0.08), (0, 0, 0.04), frame_wood, tank, bevel=0.012)
    add_box("RiverBed", (4.12, 1.16, 0.10), (0, 0, 0.13), sand, tank, bevel=0.02)
    add_box("WaterVolume", (4.10, 1.14, 0.86), (0, 0, 0.60), water, tank, bevel=0.0)
    # Corner pillars & glass walls
    for sx in (-2.11, 2.11):
        for sy in (-0.62, 0.62):
            add_box(f"Post_{sx}_{sy}", (0.07, 0.07, 1.16), (sx, sy, 0.64), frame_wood, tank, bevel=0.01)
    add_box("GlassFront", (4.14, 0.02, 1.10), (0, -0.62, 0.64), glass, tank, bevel=0.0)
    add_box("GlassBack", (4.14, 0.02, 1.10), (0, 0.62, 0.64), glass, tank, bevel=0.0)
    # Aquatic plants along tank back
    for wx in (-1.55, -0.45, 0.85, 1.65):
        for k in range(3):
            add_cone(f"Weed_{wx}_{k}", 0.032, 0.005, 0.45 + k * 0.08, (wx + k * 0.06, 0.40, 0.38), weed, tank, rot=(0.08, -0.15 + k * 0.14, 0), segs=8)
    # Airside flower branch on right rim for Butterfly
    add_rod_between("FlowerStem", (1.95, 0.35, 1.16), (1.75, 0.18, 1.72), 0.018, weed, tank)
    for k in range(5):
        ang = k * 2 * pi / 5
        add_sphere(f"Petal_{k}", 0.055, (1.75 + 0.06 * cos(ang), 0.18 + 0.06 * sin(ang), 1.74), coral, tank, scale=(1.1, 1.1, 0.45))
    add_sphere("FlowerCenter", 0.038, (1.75, 0.18, 1.75), bf_wing, tank)

    # Fish (물고기: articulated tail fin!)
    fish = empty_node("FishModel", root)
    add_sphere("FishBody", 0.12, (0, 0, 0), fish_org, fish, scale=(1.85, 0.62, 0.92))
    for sy in (-1, 1):
        add_sphere(f"FishEye_{sy}", 0.024, (0.145, sy * 0.052, 0.025), duck_white, fish)
        add_sphere(f"FishPupil_{sy}", 0.014, (0.158, sy * 0.062, 0.028), eye_dark, fish)
        add_box(f"FishPecFin_{sy}", (0.11, 0.08, 0.014), (0.04, sy * 0.085, -0.045), fish_fin, fish, rot=(sy * 0.45, 0, sy * -0.5), bevel=0.004)
    add_box("FishDorsal", (0.16, 0.016, 0.09), (-0.01, 0, 0.11), fish_fin, fish, rot=(0, -0.25, 0), bevel=0.004)
    fish_tail = empty_node("FishTail", fish, (-0.20, 0, 0))
    add_box("FishTailTop", (0.14, 0.018, 0.095), (-0.07, 0, 0.045), fish_fin, fish_tail, rot=(0, 0.45, 0), bevel=0.005)
    add_box("FishTailBot", (0.14, 0.018, 0.095), (-0.07, 0, -0.045), fish_fin, fish_tail, rot=(0, -0.45, 0), bevel=0.005)

    # Duck (오리: articulated submerged webbed feet!)
    duck = empty_node("DuckModel", root)
    add_sphere("DuckBody", 0.15, (-0.02, 0, 0.04), duck_white, duck, scale=(1.55, 0.95, 0.78))
    add_sphere("DuckNeck", 0.062, (0.16, 0, 0.16), duck_head, duck, scale=(0.95, 0.9, 1.55))
    add_sphere("DuckHead", 0.078, (0.19, 0, 0.255), duck_head, duck, scale=(1.1, 0.95, 0.92))
    add_box("DuckBill", (0.11, 0.065, 0.032), (0.285, 0, 0.24), duck_bill, duck, bevel=0.012)
    for sy in (-1, 1):
        add_sphere(f"DuckEye_{sy}", 0.016, (0.23, sy * 0.058, 0.275), eye_dark, duck)
        add_sphere(f"DuckWing_{sy}", 0.11, (-0.03, sy * 0.125, 0.065), duck_white, duck, scale=(1.35, 0.35, 0.65))
        foot = empty_node(f"DuckFoot_{sy}", duck, (-0.04, sy * 0.08, -0.05))
        add_rod_between(f"DuckLeg_{sy}", (0, 0, 0), (-0.02, 0, -0.14), 0.016, duck_bill, foot)
        # Wide webbed paddle!
        add_box(f"DuckWeb_{sy}", (0.13, 0.105, 0.016), (0.01, 0, -0.15), duck_bill, foot, rot=(0, 0.25, 0), bevel=0.005)

    # Butterfly (나비: articulated left & right wings with natural dihedral!)
    bf = empty_node("ButterflyModel", root)
    add_cyl("BF_Body", 0.022, 0.20, (0, 0, 0), bf_trim, bf, rot=(0, pi / 2, 0))
    add_sphere("BF_Head", 0.028, (0.11, 0, 0.005), bf_trim, bf)
    for sy in (-1, 1):
        add_rod_between(f"BF_Ant_{sy}", (0.12, sy * 0.01, 0.02), (0.17, sy * 0.045, 0.07), 0.005, bf_trim, bf)
        wing = empty_node(f"BF_Wing_{sy}", bf, (0.02, sy * 0.018, 0.01))
        wing.rotation_euler = (sy * 0.48, 0, 0)
        add_sphere(f"BF_Fore_{sy}", 0.13, (0.055, sy * 0.13, 0.01), bf_wing, wing, scale=(1.05, 1.40, 0.10))
        add_sphere(f"BF_Hind_{sy}", 0.10, (-0.075, sy * 0.098, 0.005), bf_wing, wing, scale=(0.95, 1.20, 0.10))
        add_sphere(f"BF_Spot_{sy}", 0.038, (0.075, sy * 0.165, 0.024), bf_trim, wing, scale=(1.0, 1.0, 0.25))

    # Draggable Flow & Motion Sensor Probe (유속·움직임 센서, centered around Z=0)
    probe = empty_node("FlowSensorTool", root)
    add_cyl("ProbeGrip", 0.032, 0.24, (0, 0, 0.08), frame_wood, probe)
    add_cyl("ProbeShaft", 0.014, 0.22, (0, 0, -0.10), sensor_steel, probe)
    add_torus("ProbeRing", 0.052, 0.012, (0, 0, -0.22), brass, probe, rot=(pi / 2, 0, 0))
    add_sphere("ProbeRotor", 0.022, (0, 0, -0.22), coral, probe)

    # Preview layout
    fish.location = (-1.25, 0, 0.56)
    duck.location = (-1.15, 0, 1.04)
    bf.location = (-1.20, 0, 1.62)
    probe.location = (-1.85, -0.92, 0.26)
    render_preview("g3-animals-water-air", (0.0, -4.8, 2.05), (0.0, 0.0, 0.92))

    for n in (tank, fish, duck, bf, probe):
        n.location = (0, 0, 0)
    save_and_export("g3-animals-water-air")


# ---------------------------------------------------------------------------
# 4. g3-animals-habitats.glb (서식지에서 온 음성 쪽지)
#    3-Biome 3D Diorama Table (Desert, Rocky Mountain, Polar Ice) + Fennec, Goral, Arctic Fox
# ---------------------------------------------------------------------------
def build_habitats():
    reset_scene()
    root = empty_node("HabitatsRoot")

    wood = make_mat("BoardOak", (0.64, 0.46, 0.28), metallic=0.03, roughness=0.60)
    sand = make_mat("DesertSand", (0.90, 0.75, 0.44), metallic=0.0, roughness=0.88)
    burrow_dark = make_mat("BurrowDark", (0.18, 0.12, 0.08), metallic=0.0, roughness=0.96)
    cactus = make_mat("DesertCactus", (0.24, 0.56, 0.30), metallic=0.0, roughness=0.72)
    rock = make_mat("MountainRock", (0.48, 0.50, 0.53), metallic=0.06, roughness=0.84)
    rock_dark = make_mat("MountainDark", (0.34, 0.36, 0.40), metallic=0.08, roughness=0.88)
    snow = make_mat("PolarSnow", (0.92, 0.96, 0.99), metallic=0.02, roughness=0.58)
    ice = make_mat("GlacierIce", (0.58, 0.84, 0.95), metallic=0.12, roughness=0.18)

    fennec_fur = make_mat("FennecSand", (0.88, 0.72, 0.48), metallic=0.0, roughness=0.78)
    fennec_ear = make_mat("FennecInner", (0.94, 0.76, 0.68), metallic=0.0, roughness=0.70)
    goral_fur = make_mat("GoralBrown", (0.46, 0.42, 0.38), metallic=0.0, roughness=0.82)
    hoof_mat = make_mat("DarkHoof", (0.14, 0.14, 0.15), metallic=0.12, roughness=0.35)
    arctic_fur = make_mat("ArcticWhite", (0.97, 0.97, 0.98), metallic=0.0, roughness=0.86)
    eye_dark = make_mat("EyeDark", (0.06, 0.07, 0.08), metallic=0.1, roughness=0.18)

    # Diorama Table (4.50 wide x 2.20 deep, 3 distinct biome bays across back + front staging strip)
    board = empty_node("DioramaBoard", root)
    add_box("BoardBase", (4.56, 2.26, 0.08), (0, 0, 0.04), wood, board, bevel=0.015)
    add_box("DividerL", (0.06, 1.48, 0.16), (-0.75, 0.34, 0.14), wood, board, bevel=0.01)
    add_box("DividerR", (0.06, 1.48, 0.16), (0.75, 0.34, 0.14), wood, board, bevel=0.01)

    # Bay 1 (Left, x = -1.50): Rocky Mountain (바위산)
    add_box("MtnFloor", (1.42, 1.46, 0.06), (-1.50, 0.34, 0.10), rock_dark, board, bevel=0.015)
    add_cone("MtnPeakMain", 0.56, 0.12, 0.68, (-1.62, 0.58, 0.44), rock, board, segs=7)
    add_cone("MtnPeakSide", 0.38, 0.08, 0.46, (-1.15, 0.66, 0.34), rock_dark, board, segs=6)
    add_box("MtnLedge", (0.58, 0.46, 0.16), (-1.46, 0.18, 0.20), rock, board, bevel=0.03)

    # Bay 2 (Center, x = 0.0): Polar Ice (극지방)
    add_box("IceFloor", (1.42, 1.46, 0.06), (0.0, 0.34, 0.10), snow, board, bevel=0.02)
    add_cone("Glacier1", 0.40, 0.06, 0.62, (-0.34, 0.68, 0.42), ice, board, segs=5)
    add_cone("Glacier2", 0.34, 0.10, 0.44, (0.36, 0.66, 0.33), ice, board, segs=5)
    add_sphere("SnowDrift", 0.46, (0.0, 0.22, 0.12), snow, board, scale=(1.2, 0.85, 0.24))

    # Bay 3 (Right, x = +1.50): Desert (사막) with clearly visible shaded burrow!
    add_box("SandFloor", (1.42, 1.46, 0.06), (1.50, 0.34, 0.10), sand, board, bevel=0.02)
    add_sphere("SandDune", 0.56, (1.55, 0.64, 0.16), sand, board, scale=(1.22, 0.72, 0.52))
    add_cyl("BurrowArch", 0.22, 0.22, (1.45, 0.24, 0.22), sand, board, rot=(pi / 2, 0, 0), segs=18)
    add_cyl("BurrowHole", 0.155, 0.26, (1.45, 0.21, 0.20), burrow_dark, board, rot=(pi / 2, 0, 0), segs=18)
    # Saguaro cactus
    add_cyl("CactusTrunk", 0.055, 0.44, (1.96, 0.54, 0.34), cactus, board)
    add_sphere("CactusTop", 0.055, (1.96, 0.54, 0.56), cactus, board)
    add_capsule_between("CactusArm", (1.96, 0.54, 0.32), (1.84, 0.54, 0.42), 0.036, cactus, board)

    def import_fox_mesh(name, parent, mat_coat, mode="fennec"):
        fox_path = MODELS_DIR / "vendor" / "Fox.glb"
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(fox_path))
        added = [o for o in bpy.data.objects if o not in before]
        mesh_obj = None
        for o in added:
            if o.type == "MESH" and len(o.data.vertices) > 500:
                mesh_obj = o
        if mesh_obj is None:
            raise RuntimeError("Could not locate Fox mesh in vendor/Fox.glb")
        # Bake evaluated vertices in world space with pure Python matrix math (no bpy.ops selection gotchas!)
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()
        eval_obj = mesh_obj.evaluated_get(depsgraph)
        baked_mesh = bpy.data.meshes.new_from_object(eval_obj)
        baked_obj = bpy.data.objects.new(name + "_Mesh", baked_mesh)
        bpy.context.collection.objects.link(baked_obj)
        baked_mesh.transform(mesh_obj.matrix_world)
        for o in added:
            bpy.data.objects.remove(o, do_unlink=True)
        mesh_obj = baked_obj

        # Weld split glTF vertices BEFORE morphing/subsurf so the sculpted mesh is watertight & smooth!
        bm = bmesh.new()
        bm.from_mesh(mesh_obj.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.05)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh_obj.data)
        bm.free()
        mesh_obj.data.update()

        # Anatomically morph the upright 1,728-vertex sculpted quadruped (feet at Z~0, head at -Y, tail at +Y)!
        for v in mesh_obj.data.vertices:
            x, y, z = v.co.x, v.co.y, v.co.z
            if mode == "fennec":
                if y < -18.0 and z > 62.0:
                    dz = z - 62.0
                    z = 62.0 + dz * 2.25
                    x = x * (1.0 + 0.032 * dz)
                elif y > 35.0:
                    x *= 0.90
                else:
                    x *= 0.88
            elif mode == "arctic":
                if y < -18.0 and z > 62.0:
                    z = 62.0 + (z - 62.0) * 0.42
                    x *= 0.85
                elif y > 32.0:
                    x *= 1.38
                    z = 32.0 + (z - 32.0) * 1.25
                elif z > 22.0:
                    x *= 1.26
                    z = 22.0 + (z - 22.0) * 1.10
            elif mode == "goral":
                if y > 36.0:
                    dy = y - 36.0
                    y = 36.0 + dy * 0.18
                    z = 48.0 + (z - 48.0) * 0.35
                    x *= 0.50
                elif y < -42.0:
                    y = -42.0 + (y + 42.0) * 0.58
                    z -= 2.5
                elif y < -18.0 and z > 62.0:
                    z = 62.0 + (z - 62.0) * 0.70
                    x *= 1.22
                elif z > 24.0:
                    x *= 1.30
                    z = 24.0 + (z - 24.0) * 1.15
                else:
                    x *= 1.15
            v.co = Vector((x, y, z))

        # Pure matrix rotate (+90 deg Z so head faces +X!) & scale to diorama size & center origin!
        scale_val = 0.0044 if mode == "fennec" else (0.0046 if mode == "arctic" else 0.0050)
        xform = Matrix.Rotation(pi / 2, 4, "Z") @ Matrix.Scale(scale_val, 4)
        mesh_obj.data.transform(xform)
        verts = [v.co for v in mesh_obj.data.vertices]
        cx = 0.5 * (min(p.x for p in verts) + max(p.x for p in verts))
        cy = 0.5 * (min(p.y for p in verts) + max(p.y for p in verts))
        cz = 0.5 * (min(p.z for p in verts) + max(p.z for p in verts))
        mesh_obj.data.transform(Matrix.Translation((-cx, -cy, -cz)))
        mesh_obj.data.update()

        # Select explicitly before applying Subsurf modifier!
        bpy.ops.object.select_all(action="DESELECT")
        mesh_obj.select_set(True)
        bpy.context.view_layer.objects.active = mesh_obj
        sub = mesh_obj.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = 1
        sub.render_levels = 1
        bpy.ops.object.modifier_apply(modifier=sub.name)
        mesh_obj.data.materials.clear()
        mesh_obj.data.materials.append(mat_coat)
        shade_smooth(mesh_obj)
        mesh_obj.parent = parent

        verts2 = [v.co for v in mesh_obj.data.vertices]
        nose_v = max(verts2, key=lambda c: c.x).copy()
        head_top_v = max((c for c in verts2 if c.x > nose_v.x - 0.14), key=lambda c: c.z).copy()
        # Find exact 4 paw centers (front/back x left/right) from lowest vertices!
        min_z = min(c.z for c in verts2)
        low_vs = [c for c in verts2 if c.z < min_z + 0.035]
        paws = []
        for fx_cond in (lambda c: c.x > 0, lambda c: c.x <= 0):
            for fy_cond in (lambda c: c.y > 0, lambda c: c.y <= 0):
                grp = [c for c in low_vs if fx_cond(c) and fy_cond(c)]
                if grp:
                    paws.append(sum(grp, Vector((0, 0, 0))) / len(grp))
        return mesh_obj, (
            min(p.x for p in verts2), max(p.x for p in verts2),
            min(p.y for p in verts2), max(p.y for p in verts2),
            min(p.z for p in verts2), max(p.z for p in verts2),
        ), nose_v, head_top_v, paws

    # Fennec Fox (사막여우: sculpted realistic fox anatomy + signature oversized desert ears!)
    fen = empty_node("FennecModel", root)
    _, fbb, fnose, ftop, _ = import_fox_mesh("Fennec", fen, fennec_fur, mode="fennec")
    add_sphere("FenNose", 0.009, (fnose.x - 0.002, 0, fnose.z + 0.002), eye_dark, fen)
    for sy in (-1, 1):
        add_sphere(f"FenEye_{sy}", 0.0085, (fnose.x - 0.042, sy * 0.022, fnose.z + 0.034), eye_dark, fen)
        # Signature huge flared triangular fennec ears with warm inner pink pinna!
        add_cone(f"FenEar_{sy}", 0.042, 0.006, 0.135, (ftop.x - 0.005, sy * 0.046, ftop.z + 0.042), fennec_fur, fen, rot=(sy * -0.46, -0.10, 0), segs=12)
        add_cone(f"FenEarIn_{sy}", 0.026, 0.004, 0.105, (ftop.x + 0.006, sy * 0.046, ftop.z + 0.040), fennec_ear, fen, rot=(sy * -0.46, -0.10, 0), segs=12)

    # Mountain Goral (산양: sculpted sturdy mountain goat + curved ridged black horns + snug dark cloven hooves!)
    gor = empty_node("GoralModel", root)
    _, gbb, gnose, gtop, gpaws = import_fox_mesh("Goral", gor, goral_fur, mode="goral")
    add_sphere("GorNose", 0.011, (gnose.x - 0.003, 0, gnose.z + 0.002), hoof_mat, gor)
    for sy in (-1, 1):
        add_sphere(f"GorEye_{sy}", 0.009, (gnose.x - 0.040, sy * 0.028, gnose.z + 0.040), eye_dark, gor)
        # Sculpted curved mountain goral horns rising cleanly from forehead crown!
        h0 = (gtop.x - 0.006, sy * 0.022, gtop.z - 0.005)
        h1 = (gtop.x - 0.040, sy * 0.032, gtop.z + 0.055)
        h2 = (gtop.x - 0.088, sy * 0.040, gtop.z + 0.082)
        add_rod_between(f"GorHornA_{sy}", h0, h1, 0.012, hoof_mat, gor)
        add_rod_between(f"GorHornB_{sy}", h1, h2, 0.008, hoof_mat, gor)
        add_sphere(f"GorHornTip_{sy}", 0.006, h2, hoof_mat, gor)
    for pi_idx, pw in enumerate(gpaws):
        add_cyl(f"GorHoof_{pi_idx}", 0.018, 0.026, (pw.x, pw.y, gbb[4] + 0.013), hoof_mat, gor)

    # Arctic Fox (북극여우: sculpted fluffy snow-white polar fox + small rounded heat-saving ears!)
    arc = empty_node("ArcticFoxModel", root)
    _, abb, anose, atop, _ = import_fox_mesh("ArcticFox", arc, arctic_fur, mode="arctic")
    add_sphere("ArcNose", 0.010, (anose.x - 0.002, 0, anose.z + 0.002), eye_dark, arc)
    for sy in (-1, 1):
        add_sphere(f"ArcEye_{sy}", 0.009, (anose.x - 0.044, sy * 0.025, anose.z + 0.034), eye_dark, arc)
        add_sphere(f"ArcEar_{sy}", 0.022, (atop.x - 0.005, sy * 0.032, atop.z + 0.008), arctic_fur, arc, scale=(0.8, 0.65, 1.05))

    # Preview layout
    fen.location = (-1.15, -0.78, 0.08 - fbb[4])
    gor.location = (0.0, -0.78, 0.08 - gbb[4])
    arc.location = (1.15, -0.78, 0.08 - abb[4])
    render_preview("g3-animals-habitats", (0.0, -4.2, 2.35), (0.0, 0.05, 0.30))

    for n in (board, fen, gor, arc):
        n.location = (0, 0, 0)
    save_and_export("g3-animals-habitats")


# ---------------------------------------------------------------------------
# 5. g3-animals-invention.glb (수영 장갑 새 도면)
#    Water flume test tank + sliding test boat sled + draggable Bare Hand & Webbed Glove paddles
# ---------------------------------------------------------------------------
def build_invention():
    reset_scene()
    root = empty_node("InventionRoot")

    steel = make_mat("FlumeSteel", (0.26, 0.34, 0.42), metallic=0.55, roughness=0.38)
    glass = make_mat("FlumeGlass", (0.86, 0.96, 1.0), metallic=0.05, roughness=0.06, alpha=0.09)
    water = make_mat("FlumeWater", (0.18, 0.72, 0.88), metallic=0.05, roughness=0.08, alpha=0.22)
    wood = make_mat("RackWood", (0.68, 0.49, 0.30), metallic=0.03, roughness=0.58)
    brass = make_mat("RailBrass", (0.86, 0.65, 0.26), metallic=0.76, roughness=0.26)
    sled_red = make_mat("SledCoral", (0.88, 0.36, 0.24), metallic=0.15, roughness=0.40)
    skin = make_mat("BareSkin", (0.93, 0.75, 0.61), metallic=0.0, roughness=0.58)
    glove = make_mat("GloveTeal", (0.16, 0.56, 0.58), metallic=0.08, roughness=0.42)
    web = make_mat("GloveWeb", (0.94, 0.66, 0.20), metallic=0.06, roughness=0.38, alpha=0.92)

    # Flume Test Tank (3.80 wide x 1.10 deep x 0.92 tall; water top at Z = 0.76)
    flume = empty_node("FlumeTank", root)
    add_box("FlumeBase", (3.88, 1.18, 0.08), (0, 0, 0.04), steel, flume, bevel=0.012)
    add_box("FlumeWater", (3.70, 1.02, 0.66), (0, 0, 0.41), water, flume, bevel=0.0)
    for sx in (-1.90, 1.90):
        for sy in (-0.55, 0.55):
            add_box(f"FlumePost_{sx}_{sy}", (0.06, 0.06, 0.92), (sx, sy, 0.50), steel, flume, bevel=0.008)
    add_box("FlumeGlassFront", (3.74, 0.02, 0.82), (0, -0.55, 0.49), glass, flume, bevel=0.0)
    add_box("FlumeGlassBack", (3.74, 0.02, 0.82), (0, 0.55, 0.49), glass, flume, bevel=0.0)
    # Overhead guide rail for sled
    add_cyl("GuideRailBack", 0.020, 3.82, (0, 0.44, 0.96), brass, flume, rot=(0, pi / 2, 0))
    add_cyl("GuideRailFront", 0.020, 3.82, (0, -0.44, 0.96), brass, flume, rot=(0, pi / 2, 0))
    # Side wooden paddle rack in front-left
    add_box("PaddleRack", (1.35, 0.48, 0.05), (-1.15, -0.98, 0.025), wood, flume, bevel=0.01)

    # Floating Test Carriage Sled (slides along tank rail & water surface)
    sled = empty_node("TestSled", root)
    add_box("SledBridge", (0.34, 0.96, 0.05), (0, 0, 0.96), sled_red, sled, bevel=0.012)
    add_cyl("SledSocket", 0.048, 0.14, (0, 0, 0.88), brass, sled)
    add_box("SledFloat", (0.58, 0.34, 0.09), (0, 0, 0.74), sled_red, sled, bevel=0.02)
    add_cyl("SledHandle", 0.026, 0.18, (0, 0, 1.07), brass, sled)
    add_sphere("SledKnob", 0.042, (0, 0, 1.17), wood, sled)

    def make_hand_paddle(name, mat_main, with_web=False):
        p = empty_node(name, root)
        # Centered around Z=0, upright paddle Z in [-0.20, 0.20]
        add_cyl(name + "_Pin", 0.026, 0.12, (0, 0, 0.14), brass, p)
        add_box(name + "_Palm", (0.045, 0.16, 0.14), (0, 0, 0.02), mat_main, p, bevel=0.014)
        # 4 spread fingers pointing down into the water
        ys = (-0.082, -0.028, 0.028, 0.082)
        lens = (0.14, 0.165, 0.16, 0.13)
        for fi, (fy, fl) in enumerate(zip(ys, lens)):
            add_capsule_between(name + f"_F{fi}", (0, fy * 0.82, -0.04), (0, fy * 1.15, -0.04 - fl), 0.015, mat_main, p)
        # Thumb
        add_capsule_between(name + "_Thumb", (0, -0.075, 0.02), (0, -0.145, -0.065), 0.016, mat_main, p)
        if with_web:
            # Vibrant duck-webbing membranes spanning every finger gap!
            web_node = empty_node("WebMembrane", p)
            add_box("WebCenter", (0.014, 0.25, 0.155), (0, 0, -0.115), web, web_node, bevel=0.004)
            add_box("WebThumb", (0.014, 0.09, 0.11), (0, -0.12, -0.05), web, web_node, rot=(0.45, 0, 0), bevel=0.004)
        return p

    bare = make_hand_paddle("BareHandPaddle", skin, with_web=False)
    webbed = make_hand_paddle("WebbedGlovePaddle", glove, with_web=True)

    # Preview layout (turn paddles 45 deg on rack so palm & webbing face camera!)
    sled.location = (-1.15, 0, 0)
    bare.location = (-1.45, -0.98, 0.24)
    bare.rotation_euler = (0, 0, pi / 2)
    webbed.location = (-0.82, -0.98, 0.24)
    webbed.rotation_euler = (0, 0, pi / 2)
    render_preview("g3-animals-invention", (0.0, -4.4, 2.05), (0.0, -0.15, 0.52))

    for n in (flume, sled, bare, webbed):
        n.location = (0, 0, 0)
        n.rotation_euler = (0, 0, 0)
    save_and_export("g3-animals-invention")


def main():
    build_classify()
    build_land()
    build_water_air()
    build_habitats()
    build_invention()
    print("All 5 g3-1-animals Blender models & previews built successfully.")


if __name__ == "__main__":
    main()
