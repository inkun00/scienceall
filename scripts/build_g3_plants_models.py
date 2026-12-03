r"""
Blender 4.5.15 LTS headless generator for Grade 3 Term 1 Unit 3 (`g3-1-plants`, 식물의 생활).
Produces 5 studio-grade .blend + .glb pairs with clean centered dynamic origins
matching 1:1 Rapier 3D colliders, plus EEVEE Next PNG previews for visual verification:
  1. g3-plants-leaves.glb (잎 도감의 빈 칸: 2 분류 상자, 매끈/톱니 잎 4종, 3D 돋보기)
  2. g3-plants-field.glb  (숲가 길의 두 줄기: 땅속 뿌리 단면 화단, 소나무/민들레 다관절 줄기, 바람발생기)
  3. g3-plants-pond.glb   (연못의 세 층: 투명 유리 연못 수조, 부들/수련/부레옥잠/나사말 4종)
  4. g3-plants-desert.glb (물을 간직한 줄기: 사막 온실 저울 2대, 수분 눈금 실린더, 선인장/넓은잎 식물)
  5. g3-plants-design.glb (정원 주머니 고정장치: 갈고리 시험대, 갈고리 5개/15개 패드, 천 썰매, 인장 손잡이)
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


def make_mat(name, color, metallic=0.05, roughness=0.55, alpha=1.0):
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


def add_sphere(name, r, loc, mat, parent=None, scale=(1, 1, 1), segs=18, rings=12):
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


def add_rod_between(name, p1, p2, r, mat, parent=None, segs=10):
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
# 1. g3-plants-leaves.glb (잎 도감의 빈 칸)
#    2 sorting trays + 4 botanical 3D leaves (1 smooth, 3 serrated) + 3D Magnifier
# ---------------------------------------------------------------------------
def build_leaves():
    reset_scene()
    root = empty_node("LeavesRoot")

    wood = make_mat("TrayOak", (0.74, 0.56, 0.36), 0.02, 0.62)
    felt_s = make_mat("SmoothFelt", (0.20, 0.52, 0.44), 0.02, 0.88)
    felt_t = make_mat("TeethFelt", (0.56, 0.42, 0.24), 0.02, 0.88)
    brass = make_mat("BrassRim", (0.86, 0.65, 0.26), 0.78, 0.26)
    glass = make_mat("LensGlass", (0.86, 0.96, 1.0), 0.05, 0.08, alpha=0.32)
    handle_wood = make_mat("HandleWalnut", (0.44, 0.26, 0.14), 0.04, 0.52)

    leaf_mats = [
        make_mat("LeafGreenA", (0.18, 0.50, 0.22), 0.04, 0.38),
        make_mat("LeafGreenB", (0.26, 0.58, 0.24), 0.04, 0.44),
        make_mat("LeafGreenC", (0.22, 0.46, 0.28), 0.04, 0.36),
        make_mat("LeafGreenD", (0.30, 0.56, 0.20), 0.04, 0.46),
    ]
    vein_mat = make_mat("LeafVein", (0.62, 0.78, 0.46), 0.02, 0.62)

    def make_tray(name, felt_mat):
        t = empty_node(name, root)
        add_box(name + "_Base", (1.50, 1.05, 0.04), (0, 0, 0.02), wood, t, bevel=0.01)
        add_box(name + "_Felt", (1.36, 0.91, 0.014), (0, 0, 0.044), felt_mat, t, bevel=0.004)
        add_box(name + "_Back", (1.50, 0.06, 0.11), (0, 0.495, 0.075), wood, t, bevel=0.01)
        add_box(name + "_Front", (1.50, 0.06, 0.09), (0, -0.495, 0.065), wood, t, bevel=0.01)
        add_box(name + "_Left", (0.06, 0.94, 0.11), (-0.72, 0, 0.075), wood, t, bevel=0.01)
        add_box(name + "_Right", (0.06, 0.94, 0.11), (0.72, 0, 0.075), wood, t, bevel=0.01)
        return t

    smooth_tray = make_tray("SmoothTray", felt_s)
    teeth_tray = make_tray("SerratedTray", felt_t)

    def make_leaf_mesh(name, mat, serrated=False, width=0.22, length=0.34, steps=28, tooth_depth=0.022):
        node = empty_node(name, root)
        # Sculpted botanical leaf blade via bmesh polygon with either crisp smooth or serrated toothed margin!
        import bmesh
        mesh = bpy.data.meshes.new(name + "_BladeMesh")
        obj = bpy.data.objects.new(name + "_Blade", mesh)
        bpy.context.collection.objects.link(obj)
        bm = bmesh.new()
        ring = []
        for i in range(steps):
            theta = (i / steps) * 2 * pi
            # Teardrop / ovate leaf contour
            u = sin(theta)  # -1..1 width
            v = -cos(theta)  # -1 (base) .. +1 (tip)
            taper = (1.0 - 0.35 * max(0.0, v)) * (0.95 if v < 0 else (1.0 - 0.55 * v * v))
            tooth = 0.0
            if serrated and abs(u) > 0.12 and -0.82 < v < 0.88:
                tooth = tooth_depth * ((i % 2) * 2 - 1)
            lx = (u * (width * 0.5) * max(0.25, taper)) + (tooth if u > 0 else -tooth)
            ly = v * (length * 0.5)
            lz = 0.008 * (1.0 - abs(u))
            ring.append(bm.verts.new((lx, ly, lz)))
        face = bm.faces.new(ring)
        res = bmesh.ops.extrude_face_region(bm, geom=[face])
        ex_verts = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=ex_verts, vec=(0, 0, -0.012))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        obj.data.materials.append(mat)
        shade_smooth(obj)
        obj.parent = node
        # Midrib + petiole stem
        add_rod_between(name + "_Midrib", (0, -length * 0.68, 0.004), (0, length * 0.44, 0.010), 0.007, vein_mat, node)
        for vy in (-0.06, 0.0, 0.06):
            for sx in (-1, 1):
                add_rod_between(name + f"_V_{vy}_{sx}", (0, vy, 0.009), (sx * width * 0.36, vy + 0.04, 0.006), 0.004, vein_mat, node)
        return node

    leaf_a = make_leaf_mesh("LeafA", leaf_mats[0], serrated=False, width=0.25, length=0.33)
    leaf_b = make_leaf_mesh("LeafB", leaf_mats[1], serrated=True, width=0.23, length=0.36)
    leaf_c = make_leaf_mesh("LeafC", leaf_mats[2], serrated=True, width=0.28, length=0.30, steps=56, tooth_depth=0.006)
    leaf_d = make_leaf_mesh("LeafD", leaf_mats[3], serrated=True, width=0.26, length=0.35)

    # 3D Magnifying glass
    mag = empty_node("MagnifierTool", root)
    add_torus("MagRim", 0.19, 0.024, (0, 0.12, 0), brass, mag)
    add_cyl("MagLens", 0.175, 0.016, (0, 0.12, 0), glass, mag)
    add_cyl("MagCollar", 0.028, 0.055, (0, -0.085, 0), brass, mag, rot=(pi / 2, 0, 0))
    add_cyl("MagHandle", 0.026, 0.28, (0, -0.25, 0), handle_wood, mag, rot=(pi / 2, 0, 0))
    add_sphere("MagPommel", 0.029, (0, -0.39, 0), brass, mag)

    smooth_tray.location = (-1.02, 0.42, 0)
    teeth_tray.location = (1.02, 0.42, 0)
    leaf_a.location = (-1.20, -0.60, 0.04)
    leaf_b.location = (-0.42, -0.60, 0.04)
    leaf_c.location = (0.42, -0.60, 0.04)
    leaf_d.location = (1.20, -0.60, 0.04)
    mag.location = (0.0, -0.10, 0.04)
    render_preview("g3-plants-leaves", (0.0, -3.5, 2.25), (0.0, 0.0, 0.18))
    for n in (smooth_tray, teeth_tray, leaf_a, leaf_b, leaf_c, leaf_d, mag):
        n.location = (0, 0, 0)
    save_and_export("g3-plants-leaves")


# ---------------------------------------------------------------------------
# 2. g3-plants-field.glb (숲가 길의 두 줄기)
#    Cutaway root soil bed + Woody Pine Tree + Flexible Articulated Dandelion + 3D Wind Blower
# ---------------------------------------------------------------------------
def build_field():
    reset_scene()
    root = empty_node("FieldRoot")

    wood = make_mat("PlanterOak", (0.58, 0.40, 0.24), 0.03, 0.60)
    soil = make_mat("RootSoil", (0.34, 0.22, 0.13), 0.0, 0.94)
    grass = make_mat("MeadowGrass", (0.24, 0.56, 0.22), 0.0, 0.82)
    glass = make_mat("CutawayGlass", (0.88, 0.96, 0.98), 0.05, 0.06, alpha=0.10)
    bark = make_mat("PineBark", (0.42, 0.27, 0.16), 0.02, 0.82)
    pine_needles = make_mat("PineNeedles", (0.14, 0.42, 0.22), 0.02, 0.72)
    root_mat = make_mat("PlantRoots", (0.70, 0.56, 0.36), 0.0, 0.85)
    herb_stem = make_mat("HerbGreen", (0.36, 0.68, 0.28), 0.02, 0.58)
    flower_yel = make_mat("DandelionYellow", (0.96, 0.78, 0.16), 0.02, 0.50)
    fan_teal = make_mat("FanTeal", (0.18, 0.48, 0.54), 0.35, 0.34)
    fan_blade = make_mat("FanBlade", (0.90, 0.64, 0.24), 0.40, 0.32)

    bed = empty_node("FieldBed", root)
    add_box("BedBase", (3.60, 1.15, 0.08), (0, 0, 0.04), wood, bed, bevel=0.012)
    add_box("BedBack", (3.60, 0.08, 0.62), (0, 0.54, 0.35), wood, bed, bevel=0.01)
    add_box("BedLeft", (0.08, 1.08, 0.62), (-1.76, 0, 0.35), wood, bed, bevel=0.01)
    add_box("BedRight", (0.08, 1.08, 0.62), (1.76, 0, 0.35), wood, bed, bevel=0.01)
    add_box("BedSoil", (3.44, 0.90, 0.48), (0, 0.06, 0.32), soil, bed, bevel=0.01)
    add_box("BedGrass", (3.44, 0.96, 0.04), (0, 0.04, 0.58), grass, bed, bevel=0.01)
    add_box("BedFrontGlass", (3.46, 0.02, 0.56), (0, -0.52, 0.34), glass, bed, bevel=0.0)

    # Pine Tree (소나무: woody roots visible in cutaway + thick rigid bark trunk + layered needle crown)
    pine = empty_node("PineModel", root)
    for rx, rz in ((-0.16, -0.22), (0.18, -0.25), (0.0, -0.32), (-0.09, -0.28), (0.08, -0.20)):
        add_rod_between(f"PineRoot_{rx}_{rz}", (0, -0.35, 0.0), (rx, -0.44, rz), 0.022, root_mat, pine)
    pine_stem = empty_node("PineStemPivot", pine, (0, 0, 0))
    add_cyl("PineTrunk", 0.075, 0.72, (0, 0, 0.36), bark, pine_stem)
    add_cone("PineCrown1", 0.40, 0.14, 0.34, (0, 0, 0.66), pine_needles, pine_stem, segs=12)
    add_cone("PineCrown2", 0.32, 0.10, 0.32, (0, 0, 0.88), pine_needles, pine_stem, segs=12)
    add_cone("PineCrown3", 0.22, 0.02, 0.28, (0, 0, 1.08), pine_needles, pine_stem, segs=12)

    # Dandelion (민들레: visible taproot in soil + rosette leaves + 3-segment flexible bending herb stem + yellow bloom!)
    dand = empty_node("DandelionModel", root)
    add_rod_between("DandTapRoot", (0, -0.35, 0), (0.02, -0.42, -0.30), 0.022, root_mat, dand)
    for sx in (-1, 1):
        add_rod_between(f"DandLatRoot_{sx}", (0, -0.37, -0.10), (sx * 0.12, -0.44, -0.24), 0.011, root_mat, dand)
    for k in range(6):
        ang = k * (2 * pi / 6)
        add_box(f"DandLeaf_{k}", (0.24, 0.07, 0.016), (0.14 * cos(ang), 0.14 * sin(ang), 0.03), herb_stem, dand, rot=(0, -0.25, ang), bevel=0.004)
    # 3 chained pivot segments for real smooth cantilever bending!
    seg1 = empty_node("DandSeg1", dand, (0, 0, 0.02))
    add_cyl("DandStem1", 0.020, 0.24, (0, 0, 0.12), herb_stem, seg1)
    seg2 = empty_node("DandSeg2", seg1, (0, 0, 0.23))
    add_cyl("DandStem2", 0.018, 0.24, (0, 0, 0.12), herb_stem, seg2)
    seg3 = empty_node("DandSeg3", seg2, (0, 0, 0.23))
    add_cyl("DandStem3", 0.016, 0.20, (0, 0, 0.10), herb_stem, seg3)
    add_sphere("DandBloom", 0.105, (0, 0, 0.22), flower_yel, seg3, scale=(1.1, 1.1, 0.65))

    # Draggable 3D Wind Blower Fan (바람발생기, centered Z in [-0.28, +0.28])
    blower = empty_node("WindBlowerTool", root)
    add_box("FanBase", (0.28, 0.26, 0.05), (0, 0, -0.24), fan_teal, blower, bevel=0.01)
    add_cyl("FanStand", 0.035, 0.28, (0, 0, -0.09), fan_teal, blower)
    add_cyl("FanShroud", 0.20, 0.16, (0, 0, 0.12), fan_teal, blower, rot=(0, pi / 2, 0))
    rotor = empty_node("FanRotor", blower, (0.09, 0, 0.12))
    add_sphere("FanHub", 0.042, (0, 0, 0), fan_blade, rotor)
    for bi in range(4):
        ang = bi * pi / 2
        add_box(f"FanBlade_{bi}", (0.018, 0.065, 0.15), (0, 0.08 * sin(ang), 0.08 * cos(ang)), fan_blade, rotor, rot=(ang, 0.25, 0), bevel=0.004)

    pine.location = (-0.55, 0, 0.60)
    dand.location = (0.75, 0, 0.60)
    blower.location = (-1.75, -0.82, 0.28)
    render_preview("g3-plants-field", (0.0, -4.4, 2.0), (0.0, 0.0, 0.72))
    for n in (bed, pine, dand, blower):
        n.location = (0, 0, 0)
    save_and_export("g3-plants-field")


# ---------------------------------------------------------------------------
# 3. g3-plants-pond.glb (연못의 세 층)
#    Clear layered pond tank + 4 draggable 6-DOF aquatic plants: Cattail, WaterLily, WaterHyacinth, Vallisneria
# ---------------------------------------------------------------------------
def build_pond():
    reset_scene()
    root = empty_node("PondRoot")

    frame = make_mat("PondFrame", (0.24, 0.34, 0.38), 0.45, 0.40)
    glass = make_mat("PondGlass", (0.88, 0.97, 1.0), 0.05, 0.06, alpha=0.09)
    water = make_mat("PondWater", (0.20, 0.72, 0.84), 0.04, 0.08, alpha=0.22)
    mud = make_mat("PondMud", (0.44, 0.34, 0.22), 0.0, 0.94)
    wood = make_mat("TrayWood", (0.72, 0.54, 0.34), 0.02, 0.60)

    cat_green = make_mat("CattailGreen", (0.24, 0.56, 0.22), 0.02, 0.62)
    cat_brown = make_mat("CattailSpike", (0.42, 0.22, 0.10), 0.02, 0.85)
    lily_pad = make_mat("LilyPad", (0.18, 0.54, 0.26), 0.04, 0.40)
    lily_pink = make_mat("LilyFlower", (0.96, 0.64, 0.74), 0.02, 0.45)
    hy_bulb = make_mat("AirSacGreen", (0.58, 0.82, 0.38), 0.04, 0.36)
    hy_purp = make_mat("HyacinthBloom", (0.58, 0.42, 0.86), 0.02, 0.48)
    val_green = make_mat("VallisneriaGreen", (0.20, 0.60, 0.34), 0.02, 0.55)
    root_dark = make_mat("WaterRoot", (0.36, 0.28, 0.20), 0.0, 0.88)

    # Glass pond aquarium (4.0 wide x 1.15 deep x 1.25 tall; mud top Z=0.18, water surface Z=1.08)
    tank = empty_node("PondTank", root)
    add_box("PondBase", (4.10, 1.24, 0.08), (0, 0, 0.04), frame, tank, bevel=0.012)
    add_box("PondMudBed", (3.94, 1.08, 0.10), (0, 0, 0.13), mud, tank, bevel=0.02)
    add_box("PondWaterVol", (3.92, 1.06, 0.90), (0, 0, 0.63), water, tank, bevel=0.0)
    for sx in (-2.01, 2.01):
        for sy in (-0.58, 0.58):
            add_box(f"PPost_{sx}_{sy}", (0.06, 0.06, 1.22), (sx, sy, 0.67), frame, tank, bevel=0.008)
    add_box("PondGlassFront", (3.96, 0.02, 1.14), (0, -0.58, 0.65), glass, tank, bevel=0.0)
    add_box("PondGlassBack", (3.96, 0.02, 1.14), (0, 0.58, 0.65), glass, tank, bevel=0.0)
    # Front wooden staging tray for the 4 plants before dropping into pond!
    add_box("PlantTray", (3.40, 0.52, 0.05), (0, -0.98, 0.025), wood, tank, bevel=0.01)

    # 1. Cattail (부들: rooted bottom + tall emergent reed + brown spike)
    cat = empty_node("CattailModel", root)
    for rx in (-0.06, 0, 0.06):
        add_rod_between(f"CatRoot_{rx}", (0, 0, -0.14), (rx, 0, -0.24), 0.012, root_dark, cat)
    add_cyl("CatStem", 0.018, 0.72, (0, 0, 0.22), cat_green, cat)
    add_cyl("CatSpike", 0.036, 0.20, (0, 0, 0.54), cat_brown, cat)
    for s in (-1, 1):
        add_box(f"CatBlade_{s}", (0.045, 0.012, 0.64), (s * 0.045, 0, 0.16), cat_green, cat, rot=(0, s * 0.14, 0), bevel=0.003)

    # 2. Water Lily (수련: floating pad + pink flower + long root stem)
    lily = empty_node("WaterLilyModel", root)
    add_cyl("LilyPadDisc", 0.22, 0.024, (0, 0, 0.06), lily_pad, lily)
    for k in range(6):
        ang = k * pi / 3
        add_sphere(f"LilyPetal_{k}", 0.055, (0.045 * cos(ang), 0.045 * sin(ang), 0.10), lily_pink, lily, scale=(1.1, 0.7, 0.55))
    add_cyl("LilyStalk", 0.014, 0.24, (0, 0, -0.07), cat_green, lily)

    # 3. Water Hyacinth (부레옥잠: swollen air-sac floats + purple flower + dangling feathery roots!)
    hy = empty_node("WaterHyacinthModel", root)
    for k in range(5):
        ang = k * (2 * pi / 5)
        add_sphere(f"AirSac_{k}", 0.058, (0.08 * cos(ang), 0.08 * sin(ang), 0.02), hy_bulb, hy, scale=(1.2, 0.9, 0.85))
        add_sphere(f"HyLeaf_{k}", 0.065, (0.14 * cos(ang), 0.14 * sin(ang), 0.10), lily_pad, hy, scale=(1.1, 0.9, 0.22))
    add_cone("HySpike", 0.048, 0.018, 0.15, (0, 0, 0.16), hy_purp, hy, segs=12)
    for rx in (-0.06, -0.02, 0.02, 0.06):
        add_rod_between(f"HyRoot_{rx}", (rx * 0.5, 0, -0.02), (rx * 1.1, 0, -0.18), 0.008, root_dark, hy)

    # 4. Vallisneria (나사말: submerged wavy ribbon leaves + bottom roots)
    val = empty_node("VallisneriaModel", root)
    for rx in (-0.05, 0, 0.05):
        add_rod_between(f"ValRoot_{rx}", (0, 0, -0.14), (rx, 0, -0.22), 0.010, root_dark, val)
    for k in range(5):
        ox = (k - 2) * 0.045
        add_box(f"ValRibbon_{k}", (0.032, 0.010, 0.42), (ox, (k % 2 - 0.5) * 0.04, 0.06), val_green, val, rot=(0.08, (k - 2) * 0.09, 0), bevel=0.002)

    cat.location = (-1.15, -0.98, 0.28)
    lily.location = (-0.38, -0.98, 0.22)
    hy.location = (0.38, -0.98, 0.22)
    val.location = (1.15, -0.98, 0.26)
    render_preview("g3-plants-pond", (0.0, -4.8, 2.2), (0.0, -0.15, 0.65))
    for n in (tank, cat, lily, hy, val):
        n.location = (0, 0, 0)
    save_and_export("g3-plants-pond")


# ---------------------------------------------------------------------------
# 4. g3-plants-desert.glb (물을 간직한 줄기)
#    Desert greenhouse twin scales + Cactus (thick ribbed stem + spines) + Broad-leaf plant (droopable leaves)
# ---------------------------------------------------------------------------
def build_desert():
    reset_scene()
    root = empty_node("DesertRoot")

    pot_clay = make_mat("Terracotta", (0.76, 0.40, 0.24), 0.04, 0.68)
    sand = make_mat("PotSand", (0.86, 0.72, 0.46), 0.0, 0.90)
    scale_teal = make_mat("ScaleBody", (0.18, 0.48, 0.52), 0.25, 0.36)
    scale_pan = make_mat("ScalePan", (0.78, 0.82, 0.84), 0.65, 0.26)
    cac_green = make_mat("CactusGreen", (0.20, 0.54, 0.26), 0.04, 0.52)
    spine_yel = make_mat("SpineIvory", (0.94, 0.90, 0.72), 0.05, 0.45)
    broad_green = make_mat("BroadLeafGreen", (0.26, 0.62, 0.24), 0.04, 0.44)
    glass = make_mat("GaugeGlass", (0.86, 0.96, 1.0), 0.05, 0.08, alpha=0.26)
    water = make_mat("GaugeWater", (0.20, 0.72, 0.88), 0.05, 0.10, alpha=0.82)

    def make_scale(name):
        sc = empty_node(name, root)
        add_box(name + "_Base", (0.92, 0.82, 0.14), (0, 0, 0.07), scale_teal, sc, bevel=0.02)
        add_box(name + "_Pan", (0.80, 0.70, 0.03), (0, 0, 0.16), scale_pan, sc, bevel=0.008)
        # Water reserve gauge cylinder standing next to pot
        add_cyl(name + "_GlassTube", 0.095, 0.68, (0.64, 0, 0.36), glass, sc)
        return sc

    left_scale = make_scale("LeftScale")
    right_scale = make_scale("RightScale")

    # Separate scalable water column meshes so JS smoothly animates remaining water (100g -> 0g)!
    cac_water = empty_node("CactusWaterCol", root)
    add_cyl("CacWaterCyl", 0.080, 0.60, (0, 0, 0.30), water, cac_water)
    leaf_water = empty_node("BroadWaterCol", root)
    add_cyl("LeafWaterCyl", 0.080, 0.60, (0, 0, 0.30), water, leaf_water)

    # Cactus Pot (선인장: thick fleshy water-storing stem + spines!)
    cac = empty_node("CactusPot", root)
    add_cone("CacPotMesh", 0.20, 0.26, 0.34, (0, 0, 0.17), pot_clay, cac, segs=22)
    add_cyl("CacSand", 0.24, 0.03, (0, 0, 0.33), sand, cac)
    add_cyl("CacStemMain", 0.135, 0.64, (0, 0, 0.66), cac_green, cac, segs=14)
    add_sphere("CacTop", 0.135, (0, 0, 0.98), cac_green, cac)
    add_cyl("CacArmL", 0.075, 0.28, (-0.19, 0, 0.72), cac_green, cac)
    add_sphere("CacArmLTop", 0.075, (-0.19, 0, 0.86), cac_green, cac)
    add_rod_between("CacArmLJoin", (-0.10, 0, 0.62), (-0.19, 0, 0.62), 0.065, cac_green, cac)
    add_cyl("CacArmR", 0.070, 0.24, (0.18, 0, 0.80), cac_green, cac)
    add_sphere("CacArmRTop", 0.070, (0.18, 0, 0.92), cac_green, cac)
    add_rod_between("CacArmRJoin", (0.10, 0, 0.72), (0.18, 0, 0.72), 0.060, cac_green, cac)
    for sz in (0.48, 0.66, 0.84):
        for k in range(6):
            ang = k * pi / 3
            add_cone(f"Spine_{sz}_{k}", 0.008, 0.001, 0.055, (0.15 * cos(ang), 0.15 * sin(ang), sz), spine_yel, cac, rot=(0, pi / 2, ang), segs=6)

    # Broad-Leaf Plant Pot (넓은 잎 식물: 6 pivoted broad leaves that physically droop as it loses water!)
    broad = empty_node("BroadLeafPot", root)
    add_cone("BroadPotMesh", 0.20, 0.26, 0.34, (0, 0, 0.17), pot_clay, broad, segs=22)
    add_cyl("BroadSand", 0.24, 0.03, (0, 0, 0.33), sand, broad)
    add_cyl("BroadMainStem", 0.028, 0.56, (0, 0, 0.62), broad_green, broad)
    for k in range(6):
        ang = k * (2 * pi / 6)
        lz = 0.52 + (k % 3) * 0.14
        lp = empty_node(f"BroadLeafPivot_{k}", broad, (0, 0, lz))
        lp.rotation_euler = (0, 0, ang)
        add_rod_between(f"BroadPetiole_{k}", (0, 0, 0), (0.14, 0, 0.06), 0.011, broad_green, lp)
        add_sphere(f"BroadBlade_{k}", 0.14, (0.26, 0, 0.08), broad_green, lp, scale=(1.35, 0.95, 0.10))

    left_scale.location = (-1.15, 0, 0)
    right_scale.location = (0.95, 0, 0)
    cac.location = (-1.15, 0, 0.175)
    broad.location = (0.95, 0, 0.175)
    cac_water.location = (-0.51, 0, 0.04)
    leaf_water.location = (1.59, 0, 0.04)
    render_preview("g3-plants-desert", (0.1, -4.4, 2.0), (0.1, 0.0, 0.68))
    for n in (left_scale, right_scale, cac, broad, cac_water, leaf_water):
        n.location = (0, 0, 0)
    save_and_export("g3-plants-desert")


# ---------------------------------------------------------------------------
# 5. g3-plants-design.glb (정원 주머니 고정장치)
#    Velcro/Burdock Hook Fastener Testing Bench: 5-hook & 15-hook pads + fabric sled + pull handle
# ---------------------------------------------------------------------------
def build_design():
    reset_scene()
    root = empty_node("DesignRoot")

    wood = make_mat("BenchOak", (0.64, 0.46, 0.28), 0.03, 0.58)
    hook_brown = make_mat("BurdockHook", (0.48, 0.26, 0.14), 0.08, 0.50)
    fabric_teal = make_mat("FabricLoop", (0.20, 0.52, 0.56), 0.02, 0.85)
    brass = make_mat("PullBrass", (0.86, 0.65, 0.26), 0.76, 0.26)
    grip_rub = make_mat("PullGrip", (0.86, 0.36, 0.24), 0.06, 0.55)

    bench = empty_node("FastenerBench", root)
    add_box("BaseRail", (3.20, 0.92, 0.10), (0, 0, 0.05), wood, bench, bevel=0.015)
    add_box("HookMount", (1.24, 0.54, 0.12), (-0.75, 0, 0.16), wood, bench, bevel=0.012)

    def make_hook_strip(name, count):
        strip = empty_node(name, root)
        add_box(name + "_Pad", (1.10, 0.42, 0.03), (0, 0, 0.015), hook_brown, strip, bevel=0.005)
        # Exactly one stem and one curl per hook, on same-size test pads.
        rows = count // 5
        for i in range(count):
            hx = -0.44 + (i % 5) * 0.22
            hy = (i // 5 - (rows - 1) / 2) * 0.13
            add_cyl(name + f"_Stem_{i}", 0.010, 0.075, (hx, hy, 0.065), hook_brown, strip)
            add_torus(name + f"_Curl_{i}", 0.026, 0.008, (hx + 0.018, hy, 0.107),
                      hook_brown, strip, rot=(pi / 2, 0, 0))
        return strip

    hooks5 = make_hook_strip("Hooks5Strip", 5)
    hooks15 = make_hook_strip("Hooks15Strip", 15)

    # Sliding Fabric Loop Strip + Brass Pull Handle!
    sled = empty_node("FabricSled", root)
    add_box("FabricPad", (1.06, 0.44, 0.06), (0, 0, 0), fabric_teal, sled, bevel=0.014)
    add_cyl("SledRing", 0.035, 0.06, (0.56, 0, 0), brass, sled, rot=(0, pi / 2, 0))

    handle = empty_node("PullHandle", root)
    add_cyl("HandleStem", 0.022, 0.18, (0, 0, 0), brass, handle, rot=(0, pi / 2, 0))
    add_cyl("HandleGrip", 0.042, 0.28, (0.12, 0, 0), grip_rub, handle, rot=(pi / 2, 0, 0))

    hooks5.location = (-0.75, 0, 0.22)
    hooks15.location = (0.64, -0.78, 0.04)
    sled.location = (-0.75, 0, 0.35)
    handle.location = (0.75, 0, 0.35)
    render_preview("g3-plants-design", (0.0, -3.8, 1.85), (0.0, -0.05, 0.30))
    for n in (bench, hooks5, hooks15, sled, handle):
        n.location = (0, 0, 0)
    save_and_export("g3-plants-design")


def main():
    build_leaves()
    build_field()
    build_pond()
    build_desert()
    build_design()
    print("All 5 g3-1-plants Blender models & previews built successfully.")


if __name__ == "__main__":
    main()
