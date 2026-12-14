"""
Realistic 3D Pond Ecosystem & Anatomical Organism GLB Generator (Grade 4 Term 2: 생물과 환경).

Generates `public/models/g4-eco-pond-world.glb` using photo-referenced procedural PBR textures
(PIL + numpy) and smooth lofted/sculpted spline meshes (Catmull-Rom sweeps, logarithmic spiral
shells, articulated limbs, veined wings, gilled mushrooms, natural pond basin terrain).

All geometry is Y-up, meters-scale, with named articulated sub-nodes for live ecosystem animation.
"""
import io
import json
import math
import struct
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "public" / "models" / "g4-eco-pond-world.glb"


# ---------------------------------------------------------------------------
# Math & Mesh Building Helpers
# ---------------------------------------------------------------------------

def normalize(v):
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return np.where(n > 1e-8, v / np.maximum(n, 1e-8), 0.0)


def compute_normals(verts, indices):
    verts = np.asarray(verts, dtype=np.float32)
    idx = np.asarray(indices, dtype=np.uint32).reshape(-1, 3)
    v0 = verts[idx[:, 0]]
    v1 = verts[idx[:, 1]]
    v2 = verts[idx[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    norms = np.zeros_like(verts)
    np.add.at(norms, idx[:, 0], fn)
    np.add.at(norms, idx[:, 1], fn)
    np.add.at(norms, idx[:, 2], fn)
    return normalize(norms).astype(np.float32)


def merge_meshes(parts):
    """Merge list of (verts, uvs, indices) into a single mesh."""
    v_list, uv_list, i_list = [], [], []
    offset = 0
    for v, uv, idx in parts:
        v = np.asarray(v, dtype=np.float32)
        uv = np.asarray(uv, dtype=np.float32)
        idx = np.asarray(idx, dtype=np.uint32) + offset
        v_list.append(v)
        uv_list.append(uv)
        i_list.append(idx)
        offset += len(v)
    verts = np.vstack(v_list)
    uvs = np.vstack(uv_list)
    indices = np.concatenate(i_list)
    normals = compute_normals(verts, indices)
    return verts, normals, uvs, indices


def loft_tube(centers, radii_x, radii_y, radial_segs=16, cap_start=True, cap_end=True,
              up_hint=(0.0, 1.0, 0.0), y_offset_fn=None, cross_fn=None):
    """
    Loft a smooth organic tube along 3D `centers` with elliptical or custom cross-sections.
    centers: (N, 3), radii_x: (N,), radii_y: (N,)
    """
    centers = np.asarray(centers, dtype=np.float64)
    rx = np.asarray(radii_x, dtype=np.float64)
    ry = np.asarray(radii_y, dtype=np.float64)
    n = len(centers)
    up_h = np.asarray(up_hint, dtype=np.float64)

    tangents = np.zeros_like(centers)
    tangents[0] = centers[1] - centers[0]
    tangents[-1] = centers[-1] - centers[-2]
    if n > 2:
        tangents[1:-1] = centers[2:] - centers[:-2]
    tangents = normalize(tangents)

    # Parallel transport frame to avoid twist artifacts
    right = np.zeros_like(centers)
    up = np.zeros_like(centers)
    t0 = tangents[0]
    r0 = np.cross(t0, up_h)
    if np.linalg.norm(r0) < 1e-4:
        r0 = np.cross(t0, np.array([1.0, 0.0, 0.0]))
    r0 = r0 / np.linalg.norm(r0)
    u0 = np.cross(r0, t0)
    right[0], up[0] = r0, u0
    for i in range(1, n):
        ti = tangents[i]
        # Project previous right onto plane perpendicular to ti
        ri = right[i - 1] - np.dot(right[i - 1], ti) * ti
        if np.linalg.norm(ri) < 1e-5:
            ri = np.cross(ti, up_h)
        ri /= np.linalg.norm(ri)
        ui = np.cross(ri, ti)
        right[i], up[i] = ri, ui

    verts = []
    uvs = []
    indices = []
    ring_stride = radial_segs + 1
    for i in range(n):
        v_coord = i / max(1, n - 1)
        for j in range(ring_stride):
            u_coord = j / radial_segs
            theta = u_coord * 2.0 * math.pi
            if cross_fn is not None:
                cx, cy = cross_fn(theta, v_coord)
                lx = cx * rx[i]
                ly = cy * ry[i]
            else:
                lx = math.cos(theta) * rx[i]
                ly = math.sin(theta) * ry[i]
            if y_offset_fn is not None:
                ly += y_offset_fn(theta, v_coord)
            p = centers[i] + right[i] * lx + up[i] * ly
            verts.append(p)
            uvs.append((u_coord, v_coord))

    for i in range(n - 1):
        for j in range(radial_segs):
            a = i * ring_stride + j
            b = a + 1
            c = (i + 1) * ring_stride + j
            d = c + 1
            indices.extend([a, c, b, b, c, d])

    if cap_start:
        ci = len(verts)
        verts.append(centers[0])
        uvs.append((0.5, 0.0))
        for j in range(radial_segs):
            indices.extend([ci, j + 1, j])
    if cap_end:
        ci = len(verts)
        verts.append(centers[-1])
        uvs.append((0.5, 1.0))
        base = (n - 1) * ring_stride
        for j in range(radial_segs):
            indices.extend([ci, base + j, base + j + 1])

    return np.array(verts, dtype=np.float32), np.array(uvs, dtype=np.float32), np.array(indices, dtype=np.uint32)


def make_sphere(center, radii, u_segs=16, v_segs=12):
    cx, cy, cz = center
    rx, ry, rz = radii
    verts, uvs, indices = [], [], []
    for iv in range(v_segs + 1):
        v = iv / v_segs
        phi = v * math.pi
        sp, cp = math.sin(phi), math.cos(phi)
        for iu in range(u_segs + 1):
            u = iu / u_segs
            th = u * 2.0 * math.pi
            verts.append((cx + rx * sp * math.cos(th), cy + ry * cp, cz + rz * sp * math.sin(th)))
            uvs.append((u, v))
    stride = u_segs + 1
    for iv in range(v_segs):
        for iu in range(u_segs):
            a = iv * stride + iu
            b = a + 1
            c = (iv + 1) * stride + iu
            d = c + 1
            indices.extend([a, b, c, b, d, c])
    return np.array(verts, dtype=np.float32), np.array(uvs, dtype=np.float32), np.array(indices, dtype=np.uint32)


def make_box(center, size):
    cx, cy, cz = center
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    faces = [
        # +Y
        ([(-hx, hy, -hz), (hx, hy, -hz), (hx, hy, hz), (-hx, hy, hz)], [(0, 0), (1, 0), (1, 1), (0, 1)]),
        # -Y
        ([(-hx, -hy, hz), (hx, -hy, hz), (hx, -hy, -hz), (-hx, -hy, -hz)], [(0, 0), (1, 0), (1, 1), (0, 1)]),
        # +Z
        ([(-hx, -hy, hz), (-hx, hy, hz), (hx, hy, hz), (hx, -hy, hz)], [(0, 0), (0, 1), (1, 1), (1, 0)]),
        # -Z
        ([(hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz), (-hx, -hy, -hz)], [(0, 0), (0, 1), (1, 1), (1, 0)]),
        # +X
        ([(hx, -hy, hz), (hx, hy, hz), (hx, hy, -hz), (hx, -hy, -hz)], [(0, 0), (0, 1), (1, 1), (1, 0)]),
        # -X
        ([(-hx, -hy, -hz), (-hx, hy, -hz), (-hx, hy, hz), (-hx, -hy, hz)], [(0, 0), (0, 1), (1, 1), (1, 0)]),
    ]
    verts, uvs, idx = [], [], []
    for f_verts, f_uvs in faces:
        base = len(verts)
        for vx, vy, vz in f_verts:
            verts.append((cx + vx, cy + vy, cz + vz))
        uvs.extend(f_uvs)
        idx.extend([base, base + 2, base + 1, base, base + 3, base + 2])
    return np.array(verts, dtype=np.float32), np.array(uvs, dtype=np.float32), np.array(idx, dtype=np.uint32)


def make_blade(base_pos, height, width, lean_x, lean_z, yaw=0.0, segs=8):
    """Curved grass/reed blade mesh (double-sided via thickness or double faces)."""
    verts, uvs, idx = [], [], []
    cy, sy = math.cos(yaw), math.sin(yaw)
    for i in range(segs + 1):
        t = i / segs
        w = width * (1.0 - 0.88 * (t ** 1.4)) * (0.65 + 0.35 * math.sin(min(1.0, t * 2.5) * math.pi * 0.5))
        bend = t * t
        px = base_pos[0] + lean_x * bend
        py = base_pos[1] + height * (t - 0.14 * bend)
        pz = base_pos[2] + lean_z * bend
        # Mid-rib crease
        lx, lz = cy * w, sy * w
        verts.append((px - lx, py, pz - lz))
        verts.append((px, py + 0.004 * (1.0 - t), pz))
        verts.append((px + lx, py, pz + lz))
        uvs.extend([(0.0, t), (0.5, t), (1.0, t)])
    for i in range(segs):
        r0 = i * 3
        r1 = (i + 1) * 3
        for j in range(2):
            a, b, c, d = r0 + j, r0 + j + 1, r1 + j, r1 + j + 1
            idx.extend([a, c, b, b, c, d])
    return np.array(verts, dtype=np.float32), np.array(uvs, dtype=np.float32), np.array(idx, dtype=np.uint32)


def make_flat_wing(points_2d, y_arch=0.0, side=1.0, origin=(0, 0, 0), pitch=0.0, roll=0.0):
    """Create a 3D contoured insect/moth wing from a 2D outline polygon (x along span, z along chord)."""
    pts = np.asarray(points_2d, dtype=np.float64)
    min_x, max_x = pts[:, 0].min(), pts[:, 0].max()
    min_z, max_z = pts[:, 1].min(), pts[:, 1].max()
    cx = pts[:, 0].mean()
    cz = pts[:, 1].mean()
    verts = []
    uvs = []
    # Center vertex first
    def transform(x, z):
        u = (x - min_x) / max(1e-5, max_x - min_x)
        v = (z - min_z) / max(1e-5, max_z - min_z)
        y = y_arch * math.sin(u * math.pi)
        # Apply roll around Z, pitch around X
        sx = x * side
        rx = sx * math.cos(roll) - y * math.sin(roll)
        ry = sx * math.sin(roll) + y * math.cos(roll)
        ry2 = ry * math.cos(pitch) - z * math.sin(pitch)
        rz2 = ry * math.sin(pitch) + z * math.cos(pitch)
        return (origin[0] + rx, origin[1] + ry2, origin[2] + rz2), (u, v)

    c_v, c_uv = transform(cx, cz)
    verts.append(c_v)
    uvs.append(c_uv)
    for x, z in pts:
        v3, uv = transform(x, z)
        verts.append(v3)
        uvs.append(uv)
    idx = []
    n = len(pts)
    for i in range(n):
        a = 1 + i
        b = 1 + ((i + 1) % n)
        if side >= 0:
            idx.extend([0, a, b])
        else:
            idx.extend([0, b, a])
    return np.array(verts, dtype=np.float32), np.array(uvs, dtype=np.float32), np.array(idx, dtype=np.uint32)


# ---------------------------------------------------------------------------
# Photo-Referenced Procedural PBR Texture Generators (PIL + numpy)
# ---------------------------------------------------------------------------

def img_to_png_bytes(img):
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def tex_frog_skin():
    """Korean pond frog (참개구리, Pelophylax nigromaculatus): olive-green back,
    pale dorsal vertebral stripe, golden dorsolateral folds, dark organic spots, cream belly."""
    w, h = 256, 256
    rng = np.random.default_rng(42)
    y_grid, x_grid = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x_grid / w  # around circumference: 0.25 = dorsal top, 0.75 = ventral belly
    v = y_grid / h  # snout (0) to rear (1)

    # Dorsal factor: sin(2*pi*u) = +1 at top (u=0.25), -1 at bottom (u=0.75)
    dorsal = np.sin(2.0 * math.pi * u)
    belly_blend = np.clip((-dorsal - 0.1) * 1.8, 0.0, 1.0)

    # Base olive-green dorsal + creamy-white ventral
    r = 78.0 * (1 - belly_blend) + 228.0 * belly_blend
    g = 118.0 * (1 - belly_blend) + 224.0 * belly_blend
    b = 54.0 * (1 - belly_blend) + 198.0 * belly_blend

    # Subtle skin grain
    noise = rng.normal(0, 6.0, (h, w))
    r += noise
    g += noise * 1.1
    b += noise * 0.7

    # Pale yellow-green vertebral stripe along dorsal midline (u ~ 0.25)
    mid_dist = np.abs(((u - 0.25 + 0.5) % 1.0) - 0.5)
    stripe = np.exp(-((mid_dist / 0.022) ** 2)) * np.clip(1.0 - np.abs(v - 0.52) * 1.6, 0.0, 1.0)
    r = r * (1 - 0.72 * stripe) + 195.0 * (0.72 * stripe)
    g = g * (1 - 0.72 * stripe) + 218.0 * (0.72 * stripe)
    b = b * (1 - 0.72 * stripe) + 128.0 * (0.72 * stripe)

    # Golden-bronze dorsolateral ridges (u ~ 0.14 and u ~ 0.36)
    for ridge_u in (0.145, 0.355):
        rd = np.abs(((u - ridge_u + 0.5) % 1.0) - 0.5)
        rf = np.exp(-((rd / 0.014) ** 2)) * np.clip(1.0 - np.abs(v - 0.54) * 1.8, 0.0, 1.0)
        r = r * (1 - 0.55 * rf) + 178.0 * (0.55 * rf)
        g = g * (1 - 0.55 * rf) + 162.0 * (0.55 * rf)
        b = b * (1 - 0.55 * rf) + 74.0 * (0.55 * rf)

    img = Image.fromarray(np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8), "RGB")
    draw = ImageDraw.Draw(img)
    # Dark olive-black irregular blotches on dorsal flanks
    for _ in range(34):
        bu = float(rng.uniform(0.06, 0.44))
        if abs(bu - 0.25) < 0.03:
            continue
        bv = float(rng.uniform(0.18, 0.88))
        rx = float(rng.uniform(6, 15))
        ry = float(rng.uniform(7, 17))
        cx, cy = bu * w, bv * h
        draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(28, 42, 22))
    img = img.filter(ImageFilter.GaussianBlur(radius=1.1))
    return img_to_png_bytes(img)


def tex_snail_shell():
    """Pond snail spiral shell: warm amber-olive horn color with fine growth striae & spiral bands."""
    w, h = 256, 256
    y_grid, x_grid = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x_grid / w
    v = y_grid / h
    # Growth lines along v (whorl progression)
    striae = 0.5 + 0.5 * np.sin(v * 220.0 + np.sin(u * 12.0) * 1.4)
    # Dark spiral bands along u
    band = np.exp(-(((u - 0.35) / 0.08) ** 2)) + 0.7 * np.exp(-(((u - 0.68) / 0.06) ** 2))
    apex_dark = np.clip(1.0 - v * 1.15, 0.0, 1.0)
    r = 148.0 - 45.0 * band - 30.0 * apex_dark + 16.0 * striae
    g = 118.0 - 38.0 * band - 28.0 * apex_dark + 12.0 * striae
    b = 72.0 - 28.0 * band - 18.0 * apex_dark + 8.0 * striae
    img = Image.fromarray(np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8), "RGB")
    return img_to_png_bytes(img)


def tex_grasshopper():
    """Rice grasshopper (벼메뚜기, Oxya chinensis): vibrant leaf-green with dark brown lateral stripe & chevron hind femur."""
    w, h = 256, 256
    y_grid, x_grid = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x_grid / w
    v = y_grid / h
    dorsal = np.sin(2.0 * math.pi * u)
    # Lateral brown stripe at u ~ 0.05 and 0.45
    lat = np.exp(-((((u - 0.04 + 0.5) % 1.0 - 0.5) / 0.045) ** 2)) + \
          np.exp(-((((u - 0.46 + 0.5) % 1.0 - 0.5) / 0.045) ** 2))
    # Abdominal segment rings
    seg = 0.5 + 0.5 * np.sin(v * 52.0)
    r = 108.0 - 30.0 * lat + 22.0 * (dorsal < 0) - 8.0 * seg
    g = 166.0 - 78.0 * lat + 10.0 * (dorsal < 0) - 10.0 * seg
    b = 58.0 - 24.0 * lat + 8.0 * (dorsal < 0) - 6.0 * seg
    img = Image.fromarray(np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8), "RGB")
    return img_to_png_bytes(img)


def tex_snake_scales():
    """Korean tiger keelback / pond snake (유혈목이): olive-green scales with alternating dark & rust-red flank bars."""
    w, h = 256, 256
    y_grid, x_grid = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x_grid / w
    v = y_grid / h
    dorsal = np.sin(2.0 * math.pi * u)
    belly = np.clip((-dorsal - 0.15) * 2.2, 0.0, 1.0)
    # Diamond scale grid
    su = u * 26.0
    sv = v * 90.0
    scale_pat = np.abs(np.sin(su * math.pi + (np.floor(sv) % 2) * 0.5 * math.pi)) * np.abs(np.sin(sv * math.pi))
    scale_edge = np.clip(scale_pat * 1.4, 0.0, 1.0)
    # Alternating dark & crimson lateral bars
    bar = np.sin(v * 72.0)
    dark_bar = np.clip(bar, 0.0, 1.0) * (1.0 - belly) * np.clip(1.0 - np.abs(dorsal - 0.4), 0.0, 1.0)
    red_bar = np.clip(-bar, 0.0, 1.0) * (1.0 - belly) * np.clip(1.0 - np.abs(dorsal - 0.1) * 1.8, 0.0, 1.0)

    r = (76.0 + 95.0 * red_bar - 44.0 * dark_bar) * (0.78 + 0.22 * scale_edge) * (1 - belly) + 214.0 * belly
    g = (104.0 - 46.0 * red_bar - 54.0 * dark_bar) * (0.78 + 0.22 * scale_edge) * (1 - belly) + 206.0 * belly
    b = (56.0 - 24.0 * red_bar - 30.0 * dark_bar) * (0.78 + 0.22 * scale_edge) * (1 - belly) + 158.0 * belly
    img = Image.fromarray(np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8), "RGB")
    return img_to_png_bytes(img)


def tex_moth_wing():
    """Pond moth wing: warm cream-buff with soft brown bands, radiating veins & subtle eyespot."""
    w, h = 256, 256
    img = Image.new("RGBA", (w, h), (222, 204, 168, 245))
    draw = ImageDraw.Draw(img)
    # Soft concentric bands
    for rad, col in [(170, (186, 154, 114, 240)), (132, (132, 98, 66, 245)), (108, (214, 192, 152, 245))]:
        draw.ellipse([-40, h // 2 - rad, 2 * rad - 40, h // 2 + rad], outline=col, width=14)
    # Radiating wing veins
    for ang in np.linspace(-0.75, 0.75, 9):
        x2 = int(w * 0.96)
        y2 = int(h * (0.5 + 0.45 * math.sin(ang)))
        draw.line([(8, h // 2), (x2, y2)], fill=(104, 78, 52, 220), width=2)
    # Eyespot
    cx, cy = int(w * 0.62), int(h * 0.48)
    draw.ellipse([cx - 26, cy - 22, cx + 26, cy + 22], fill=(238, 212, 134, 255), outline=(72, 48, 32, 255), width=4)
    draw.ellipse([cx - 13, cy - 11, cx + 13, cy + 11], fill=(42, 30, 24, 255))
    draw.ellipse([cx - 4, cy - 6, cx + 2, cy], fill=(245, 242, 232, 255))
    img = img.filter(ImageFilter.GaussianBlur(radius=0.8))
    return img_to_png_bytes(img)


def tex_mushroom_cap():
    """Natural woodland/pond decomposer mushroom cap (표고/느타리 계열): warm chestnut-amber radial fibers."""
    w, h = 256, 256
    y_grid, x_grid = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x_grid / w
    v = y_grid / h
    # Radial streaks
    streak = 0.5 + 0.5 * np.sin(u * 90.0 + np.sin(v * 14.0) * 2.0)
    center_warm = np.clip(1.0 - v * 1.25, 0.0, 1.0)
    r = 148.0 + 42.0 * center_warm - 18.0 * streak
    g = 96.0 + 26.0 * center_warm - 14.0 * streak
    b = 56.0 + 10.0 * center_warm - 10.0 * streak
    img = Image.fromarray(np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8), "RGB")
    return img_to_png_bytes(img)


def tex_pond_terrain():
    """Natural pond basin terrain: deep dark silt center -> wet pebbles -> muddy shoreline -> lush mossy grass bank."""
    w, h = 512, 512
    rng = np.random.default_rng(7)
    y_grid, x_grid = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (x_grid / w) * 2.0 - 1.0
    nz = (y_grid / h) * 2.0 - 1.0
    # Pond center slightly left-front, bank wraps around back & right
    dist = np.sqrt(((nx + 0.14) / 0.74) ** 2 + ((nz - 0.04) / 0.62) ** 2)
    n1 = rng.normal(0, 1.0, (h // 4, w // 4))
    n_img = Image.fromarray(np.clip((n1 * 40 + 128), 0, 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)
    grain = (np.asarray(n_img, dtype=np.float32) - 128.0) / 128.0

    d = dist + grain * 0.07
    # Zones: <0.62 deep silt, 0.62..0.88 sandy pebble shore, >0.88 mossy grass bank
    shore_t = np.clip((d - 0.58) / 0.28, 0.0, 1.0)
    grass_t = np.clip((d - 0.86) / 0.16, 0.0, 1.0)

    # Deep pond bed (dark olive-brown silt)
    r = 66.0 * (1 - shore_t) + 126.0 * shore_t
    g = 72.0 * (1 - shore_t) + 112.0 * shore_t
    b = 58.0 * (1 - shore_t) + 84.0 * shore_t

    # Grassy bank
    r = r * (1 - grass_t) + 74.0 * grass_t
    g = g * (1 - grass_t) + 124.0 * grass_t
    b = b * (1 - grass_t) + 56.0 * grass_t

    # Micro speckles
    speck = grain * 18.0
    r += speck
    g += speck * 1.1
    b += speck * 0.8
    img = Image.fromarray(np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8), "RGB")
    return img_to_png_bytes(img)


def tex_bark():
    """Mossy rotting log bark texture."""
    w, h = 256, 256
    rng = np.random.default_rng(19)
    y_grid, x_grid = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x_grid / w
    v = y_grid / h
    furrow = 0.5 + 0.5 * np.sin(u * 48.0 + np.sin(v * 18.0) * 2.5)
    moss = np.clip(np.sin(u * 6.28) * 0.7 + np.sin(v * 9.0) * 0.4 - 0.15, 0.0, 1.0)
    noise = rng.normal(0, 7.0, (h, w))
    r = (94.0 - 26.0 * furrow) * (1 - 0.6 * moss) + 64.0 * (0.6 * moss) + noise
    g = (68.0 - 20.0 * furrow) * (1 - 0.6 * moss) + 108.0 * (0.6 * moss) + noise
    b = (48.0 - 14.0 * furrow) * (1 - 0.6 * moss) + 46.0 * (0.6 * moss) + noise
    img = Image.fromarray(np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8), "RGB")
    return img_to_png_bytes(img)


def tex_lily_pad():
    """Water lily pad with radiating leaf veins and subtle bronze rim."""
    w, h = 256, 256
    y_grid, x_grid = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = (x_grid / w) * 2.0 - 1.0
    dy = (y_grid / h) * 2.0 - 1.0
    rad = np.sqrt(dx * dx + dy * dy)
    ang = np.arctan2(dy, dx)
    vein = np.exp(-((np.sin(ang * 10.0) / 0.14) ** 2)) * np.clip(1.0 - rad * 0.8, 0.0, 1.0)
    rim = np.clip((rad - 0.82) / 0.16, 0.0, 1.0)
    r = 52.0 + 38.0 * vein + 48.0 * rim
    g = 128.0 + 32.0 * vein - 24.0 * rim
    b = 54.0 + 18.0 * vein - 16.0 * rim
    img = Image.fromarray(np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8), "RGB")
    return img_to_png_bytes(img)


# ---------------------------------------------------------------------------
# Anatomical 3D Organism & Environment Builders
# ---------------------------------------------------------------------------

def build_frog_parts():
    """Anatomical Korean pond frog (참개구리) facing +Z, resting height y=0 at feet."""
    # Torso + Head lofted along Z from snout (+0.11) to vent (-0.09)
    zs = np.linspace(0.105, -0.092, 18)
    ys = np.array([0.044, 0.050, 0.056, 0.062, 0.067, 0.070, 0.072, 0.072, 0.070,
                   0.067, 0.064, 0.060, 0.056, 0.051, 0.046, 0.041, 0.036, 0.031])
    rx = np.array([0.008, 0.022, 0.036, 0.044, 0.047, 0.046, 0.050, 0.055, 0.058,
                   0.058, 0.056, 0.052, 0.046, 0.039, 0.031, 0.022, 0.014, 0.005])
    ry = np.array([0.006, 0.015, 0.022, 0.027, 0.030, 0.031, 0.034, 0.037, 0.039,
                   0.039, 0.037, 0.034, 0.030, 0.026, 0.021, 0.015, 0.010, 0.004])
    centers = np.stack([np.zeros_like(zs), ys, zs], axis=-1)
    body = loft_tube(centers, rx, ry, radial_segs=20)

    # Folded muscular hind legs (Z-shape: hip -> knee forward-out -> ankle back -> webbed foot forward)
    limbs = []
    for side in (-1.0, 1.0):
        # Thigh (femur)
        thigh_c = [
            (side * 0.034, 0.040, -0.062),
            (side * 0.062, 0.045, -0.038),
            (side * 0.076, 0.040, -0.008),
        ]
        limbs.append(loft_tube(thigh_c, [0.020, 0.023, 0.017], [0.018, 0.021, 0.016], radial_segs=12))
        # Lower leg (tibiofibula) tucked tight against thigh
        crus_c = [
            (side * 0.076, 0.040, -0.008),
            (side * 0.070, 0.026, -0.042),
            (side * 0.058, 0.014, -0.074),
        ]
        limbs.append(loft_tube(crus_c, [0.016, 0.014, 0.010], [0.015, 0.013, 0.009], radial_segs=12))
        # Hind foot & 4 splayed toes
        for toe_ang, toe_len in [(-0.42, 0.042), (-0.12, 0.052), (0.18, 0.050), (0.48, 0.038)]:
            tx = side * (0.058 + math.sin(toe_ang) * toe_len * 0.7)
            tz = -0.074 + math.cos(toe_ang) * toe_len
            limbs.append(loft_tube(
                [(side * 0.058, 0.011, -0.074), ((side * 0.058 + tx) * 0.5, 0.006, (-0.074 + tz) * 0.5), (tx, 0.004, tz)],
                [0.006, 0.004, 0.0025], [0.004, 0.003, 0.002], radial_segs=8))
        # Front arm (humerus -> forearm -> splayed fingers)
        arm_c = [
            (side * 0.042, 0.048, 0.038),
            (side * 0.058, 0.030, 0.046),
            (side * 0.050, 0.012, 0.062),
        ]
        limbs.append(loft_tube(arm_c, [0.012, 0.010, 0.008], [0.012, 0.010, 0.008], radial_segs=10))
        for fa in (-0.5, 0.0, 0.5):
            fx = side * (0.050 + math.sin(fa) * 0.018)
            fz = 0.062 + math.cos(fa) * 0.022
            limbs.append(loft_tube([(side * 0.050, 0.009, 0.062), (fx, 0.004, fz)],
                                   [0.0045, 0.0025], [0.0035, 0.002], radial_segs=6))

    skin_mesh = merge_meshes([body] + limbs)

    # Golden eye domes + dark horizontal pupils + tympanum discs
    eye_gold = merge_meshes([
        make_sphere((-0.026, 0.082, 0.058), (0.014, 0.013, 0.014), 14, 10),
        make_sphere((0.026, 0.082, 0.058), (0.014, 0.013, 0.014), 14, 10),
    ])
    eye_pupil = merge_meshes([
        make_sphere((-0.030, 0.084, 0.065), (0.007, 0.005, 0.008), 10, 8),
        make_sphere((0.030, 0.084, 0.065), (0.007, 0.005, 0.008), 10, 8),
        # Tympanum (eardrum) behind eye
        make_sphere((-0.044, 0.064, 0.034), (0.005, 0.010, 0.010), 10, 8),
        make_sphere((0.044, 0.064, 0.034), (0.005, 0.010, 0.010), 10, 8),
    ])
    # Throat vocal sac (separate node for breathing pulse animation!)
    throat = merge_meshes([make_sphere((0.0, 0.036, 0.058), (0.026, 0.015, 0.024), 14, 10)])
    return skin_mesh, eye_gold, eye_pupil, throat


def build_snail_parts():
    """Anatomical pond snail: muscular foot + head + 4 tentacles + 3D logarithmic helicospiral shell."""
    # Soft muscular foot along Z (+Z is head)
    zs = np.linspace(-0.075, 0.082, 16)
    ys = np.array([0.006, 0.009, 0.011, 0.013, 0.015, 0.016, 0.016, 0.016,
                   0.016, 0.016, 0.017, 0.019, 0.022, 0.024, 0.022, 0.018])
    rx = np.array([0.004, 0.010, 0.016, 0.020, 0.022, 0.023, 0.023, 0.023,
                   0.022, 0.021, 0.019, 0.018, 0.017, 0.016, 0.013, 0.007])
    ry = np.array([0.004, 0.007, 0.009, 0.011, 0.012, 0.013, 0.013, 0.013,
                   0.013, 0.013, 0.013, 0.014, 0.015, 0.014, 0.011, 0.006])
    foot = loft_tube(np.stack([np.zeros_like(zs), ys, zs], axis=-1), rx, ry, radial_segs=14)

    # 2 long ocular tentacles + 2 short oral tentacles
    tents = []
    for side in (-1.0, 1.0):
        tents.append(loft_tube([
            (side * 0.008, 0.025, 0.072),
            (side * 0.016, 0.040, 0.088),
            (side * 0.022, 0.056, 0.102),
        ], [0.0038, 0.0026, 0.0024], [0.0038, 0.0026, 0.0024], radial_segs=8))
        tents.append(loft_tube([
            (side * 0.006, 0.016, 0.076),
            (side * 0.013, 0.012, 0.092),
        ], [0.0028, 0.0018], [0.0028, 0.0018], radial_segs=6))
    body_mesh = merge_meshes([foot] + tents)

    # 3D Helicospiral shell (4.2 whorls, tilted naturally back-right)
    steps = 72
    t = np.linspace(0.0, 4.2 * 2.0 * math.pi, steps)
    growth = np.exp(0.115 * t)
    growth = growth / growth[-1]  # 0.048 .. 1.0
    # Helical spine in local shell space (apex at -X, opening at +X/+Z)
    rad_spiral = 0.036 * growth
    tube_r = 0.032 * growth
    lx = -0.052 * (1.0 - growth) + 0.012 * growth
    ly = 0.052 + rad_spiral * np.sin(t) * 0.85
    lz = -0.016 + rad_spiral * np.cos(t) * 0.85
    shell_c = np.stack([lx, ly, lz], axis=-1)
    shell_mesh = merge_meshes([loft_tube(shell_c, tube_r, tube_r * 0.94, radial_segs=14, cap_start=True, cap_end=False)])
    return body_mesh, shell_mesh


def build_grasshopper_parts():
    """Anatomical rice grasshopper (벼메뚜기) facing +Z."""
    # Head + Thorax (pronotum) + Segmented Abdomen
    zs = np.linspace(0.088, -0.095, 20)
    ys = np.array([0.044, 0.050, 0.054, 0.056, 0.058, 0.058, 0.056, 0.054, 0.052, 0.050,
                   0.049, 0.048, 0.047, 0.046, 0.045, 0.044, 0.043, 0.042, 0.042, 0.043])
    rx = np.array([0.008, 0.014, 0.016, 0.015, 0.019, 0.020, 0.019, 0.017, 0.016, 0.016,
                   0.015, 0.015, 0.014, 0.013, 0.012, 0.011, 0.009, 0.007, 0.005, 0.003])
    ry = np.array([0.014, 0.020, 0.021, 0.018, 0.022, 0.023, 0.021, 0.018, 0.017, 0.016,
                   0.016, 0.015, 0.014, 0.013, 0.012, 0.011, 0.009, 0.007, 0.005, 0.003])
    body = loft_tube(np.stack([np.zeros_like(zs), ys, zs], axis=-1), rx, ry, radial_segs=14)

    legs = []
    for side in (-1.0, 1.0):
        # Curved segmented antennae
        legs.append(loft_tube([
            (side * 0.007, 0.062, 0.082),
            (side * 0.016, 0.076, 0.106),
            (side * 0.024, 0.082, 0.132),
        ], [0.0022, 0.0016, 0.0010], [0.0022, 0.0016, 0.0010], radial_segs=6))
        # Front walking leg
        legs.append(loft_tube([
            (side * 0.015, 0.042, 0.048),
            (side * 0.036, 0.028, 0.062),
            (side * 0.044, 0.004, 0.072),
        ], [0.004, 0.0032, 0.0022], [0.004, 0.0032, 0.0022], radial_segs=6))
        # Middle walking leg
        legs.append(loft_tube([
            (side * 0.016, 0.040, 0.018),
            (side * 0.042, 0.028, 0.012),
            (side * 0.050, 0.004, 0.004),
        ], [0.0042, 0.0032, 0.0022], [0.0042, 0.0032, 0.0022], radial_segs=6))
        # Enlarged muscular hind jumping leg (femur angled sharply up-back, slender tibia down-back)
        legs.append(loft_tube([
            (side * 0.016, 0.044, -0.006),
            (side * 0.030, 0.072, -0.044),
            (side * 0.034, 0.096, -0.078),
        ], [0.007, 0.011, 0.0055], [0.009, 0.015, 0.0065], radial_segs=10))
        legs.append(loft_tube([
            (side * 0.034, 0.096, -0.078),
            (side * 0.042, 0.048, -0.052),
            (side * 0.048, 0.004, -0.030),
        ], [0.0045, 0.0032, 0.0022], [0.0045, 0.0032, 0.0022], radial_segs=8))
    body_mesh = merge_meshes([body] + legs)

    # Folded translucent veined wings
    wing_pts = [(0.0, 0.036), (0.016, 0.022), (0.020, -0.055), (0.012, -0.105), (0.002, -0.096), (0.0, 0.0)]
    wings_mesh = merge_meshes([
        make_flat_wing(wing_pts, y_arch=0.004, side=1.0, origin=(0.005, 0.068, 0.0), roll=-0.35),
        make_flat_wing(wing_pts, y_arch=0.004, side=-1.0, origin=(-0.005, 0.068, 0.0), roll=0.35),
    ])
    # Compound eyes
    eyes_mesh = merge_meshes([
        make_sphere((-0.014, 0.056, 0.074), (0.007, 0.010, 0.008), 10, 8),
        make_sphere((0.014, 0.056, 0.074), (0.007, 0.010, 0.008), 10, 8),
    ])
    return body_mesh, wings_mesh, eyes_mesh


def build_moth_parts():
    """Anatomical pond moth with separate left/right wing nodes for realistic fluttering."""
    zs = np.linspace(0.048, -0.052, 14)
    ys = np.full_like(zs, 0.020)
    rx = np.array([0.005, 0.009, 0.012, 0.015, 0.016, 0.015, 0.013, 0.013, 0.012, 0.011, 0.010, 0.008, 0.006, 0.003])
    ry = rx * 0.92
    body = loft_tube(np.stack([np.zeros_like(zs), ys, zs], axis=-1), rx, ry, radial_segs=12)
    ants = []
    for side in (-1.0, 1.0):
        ants.append(loft_tube([
            (side * 0.005, 0.025, 0.044),
            (side * 0.016, 0.032, 0.064),
            (side * 0.026, 0.035, 0.078),
        ], [0.0022, 0.0030, 0.0014], [0.0018, 0.0018, 0.0010], radial_segs=6))
    body_mesh = merge_meshes([body] + ants)

    # Forewing + hindwing outline (x: span 0..0.115, z: chord -0.065..+0.055)
    fore_pts = [(0.004, 0.024), (0.048, 0.048), (0.098, 0.052), (0.116, 0.034),
                (0.104, -0.002), (0.068, -0.022), (0.008, -0.012)]
    hind_pts = [(0.006, -0.006), (0.066, -0.016), (0.076, -0.046), (0.048, -0.066), (0.014, -0.054)]
    wing_r = merge_meshes([
        make_flat_wing(fore_pts, y_arch=0.006, side=1.0, origin=(0.0, 0.024, 0.0)),
        make_flat_wing(hind_pts, y_arch=0.003, side=1.0, origin=(0.0, 0.022, 0.0)),
    ])
    wing_l = merge_meshes([
        make_flat_wing(fore_pts, y_arch=0.006, side=-1.0, origin=(0.0, 0.024, 0.0)),
        make_flat_wing(hind_pts, y_arch=0.003, side=-1.0, origin=(0.0, 0.022, 0.0)),
    ])
    return body_mesh, wing_l, wing_r


def build_snake_parts():
    """Anatomical sinuous pond snake (유혈목이): tapered triangular head, S-curved scaled body, tapering tail."""
    n = 44
    t = np.linspace(0.0, 1.0, n)
    # S-curve along Z from head (+0.26) to tail (-0.28)
    zs = 0.25 - 0.53 * t
    xs = 0.075 * np.sin(t * 2.55 * math.pi) * np.clip(t * 4.5, 0.0, 1.0)
    # Head raised slightly off ground
    ys = 0.020 + 0.030 * np.exp(-((t / 0.14) ** 2))
    # Radius profile: snout -> wide triangular head -> slender neck -> plump midbody -> fine tail
    rx = np.interp(t, [0.0, 0.04, 0.09, 0.14, 0.35, 0.65, 0.88, 1.0],
                   [0.007, 0.018, 0.023, 0.015, 0.022, 0.020, 0.011, 0.0025])
    ry = np.interp(t, [0.0, 0.04, 0.09, 0.14, 0.35, 0.65, 0.88, 1.0],
                   [0.005, 0.012, 0.015, 0.013, 0.019, 0.017, 0.010, 0.0025])
    body_mesh = merge_meshes([loft_tube(np.stack([xs, ys, zs], axis=-1), rx, ry, radial_segs=14)])

    # Golden eyes on raised head
    eyes_mesh = merge_meshes([
        make_sphere((-0.014, 0.053, 0.228), (0.0048, 0.0048, 0.0048), 10, 8),
        make_sphere((0.014, 0.053, 0.228), (0.0048, 0.0048, 0.0048), 10, 8),
    ])
    return body_mesh, eyes_mesh


def build_fungus_cluster_parts():
    """Cluster of 5 realistic woodland/pond mushrooms with curved stipes, convex caps & radial gills."""
    specs = [
        ((0.0, 0.0, 0.0), 0.115, 0.068, 0.012, 0.008),
        ((-0.062, 0.0, 0.026), 0.088, 0.050, -0.018, 0.010),
        ((0.058, 0.0, 0.020), 0.080, 0.046, 0.020, 0.008),
        ((-0.026, 0.0, -0.048), 0.068, 0.038, -0.010, -0.014),
        ((0.034, 0.0, -0.042), 0.056, 0.032, 0.014, -0.010),
    ]
    stipes, caps, gills = [], [], []
    for (bx, by, bz), h, cap_r, lx, lz in specs:
        # Curved fibrous stipe
        c = [
            (bx, by, bz),
            (bx + lx * 0.4, by + h * 0.45, bz + lz * 0.4),
            (bx + lx, by + h * 0.92, bz + lz),
        ]
        stipes.append(loft_tube(c, [cap_r * 0.24, cap_r * 0.17, cap_r * 0.15],
                                [cap_r * 0.24, cap_r * 0.17, cap_r * 0.15], radial_segs=10))
        # Convex umbrella cap (revolved profile)
        top_x, top_y, top_z = bx + lx, by + h, bz + lz
        cap_prof = np.linspace(0.0, 1.0, 10)
        cap_c = [(top_x, top_y + cap_r * 0.42 * (1.0 - p ** 1.7), top_z) for p in cap_prof]
        cap_rad = [max(0.002, cap_r * math.sin(p * math.pi * 0.56)) for p in cap_prof]
        caps.append(loft_tube(cap_c, cap_rad, cap_rad, radial_segs=18, up_hint=(1, 0, 0)))
        # Underside gills disc
        gill_c = [(top_x, top_y - 0.002, top_z), (top_x, top_y + 0.006, top_z)]
        gills.append(loft_tube(gill_c, [cap_r * 0.94, cap_r * 0.18], [cap_r * 0.94, cap_r * 0.18],
                               radial_segs=18, up_hint=(1, 0, 0)))
    return merge_meshes(stipes), merge_meshes(caps), merge_meshes(gills)


def build_reed_clump_parts():
    """Phragmites. Alternate sheathing blades on jointed culms and open panicles."""
    stems, flowers = [], []
    rng = np.random.default_rng(11)
    for i, height in enumerate((0.44, 0.365, 0.39, 0.34, 0.278, 0.25)):
        phi = i * 2.39996 + 0.85
        sx, sz = math.cos(phi), math.sin(phi)

        def stem(t):
            r = 0.032 + 0.038 * t * t
            return np.array([r * sx + 0.024 * t, height * t, r * sz * 0.78])

        joints = np.linspace(0, 1, 9)
        radii = 0.0046 - joints * 0.0024
        stems.append(loft_tube([stem(t) for t in joints], radii, radii,
                               radial_segs=7, up_hint=(1, 0, 0)))
        for j in range(1, 8):
            u = j / 8
            base = stem(u)
            ang = phi + j * math.pi + rng.uniform(-0.22, 0.22)
            tip = np.array([math.cos(ang), 0, math.sin(ang)])
            side = np.array([-tip[2], 0, tip[0]])
            length = rng.uniform(0.102, 0.155) * (1 - 0.26 * u)
            span = rng.uniform(0.008, 0.014)
            verts, uv, idx = [], [], []
            for k in range(9):
                f = k / 8
                rise = f * (0.74 + 0.48 * u - (1.05 - 0.67 * u) * f)
                mid = base + length * (tip * f ** 1.43 + [0, rise, 0])
                half = span * (1 - f ** 1.9) * (0.38 + 0.62 * min(1, f * 5)) + 0.0002
                for offset in (-1, 0, 1):
                    verts.append(mid + half * (offset * side + [0, 0.26 * abs(offset), 0]))
                    uv.append(((offset+1)/2, f))
                if k:
                    for m in range(2):
                        a = (k - 1) * 3 + m
                        idx.extend([a, a+1, a+3, a+1, a+4, a+3])
            stems.append((verts, uv, idx))
            stems.append(loft_tube([stem(u-0.038), base, stem(u+0.024)],
                         [0.0048, 0.0056, 0.0042], [0.0048, 0.0056, 0.0042],
                         radial_segs=6, up_hint=(1, 0, 0)))
        if i >= 4:
            continue
        # Curved rachis. Spikelets branch along it; no solid flower cylinder.
        top = stem(1)
        plume = np.array([0.021 * sx + 0.03, 0.128, 0.026 * sz])
        flowers.append(loft_tube([top, top+plume], [0.0023, 0.0007], [0.0023, 0.0007], radial_segs=6))
        for j in range(26):
            t = j/27
            a = j*2.39996 + i
            base = top + t*plume
            spread = np.array([math.cos(a), 0, math.sin(a)]) * (1-t)**0.68
            mid = base + plume * 0.19 + spread * 0.025
            end = base + plume * 0.34 + spread * 0.051
            flowers.append(loft_tube([base, mid, end], [0.0012, 0.0012, 0.00045],
                                     [0.0012, 0.0012, 0.00045], radial_segs=4))
            for k in range(4):
                start = base + (end-base) * (0.16 + 0.23*k)
                finish = start + plume * rng.uniform(0.11, 0.18) + 0.011 * spread
                finish += rng.uniform(-0.009, 0.009, 3)
                r = [0.00072, rng.uniform(0.0018, 0.0028), 0.00036]
                flowers.append(loft_tube([start, 0.5*(start+finish), finish], r, r,
                                         radial_segs=4, cap_start=False, cap_end=False))
    return merge_meshes(stems), merge_meshes(flowers)


def build_water_lily_parts():
    """Floating notched water lily pad + multi-petal lotus blossom."""
    # Notched circular pad
    n = 28
    angles = np.linspace(0.22, 2.0 * math.pi - 0.22, n)
    r_pad = 0.145
    verts = [(0.0, 0.004, 0.0)]
    uvs = [(0.5, 0.5)]
    for a in angles:
        verts.append((r_pad * math.cos(a), 0.007, r_pad * math.sin(a)))
        uvs.append((0.5 + 0.48 * math.cos(a), 0.5 + 0.48 * math.sin(a)))
    idx = []
    for i in range(n - 1):
        idx.extend([0, 1 + i + 1, 1 + i])
    pad_mesh = merge_meshes([(np.array(verts, np.float32), np.array(uvs, np.float32), np.array(idx, np.uint32))])

    # Multi-layered petals
    petals = []
    for layer, (count, plen, tilt, y0) in enumerate([(8, 0.056, 0.42, 0.010), (7, 0.044, 0.78, 0.014)]):
        for k in range(count):
            a = (k + 0.5 * layer) * (2.0 * math.pi / count)
            ca, sa = math.cos(a), math.sin(a)
            p_c = [
                (ca * 0.008, y0, sa * 0.008),
                (ca * plen * 0.55, y0 + plen * math.sin(tilt) * 0.5, sa * plen * 0.55),
                (ca * plen, y0 + plen * math.sin(tilt) * 1.05, sa * plen),
            ]
            petals.append(loft_tube(p_c, [0.007, 0.014, 0.002], [0.003, 0.004, 0.0015], radial_segs=8))
    flower_mesh = merge_meshes(petals)
    center_mesh = merge_meshes([make_sphere((0.0, 0.022, 0.0), (0.014, 0.012, 0.014), 10, 8)])
    return pad_mesh, flower_mesh, center_mesh


def build_pond_terrain():
    """Sculpted natural 3D pond diorama basin (3.6m x 2.6m) with underwater bed, gentle bank & rocks."""
    gx, gz = 48, 36
    w, d = 3.6, 2.5
    xs = np.linspace(-w * 0.5, w * 0.5, gx)
    zs = np.linspace(-d * 0.5, d * 0.5, gz)
    verts, uvs, idx = [], [], []
    for iz, z in enumerate(zs):
        for ix, x in enumerate(xs):
            nx = x / (w * 0.5)
            nz = z / (d * 0.5)
            dist = math.hypot((nx + 0.14) / 0.74, (nz - 0.04) / 0.62)
            # Smooth pond depression: -0.22 at center, water at y=0.0, bank up to +0.24
            if dist < 0.72:
                y = -0.22 * (1.0 - (dist / 0.72) ** 2.2) - 0.03
            else:
                bank = min(1.0, (dist - 0.72) / 0.55)
                y = -0.03 + 0.23 * (bank ** 0.85)
            # Gentle organic undulation on bank
            y += 0.016 * math.sin(x * 3.1 + z * 2.4) * min(1.0, max(0.0, dist - 0.55))
            verts.append((x, y, z))
            uvs.append((ix / (gx - 1), iz / (gz - 1)))
    for iz in range(gz - 1):
        for ix in range(gx - 1):
            a = iz * gx + ix
            b = a + 1
            c = (iz + 1) * gx + ix
            d_i = c + 1
            idx.extend([a, c, b, b, c, d_i])
    return merge_meshes([(np.array(verts, np.float32), np.array(uvs, np.float32), np.array(idx, np.uint32))])


def build_water_surface():
    """Subdivided pond water surface plane at y=0.0 for smooth wave animation."""
    gx, gz = 30, 24
    xs = np.linspace(-1.55, 1.15, gx)
    zs = np.linspace(-0.92, 0.96, gz)
    verts, uvs, idx = [], [], []
    for iz, z in enumerate(zs):
        for ix, x in enumerate(xs):
            verts.append((x, 0.0, z))
            uvs.append((ix / (gx - 1), iz / (gz - 1)))
    for iz in range(gz - 1):
        for ix in range(gx - 1):
            a = iz * gx + ix
            b = a + 1
            c = (iz + 1) * gx + ix
            d_i = c + 1
            idx.extend([a, c, b, b, c, d_i])
    return merge_meshes([(np.array(verts, np.float32), np.array(uvs, np.float32), np.array(idx, np.uint32))])


def build_fallen_log():
    c = [(-0.28, 0.055, -0.04), (-0.08, 0.068, 0.02), (0.12, 0.062, 0.04), (0.28, 0.048, -0.01)]
    return merge_meshes([loft_tube(c, [0.062, 0.072, 0.066, 0.054], [0.056, 0.066, 0.060, 0.050], radial_segs=14)])


def build_stone_cluster():
    parts = [
        make_sphere((0.0, 0.045, 0.0), (0.14, 0.078, 0.11), 14, 10),
        make_sphere((0.12, 0.032, 0.07), (0.085, 0.052, 0.072), 12, 8),
        make_sphere((-0.11, 0.028, 0.06), (0.072, 0.044, 0.065), 10, 8),
    ]
    return merge_meshes(parts)


def build_grass_tuft():
    rng = np.random.default_rng(23)
    blades = []
    for i in range(14):
        ang = (i / 14.0) * 2.0 * math.pi + float(rng.uniform(-0.25, 0.25))
        rad = float(rng.uniform(0.005, 0.055))
        blades.append(make_blade((rad * math.cos(ang), 0.0, rad * math.sin(ang)),
                                 float(rng.uniform(0.14, 0.26)), 0.014,
                                 float(rng.uniform(0.03, 0.09)) * math.cos(ang),
                                 float(rng.uniform(0.03, 0.09)) * math.sin(ang), yaw=ang))
    return merge_meshes(blades)


def build_restoration_props():
    """Realistic wooden boardwalk deck, covered park bin, conservation sign, and drainage culvert."""
    # Wooden boardwalk deck with planks & support posts
    deck_parts = []
    for i in range(7):
        deck_parts.append(make_box(((i - 3) * 0.095, 0.11, 0.0), (0.084, 0.022, 0.34)))
    for sx in (-0.28, 0.0, 0.28):
        for sz in (-0.14, 0.14):
            deck_parts.append(make_box((sx, 0.055, sz), (0.036, 0.11, 0.036)))
    deck_parts.append(make_box((0.0, 0.24, -0.15), (0.64, 0.025, 0.025)))
    for sx in (-0.28, 0.0, 0.28):
        deck_parts.append(make_box((sx, 0.175, -0.15), (0.028, 0.14, 0.028)))
    deck = merge_meshes(deck_parts)

    # Covered recycling bin
    bin_body = merge_meshes([
        make_box((0.0, 0.11, 0.0), (0.18, 0.22, 0.16)),
        make_box((0.0, 0.245, 0.0), (0.20, 0.05, 0.18)),
    ])

    # Conservation wooden sign
    sign_wood = merge_meshes([
        make_box((-0.09, 0.15, 0.0), (0.028, 0.30, 0.028)),
        make_box((0.09, 0.15, 0.0), (0.028, 0.30, 0.028)),
        make_box((0.0, 0.25, 0.0), (0.28, 0.16, 0.024)),
    ])

    # Concrete drainage culvert pipe
    culvert = merge_meshes([
        loft_tube([(0.0, 0.08, -0.16), (0.0, 0.07, 0.12)], [0.095, 0.095], [0.095, 0.095], radial_segs=16),
    ])

    # Plastic litter pieces (bottles/cups)
    litter = merge_meshes([
        make_box((-0.08, 0.02, 0.04), (0.055, 0.035, 0.035)),
        make_box((0.05, 0.02, 0.08), (0.042, 0.042, 0.042)),
        make_box((0.01, 0.018, -0.03), (0.060, 0.025, 0.030)),
    ])
    return deck, bin_body, sign_wood, culvert, litter


# ---------------------------------------------------------------------------
# Minimal Self-Contained glTF 2.0 Binary (.glb) Writer with Embedded PNGs
# ---------------------------------------------------------------------------

class GLBBuilder:
    def __init__(self):
        self.bin = bytearray()
        self.buffer_views = []
        self.accessors = []
        self.images = []
        self.textures = []
        self.materials = []
        self.meshes = []
        self.nodes = []
        self.root_nodes = []

    def _pad4(self):
        while len(self.bin) % 4:
            self.bin.append(0)

    def add_view(self, data: bytes, target=None):
        self._pad4()
        offset = len(self.bin)
        self.bin.extend(data)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(data)}
        if target is not None:
            bv["target"] = target
        idx = len(self.buffer_views)
        self.buffer_views.append(bv)
        return idx

    def add_accessor(self, arr: np.ndarray, comp_type: int, acc_type: str, target=None, minmax=False):
        bv = self.add_view(arr.tobytes(), target=target)
        acc = {
            "bufferView": bv,
            "componentType": comp_type,
            "count": int(len(arr)),
            "type": acc_type,
        }
        if minmax:
            acc["min"] = [float(x) for x in arr.min(axis=0)]
            acc["max"] = [float(x) for x in arr.max(axis=0)]
        idx = len(self.accessors)
        self.accessors.append(acc)
        return idx

    def add_texture(self, png_bytes: bytes):
        bv = self.add_view(png_bytes)
        img_idx = len(self.images)
        self.images.append({"bufferView": bv, "mimeType": "image/png"})
        tex_idx = len(self.textures)
        self.textures.append({"source": img_idx})
        return tex_idx

    def add_material(self, name, color=(1, 1, 1, 1), roughness=0.65, metallic=0.0,
                     tex_idx=None, alpha_mode=None, double_sided=False):
        pbr = {"roughnessFactor": float(roughness), "metallicFactor": float(metallic)}
        if tex_idx is not None:
            pbr["baseColorTexture"] = {"index": tex_idx}
        else:
            pbr["baseColorFactor"] = [float(c) for c in color]
        mat = {"name": name, "pbrMetallicRoughness": pbr}
        if alpha_mode:
            mat["alphaMode"] = alpha_mode
        if double_sided:
            mat["doubleSided"] = True
        idx = len(self.materials)
        self.materials.append(mat)
        return idx

    def add_mesh(self, name, primitives):
        """primitives: list of ((verts, normals, uvs, indices), mat_idx)"""
        gl_prims = []
        for (verts, normals, uvs, indices), mat_idx in primitives:
            pos_a = self.add_accessor(verts.astype(np.float32), 5126, "VEC3", target=34962, minmax=True)
            nrm_a = self.add_accessor(normals.astype(np.float32), 5126, "VEC3", target=34962)
            uv_a = self.add_accessor(uvs.astype(np.float32), 5126, "VEC2", target=34962)
            idx_a = self.add_accessor(indices.astype(np.uint32), 5125, "SCALAR", target=34963)
            gl_prims.append({
                "attributes": {"POSITION": pos_a, "NORMAL": nrm_a, "TEXCOORD_0": uv_a},
                "indices": idx_a,
                "material": mat_idx,
            })
        idx = len(self.meshes)
        self.meshes.append({"name": name, "primitives": gl_prims})
        return idx

    def add_node(self, name, mesh_idx=None, translation=None, rotation=None, scale=None, children=None, root=True):
        node = {"name": name}
        if mesh_idx is not None:
            node["mesh"] = mesh_idx
        if translation is not None:
            node["translation"] = [float(x) for x in translation]
        if rotation is not None:
            node["rotation"] = [float(x) for x in rotation]
        if scale is not None:
            node["scale"] = [float(x) for x in scale]
        if children:
            node["children"] = list(children)
        idx = len(self.nodes)
        self.nodes.append(node)
        if root:
            self.root_nodes.append(idx)
        return idx

    def write(self, path: Path):
        self._pad4()
        gltf = {
            "asset": {"version": "2.0", "generator": "scienceall-eco-sculptor"},
            "scene": 0,
            "scenes": [{"nodes": self.root_nodes}],
            "nodes": self.nodes,
            "meshes": self.meshes,
            "materials": self.materials,
            "accessors": self.accessors,
            "bufferViews": self.buffer_views,
            "buffers": [{"byteLength": len(self.bin)}],
        }
        if self.images:
            gltf["images"] = self.images
            gltf["textures"] = self.textures
        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4:
            json_bytes += b" "
        total_len = 12 + 8 + len(json_bytes) + 8 + len(self.bin)
        header = struct.pack("<III", 0x46546C67, 2, total_len)
        json_chunk = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
        bin_chunk = struct.pack("<II", len(self.bin), 0x004E4942) + bytes(self.bin)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(header + json_chunk + bin_chunk)
        print(f"Wrote {path} ({total_len / 1024:.1f} KB, {len(self.nodes)} nodes, {len(self.meshes)} meshes)")


def main():
    g = GLBBuilder()

    # Textures & Materials
    m_terrain = g.add_material("PondTerrainMat", tex_idx=g.add_texture(tex_pond_terrain()), roughness=0.92)
    m_water = g.add_material("PondWaterMat", color=(0.14, 0.48, 0.56, 0.68), roughness=0.14, metallic=0.08,
                             alpha_mode="BLEND", double_sided=True)
    m_frog = g.add_material("FrogSkinMat", tex_idx=g.add_texture(tex_frog_skin()), roughness=0.28)
    m_frog_throat = g.add_material("FrogThroatMat", color=(0.92, 0.90, 0.78, 1.0), roughness=0.35)
    m_eye_gold = g.add_material("EyeGoldMat", color=(0.90, 0.72, 0.16, 1.0), roughness=0.15, metallic=0.15)
    m_dark = g.add_material("DarkMat", color=(0.08, 0.08, 0.09, 1.0), roughness=0.18)

    m_snail_body = g.add_material("SnailBodyMat", color=(0.76, 0.70, 0.56, 1.0), roughness=0.32)
    m_snail_shell = g.add_material("SnailShellMat", tex_idx=g.add_texture(tex_snail_shell()), roughness=0.42)

    m_hopper = g.add_material("GrasshopperMat", tex_idx=g.add_texture(tex_grasshopper()), roughness=0.42)
    m_hopper_wing = g.add_material("HopperWingMat", color=(0.66, 0.76, 0.44, 0.72), roughness=0.35,
                                   alpha_mode="BLEND", double_sided=True)
    m_eye_brown = g.add_material("CompoundEyeMat", color=(0.36, 0.22, 0.10, 1.0), roughness=0.22)

    m_moth_body = g.add_material("MothBodyMat", color=(0.54, 0.44, 0.34, 1.0), roughness=0.88)
    m_moth_wing = g.add_material("MothWingMat", tex_idx=g.add_texture(tex_moth_wing()), roughness=0.72,
                                 alpha_mode="BLEND", double_sided=True)

    m_snake = g.add_material("SnakeScaleMat", tex_idx=g.add_texture(tex_snake_scales()), roughness=0.30)

    m_fungus_cap = g.add_material("FungusCapMat", tex_idx=g.add_texture(tex_mushroom_cap()), roughness=0.68)
    m_fungus_stipe = g.add_material("FungusStipeMat", color=(0.88, 0.84, 0.74, 1.0), roughness=0.78)
    m_fungus_gill = g.add_material("FungusGillMat", color=(0.78, 0.70, 0.58, 1.0), roughness=0.82)

    m_reed = g.add_material("ReedLeafMat", color=(0.24, 0.52, 0.22, 1.0), roughness=0.62, double_sided=True)
    m_panicle = g.add_material("ReedPanicleMat", color=(0.71, 0.49, 0.34, 1.0), roughness=0.91, double_sided=True)
    m_grass = g.add_material("GrassMat", color=(0.28, 0.60, 0.22, 1.0), roughness=0.65, double_sided=True)
    m_lily_pad = g.add_material("LilyPadMat", tex_idx=g.add_texture(tex_lily_pad()), roughness=0.45, double_sided=True)
    m_petal = g.add_material("LilyPetalMat", color=(0.98, 0.94, 0.95, 1.0), roughness=0.48)
    m_stamen = g.add_material("LilyStamenMat", color=(0.95, 0.76, 0.16, 1.0), roughness=0.55)

    m_log = g.add_material("LogBarkMat", tex_idx=g.add_texture(tex_bark()), roughness=0.88)
    m_stone = g.add_material("MossStoneMat", color=(0.44, 0.47, 0.44, 1.0), roughness=0.85)
    m_wood = g.add_material("BoardwalkWoodMat", color=(0.64, 0.45, 0.28, 1.0), roughness=0.78)
    m_bin = g.add_material("RecycleBinMat", color=(0.18, 0.52, 0.44, 1.0), roughness=0.52)
    m_concrete = g.add_material("ConcreteMat", color=(0.56, 0.57, 0.55, 1.0), roughness=0.90)
    m_litter = g.add_material("LitterMat", color=(0.86, 0.88, 0.92, 0.88), roughness=0.30, alpha_mode="BLEND")

    # 1. Pond Terrain & Animated Water
    g.add_node("PondTerrain", g.add_mesh("PondTerrainMesh", [(build_pond_terrain(), m_terrain)]))
    g.add_node("WaterSurface", g.add_mesh("WaterSurfaceMesh", [(build_water_surface(), m_water)]))

    # 2. Realistic Organisms (placed at natural starting spots in the pond ecosystem)
    frog_skin, frog_eye, frog_pupil, frog_throat = build_frog_parts()
    frog_body_n = g.add_node("FrogBody", g.add_mesh("FrogMesh", [
        (frog_skin, m_frog), (frog_eye, m_eye_gold), (frog_pupil, m_dark),
    ]), root=False)
    frog_throat_n = g.add_node("FrogThroat", g.add_mesh("FrogThroatMesh", [(frog_throat, m_frog_throat)]), root=False)
    g.add_node("Frog", translation=(-0.18, 0.01, 0.28), children=[frog_body_n, frog_throat_n])

    snail_body, snail_shell = build_snail_parts()
    g.add_node("Snail", g.add_mesh("SnailMesh", [(snail_body, m_snail_body), (snail_shell, m_snail_shell)]),
               translation=(-0.78, 0.04, 0.52))

    hopper_body, hopper_wing, hopper_eye = build_grasshopper_parts()
    g.add_node("Grasshopper", g.add_mesh("GrasshopperMesh", [
        (hopper_body, m_hopper), (hopper_wing, m_hopper_wing), (hopper_eye, m_eye_brown),
    ]), translation=(0.64, 0.145, 0.44), scale=(1.22, 1.22, 1.22))

    moth_body, moth_wl, moth_wr = build_moth_parts()
    moth_b_n = g.add_node("MothBody", g.add_mesh("MothBodyMesh", [(moth_body, m_moth_body)]), root=False)
    moth_wl_n = g.add_node("MothWingL", g.add_mesh("MothWingLMesh", [(moth_wl, m_moth_wing)]), root=False)
    moth_wr_n = g.add_node("MothWingR", g.add_mesh("MothWingRMesh", [(moth_wr, m_moth_wing)]), root=False)
    g.add_node("Moth", translation=(0.35, 0.42, -0.35), scale=(1.18, 1.18, 1.18), children=[moth_b_n, moth_wl_n, moth_wr_n])

    snake_body, snake_eyes = build_snake_parts()
    g.add_node("Snake", g.add_mesh("SnakeMesh", [(snake_body, m_snake), (snake_eyes, m_eye_gold)]),
               translation=(1.12, 0.215, -0.38))

    f_stipe, f_cap, f_gill = build_fungus_cluster_parts()
    g.add_node("Fungus", g.add_mesh("FungusMesh", [
        (f_stipe, m_fungus_stipe), (f_cap, m_fungus_cap), (f_gill, m_fungus_gill),
    ]), translation=(0.92, 0.21, -0.68))

    # 3. Vegetation & Habitat Props
    reed_leaves, reed_spikes = build_reed_clump_parts()
    reed_mesh = g.add_mesh("ReedMesh", [(reed_leaves, m_reed), (reed_spikes, m_panicle)])
    g.add_node("Reed", reed_mesh, translation=(-0.92, 0.01, -0.46))
    g.add_node("ReedBack", reed_mesh, translation=(-0.38, -0.02, -0.78), scale=(1.1, 1.05, 1.1))
    g.add_node("BankReeds", reed_mesh, translation=(0.76, 0.08, 0.42), scale=(0.95, 0.95, 0.95))

    lily_pad, lily_flower, lily_center = build_water_lily_parts()
    lily_mesh = g.add_mesh("WaterLilyMesh", [(lily_pad, m_lily_pad), (lily_flower, m_petal), (lily_center, m_stamen)])
    pad_only = g.add_mesh("LilyPadOnlyMesh", [(lily_pad, m_lily_pad)])
    g.add_node("WaterLily0", lily_mesh, translation=(-0.48, 0.002, 0.06))
    g.add_node("WaterLily1", pad_only, translation=(-0.18, 0.002, 0.28), scale=(1.15, 1.0, 1.15))
    g.add_node("WaterLily2", pad_only, translation=(0.12, 0.002, -0.18), scale=(0.9, 1.0, 0.9))

    grass_mesh = g.add_mesh("GrassMesh", [(build_grass_tuft(), m_grass)])
    g.add_node("Grass", grass_mesh, translation=(0.82, 0.13, 0.12))
    g.add_node("Grass2", grass_mesh, translation=(1.12, 0.16, 0.48), scale=(1.1, 0.9, 1.1))

    g.add_node("FallenLog", g.add_mesh("FallenLogMesh", [(build_fallen_log(), m_log)]), translation=(0.92, 0.15, -0.68))
    g.add_node("Stone", g.add_mesh("StoneMesh", [(build_stone_cluster(), m_stone)]), translation=(-1.05, 0.06, 0.36))

    # 4. Conservation / Restoration Props (for pond-protection)
    deck_m, bin_m, sign_m, culvert_m, litter_m = build_restoration_props()
    g.add_node("Culvert", g.add_mesh("CulvertMesh", [(culvert_m, m_concrete)]), translation=(0.45, 0.02, -0.82))
    g.add_node("Litter", g.add_mesh("LitterMesh", [(litter_m, m_litter)]), translation=(0.42, 0.01, -0.58))
    g.add_node("Deck", g.add_mesh("DeckMesh", [(deck_m, m_wood)]), translation=(0.78, 0.07, 0.50))
    g.add_node("Bin", g.add_mesh("BinMesh", [(bin_m, m_bin)]), translation=(0.66, 0.12, -0.78))
    g.add_node("Sign", g.add_mesh("SignMesh", [(sign_m, m_wood)]), translation=(1.26, 0.14, 0.62))

    g.write(OUT_PATH)


if __name__ == "__main__":
    main()
