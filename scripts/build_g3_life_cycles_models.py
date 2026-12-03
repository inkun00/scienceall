r"""
Blender 4.5.15 LTS headless generator for Grade 3 Term 1 Unit 4 (`g3-1-life-cycles`, 생물의 한살이).
Produces 5 studio-grade .blend + .glb pairs with clean centered dynamic origins
matching 1:1 Rapier 3D colliders, plus EEVEE Next PNG previews for visual verification:
  1. g3-life-butterfly.glb (나비 사육장: 양배추 화분 사육장, 알/애벌레/번데기/배추흰나비, 온도계, 3D 돋보기)
  2. g3-life-animals.glb   (보육실 3칸: 병아리 둥지, 강아지 보육실, 개구리 수조, 단계별 3D 동물 모델, 관찰경)
  3. g3-life-seeds.glb     (발아 실험대: 유리 페트리 접시 2개, 솜 패드, 콩 씨앗 10알+어린뿌리/새싹, 3D 스포이트, 온도계)
  4. g3-life-growth.glb    (빛·물 생장실: 화분 2개, 3D cm 자 2개, 태양등, 탈착 차광 상자, 어린 콩 2포기, 물뿌리개)
  5. g3-life-seasons.glb   (사계절 온실: 유리 온실 틀, 태양 궤적, 한해살이 콩/여러해살이 나무, 계절 꽃·열매·눈, 기록계)
"""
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


def add_cyl(name, r, h, loc, mat, parent=None, rot=(0, 0, 0), segs=22):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=h, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cone(name, r1, r2, h, loc, mat, parent=None, rot=(0, 0, 0), segs=20):
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r1, radius2=r2, depth=h, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_sphere(name, r, loc, mat, parent=None, scale=(1, 1, 1), rot=(0, 0, 0), segs=18, rings=12):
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
        major_radius=major, minor_radius=minor, major_segments=28, minor_segments=14, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_leaf_blade(name, length, width, thickness, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), cup=0.025):
    """Sculpted curved botanical leaf blade extending along +X from petiole at origin."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    segs_x = 8
    rows = []
    for i in range(segs_x + 1):
        t = i / segs_x
        x = t * length
        # Smooth oval-pointed leaf silhouette
        half_w = width * 0.5 * sin(pi * (t ** 0.72))
        arch_z = sin(pi * t) * (length * 0.14) - (t ** 2) * (length * 0.06)
        v_l = bm.verts.new((x, -half_w, arch_z + cup * sin(pi * t)))
        v_m = bm.verts.new((x, 0.0, arch_z))
        v_r = bm.verts.new((x, half_w, arch_z + cup * sin(pi * t)))
        rows.append((v_l, v_m, v_r))
    for i in range(segs_x):
        l0, m0, r0 = rows[i]
        l1, m1, r1 = rows[i + 1]
        bm.faces.new((l0, l1, m1, m0))
        bm.faces.new((m0, m1, r1, r0))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = thickness
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=solid.name)
    obj.data.materials.append(mat)
    shade_smooth(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if parent:
        obj.parent = parent
    return obj


def add_magnifier(name, parent, loc=(0, 0, 0), scale=1.0):
    """Reusable brass-and-wood 3D hand magnifier centered around lens/handle assembly."""
    root = empty_node(name, parent=parent, loc=loc)
    m_brass = make_mat(f"{name}_Brass", (0.76, 0.59, 0.24), metallic=0.72, roughness=0.28)
    m_wood = make_mat(f"{name}_Wood", (0.47, 0.28, 0.14), roughness=0.58)
    m_glass = make_mat(f"{name}_Glass", (0.86, 0.96, 1.0), metallic=0.05, roughness=0.08, alpha=0.34)
    add_torus(f"{name}_Rim", 0.16 * scale, 0.018 * scale, (0, 0, 0.02 * scale), m_brass, parent=root)
    add_cyl(f"{name}_Lens", 0.148 * scale, 0.012 * scale, (0, 0, 0.02 * scale), m_glass, parent=root, segs=28)
    add_cyl(
        f"{name}_Collar",
        0.024 * scale,
        0.05 * scale,
        (0, -0.185 * scale, 0.02 * scale),
        m_brass,
        parent=root,
        rot=(pi / 2, 0, 0),
    )
    add_cyl(
        f"{name}_Handle",
        0.026 * scale,
        0.22 * scale,
        (0, -0.31 * scale, 0.02 * scale),
        m_wood,
        parent=root,
        rot=(pi / 2, 0, 0),
    )
    add_sphere(f"{name}_Cap", 0.028 * scale, (0, -0.42 * scale, 0.02 * scale), m_brass, parent=root)
    return root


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
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.76, 0.83, 0.79, 1.0)
        bg.inputs[1].default_value = 0.85

    # Warm tabletop backdrop for realistic EEVEE check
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
# 1. g3-life-butterfly.glb — 나비 사육장
# ---------------------------------------------------------------------------
def build_butterfly():
    reset_scene()
    root = empty_node("ButterflyLabRoot")

    m_wood = make_mat("WoodFrame", (0.64, 0.45, 0.26), roughness=0.58)
    m_dark_wood = make_mat("DarkWood", (0.36, 0.24, 0.14), roughness=0.62)
    m_glass = make_mat("TerrariumGlass", (0.86, 0.95, 0.96), metallic=0.05, roughness=0.08, alpha=0.22)
    m_mesh = make_mat("MeshTop", (0.68, 0.74, 0.72), metallic=0.25, roughness=0.55, alpha=0.35)
    m_pot = make_mat("ClayPot", (0.72, 0.37, 0.22), roughness=0.72)
    m_soil = make_mat("RichSoil", (0.28, 0.19, 0.12), roughness=0.88)
    m_cab_outer = make_mat("CabbageOuter", (0.26, 0.56, 0.28), roughness=0.55)
    m_cab_inner = make_mat("CabbageInner", (0.46, 0.74, 0.36), roughness=0.52)
    m_stem = make_mat("CabbageStem", (0.58, 0.74, 0.42), roughness=0.55)
    m_egg = make_mat("ButterflyEgg", (0.96, 0.84, 0.28), roughness=0.35)
    m_larva = make_mat("LarvaGreen", (0.36, 0.72, 0.24), roughness=0.48)
    m_larva_stripe = make_mat("LarvaStripe", (0.88, 0.86, 0.30), roughness=0.50)
    m_pupa = make_mat("PupaJade", (0.54, 0.72, 0.38), roughness=0.45)
    m_pupa_girdle = make_mat("PupaSilk", (0.92, 0.90, 0.82), roughness=0.65)
    m_wing_white = make_mat("PierisWhite", (0.96, 0.97, 0.92), roughness=0.42)
    m_wing_black = make_mat("PierisBlack", (0.14, 0.15, 0.16), roughness=0.45)
    m_metal = make_mat("ThermMetal", (0.78, 0.81, 0.84), metallic=0.65, roughness=0.32)
    m_mercury = make_mat("ThermMercury", (0.88, 0.20, 0.16), roughness=0.25)
    m_card_bg = make_mat("CalendarRack", (0.88, 0.84, 0.74), roughness=0.62)

    # Terrarium wooden base and 4 corner posts (centered around x=-0.12, y=0.05)
    terr = empty_node("Terrarium", parent=root, loc=(-0.12, 0.05, 0))
    add_box("TerrBase", (1.36, 0.92, 0.07), (0, 0, 0.035), m_wood, parent=terr, bevel=0.015)
    add_box("TerrFloor", (1.24, 0.80, 0.03), (0, 0, 0.085), m_soil, parent=terr, bevel=0.005)
    for sx in (-0.63, 0.63):
        for sy in (-0.41, 0.41):
            add_box(f"Post_{sx}_{sy}", (0.055, 0.055, 0.96), (sx, sy, 0.55), m_wood, parent=terr, bevel=0.008)
    # Top wooden frame & screen lid
    add_box("TopFront", (1.36, 0.06, 0.055), (0, -0.41, 1.03), m_wood, parent=terr, bevel=0.008)
    add_box("TopBack", (1.36, 0.06, 0.055), (0, 0.41, 1.03), m_wood, parent=terr, bevel=0.008)
    add_box("TopLeft", (0.06, 0.88, 0.055), (-0.63, 0, 1.03), m_wood, parent=terr, bevel=0.008)
    add_box("TopRight", (0.06, 0.88, 0.055), (0.63, 0, 1.03), m_wood, parent=terr, bevel=0.008)
    add_box("TopScreen", (1.20, 0.76, 0.012), (0, 0, 1.035), m_mesh, parent=terr, bevel=0.0)
    # Clear side & back glass panels (front open/ultra-clear for unobstructed view)
    add_box("GlassBack", (1.22, 0.014, 0.92), (0, 0.405, 0.54), m_glass, parent=terr, bevel=0.0)
    add_box("GlassLeft", (0.014, 0.78, 0.92), (-0.625, 0, 0.54), m_glass, parent=terr, bevel=0.0)
    add_box("GlassRight", (0.014, 0.78, 0.92), (0.625, 0, 0.54), m_glass, parent=terr, bevel=0.0)

    # Potted cabbage plant inside terrarium
    cabbage = empty_node("CabbagePot", parent=terr, loc=(-0.10, 0.04, 0.10))
    add_cone("PotBody", 0.17, 0.22, 0.22, (0, 0, 0.11), m_pot, parent=cabbage, segs=24)
    add_cyl("PotRim", 0.235, 0.04, (0, 0, 0.21), m_pot, parent=cabbage, segs=24)
    add_cyl("PotSoil", 0.20, 0.03, (0, 0, 0.205), m_soil, parent=cabbage, segs=20)
    # Upright twig for chrysalis attachment
    add_cyl("PupaTwig", 0.016, 0.48, (0.34, 0.08, 0.24), m_dark_wood, parent=cabbage, rot=(0.08, -0.18, 0), segs=12)
    add_cyl("PupaTwigBranch", 0.011, 0.18, (0.39, 0.06, 0.42), m_dark_wood, parent=cabbage, rot=(0.0, 0.62, 0.2), segs=10)

    # Cabbage rosette leaves (outer & inner)
    for k in range(6):
        ang = k * (2 * pi / 6) + 0.2
        add_leaf_blade(
            f"CabOuter_{k}",
            0.34,
            0.25,
            0.014,
            m_cab_outer,
            parent=cabbage,
            loc=(0, 0, 0.23),
            rot=(0.15, -0.25, ang),
            cup=0.045,
        )
    for k in range(5):
        ang = k * (2 * pi / 5) + 0.55
        add_leaf_blade(
            f"CabInner_{k}",
            0.22,
            0.18,
            0.012,
            m_cab_inner,
            parent=cabbage,
            loc=(0, 0, 0.25),
            rot=(0.12, -0.52, ang),
            cup=0.055,
        )
    add_sphere("CabHeart", 0.085, (0, 0, 0.29), m_cab_inner, parent=cabbage, scale=(1.0, 1.0, 0.85))
    # Prominent horizontal viewing leaf facing front-right for eggs & caterpillar
    add_leaf_blade(
        "StageLeaf",
        0.38,
        0.24,
        0.016,
        m_cab_inner,
        parent=cabbage,
        loc=(-0.02, -0.08, 0.27),
        rot=(0.12, -0.05, -0.42),
        cup=0.02,
    )

    # Stage 0: Egg cluster (ribbed tiny yellow conical eggs on StageLeaf)
    eggs = empty_node("StageEggs", parent=terr, loc=(0.06, -0.14, 0.415))
    egg_offsets = [(-0.045, -0.01, 0.0), (-0.015, 0.025, 0.004), (0.02, -0.015, 0.002), (0.05, 0.015, -0.002), (0.0, 0.0, 0.005)]
    for idx, (ex, ey, ez) in enumerate(egg_offsets):
        add_cone(f"Egg_{idx}", 0.015, 0.005, 0.036, (ex, ey, ez + 0.018), m_egg, parent=eggs, segs=12)

    # Stage 1: Articulated 8-segment green caterpillar (애벌레)
    larva = empty_node("StageLarva", parent=terr, loc=(0.04, -0.13, 0.435))
    for s in range(8):
        seg_node = empty_node(f"LarvaSeg_{s}", parent=larva, loc=(-0.105 + s * 0.030, 0, 0))
        rad = 0.024 if 1 <= s <= 6 else 0.020
        add_sphere(f"LarvaBody_{s}", rad, (0, 0, 0), m_larva, parent=seg_node, scale=(1.05, 0.92, 0.92))
        add_sphere(f"LarvaStripe_{s}", rad * 0.55, (0, 0, rad * 0.65), m_larva_stripe, parent=seg_node, scale=(1.1, 0.4, 0.35))
        if s == 7:
            add_sphere("LarvaEyeL", 0.005, (0.016, 0.011, 0.006), m_wing_black, parent=seg_node)
            add_sphere("LarvaEyeR", 0.005, (0.016, -0.011, 0.006), m_wing_black, parent=seg_node)

    # Stage 2: Sculpted angular chrysalis (번데기) attached to PupaTwig
    pupa = empty_node("StagePupa", parent=terr, loc=(0.24, 0.09, 0.54), rot=(0.0, -0.22, -0.3))
    add_cone("PupaUpper", 0.038, 0.010, 0.09, (0, 0, 0.055), m_pupa, parent=pupa, segs=8)
    add_cone("PupaLower", 0.010, 0.038, 0.13, (0, 0, -0.055), m_pupa, parent=pupa, segs=8)
    add_box("PupaCrest", (0.036, 0.026, 0.06), (0.012, 0, 0.01), m_pupa, parent=pupa, bevel=0.008)
    add_torus("PupaGirdle", 0.040, 0.004, (0, 0, 0.015), m_pupa_girdle, parent=pupa, rot=(0.2, 0, 0))

    # Stage 3: Sculpted Cabbage White Butterfly (배추흰나비) with left/right wing pivots
    adult = empty_node("StageButterfly", parent=terr, loc=(0.08, -0.02, 0.68))
    add_sphere("BfHead", 0.022, (0.068, 0, 0.006), m_wing_black, parent=adult)
    add_sphere("BfThorax", 0.028, (0.025, 0, 0), m_wing_black, parent=adult, scale=(1.35, 0.85, 0.90))
    add_sphere("BfAbdomen", 0.022, (-0.055, 0, -0.005), m_wing_white, parent=adult, scale=(2.3, 0.68, 0.72))
    for side in (-1, 1):
        add_cyl(f"BfAnt_{side}", 0.003, 0.075, (0.095, side * 0.020, 0.032), m_wing_black, parent=adult, rot=(-side * 0.35, 0.75, 0), segs=8)
        wp = empty_node(f"BfWingPivot_{'L' if side > 0 else 'R'}", parent=adult, loc=(0.022, side * 0.016, 0.01))
        # Forewing
        add_sphere(f"ForeWing_{side}", 0.105, (0.03, side * 0.115, 0.0), m_wing_white, parent=wp, scale=(0.82, 1.18, 0.045), rot=(0, 0, -side * 0.22))
        add_sphere(f"ForeTip_{side}", 0.034, (0.085, side * 0.185, 0.004), m_wing_black, parent=wp, scale=(0.85, 0.95, 0.08))
        add_sphere(f"ForeSpot_{side}", 0.020, (0.015, side * 0.125, 0.005), m_wing_black, parent=wp, scale=(1.0, 1.0, 0.09))
        # Hindwing
        add_sphere(f"HindWing_{side}", 0.088, (-0.055, side * 0.082, -0.004), m_wing_white, parent=wp, scale=(0.95, 0.95, 0.045), rot=(0, 0, side * 0.18))

    # Side Thermometer Stand (right of terrarium)
    therm = empty_node("ThermometerStand", parent=root, loc=(0.76, 0.05, 0))
    add_box("ThermBase", (0.26, 0.24, 0.04), (0, 0, 0.02), m_dark_wood, parent=therm, bevel=0.008)
    add_box("ThermBoard", (0.16, 0.03, 0.78), (0, 0.02, 0.43), m_card_bg, parent=therm, bevel=0.008)
    add_cyl("ThermTube", 0.018, 0.62, (0, -0.005, 0.46), m_glass, parent=therm, segs=16)
    add_sphere("ThermBulb", 0.036, (0, -0.005, 0.15), m_mercury, parent=therm)
    # Dynamic mercury column pivot at bulb top (scale Z in runtime)
    merc = empty_node("MercuryColumn", parent=therm, loc=(0, -0.005, 0.16))
    add_cyl("MercuryMesh", 0.011, 0.56, (0, 0, 0.28), m_mercury, parent=merc, segs=14)
    for t_i in range(6):
        add_box(f"Tick_{t_i}", (0.04, 0.01, 0.008), (0.045, 0.002, 0.22 + t_i * 0.095), m_dark_wood, parent=therm, bevel=0.0)

    # Draggable 3D Magnifier in front-right resting zone
    add_magnifier("Magnifier", parent=root, loc=(0.72, -0.44, 0.035), scale=0.85)

    export_and_preview("g3-life-butterfly", (0.12, -2.55, 1.38), (0.06, 0.0, 0.48))


# ---------------------------------------------------------------------------
# 2. g3-life-animals.glb — 보육실 3칸 (병아리, 강아지, 개구리)
# ---------------------------------------------------------------------------
def build_animals_nursery():
    reset_scene()
    root = empty_node("NurseryLabRoot")

    m_wood = make_mat("NurseryWood", (0.68, 0.50, 0.31), roughness=0.56)
    m_straw = make_mat("StrawNest", (0.85, 0.72, 0.38), roughness=0.82)
    m_egg = make_mat("HenEgg", (0.95, 0.90, 0.80), roughness=0.38)
    m_chick = make_mat("ChickYellow", (0.98, 0.82, 0.22), roughness=0.58)
    m_beak = make_mat("OrangeBeak", (0.92, 0.48, 0.14), roughness=0.45)
    m_eye = make_mat("DarkEye", (0.09, 0.09, 0.10), roughness=0.22)
    m_bed = make_mat("DogBed", (0.76, 0.44, 0.36), roughness=0.75)
    m_bed_in = make_mat("DogBedInner", (0.92, 0.85, 0.74), roughness=0.78)
    m_pup_fur = make_mat("PupCoat", (0.78, 0.56, 0.34), roughness=0.68)
    m_pup_ear = make_mat("PupEar", (0.48, 0.31, 0.18), roughness=0.68)
    m_water = make_mat("TankWater", (0.40, 0.78, 0.86), roughness=0.10, alpha=0.32)
    m_glass = make_mat("TankGlass", (0.86, 0.96, 0.98), roughness=0.08, alpha=0.20)
    m_rock = make_mat("MossRock", (0.46, 0.52, 0.44), roughness=0.78)
    m_jelly = make_mat("EggJelly", (0.88, 0.94, 0.95), roughness=0.15, alpha=0.48)
    m_tadpole = make_mat("TadpoleDark", (0.24, 0.28, 0.19), roughness=0.42)
    m_frog = make_mat("FrogGreen", (0.30, 0.66, 0.28), roughness=0.38)
    m_frog_belly = make_mat("FrogBelly", (0.76, 0.86, 0.54), roughness=0.48)

    # Shared 3-bay observation tray
    add_box("NurseryBase", (2.44, 0.88, 0.06), (0, 0.04, 0.03), m_wood, parent=root, bevel=0.012)
    for dx in (-0.41, 0.41):
        add_box(f"Divider_{dx}", (0.04, 0.82, 0.20), (dx, 0.04, 0.15), m_wood, parent=root, bevel=0.008)

    # --- Bay 0: Chick (left, x=-0.81) ---
    bay0 = empty_node("BayChick", parent=root, loc=(-0.81, 0.04, 0.06))
    add_torus("StrawRing", 0.24, 0.065, (0, 0, 0.055), m_straw, parent=bay0)
    add_cyl("StrawFloor", 0.22, 0.04, (0, 0, 0.025), m_straw, parent=bay0)

    # Stage 0: Whole Egg
    c0 = empty_node("Chick_Stage0", parent=bay0, loc=(0, 0, 0.11))
    add_sphere("WholeEgg", 0.095, (0, 0, 0.02), m_egg, parent=c0, scale=(0.86, 0.86, 1.18))

    # Stage 1: Hatching Chick inside cracked lower shell
    c1 = empty_node("Chick_Stage1", parent=bay0, loc=(0, 0, 0.10))
    add_sphere("ShellBottom", 0.10, (0, 0, -0.01), m_egg, parent=c1, scale=(0.95, 0.95, 0.65))
    add_sphere("HatchBody", 0.088, (0, 0, 0.085), m_chick, parent=c1)
    add_sphere("HatchHead", 0.068, (0.01, -0.025, 0.175), m_chick, parent=c1)
    add_cone("HatchBeak", 0.022, 0.002, 0.042, (0.01, -0.095, 0.172), m_beak, parent=c1, rot=(pi / 2, 0, 0))
    for s in (-1, 1):
        add_sphere(f"HatchEye_{s}", 0.010, (0.01 + s * 0.036, -0.072, 0.192), m_eye, parent=c1)

    # Stage 2: Feathered Walking Chick
    c2 = empty_node("Chick_Stage2", parent=bay0, loc=(0, 0, 0.14))
    add_sphere("ChickBody", 0.115, (0, 0.01, 0.08), m_chick, parent=c2, scale=(0.95, 1.15, 0.92))
    add_sphere("ChickHead", 0.078, (0, -0.075, 0.195), m_chick, parent=c2)
    add_cone("ChickBeak", 0.024, 0.002, 0.050, (0, -0.160, 0.190), m_beak, parent=c2, rot=(pi / 2, 0, 0))
    add_cone("ChickTail", 0.045, 0.008, 0.07, (0, 0.135, 0.125), m_chick, parent=c2, rot=(-0.9, 0, 0))
    for s in (-1, 1):
        add_sphere(f"ChickWing_{s}", 0.065, (s * 0.105, 0.01, 0.095), m_chick, parent=c2, scale=(0.35, 1.15, 0.72), rot=(0, -s * 0.25, 0))
        add_sphere(f"ChickEye_{s}", 0.012, (s * 0.044, -0.128, 0.215), m_eye, parent=c2)
        add_cyl(f"ChickLeg_{s}", 0.011, 0.09, (s * 0.042, 0, -0.02), m_beak, parent=c2, segs=10)
        add_box(f"ChickFoot_{s}", (0.045, 0.065, 0.014), (s * 0.042, -0.018, -0.065), m_beak, parent=c2, bevel=0.003)

    # --- Bay 1: Puppy (center, x=0.0) ---
    bay1 = empty_node("BayPuppy", parent=root, loc=(0.0, 0.04, 0.06))
    add_torus("BedWall", 0.27, 0.065, (0, 0, 0.055), m_bed, parent=bay1)
    add_cyl("BedCushion", 0.25, 0.055, (0, 0, 0.03), m_bed_in, parent=bay1)

    # Stage 0: Mother dog resting (어미 배 속)
    p0 = empty_node("Puppy_Stage0", parent=bay1, loc=(0, 0.02, 0.12))
    add_sphere("MomTorso", 0.15, (-0.01, 0.03, 0.07), m_pup_fur, parent=p0, scale=(1.28, 0.92, 0.82))
    add_sphere("MomHead", 0.088, (0.14, -0.08, 0.15), m_pup_fur, parent=p0)
    add_sphere("MomSnout", 0.046, (0.19, -0.145, 0.13), m_pup_fur, parent=p0, scale=(0.95, 1.15, 0.78))
    add_sphere("MomNose", 0.016, (0.215, -0.190, 0.138), m_eye, parent=p0)
    for s in (-1, 1):
        add_sphere(f"MomEar_{s}", 0.045, (0.12 + s * 0.065, -0.06, 0.14), m_pup_ear, parent=p0, scale=(0.45, 0.72, 1.35), rot=(0, s * 0.3, 0))
        add_sphere(f"MomEye_{s}", 0.011, (0.15 + s * 0.038, -0.155, 0.175), m_eye, parent=p0)
    add_sphere("MomTail", 0.045, (-0.17, 0.06, 0.08), m_pup_ear, parent=p0, scale=(1.5, 0.55, 0.55), rot=(0, 0.35, 0.5))

    # Stage 1: Newborn puppy curled up (태어난 강아지)
    p1 = empty_node("Puppy_Stage1", parent=bay1, loc=(0, 0, 0.095))
    add_sphere("NewPupBody", 0.092, (0, 0.01, 0.035), m_pup_fur, parent=p1, scale=(1.22, 0.85, 0.72))
    add_sphere("NewPupHead", 0.064, (0.095, -0.04, 0.072), m_pup_fur, parent=p1)
    add_sphere("NewPupNose", 0.012, (0.148, -0.072, 0.068), m_eye, parent=p1)
    for s in (-1, 1):
        add_sphere(f"NewPupEar_{s}", 0.032, (0.085 + s * 0.048, -0.03, 0.065), m_pup_ear, parent=p1, scale=(0.42, 0.65, 1.25))

    # Stage 2: Walking playful puppy (걸어 다니는 강아지)
    p2 = empty_node("Puppy_Stage2", parent=bay1, loc=(0, 0, 0.14))
    add_sphere("PupTorso", 0.115, (0, 0.02, 0.09), m_pup_fur, parent=p2, scale=(0.88, 1.32, 0.88))
    add_sphere("PupHead", 0.082, (0, -0.125, 0.185), m_pup_fur, parent=p2)
    add_sphere("PupSnout", 0.042, (0, -0.198, 0.168), m_pup_fur, parent=p2, scale=(0.95, 1.15, 0.78))
    add_sphere("PupNose", 0.015, (0, -0.242, 0.176), m_eye, parent=p2)
    for s in (-1, 1):
        add_sphere(f"PupEar_{s}", 0.042, (s * 0.072, -0.11, 0.175), m_pup_ear, parent=p2, scale=(0.40, 0.68, 1.32), rot=(0, -s * 0.25, 0))
        add_sphere(f"PupEye_{s}", 0.012, (s * 0.038, -0.195, 0.205), m_eye, parent=p2)
        for fy in (-0.085, 0.095):
            add_cyl(f"PupLeg_{s}_{fy}", 0.022, 0.12, (s * 0.055, fy, -0.01), m_pup_fur, parent=p2, segs=12)
    tail_p = empty_node("PupTailPivot", parent=p2, loc=(0, 0.155, 0.125))
    add_cone("PupTail", 0.024, 0.008, 0.12, (0, 0.035, 0.045), m_pup_ear, parent=tail_p, rot=(-0.65, 0, 0))

    # --- Bay 2: Frog Pond Tank (right, x=+0.81) ---
    bay2 = empty_node("BayFrog", parent=root, loc=(0.81, 0.04, 0.06))
    add_box("TankWaterVol", (0.68, 0.68, 0.26), (0, 0, 0.135), m_water, parent=bay2, bevel=0.004)
    add_box("TankGlassBack", (0.70, 0.016, 0.34), (0, 0.35, 0.17), m_glass, parent=bay2, bevel=0.0)
    add_box("TankGlassLeft", (0.016, 0.70, 0.34), (-0.35, 0, 0.17), m_glass, parent=bay2, bevel=0.0)
    add_box("TankGlassRight", (0.016, 0.70, 0.34), (0.35, 0, 0.17), m_glass, parent=bay2, bevel=0.0)
    add_box("TankGlassFront", (0.70, 0.016, 0.34), (0, -0.35, 0.17), m_glass, parent=bay2, bevel=0.0)
    add_sphere("PondRock", 0.17, (0.18, 0.14, 0.16), m_rock, parent=bay2, scale=(1.15, 0.95, 0.78))

    # Stage 0: Frog Eggs (알 덩어리)
    f0 = empty_node("Frog_Stage0", parent=bay2, loc=(-0.10, -0.04, 0.19))
    for k in range(7):
        ang = k * (2 * pi / 6)
        r = 0.0 if k == 0 else 0.055
        add_sphere(f"FrogJelly_{k}", 0.034, (cos(ang) * r, sin(ang) * r, (k % 2) * 0.015), m_jelly, parent=f0)
        add_sphere(f"FrogDot_{k}", 0.012, (cos(ang) * r, sin(ang) * r, (k % 2) * 0.015), m_eye, parent=f0)

    # Stage 1: Tadpole (올챙이)
    f1 = empty_node("Frog_Stage1", parent=bay2, loc=(-0.08, -0.04, 0.17))
    add_sphere("TadHead", 0.055, (0.05, 0, 0), m_tadpole, parent=f1, scale=(1.35, 0.92, 0.85))
    t1_tail = empty_node("TadTail1", parent=f1, loc=(-0.015, 0, 0))
    add_cone("TadTailMesh1", 0.024, 0.003, 0.18, (-0.09, 0, 0), m_tadpole, parent=t1_tail, rot=(0, -pi / 2, 0))
    for s in (-1, 1):
        add_sphere(f"TadEye1_{s}", 0.008, (0.095, s * 0.028, 0.024), m_eye, parent=f1)

    # Stage 2: 4-legged Tadpole (다리가 난 올챙이)
    f2 = empty_node("Frog_Stage2", parent=bay2, loc=(-0.06, -0.04, 0.18))
    add_sphere("Tad2Body", 0.062, (0.05, 0, 0), m_frog, parent=f2, scale=(1.38, 0.95, 0.82))
    t2_tail = empty_node("TadTail2", parent=f2, loc=(-0.02, 0, 0))
    add_cone("TadTailMesh2", 0.020, 0.003, 0.12, (-0.06, 0, 0), m_tadpole, parent=t2_tail, rot=(0, -pi / 2, 0))
    for s in (-1, 1):
        add_sphere(f"Tad2Eye_{s}", 0.011, (0.10, s * 0.032, 0.032), m_eye, parent=f2)
        add_cyl(f"Tad2Hind_{s}", 0.012, 0.085, (-0.01, s * 0.065, -0.025), m_frog, parent=f2, rot=(s * 0.8, 0.5, 0), segs=10)
        add_cyl(f"Tad2Front_{s}", 0.009, 0.055, (0.07, s * 0.055, -0.022), m_frog, parent=f2, rot=(s * 0.7, -0.3, 0), segs=10)

    # Stage 3: Young Frog perched on mossy rock (어린 개구리)
    f3 = empty_node("Frog_Stage3", parent=bay2, loc=(0.14, 0.09, 0.295))
    add_sphere("FrogBody", 0.072, (0, 0.01, 0.045), m_frog, parent=f3, scale=(1.05, 1.25, 0.78))
    add_sphere("FrogBelly", 0.060, (0, -0.015, 0.032), m_frog_belly, parent=f3, scale=(0.95, 1.05, 0.65))
    for s in (-1, 1):
        add_sphere(f"FrogEyeBump_{s}", 0.022, (s * 0.040, -0.055, 0.088), m_frog, parent=f3)
        add_sphere(f"FrogEye_{s}", 0.013, (s * 0.042, -0.068, 0.094), m_eye, parent=f3)
        add_sphere(f"FrogThigh_{s}", 0.036, (s * 0.068, 0.055, 0.028), m_frog, parent=f3, scale=(0.75, 1.35, 0.70))
        add_cyl(f"FrogFrontLeg_{s}", 0.012, 0.065, (s * 0.055, -0.058, 0.015), m_frog, parent=f3, rot=(0.35, 0, 0), segs=10)

    # Draggable 3D Observation Scope resting in front center
    add_magnifier("NurseryScope", parent=root, loc=(0.0, -0.58, 0.035), scale=0.82)

    export_and_preview("g3-life-animals", (0.0, -2.85, 1.65), (0.0, 0.0, 0.22))


# ---------------------------------------------------------------------------
# 3. g3-life-seeds.glb — 젖은 접시, 마른 접시 (발아 실험대)
# ---------------------------------------------------------------------------
def build_seeds_germination():
    reset_scene()
    root = empty_node("SeedsLabRoot")

    m_tray = make_mat("SeedTray", (0.70, 0.54, 0.34), roughness=0.58)
    m_glass = make_mat("PetriGlass", (0.88, 0.96, 0.98), metallic=0.05, roughness=0.08, alpha=0.28)
    m_pad_dry = make_mat("CottonDry", (0.95, 0.94, 0.90), roughness=0.88)
    m_pad_wet = make_mat("CottonWet", (0.64, 0.80, 0.88), roughness=0.35)
    m_bean = make_mat("KidneyBean", (0.58, 0.22, 0.16), roughness=0.40)
    m_radicle = make_mat("SproutRoot", (0.94, 0.92, 0.76), roughness=0.52)
    m_shoot = make_mat("SproutGreen", (0.34, 0.72, 0.28), roughness=0.45)
    m_bulb = make_mat("DropperBulb", (0.20, 0.56, 0.84), roughness=0.48)
    m_water = make_mat("DropWater", (0.30, 0.74, 0.96), roughness=0.12, alpha=0.72)
    m_therm_body = make_mat("ThermBody", (0.90, 0.91, 0.89), roughness=0.45)
    m_mercury = make_mat("ThermRed", (0.86, 0.20, 0.18), roughness=0.25)

    # Wooden experiment tray
    add_box("TrayFloor", (1.88, 0.98, 0.045), (0, 0.04, 0.0225), m_tray, parent=root, bevel=0.01)
    add_box("TrayBack", (1.88, 0.04, 0.09), (0, 0.51, 0.065), m_tray, parent=root, bevel=0.008)
    add_box("TrayFront", (1.88, 0.04, 0.07), (0, -0.43, 0.055), m_tray, parent=root, bevel=0.008)
    add_box("TrayLeft", (0.04, 0.94, 0.09), (-0.92, 0.04, 0.065), m_tray, parent=root, bevel=0.008)
    add_box("TrayRight", (0.04, 0.94, 0.09), (0.92, 0.04, 0.065), m_tray, parent=root, bevel=0.008)

    bean_offsets = [(-0.14, 0.08), (0.0, 0.13), (0.14, 0.07), (-0.09, -0.10), (0.10, -0.10)]

    for side_idx, (side_name, dx) in enumerate([("Left", -0.44), ("Right", 0.44)]):
        dish = empty_node(f"Dish_{side_name}", parent=root, loc=(dx, 0.04, 0.05))
        add_cyl(f"DishBottom_{side_name}", 0.34, 0.016, (0, 0, 0.008), m_glass, parent=dish, segs=32)
        add_torus(f"DishRim_{side_name}", 0.34, 0.016, (0, 0, 0.055), m_glass, parent=dish)
        add_cyl(f"DishWall_{side_name}", 0.34, 0.075, (0, 0, 0.045), m_glass, parent=dish, segs=32)
        # Cotton pad (runtime swaps color/roughness between dry & wet)
        add_cyl(f"Pad_{side_name}", 0.31, 0.018, (0, 0, 0.025), m_pad_wet if side_idx == 0 else m_pad_dry, parent=dish, segs=28)

        # 5 Kidney beans with child sprout groups that scale/unfold dynamically
        for b_i, (bx, by) in enumerate(bean_offsets):
            b_node = empty_node(f"Bean_{side_name}_{b_i}", parent=dish, loc=(bx, by, 0.055), rot=(0, 0, b_i * 1.15 + side_idx * 0.5))
            add_sphere(f"BeanBody_{side_name}_{b_i}", 0.042, (0, 0, 0), m_bean, parent=b_node, scale=(1.35, 0.78, 0.62))
            # Sprout root + stem + cotyledon leaves (hidden at scale 0 until germinated)
            sp = empty_node(f"Sprout_{side_name}_{b_i}", parent=b_node, loc=(0.032, 0, 0.005))
            add_cone(f"Radicle_{side_name}_{b_i}", 0.012, 0.003, 0.085, (0.03, 0.01, -0.018), m_radicle, parent=sp, rot=(0.25, 1.25, 0.2), segs=10)
            add_cyl(f"ShootStem_{side_name}_{b_i}", 0.009, 0.11, (0.01, 0, 0.055), m_shoot, parent=sp, rot=(0.12, 0.18, 0), segs=10)
            add_leaf_blade(f"ShootLeafA_{side_name}_{b_i}", 0.075, 0.048, 0.006, m_shoot, parent=sp, loc=(0.02, 0, 0.105), rot=(0.2, -0.35, 0.35), cup=0.01)
            add_leaf_blade(f"ShootLeafB_{side_name}_{b_i}", 0.075, 0.048, 0.006, m_shoot, parent=sp, loc=(0.02, 0, 0.105), rot=(0.2, -0.35, pi + 0.35), cup=0.01)

    # Draggable 3D Water Dropper (스포이트) resting cleanly in front of tray
    dropper = empty_node("WaterDropper", parent=root, loc=(0.0, -0.62, 0.048), rot=(0, 0, -pi / 2 + 0.15))
    add_sphere("DropperBulb", 0.052, (0, -0.14, 0.04), m_bulb, parent=dropper, scale=(0.88, 1.28, 0.88))
    add_cyl("DropperCollar", 0.032, 0.03, (0, -0.06, 0.04), m_therm_body, parent=dropper, rot=(pi / 2, 0, 0), segs=18)
    add_cyl("DropperTube", 0.020, 0.20, (0, 0.055, 0.04), m_glass, parent=dropper, rot=(pi / 2, 0, 0), segs=18)
    add_cyl("DropperLiquid", 0.014, 0.13, (0, 0.04, 0.04), m_water, parent=dropper, rot=(pi / 2, 0, 0), segs=14)
    add_cone("DropperTip", 0.020, 0.006, 0.055, (0, 0.18, 0.04), m_glass, parent=dropper, rot=(-pi / 2, 0, 0), segs=16)

    # Side bench thermometer
    therm = empty_node("SeedThermometer", parent=root, loc=(1.12, 0.08, 0))
    add_box("SThermBase", (0.20, 0.18, 0.035), (0, 0, 0.0175), m_tray, parent=therm, bevel=0.006)
    add_box("SThermBoard", (0.12, 0.024, 0.56), (0, 0.02, 0.31), m_therm_body, parent=therm, bevel=0.006)
    add_sphere("SThermBulb", 0.028, (0, -0.004, 0.10), m_mercury, parent=therm)
    smerc = empty_node("SeedMercury", parent=therm, loc=(0, -0.004, 0.11))
    add_cyl("SeedMercuryMesh", 0.009, 0.42, (0, 0, 0.21), m_mercury, parent=smerc, segs=12)

    export_and_preview("g3-life-seeds", (0.05, -2.25, 1.55), (0.04, 0.0, 0.12))


# ---------------------------------------------------------------------------
# 4. g3-life-growth.glb — 빛·물 생장실 (햇빛 화분 vs 차광 화분)
# ---------------------------------------------------------------------------
def build_growth_chamber():
    reset_scene()
    root = empty_node("GrowthLabRoot")

    m_bench = make_mat("GrowthBase", (0.68, 0.52, 0.34), roughness=0.58)
    m_pot = make_mat("TerracottaPot", (0.74, 0.38, 0.22), roughness=0.72)
    m_soil_dry = make_mat("SoilDry", (0.44, 0.32, 0.21), roughness=0.88)
    m_stem_sun = make_mat("StemSun", (0.28, 0.66, 0.24), roughness=0.46)
    m_leaf_sun = make_mat("LeafSun", (0.22, 0.58, 0.20), roughness=0.45)
    m_stem_dark = make_mat("StemDark", (0.72, 0.74, 0.38), roughness=0.52)
    m_leaf_dark = make_mat("LeafDark", (0.66, 0.68, 0.34), roughness=0.52)
    m_sun = make_mat("SunLampGlow", (1.0, 0.84, 0.28), roughness=0.25, emission=1.6)
    m_metal = make_mat("LampMetal", (0.34, 0.38, 0.42), metallic=0.65, roughness=0.35)
    m_shade = make_mat("ShadeBoxMat", (0.18, 0.20, 0.24), roughness=0.68)
    m_ruler = make_mat("RulerWood", (0.94, 0.87, 0.66), roughness=0.52)
    m_tick = make_mat("RulerTick", (0.18, 0.20, 0.22), roughness=0.50)
    m_can = make_mat("WaterCanBlue", (0.24, 0.58, 0.78), metallic=0.18, roughness=0.38)
    m_can_rose = make_mat("WaterCanBrass", (0.78, 0.62, 0.26), metallic=0.68, roughness=0.30)

    # Chamber floor mat
    add_box("ChamberMat", (2.10, 0.96, 0.04), (0, 0.04, 0.02), m_bench, parent=root, bevel=0.01)

    # Overhead Sun Lamp over Left Pot (x=-0.52)
    lamp = empty_node("SunLampRig", parent=root, loc=(-0.52, 0.16, 0.04))
    add_cyl("LampPole", 0.024, 1.18, (-0.34, 0.22, 0.59), m_metal, parent=lamp, segs=14)
    add_cyl("LampArm", 0.020, 0.44, (-0.16, 0.08, 1.14), m_metal, parent=lamp, rot=(0.35, 1.38, -0.4), segs=14)
    add_cone("LampHood", 0.20, 0.07, 0.14, (0, -0.10, 1.08), m_metal, parent=lamp, segs=24)
    add_sphere("LampBulb", 0.085, (0, -0.10, 1.01), m_sun, parent=lamp)

    for label, dx, m_st, m_lf in [("Sun", -0.52, m_stem_sun, m_leaf_sun), ("Dark", 0.52, m_stem_dark, m_leaf_dark)]:
        pot = empty_node(f"Pot_{label}", parent=root, loc=(dx, 0.05, 0.04))
        add_cone(f"PotBody_{label}", 0.155, 0.205, 0.23, (0, 0, 0.115), m_pot, parent=pot, segs=24)
        add_cyl(f"PotRim_{label}", 0.22, 0.04, (0, 0, 0.22), m_pot, parent=pot, segs=24)
        add_cyl(f"PotSoil_{label}", 0.19, 0.025, (0, 0, 0.218), m_soil_dry, parent=pot, segs=20)

        # Articulated seedling whose stem scales Z and leaf crown follows height
        plant_root = empty_node(f"Seedling_{label}", parent=pot, loc=(0, 0, 0.23))
        stem_node = empty_node(f"Stem_{label}", parent=plant_root, loc=(0, 0, 0))
        add_cyl(f"StemMesh_{label}", 0.016, 0.30, (0, 0, 0.15), m_st, parent=stem_node, segs=12)
        crown = empty_node(f"Crown_{label}", parent=plant_root, loc=(0, 0, 0.30))
        for k, ang in enumerate((0.2, pi + 0.2, 1.7, -1.4)):
            scale_l = 1.0 if k < 2 else 0.72
            z_off = 0.0 if k < 2 else 0.045
            add_leaf_blade(
                f"Leaf_{label}_{k}",
                0.20 * scale_l,
                0.13 * scale_l,
                0.010,
                m_lf,
                parent=crown,
                loc=(0, 0, z_off),
                rot=(0.12, -0.18 if label == "Sun" else 0.24, ang),
                cup=0.02,
            )

        # Standing cm measurement ruler beside each pot (clears shade hood cleanly)
        rx = -0.32 if label == "Sun" else 0.34
        ruler = empty_node(f"Ruler_{label}", parent=pot, loc=(rx, 0.02, 0))
        add_box(f"RulerStick_{label}", (0.045, 0.014, 0.86), (0, 0, 0.43), m_ruler, parent=ruler, bevel=0.002)
        for cm in range(1, 17):
            w = 0.026 if cm % 5 == 0 else 0.015
            add_box(f"RulerTick_{label}_{cm}", (w, 0.018, 0.005), (0.01, 0, 0.23 + cm * 0.036), m_tick, parent=ruler, bevel=0.0)

    # Movable 3D Shade Hood (차광 상자) — open-front or liftable dark box over Right Pot
    # Starts lifted/beside or over the right pot (controlled cleanly in runtime)
    hood = empty_node("ShadeHood", parent=root, loc=(0.52, 0.05, 0.04))
    add_box("HoodTop", (0.58, 0.56, 0.03), (0, 0, 0.88), m_shade, parent=hood, bevel=0.008)
    add_box("HoodBack", (0.58, 0.03, 0.88), (0, 0.265, 0.44), m_shade, parent=hood, bevel=0.006)
    add_box("HoodLeft", (0.03, 0.56, 0.88), (-0.275, 0, 0.44), m_shade, parent=hood, bevel=0.006)
    add_box("HoodRight", (0.03, 0.56, 0.88), (0.275, 0, 0.44), m_shade, parent=hood, bevel=0.006)
    add_torus("HoodHandle", 0.075, 0.014, (0, 0, 0.93), m_can_rose, parent=hood, rot=(pi / 2, 0, 0))

    # Draggable 3D Watering Can (물뿌리개) centered at front
    can = empty_node("WateringCan", parent=root, loc=(0.0, -0.52, 0.14))
    add_cyl("CanBody", 0.105, 0.19, (0, 0, 0), m_can, parent=can, segs=22)
    add_cyl("CanSpout", 0.018, 0.21, (-0.155, 0, 0.03), m_can, parent=can, rot=(0, -0.95, 0), segs=14)
    add_cone("CanRose", 0.018, 0.045, 0.045, (-0.245, 0, 0.095), m_can_rose, parent=can, rot=(0, -0.95, 0), segs=18)
    add_torus("CanHandle", 0.085, 0.014, (0.10, 0, 0.02), m_can, parent=can, rot=(pi / 2, 0, 0))

    export_and_preview("g3-life-growth", (0.0, -2.75, 1.55), (0.0, 0.0, 0.46))


# ---------------------------------------------------------------------------
# 5. g3-life-seasons.glb — 사계절 온실 (한해살이 콩 vs 여러해살이 나무)
# ---------------------------------------------------------------------------
def build_plant_seasons():
    reset_scene()
    root = empty_node("SeasonsLabRoot")

    m_wood = make_mat("GreenhouseWood", (0.60, 0.44, 0.27), roughness=0.58)
    m_soil = make_mat("SeasonSoil", (0.34, 0.24, 0.16), roughness=0.88)
    m_grass = make_mat("SeasonGrass", (0.42, 0.68, 0.30), roughness=0.72)
    m_snow = make_mat("SeasonSnow", (0.94, 0.97, 0.99), roughness=0.55)
    m_glass = make_mat("GreenhouseGlass", (0.86, 0.95, 0.98), roughness=0.10, alpha=0.18)
    m_bean_stem = make_mat("BeanStem", (0.34, 0.68, 0.28), roughness=0.48)
    m_bean_flower = make_mat("BeanFlower", (0.95, 0.90, 0.98), roughness=0.42)
    m_bean_pod = make_mat("BeanPod", (0.48, 0.72, 0.24), roughness=0.46)
    m_trunk = make_mat("TreeTrunk", (0.42, 0.27, 0.16), roughness=0.80)
    m_canopy = make_mat("TreeCanopy", (0.26, 0.58, 0.26), roughness=0.62)
    m_blossom = make_mat("TreeBlossom", (0.98, 0.76, 0.84), roughness=0.45)
    m_apple = make_mat("TreeFruit", (0.86, 0.24, 0.18), roughness=0.32)
    m_sun = make_mat("SeasonSun", (1.0, 0.82, 0.22), roughness=0.25, emission=1.5)
    m_logger = make_mat("LoggerBody", (0.24, 0.54, 0.62), roughness=0.42)
    m_brass = make_mat("LoggerBrass", (0.80, 0.64, 0.26), metallic=0.68, roughness=0.30)

    # Greenhouse wooden base + seasonal ground overlay + snow cap
    add_box("GhBase", (2.16, 1.02, 0.08), (0, 0.05, 0.04), m_wood, parent=root, bevel=0.015)
    add_box("GhGround", (2.02, 0.90, 0.03), (0, 0.05, 0.095), m_grass, parent=root, bevel=0.008)
    add_box("GhSnowCap", (2.00, 0.88, 0.024), (0, 0.05, 0.112), m_snow, parent=root, bevel=0.008)
    # Two soil beds
    add_cyl("SoilBedBean", 0.34, 0.04, (-0.52, 0.05, 0.11), m_soil, parent=root, segs=24)
    add_cyl("SoilBedTree", 0.38, 0.04, (0.50, 0.05, 0.11), m_soil, parent=root, segs=24)

    # Greenhouse posts & side beams (open front for clear observation)
    for sx in (-1.02, 1.02):
        for sy in (-0.40, 0.50):
            add_box(f"GhPost_{sx}_{sy}", (0.045, 0.045, 1.05), (sx, sy, 0.60), m_wood, parent=root, bevel=0.006)
        add_box(f"GhSideBeam_{sx}", (0.045, 0.94, 0.045), (sx, 0.05, 1.13), m_wood, parent=root, bevel=0.006)
    add_box("GhBackGlass", (2.00, 0.014, 1.02), (0, 0.495, 0.59), m_glass, parent=root, bevel=0.0)
    add_box("GhTopBeam", (2.10, 0.05, 0.05), (0, 0.50, 1.13), m_wood, parent=root, bevel=0.006)

    # Sun Orb traveling across upper greenhouse sky
    sun_orb = empty_node("SunOrb", parent=root, loc=(0, 0.36, 1.24))
    add_sphere("SunOrbMesh", 0.085, (0, 0, 0), m_sun, parent=sun_orb)

    # --- Left: Annual Bean Plant (한해살이 콩) ---
    bean_root = empty_node("AnnualBean", parent=root, loc=(-0.52, 0.05, 0.125))
    add_sphere("BeanSeedMarker", 0.034, (0, 0, 0.015), m_trunk, parent=bean_root, scale=(1.3, 0.8, 0.65))
    bean_grow = empty_node("BeanPlantMesh", parent=bean_root, loc=(0, 0, 0))
    add_cyl("BeanMainStem", 0.022, 0.62, (0, 0, 0.31), m_bean_stem, parent=bean_grow, segs=12)
    for k, (z_h, ang) in enumerate([(0.20, 0.3), (0.28, pi + 0.3), (0.42, 1.6), (0.48, -1.5), (0.58, 0.6), (0.60, pi - 0.5)]):
        add_leaf_blade(f"BeanLeaf_{k}", 0.22, 0.14, 0.010, m_bean_stem, parent=bean_grow, loc=(0, 0, z_h), rot=(0.15, -0.15, ang), cup=0.02)
    bean_flowers = empty_node("BeanFlowers", parent=bean_grow, loc=(0, 0, 0.52))
    for k in range(5):
        a = k * (2 * pi / 5)
        add_sphere(f"BeanFl_{k}", 0.028, (cos(a) * 0.11, sin(a) * 0.11, (k % 2) * 0.05), m_bean_flower, parent=bean_flowers)
    bean_pods = empty_node("BeanPods", parent=bean_grow, loc=(0, 0, 0.44))
    for k in range(4):
        a = k * (2 * pi / 4) + 0.4
        add_sphere(f"BeanPod_{k}", 0.038, (cos(a) * 0.11, sin(a) * 0.11, -0.02), m_bean_pod, parent=bean_pods, scale=(0.45, 0.45, 1.85), rot=(0.25, 0, a))

    # --- Right: Perennial Tree (여러해살이 나무) ---
    tree_root = empty_node("PerennialTree", parent=root, loc=(0.50, 0.05, 0.125))
    # Permanent woody trunk & 3 main limbs flaring upward into canopy
    add_cone("TreeTrunkMain", 0.088, 0.054, 0.54, (0, 0, 0.27), m_trunk, parent=tree_root, segs=16)
    for idx, (ang, tilt) in enumerate([(0.3, 0.52), (2.4, 0.52), (4.5, 0.50)]):
        add_cone(
            f"TreeBranch_{idx}",
            0.036,
            0.014,
            0.34,
            (cos(ang) * 0.09, sin(ang) * 0.09, 0.59),
            m_trunk,
            parent=tree_root,
            rot=(-sin(ang) * tilt, cos(ang) * tilt, 0),
            segs=12,
        )
    # Seasonal foliage canopy (scales/colors in runtime; hides in winter)
    canopy = empty_node("TreeCanopyGroup", parent=tree_root, loc=(0, 0, 0.72))
    canopy_blobs = [(0, 0, 0.12, 0.26), (-0.19, -0.06, 0.02, 0.19), (0.19, 0.04, 0.04, 0.20), (0.04, -0.17, 0.00, 0.18), (-0.06, 0.17, 0.03, 0.18)]
    for idx, (cx, cy, cz, cr) in enumerate(canopy_blobs):
        add_sphere(f"CanopyBlob_{idx}", cr, (cx, cy, cz), m_canopy, parent=canopy, scale=(1.08, 1.02, 0.88))

    # Spring blossoms
    blossoms = empty_node("TreeBlossoms", parent=tree_root, loc=(0, 0, 0.72))
    for k in range(10):
        a = k * (2 * pi / 10)
        r = 0.22 + (k % 2) * 0.07
        add_sphere(f"Blossom_{k}", 0.032, (cos(a) * r, sin(a) * r, 0.02 + (k % 3) * 0.06), m_blossom, parent=blossoms)

    # Autumn fruits (apples)
    fruits = empty_node("TreeFruits", parent=tree_root, loc=(0, 0, 0.70))
    for k in range(7):
        a = k * (2 * pi / 7) + 0.3
        r = 0.21 + (k % 2) * 0.06
        add_sphere(f"TreeFruit_{k}", 0.036, (cos(a) * r, sin(a) * r, -0.02 + (k % 2) * 0.08), m_apple, parent=fruits)

    # Draggable 3D Greenhouse Season Logger (온실 기록계) resting cleanly in front
    logger = empty_node("SeasonLogger", parent=root, loc=(0.0, -0.60, 0.065))
    add_box("LoggerCase", (0.19, 0.13, 0.12), (0, 0, 0), m_logger, parent=logger, bevel=0.015)
    add_cyl("LoggerDial", 0.036, 0.024, (0, -0.065, 0.0), m_brass, parent=logger, rot=(pi / 2, 0, 0), segs=18)
    add_cyl("LoggerAnt", 0.008, 0.13, (0.06, 0.02, 0.11), m_brass, parent=logger, segs=10)
    add_sphere("LoggerTip", 0.018, (0.06, 0.02, 0.18), m_apple, parent=logger)

    export_and_preview("g3-life-seasons", (0.0, -2.95, 1.58), (0.0, 0.05, 0.50))


if __name__ == "__main__":
    build_butterfly()
    build_animals_nursery()
    build_seeds_germination()
    build_growth_chamber()
    build_plant_seasons()
    print("ALL 5 LIFE-CYCLES MODELS BUILT SUCCESSFULLY")
