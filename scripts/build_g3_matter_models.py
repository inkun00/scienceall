r"""
Blender 4.5.15 LTS headless generator for Grade 3 Term 2 Unit 1 (`g3-2-matter`, 물체와 물질).
Produces 5 studio-grade .blend + .glb pairs matching 1:1 Rapier 3D colliders,
plus EEVEE Next PNG previews for visual verification:
  1. g3-matter-materials.glb  (물건과 재료: 나무·유리·고무·철 시편 4종, 전자저울, 고정 클램프, 막대자석, 두드림 망치)
  2. g3-matter-properties.glb (재료 시험표: 4종 시편, 빛/글씨 투과대+손전등, 굽힘 클램프+추, 쇠못, 투명 유리 물수조)
  3. g3-matter-liquid.glb     (용기 바꾸기: 넓은 유리 비커, 좁은 유리 컵, 눈금자, 단단한 고체 돌 블록, 나무 실험판)
  4. g3-matter-air.glb        (보이지 않는 자리: 대형 투명 유리 수조, 거꾸로 세운 투명 유리컵, 컵 속 종이 뭉치)
  5. g3-matter-design.glb     (관찰 상자 설계: 경사 미끄럼 시험판, 나무 표본 상자+황금 딱정벌레, 교체 창문 3종, 받침 3종)
"""
from math import pi, sin, cos
from pathlib import Path
import bpy
from mathutils import Vector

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


def make_mat(name, color, metallic=0.05, roughness=0.55, alpha=1.0, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def empty_node(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if parent:
        obj.parent = parent
    return obj


def shade_smooth(obj):
    if obj.type != "MESH":
        return
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_box(name, size, loc, mat, parent=None, rot=(0, 0, 0), bevel=0.010):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel, min(size) * 0.25)
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, r, h, loc, mat, parent=None, rot=(0, 0, 0), segs=28):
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


def add_sphere(name, r, loc, mat, parent=None, scale=(1, 1, 1), rot=(0, 0, 0), segs=20, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc, rotation=rot)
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
        major_radius=major, minor_radius=minor, major_segments=32, minor_segments=14, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_hollow_cup(name, r_bottom, r_top, height, wall, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), segs=36):
    """Builds an open-top hollow cylindrical/tapered glass beaker or cup (origin at bottom center)."""
    root = empty_node(name, parent=parent, loc=loc, rot=rot)
    # Bottom disc
    add_cyl(f"{name}_Bottom", r_bottom, wall, (0, 0, wall * 0.5), mat, parent=root, segs=segs)
    # Open cylinder wall using solidify on open cone
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r_bottom, radius2=r_top, depth=height, end_fill_type="NOTHING", location=(0, 0, height * 0.5)
    )
    shell = bpy.context.active_object
    shell.name = f"{name}_Wall"
    solid = shell.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = wall
    solid.offset = -1.0
    bpy.ops.object.modifier_apply(modifier=solid.name)
    shell.data.materials.append(mat)
    shade_smooth(shell)
    shell.parent = root
    # Rim torus for realistic glass highlight
    add_torus(f"{name}_Rim", r_top - wall * 0.4, wall * 0.65, (0, 0, height), mat, parent=root)
    return root


def specimen_materials():
    return {
        "Wood": make_mat("SpecWood", (0.72, 0.49, 0.25), metallic=0.02, roughness=0.68),
        "Glass": make_mat("SpecGlass", (0.82, 0.96, 0.98), metallic=0.05, roughness=0.06, alpha=0.34),
        "Rubber": make_mat("SpecRubber", (0.20, 0.21, 0.24), metallic=0.02, roughness=0.88),
        "Iron": make_mat("SpecIron", (0.58, 0.62, 0.67), metallic=0.88, roughness=0.26),
    }


def export_and_preview(stem, cam_loc, cam_target):
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_MODELS.mkdir(parents=True, exist_ok=True)
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)

    blend_path = MODELS_DIR / f"{stem}.blend"
    glb_path = PUBLIC_MODELS / f"{stem}.glb"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_materials="EXPORT",
        export_yup=True,
    )

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 840
    scene.render.resolution_y = 500
    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.74, 0.81, 0.80, 1.0)
        bg.inputs[1].default_value = 0.85

    m_table = make_mat("PreviewTable", (0.74, 0.56, 0.36), roughness=0.65)
    add_box("PreviewTable", (6.0, 4.0, 0.06), (0, 0, -0.03), m_table, bevel=0.0)

    bpy.ops.object.light_add(type="SUN", location=(2.5, -2.5, 4.5))
    sun = bpy.context.active_object
    sun.data.energy = 3.2
    sun.rotation_euler = (0.62, 0.22, 0.65)

    bpy.ops.object.light_add(type="AREA", location=(-2.0, -2.0, 2.5))
    fill = bpy.context.active_object
    fill.data.energy = 80.0
    fill.data.size = 2.5

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 36
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = Vector(cam_loc)
    direction = Vector(cam_target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    scene.render.filepath = str(PREVIEW_DIR / f"{stem}.png")
    bpy.ops.render.render(write_still=True)
    print(f"BUILT {stem}: {glb_path.stat().st_size} bytes")


# ---------------------------------------------------------------------------
# 1. g3-matter-materials.glb — 물건 이름과 재료 이름 (전자저울, 클램프, 막대자석, 망치, 4종 시편)
# ---------------------------------------------------------------------------
def build_materials_lab():
    reset_scene()
    root = empty_node("MaterialsLabRoot")
    mats = specimen_materials()

    m_teal = make_mat("ScaleBody", (0.16, 0.44, 0.48), roughness=0.38)
    m_pan = make_mat("ScalePan", (0.80, 0.83, 0.85), metallic=0.65, roughness=0.28)
    m_orange = make_mat("ScaleBtn", (0.90, 0.56, 0.14), roughness=0.40)
    m_steel = make_mat("ClampSteel", (0.34, 0.39, 0.43), metallic=0.72, roughness=0.35)
    m_brass = make_mat("ClampBrass", (0.82, 0.65, 0.24), metallic=0.75, roughness=0.28)
    m_red = make_mat("MagNorth", (0.84, 0.20, 0.18), roughness=0.35)
    m_blue = make_mat("MagSouth", (0.18, 0.40, 0.78), roughness=0.35)
    m_handle = make_mat("HammerWood", (0.62, 0.40, 0.20), roughness=0.58)

    # Digital Scale (right side, matching weigh-air aesthetic!)
    scale = empty_node("DigitalScale", parent=root, loc=(0.68, 0.14, 0))
    add_box("ScaleBase", (0.62, 0.52, 0.095), (0, 0, 0.0475), m_teal, parent=scale, bevel=0.018)
    add_box("ScalePan", (0.50, 0.38, 0.024), (0, 0.04, 0.108), m_pan, parent=scale, bevel=0.006)
    add_box("ScaleTareBtn", (0.09, 0.07, 0.018), (0.20, -0.19, 0.098), m_orange, parent=scale, bevel=0.004)

    # Bench Clamp / Sound Anvil (left side)
    clamp_rig = empty_node("ClampVise", parent=root, loc=(-0.72, 0.16, 0))
    add_box("ClampFoot", (0.32, 0.28, 0.05), (0, 0, 0.025), m_steel, parent=clamp_rig, bevel=0.008)
    add_box("ClampPost", (0.12, 0.18, 0.24), (-0.09, 0, 0.15), m_steel, parent=clamp_rig, bevel=0.006)
    add_box("ClampJawLower", (0.22, 0.18, 0.04), (0.02, 0, 0.19), m_steel, parent=clamp_rig, bevel=0.005)
    add_box("ClampJawUpper", (0.20, 0.16, 0.036), (0.02, 0, 0.265), m_steel, parent=clamp_rig, bevel=0.005)
    add_cyl("ClampScrew", 0.022, 0.12, (0.02, 0, 0.32), m_brass, parent=clamp_rig, segs=16)
    add_cyl("ClampKnob", 0.055, 0.022, (0.02, 0, 0.385), m_brass, parent=clamp_rig, segs=18)

    # 4 Identical-Dimension Specimen Bars (centered origins for 1:1 Rapier dynamic cuboids: 0.34 x 0.10 x 0.036)
    names = ["Wood", "Glass", "Rubber", "Iron"]
    for idx, nm in enumerate(names):
        sx = -0.66 + idx * 0.44
        bar = empty_node(f"Strip_{nm}", parent=root, loc=(sx, -0.36, 0.020))
        add_box(f"StripMesh_{nm}", (0.34, 0.10, 0.036), (0, 0, 0), mats[nm], parent=bar, bevel=0.005)

    # Draggable Bar Magnet (centered origin for Rapier cuboid: 0.32 x 0.075 x 0.045)
    mag = empty_node("BarMagnet", parent=root, loc=(-0.34, -0.64, 0.025))
    add_box("MagHalfN", (0.16, 0.075, 0.045), (-0.08, 0, 0), m_red, parent=mag, bevel=0.005)
    add_box("MagHalfS", (0.16, 0.075, 0.045), (0.08, 0, 0), m_blue, parent=mag, bevel=0.005)

    # Draggable Tap Hammer (centered origin for Rapier body)
    ham = empty_node("TapHammer", parent=root, loc=(0.38, -0.64, 0.038))
    add_cyl("HammerShaft", 0.018, 0.32, (0.05, 0, 0), m_handle, parent=ham, rot=(0, pi / 2, 0), segs=14)
    add_box("HammerHead", (0.068, 0.14, 0.068), (-0.11, 0, 0), m_steel, parent=ham, bevel=0.008)

    export_and_preview("g3-matter-materials", (0.05, -2.55, 1.55), (0.0, -0.05, 0.12))


# ---------------------------------------------------------------------------
# 2. g3-matter-properties.glb — 재료 시험표 (투과 시험대, 굽힘 추, 쇠못, 물 수조, 4종 시편)
# ---------------------------------------------------------------------------
def build_properties_lab():
    reset_scene()
    root = empty_node("PropertiesLabRoot")
    mats = specimen_materials()

    m_steel = make_mat("PropSteel", (0.34, 0.39, 0.44), metallic=0.72, roughness=0.35)
    m_brass = make_mat("PropBrass", (0.82, 0.64, 0.24), metallic=0.76, roughness=0.28)
    m_glass = make_mat("TankGlass", (0.86, 0.96, 0.98), metallic=0.05, roughness=0.06, alpha=0.20)
    m_water = make_mat("TankWater", (0.34, 0.76, 0.88), roughness=0.08, alpha=0.30)
    m_torch = make_mat("TorchBody", (0.18, 0.36, 0.56), metallic=0.35, roughness=0.40)
    m_bulb = make_mat("TorchBulb", (1.0, 0.95, 0.65), roughness=0.15, emission=1.8)
    m_nail = make_mat("IronNail", (0.64, 0.67, 0.72), metallic=0.85, roughness=0.24)
    m_card = make_mat("PatternStand", (0.94, 0.92, 0.86), roughness=0.55)

    # Left: Test Clamp Rig (for light transmission, bending & scratch)
    rig = empty_node("TestClampRig", parent=root, loc=(-0.66, 0.16, 0))
    add_box("RigBase", (0.72, 0.42, 0.045), (0.08, 0, 0.0225), m_steel, parent=rig, bevel=0.008)
    add_box("RigPost", (0.10, 0.14, 0.44), (-0.22, 0, 0.25), m_steel, parent=rig, bevel=0.006)
    add_box("RigJawLow", (0.16, 0.16, 0.036), (-0.16, 0, 0.34), m_steel, parent=rig, bevel=0.005)
    add_box("RigJawHigh", (0.16, 0.16, 0.036), (-0.16, 0, 0.415), m_steel, parent=rig, bevel=0.005)
    add_cyl("RigScrew", 0.020, 0.10, (-0.16, 0, 0.47), m_brass, parent=rig, segs=16)
    # Rear pattern board behind clamped specimen (for transparency check)
    add_box("PatternFrame", (0.38, 0.026, 0.28), (0.08, 0.16, 0.38), m_card, parent=rig, bevel=0.005)

    # Right: Transparent Glass Buoyancy Water Tank (hollow walls + water block)
    tank = empty_node("BuoyancyTank", parent=root, loc=(0.66, 0.16, 0))
    add_box("TankBottom", (0.76, 0.56, 0.03), (0, 0, 0.015), m_steel, parent=tank, bevel=0.006)
    add_box("TankWaterVol", (0.70, 0.50, 0.46), (0, 0, 0.26), m_water, parent=tank, bevel=0.004)
    add_box("TankGlassBack", (0.74, 0.016, 0.58), (0, 0.265, 0.32), m_glass, parent=tank, bevel=0.0)
    add_box("TankGlassLeft", (0.016, 0.54, 0.58), (-0.365, 0, 0.32), m_glass, parent=tank, bevel=0.0)
    add_box("TankGlassRight", (0.016, 0.54, 0.58), (0.365, 0, 0.32), m_glass, parent=tank, bevel=0.0)
    add_box("TankGlassFront", (0.74, 0.016, 0.58), (0, -0.265, 0.32), m_glass, parent=tank, bevel=0.0)

    # 4 Specimen Bars (front row)
    for idx, nm in enumerate(["Wood", "Glass", "Rubber", "Iron"]):
        sx = -0.69 + idx * 0.46
        bar = empty_node(f"PropStrip_{nm}", parent=root, loc=(sx, -0.34, 0.022))
        add_box(f"PropStripMesh_{nm}", (0.36, 0.11, 0.036), (0, 0, 0), mats[nm], parent=bar, bevel=0.005)

    # 3 Draggable Test Tools (front-most row): Flashlight, Bend Weight, Iron Nail
    torch = empty_node("Flashlight", parent=root, loc=(-0.58, -0.64, 0.048))
    add_cyl("TorchGrip", 0.036, 0.22, (0, -0.05, 0), m_torch, parent=torch, rot=(pi / 2, 0, 0), segs=18)
    add_cone("TorchHead", 0.036, 0.062, 0.08, (0, 0.09, 0), m_torch, parent=torch, rot=(-pi / 2, 0, 0), segs=20)
    add_cyl("TorchLens", 0.056, 0.012, (0, 0.132, 0), m_bulb, parent=torch, rot=(pi / 2, 0, 0), segs=20)

    weight = empty_node("BendWeight", parent=root, loc=(0.0, -0.64, 0.068))
    add_cyl("WeightBody", 0.058, 0.11, (0, 0, 0), m_brass, parent=weight, segs=22)
    add_torus("WeightHook", 0.032, 0.008, (0, 0, 0.075), m_brass, parent=weight, rot=(pi / 2, 0, 0))

    nail = empty_node("ScratchNail", parent=root, loc=(0.56, -0.64, 0.024))
    add_cyl("NailHead", 0.034, 0.012, (-0.11, 0, 0), m_nail, parent=nail, rot=(0, pi / 2, 0), segs=16)
    add_cyl("NailShaft", 0.011, 0.18, (-0.01, 0, 0), m_nail, parent=nail, rot=(0, pi / 2, 0), segs=14)
    add_cone("NailTip", 0.011, 0.002, 0.05, (0.105, 0, 0), m_nail, parent=nail, rot=(0, pi / 2, 0), segs=12)

    export_and_preview("g3-matter-properties", (0.0, -2.70, 1.65), (0.0, -0.04, 0.20))


# ---------------------------------------------------------------------------
# 3. g3-matter-liquid.glb — 용기 바꾸기 검사 (넓은 비커, 좁은 컵, 고체 블록, 눈금자)
# ---------------------------------------------------------------------------
def build_solid_liquid_lab():
    reset_scene()
    root = empty_node("LiquidLabRoot")

    m_tray = make_mat("PourTray", (0.70, 0.53, 0.34), roughness=0.58)
    m_glass = make_mat("BeakerGlass", (0.88, 0.96, 0.99), metallic=0.05, roughness=0.06, alpha=0.24)
    m_stone = make_mat("SolidBlockMat", (0.58, 0.44, 0.30), roughness=0.72)
    m_ruler = make_mat("RulerMat", (0.94, 0.88, 0.68), roughness=0.50)
    m_tick = make_mat("TickMat", (0.16, 0.20, 0.24), roughness=0.45)

    # Catch tray so spilled puddles are clearly visible
    add_box("CatchTrayFloor", (2.06, 1.04, 0.035), (0, 0.02, 0.0175), m_tray, parent=root, bevel=0.008)
    add_box("CatchTrayBack", (2.06, 0.035, 0.06), (0, 0.52, 0.045), m_tray, parent=root, bevel=0.006)
    add_box("CatchTrayLeft", (0.035, 1.04, 0.06), (-1.01, 0.02, 0.045), m_tray, parent=root, bevel=0.006)
    add_box("CatchTrayRight", (0.035, 1.04, 0.06), (1.01, 0.02, 0.045), m_tray, parent=root, bevel=0.006)

    # Wide Beaker (left, radius 0.23, height 0.38)
    wide = add_hollow_cup("WideBeaker", 0.23, 0.235, 0.38, 0.016, m_glass, parent=root, loc=(-0.50, 0.04, 0.036))
    for k in range(1, 6):
        add_box(f"WideTick_{k}", (0.055, 0.008, 0.006), (0, -0.234, 0.02 + k * 0.062), m_tick, parent=wide, bevel=0.0)

    # Narrow Tall Cylinder Cup (right, radius 0.148, height 0.56)
    narrow = add_hollow_cup("NarrowCup", 0.148, 0.152, 0.56, 0.015, m_glass, parent=root, loc=(0.50, 0.04, 0.036))
    for k in range(1, 9):
        add_box(f"NarrowTick_{k}", (0.045, 0.008, 0.006), (0, -0.150, 0.02 + k * 0.062), m_tick, parent=narrow, bevel=0.0)

    # Standing cm height ruler behind center
    ruler = empty_node("HeightRuler", parent=root, loc=(0.0, 0.38, 0.035))
    add_box("HRulerStick", (0.06, 0.018, 0.64), (0, 0, 0.32), m_ruler, parent=ruler, bevel=0.003)
    for k in range(1, 10):
        add_box(f"HRTick_{k}", (0.036 if k % 5 == 0 else 0.022, 0.022, 0.006), (0, -0.004, k * 0.062), m_tick, parent=ruler, bevel=0.0)

    # Solid Cube Specimen (front center, fits comfortably inside both cups: 0.13 x 0.13 x 0.13)
    cube = empty_node("SolidCube", parent=root, loc=(0.0, -0.28, 0.102))
    add_box("SolidCubeMesh", (0.13, 0.13, 0.13), (0, 0, 0), m_stone, parent=cube, bevel=0.014)

    export_and_preview("g3-matter-liquid", (0.0, -2.45, 1.48), (0.0, 0.0, 0.22))


# ---------------------------------------------------------------------------
# 4. g3-matter-air.glb — 보이지 않는 자리 (대형 투명 수조, 거꾸로 컵, 컵 속 종이)
# ---------------------------------------------------------------------------
def build_air_cup_lab():
    reset_scene()
    root = empty_node("AirCupLabRoot")

    m_frame = make_mat("AquariumFrame", (0.24, 0.32, 0.36), metallic=0.45, roughness=0.42)
    m_glass = make_mat("AquariumGlass", (0.86, 0.96, 0.99), metallic=0.05, roughness=0.06, alpha=0.18)
    m_cup_glass = make_mat("CupGlass", (0.90, 0.97, 1.0), metallic=0.05, roughness=0.05, alpha=0.26)
    m_water = make_mat("AquariumWater", (0.28, 0.72, 0.88), roughness=0.08, alpha=0.26)
    m_paper = make_mat("DryPaper", (0.97, 0.96, 0.91), roughness=0.82)

    # Large Aquarium Water Tank (open top, wide interior x in [-0.72, 0.72], water height 0.62)
    tank = empty_node("AquariumTank", parent=root, loc=(0.0, 0.08, 0))
    add_box("AqBottom", (1.56, 0.78, 0.04), (0, 0, 0.02), m_frame, parent=tank, bevel=0.008)
    add_box("AqWater", (1.46, 0.68, 0.58), (0, 0, 0.33), m_water, parent=tank, bevel=0.004)
    add_box("AqBack", (1.50, 0.018, 0.78), (0, 0.36, 0.43), m_glass, parent=tank, bevel=0.0)
    add_box("AqFront", (1.50, 0.018, 0.78), (0, -0.36, 0.43), m_glass, parent=tank, bevel=0.0)
    add_box("AqLeft", (0.018, 0.72, 0.78), (-0.75, 0, 0.43), m_glass, parent=tank, bevel=0.0)
    add_box("AqRight", (0.018, 0.72, 0.78), (0.75, 0, 0.43), m_glass, parent=tank, bevel=0.0)
    # Corner trim posts for crisp visual edges
    for sx in (-0.755, 0.755):
        for sy in (-0.365, 0.365):
            add_box(f"AqPost_{sx}_{sy}", (0.032, 0.032, 0.80), (sx, sy, 0.44), m_frame, parent=tank, bevel=0.004)

    # Inverted Clear Glass Cup (origin at cup center, mouth pointing DOWN in -Z Blender / -Y Three.js!)
    cup = empty_node("InvertedCup", parent=root, loc=(0.0, 0.08, 1.05))
    # Build upright hollow cup rotated 180 deg around X so mouth faces down; centered vertically (h=0.34 -> offset +0.17)
    cup_shell = add_hollow_cup("InvertedCupShell", 0.135, 0.165, 0.34, 0.014, m_cup_glass, parent=cup, loc=(0, 0, 0.17), rot=(pi, 0, 0))
    # Paper wad firmly taped inside inner top of inverted cup (local z = +0.105)
    paper = empty_node("PaperWad", parent=cup, loc=(0, 0, 0.105))
    add_sphere("PaperMain", 0.068, (0, 0, 0), m_paper, parent=paper, scale=(1.15, 1.05, 0.65))
    add_sphere("PaperFoldA", 0.044, (0.04, 0.02, -0.01), m_paper, parent=paper, scale=(1.0, 0.9, 0.7))
    add_sphere("PaperFoldB", 0.040, (-0.035, -0.02, -0.012), m_paper, parent=paper, scale=(0.95, 1.1, 0.65))

    export_and_preview("g3-matter-air", (0.0, -2.80, 1.32), (0.0, 0.08, 0.56))


# ---------------------------------------------------------------------------
# 5. g3-matter-design.glb — 관찰 상자를 완성해 (경사 시험판, 표본 상자, 창문 3종, 받침 3종)
# ---------------------------------------------------------------------------
def build_design_box_lab():
    reset_scene()
    root = empty_node("DesignLabRoot")
    mats = specimen_materials()

    m_ramp = make_mat("RampBoard", (0.76, 0.62, 0.42), roughness=0.45)
    m_hinge = make_mat("HingeSteel", (0.34, 0.38, 0.42), metallic=0.72, roughness=0.32)
    m_box_wood = make_mat("BoxFrameWood", (0.64, 0.42, 0.22), roughness=0.60)
    m_plastic = make_mat("ClearPlastic", (0.86, 0.96, 1.0), metallic=0.04, roughness=0.08, alpha=0.22)
    m_beetle = make_mat("GoldenBeetle", (0.84, 0.62, 0.14), metallic=0.78, roughness=0.22)
    m_stop = make_mat("BumperRed", (0.78, 0.28, 0.22), roughness=0.52)

    # Tiltable Friction Test Ramp (hinged on right side x=+0.82 so raising left side tilts down toward +X!)
    ramp_base = empty_node("RampBase", parent=root, loc=(0.0, 0.16, 0))
    add_box("RampStandFoot", (1.76, 0.62, 0.035), (0, 0, 0.0175), m_hinge, parent=ramp_base, bevel=0.006)
    # Pivot on right end (x = +0.80, z = 0.05)
    ramp_pivot = empty_node("RampPivot", parent=ramp_base, loc=(0.80, 0, 0.055))
    add_box("RampDeck", (1.64, 0.56, 0.036), (-0.80, 0, 0.018), m_ramp, parent=ramp_pivot, bevel=0.006)
    add_box("RampBumper", (0.045, 0.56, 0.12), (-0.01, 0, 0.075), m_stop, parent=ramp_pivot, bevel=0.006)

    # Modular Specimen Box (origin at center, sits on left side of ramp at x=-0.38)
    box = empty_node("SpecimenBox", parent=root, loc=(-0.38, 0.16, 0.26))
    # Wooden open-front structural frame (0.38 x 0.32 x 0.30)
    add_box("BoxBottom", (0.38, 0.32, 0.028), (0, 0, -0.136), m_box_wood, parent=box, bevel=0.005)
    add_box("BoxTop", (0.38, 0.32, 0.028), (0, 0, 0.136), m_box_wood, parent=box, bevel=0.005)
    add_box("BoxBack", (0.38, 0.028, 0.28), (0, 0.146, 0), m_box_wood, parent=box, bevel=0.005)
    add_box("BoxLeft", (0.028, 0.32, 0.28), (-0.176, 0, 0), m_box_wood, parent=box, bevel=0.005)
    add_box("BoxRight", (0.028, 0.32, 0.28), (0.176, 0, 0), m_box_wood, parent=box, bevel=0.005)
    # Golden beetle specimen mounted inside box
    add_cyl("SpecPedestal", 0.065, 0.03, (0, 0.02, -0.105), m_hinge, parent=box, segs=18)
    add_sphere("BeetleBody", 0.055, (0, 0.02, -0.045), m_beetle, parent=box, scale=(1.35, 0.92, 0.72))
    add_sphere("BeetleHead", 0.032, (0.072, 0.02, -0.048), m_beetle, parent=box)
    # Mounted Window slot & Foot pad slot (swapped visually when user snaps parts!)
    add_box("MountedWindow_Plastic", (0.34, 0.016, 0.24), (0, -0.152, 0), m_plastic, parent=box, bevel=0.002)
    add_box("MountedWindow_Wood", (0.34, 0.016, 0.24), (0, -0.152, 0), mats["Wood"], parent=box, bevel=0.002)
    add_box("MountedWindow_Rubber", (0.34, 0.016, 0.24), (0, -0.152, 0), mats["Rubber"], parent=box, bevel=0.002)
    add_box("MountedFoot_Rubber", (0.36, 0.30, 0.022), (0, 0, -0.161), mats["Rubber"], parent=box, bevel=0.004)
    add_box("MountedFoot_Wood", (0.36, 0.30, 0.022), (0, 0, -0.161), mats["Wood"], parent=box, bevel=0.004)
    add_box("MountedFoot_Glass", (0.36, 0.30, 0.022), (0, 0, -0.161), mats["Glass"], parent=box, bevel=0.004)

    # 3 Draggable Window Panels (front-left)
    win_specs = [("Plastic", m_plastic, -0.78), ("Wood", mats["Wood"], -0.44), ("Rubber", mats["Rubber"], -0.10)]
    for nm, mat, wx in win_specs:
        w = empty_node(f"PartWindow_{nm}", parent=root, loc=(wx, -0.46, 0.018))
        add_box(f"PartWindowMesh_{nm}", (0.26, 0.18, 0.024), (0, 0, 0), mat, parent=w, bevel=0.004)

    # 3 Draggable Foot Pads (front-right)
    foot_specs = [("Rubber", mats["Rubber"], 0.26), ("Wood", mats["Wood"], 0.56), ("Glass", mats["Glass"], 0.86)]
    for nm, mat, fx in foot_specs:
        f = empty_node(f"PartFoot_{nm}", parent=root, loc=(fx, -0.46, 0.018))
        add_box(f"PartFootMesh_{nm}", (0.22, 0.16, 0.028), (0, 0, 0), mat, parent=f, bevel=0.004)

    export_and_preview("g3-matter-design", (0.0, -2.70, 1.55), (0.0, 0.0, 0.22))


if __name__ == "__main__":
    build_materials_lab()
    build_properties_lab()
    build_solid_liquid_lab()
    build_air_cup_lab()
    build_design_box_lab()
    print("ALL 5 MATTER UNIT MODELS BUILT SUCCESSFULLY")
