import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from lib import (
    reset_scene, mat, create_empty, rounded_box, faceted_sphere,
    cylinder, join_objects, export_glb, _set_flat
)
from m_hands import _set_matte_clay


def _clay_mat(name: str, hex_color: str, rough: float = 0.85, metal: float = 0.0,
              emit: str = None, emit_strength: float = 1.0):
    m = mat(name, hex_color, rough=rough, metal=metal, emit=emit, emit_strength=emit_strength)
    if metal < 0.2:
        _set_matte_clay(m, rough=rough, spec=0.20)
    return m


def _finalize_cosmetic(objs, name: str, parent=None):
    """Join parts and bake world transform into mesh vertices so the exported GLB
    always has exact origin (0, 0, 0), rotation (0, 0, 0), scale (1, 1, 1)!"""
    joined = join_objects(objs, name, parent=parent)
    if joined is None:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    joined.select_set(True)
    bpy.context.view_layer.objects.active = joined
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    joined.data.name = name
    _set_flat(joined.data, True)
    return joined


def _build_conical_shell(
    name: str,
    material,
    z_min: float = 0.185,
    z_max: float = 0.935,
    radial_offset: float = 0.018,
    flare_bottom: float = 0.0,
    front_open_angle: float = 0.0,
    segments: int = 12,
    thickness: float = 0.014,
):
    """Build a 12-sided flat-shaded draped conical clothing shell matching TorsoMesh,
    deliberately stopping at z_min (~0.185m) so the bare rounded tumbler dome bottom
    ALWAYS peeks out underneath!
    front_open_angle > 0 opens a clean V/coat slit on the front (-Y side).
    """
    # Torso profile reference: (z, rx, ry)
    base_rings = [
        (0.185, 0.270, 0.253),
        (0.240, 0.275, 0.258),
        (0.420, 0.260, 0.242),
        (0.660, 0.225, 0.210),
        (0.860, 0.185, 0.175),
        (0.935, 0.160, 0.152),
    ]
    # Filter & interpolate rings within [z_min, z_max]
    rings = []
    for z, rx, ry in base_rings:
        if z < z_min - 1e-4 or z > z_max + 1e-4:
            continue
        t = (z_max - z) / max(1e-4, z_max - z_min)  # 0 at collar, 1 at bottom hem
        extra = radial_offset + flare_bottom * (t ** 1.35)
        rings.append((z, rx + extra, ry + extra))

    bm = bmesh.new()

    if front_open_angle <= 1e-4:
        # Closed 360-degree draped shell with hemmed thickness lip at bottom & top
        outer_rows = []
        inner_rows = []
        for z, rx, ry in rings:
            orow = []
            irow = []
            for i in range(segments):
                ang = (2.0 * math.pi * i) / segments
                ca, sa = math.cos(ang), math.sin(ang)
                orow.append(bm.verts.new((ca * rx, sa * ry, z)))
                irow.append(bm.verts.new((ca * (rx - thickness), sa * (ry - thickness), z)))
            outer_rows.append(orow)
            inner_rows.append(irow)

        # Outer wall
        for ri in range(len(rings) - 1):
            ra, rb = outer_rows[ri], outer_rows[ri + 1]
            for i in range(segments):
                ni = (i + 1) % segments
                bm.faces.new((ra[i], ra[ni], rb[ni], rb[i]))
        # Bottom hem rim
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((inner_rows[0][i], inner_rows[0][ni], outer_rows[0][ni], outer_rows[0][i]))
        # Top collar rim
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((outer_rows[-1][i], outer_rows[-1][ni], inner_rows[-1][ni], inner_rows[-1][i]))
        # Inner bottom lip (one band up so looking slightly under hem looks solid!)
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((inner_rows[1][i], inner_rows[1][ni], inner_rows[0][ni], inner_rows[0][i]))
    else:
        # Open-front jacket/coat shell (slit centered at -Y = -pi/2)
        start_ang = -math.pi * 0.5 + front_open_angle
        end_ang = math.pi * 1.5 - front_open_angle
        n_steps = max(8, segments - 2)
        outer_rows = []
        inner_rows = []
        for z, rx, ry in rings:
            orow = []
            irow = []
            for i in range(n_steps + 1):
                u = i / n_steps
                ang = start_ang + u * (end_ang - start_ang)
                ca, sa = math.cos(ang), math.sin(ang)
                orow.append(bm.verts.new((ca * rx, sa * ry, z)))
                irow.append(bm.verts.new((ca * (rx - thickness), sa * (ry - thickness), z)))
            outer_rows.append(orow)
            inner_rows.append(irow)

        for ri in range(len(rings) - 1):
            ra, rb = outer_rows[ri], outer_rows[ri + 1]
            ia, ib = inner_rows[ri], inner_rows[ri + 1]
            for i in range(n_steps):
                bm.faces.new((ra[i], ra[i + 1], rb[i + 1], rb[i]))
                bm.faces.new((ib[i], ib[i + 1], ia[i + 1], ia[i]))
            # Front lapel edge caps (left & right opening edges)
            bm.faces.new((ia[0], ra[0], rb[0], ib[0]))
            bm.faces.new((ra[-1], ia[-1], ib[-1], rb[-1]))
        # Bottom & top rims
        for i in range(n_steps):
            bm.faces.new((inner_rows[0][i], inner_rows[0][i + 1], outer_rows[0][i + 1], outer_rows[0][i]))
            bm.faces.new((outer_rows[-1][i], outer_rows[-1][i + 1], inner_rows[-1][i + 1], inner_rows[-1][i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, True)
    obj = bpy.data.objects.new(name, mesh)
    if material is not None:
        obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _build_star_emblem(name: str, outer_r: float, inner_r: float, thickness: float,
                       loc, rot, material):
    bm = bmesh.new()
    pts = []
    for i in range(10):
        ang = math.radians(90.0 + i * 36.0)
        r = outer_r if (i % 2 == 0) else inner_r
        pts.append((math.cos(ang) * r, math.sin(ang) * r))
    front_v = [bm.verts.new((x, -thickness * 0.5, z)) for x, z in pts]
    back_v = [bm.verts.new((x, thickness * 0.5, z)) for x, z in pts]
    c_front = bm.verts.new((0.0, -thickness * 0.65, 0.0))
    c_back = bm.verts.new((0.0, thickness * 0.5, 0.0))
    for i in range(10):
        ni = (i + 1) % 10
        bm.faces.new((c_front, front_v[i], front_v[ni]))
        bm.faces.new((c_back, back_v[ni], back_v[i]))
        bm.faces.new((front_v[i], back_v[i], back_v[ni], front_v[ni]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, True)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    if material is not None:
        obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _build_ring_torus(name: str, major_r: float, minor_r: float,
                      major_seg: int, minor_seg: int, loc=(0, 0, 0), rot=(0, 0, 0),
                      material=None, scale=(1, 1, 1)):
    """Low-poly flat-shaded ring lying in XZ plane (facing -Y) by default."""
    bm = bmesh.new()
    rings = []
    for i in range(major_seg):
        theta = (2.0 * math.pi * i) / major_seg
        ct, st = math.cos(theta), math.sin(theta)
        row = []
        for j in range(minor_seg):
            phi = (2.0 * math.pi * j) / minor_seg
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            row.append(bm.verts.new((ct * r * scale[0], minor_r * sp * scale[1], st * r * scale[2])))
        rings.append(row)
    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, True)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    if material is not None:
        obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# =====================================================================
# 1. HATS (10 Spec Hats + Classic Cap = 11 Hat GLBs)
# Seated at HatAnchor (0, 0, 0.69) relative to Head (head crown top at z=+0.028)
# =====================================================================

def build_hats(out_dir: str):
    # 1. Top Hat (hat_top_hat.glb) — tall flared dark cylinder + wide brim + red ribbon
    reset_scene()
    m_blk = _clay_mat("TopHatBlack", "#1E1B24", rough=0.82)
    m_red = _clay_mat("TopHatBand", "#D9363E", rough=0.76)
    parts = [
        cylinder("Brim", radius=0.34, depth=0.036, vertices=12, loc=(0, 0, -0.015), bevel=0.008, material=m_blk),
        cylinder("Crown", radius=0.205, radius2=0.238, depth=0.32, vertices=12, loc=(0, 0, 0.155), bevel=0.016, material=m_blk),
        cylinder("Band", radius=0.214, radius2=0.220, depth=0.060, vertices=12, loc=(0, 0, 0.036), material=m_red),
    ]
    _finalize_cosmetic(parts, "TopHat")
    export_glb(os.path.join(out_dir, "hat_top_hat.glb"))

    # 2. Crown (hat_crown.glb) — chunky 5-point gold King Crown with faceted gems
    reset_scene()
    m_gold = _clay_mat("CrownGold", "#F5C030", rough=0.38, metal=0.55)
    m_ruby = _clay_mat("CrownRuby", "#E63946", rough=0.30, metal=0.10)
    m_emer = _clay_mat("CrownEmerald", "#2EC4B6", rough=0.30, metal=0.10)
    m_saph = _clay_mat("CrownSapphire", "#3A86FF", rough=0.30, metal=0.10)
    parts = [
        cylinder("BaseBand", radius=0.215, radius2=0.235, depth=0.095, vertices=10, loc=(0, 0, 0.025), bevel=0.010, material=m_gold),
    ]
    gem_mats = [m_ruby, m_emer, m_saph, m_ruby, m_emer]
    for i in range(5):
        ang = -math.pi * 0.5 + (2.0 * math.pi * i) / 5.0
        ca, sa = math.cos(ang), math.sin(ang)
        # Crown point spike
        parts.append(cylinder(
            f"Point_{i}", radius=0.056, radius2=0.012, depth=0.145, vertices=4,
            loc=(ca * 0.215, sa * 0.215, 0.130), rot=(0, 0, ang), material=m_gold
        ))
        # Tip orb
        parts.append(faceted_sphere(
            f"Orb_{i}", radius=0.024, loc=(ca * 0.218, sa * 0.218, 0.205),
            subdivisions=1, material=m_gold
        ))
        # Faceted gem on front band
        parts.append(faceted_sphere(
            f"Gem_{i}", radius=0.026, loc=(ca * 0.234, sa * 0.234, 0.026),
            scale=(1.0, 1.0, 1.15), subdivisions=1, material=gem_mats[i]
        ))
    _finalize_cosmetic(parts, "Crown")
    export_glb(os.path.join(out_dir, "hat_crown.glb"))

    # 3. Cowboy Hat (hat_cowboy.glb) — wide upturned-brim brown hat + band + gold buckle
    reset_scene()
    m_brn = _clay_mat("CowboyBrown", "#7A4928", rough=0.86)
    m_band = _clay_mat("CowboyBand", "#2E1C12", rough=0.84)
    m_buck = _clay_mat("CowboyBuckle", "#E5B44A", rough=0.35, metal=0.60)
    # Build curved upturned cowboy brim directly with bmesh
    bm = bmesh.new()
    segs = 14
    r_in, r_out = 0.215, 0.395
    v_in_b, v_in_t, v_out_b, v_out_t = [], [], [], []
    for i in range(segs):
        ang = (2.0 * math.pi * i) / segs
        ca, sa = math.cos(ang), math.sin(ang)
        # Sides curl UP (cos^2), front & back dip slightly
        curl_z = 0.075 * (ca * ca) - 0.018 * (sa * sa)
        v_in_b.append(bm.verts.new((ca * r_in, sa * r_in, -0.032)))
        v_in_t.append(bm.verts.new((ca * r_in, sa * r_in, -0.002)))
        v_out_b.append(bm.verts.new((ca * r_out, sa * r_out * 1.06, -0.028 + curl_z)))
        v_out_t.append(bm.verts.new((ca * r_out, sa * r_out * 1.06,  0.002 + curl_z)))
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((v_in_t[i], v_out_t[i], v_out_t[ni], v_in_t[ni]))
        bm.faces.new((v_out_b[i], v_in_b[i], v_in_b[ni], v_out_b[ni]))
        bm.faces.new((v_out_b[i], v_out_b[ni], v_out_t[ni], v_out_t[i]))
        bm.faces.new((v_in_t[i], v_in_t[ni], v_in_b[ni], v_in_b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh_data = bpy.data.meshes.new("CowboyBrim")
    bm.to_mesh(bmesh_data)
    bm.free()
    _set_flat(bmesh_data, True)
    brim = bpy.data.objects.new("CowboyBrim", bmesh_data)
    brim.data.materials.append(m_brn)
    bpy.context.scene.collection.objects.link(brim)

    parts = [
        brim,
        cylinder("Crown", radius=0.225, radius2=0.185, depth=0.21, vertices=12, loc=(0, 0, 0.095), bevel=0.028, material=m_brn),
        # Classic pinched ridge on top
        rounded_box("CrownCreaseL", size=(0.08, 0.25, 0.05), loc=(-0.08, 0, 0.195), bevel_ratio=0.30, segments=1, material=m_brn),
        rounded_box("CrownCreaseR", size=(0.08, 0.25, 0.05), loc=( 0.08, 0, 0.195), bevel_ratio=0.30, segments=1, material=m_brn),
        cylinder("Band", radius=0.230, radius2=0.218, depth=0.052, vertices=12, loc=(0, 0, 0.025), material=m_band),
        rounded_box("Buckle", size=(0.068, 0.024, 0.056), loc=(0, -0.226, 0.026), bevel_ratio=0.20, segments=1, material=m_buck),
    ]
    _finalize_cosmetic(parts, "CowboyHat")
    export_glb(os.path.join(out_dir, "hat_cowboy.glb"))

    # 4. Fez (hat_fez.glb) — iconic crimson tapered cylinder + black hanging tassel (ss_0, ss_4, ss_10!)
    reset_scene()
    m_fez = _clay_mat("FezCrimson", "#C92A37", rough=0.86)
    m_tas = _clay_mat("FezTassel", "#1A1822", rough=0.85)
    parts = [
        cylinder("FezBody", radius=0.215, radius2=0.172, depth=0.23, vertices=12, loc=(0, 0, 0.095), bevel=0.016, material=m_fez),
        faceted_sphere("TopBtn", radius=0.024, loc=(0, 0, 0.215), subdivisions=1, material=m_tas),
        # Cord running across top to right side & dangling tassel
        rounded_box("CordTop", size=(0.18, 0.020, 0.020), loc=(0.09, 0.0, 0.216), bevel_ratio=0.25, segments=1, material=m_tas),
        cylinder("CordHang", radius=0.012, depth=0.14, vertices=6, loc=(0.195, 0.0, 0.145), rot=(0, -0.18, 0), material=m_tas),
        cylinder("TasselTuft", radius=0.028, radius2=0.014, depth=0.075, vertices=8, loc=(0.212, 0.0, 0.055), rot=(0, -0.14, 0), material=m_tas),
    ]
    _finalize_cosmetic(parts, "Fez")
    export_glb(os.path.join(out_dir, "hat_fez.glb"))

    # 5. Propeller Cap (hat_propeller.glb) — 4-color segmented rainbow dome + spinning PropellerBlades
    reset_scene()
    m_r = _clay_mat("PropRed", "#EA4335", rough=0.84)
    m_y = _clay_mat("PropYellow", "#FBBC05", rough=0.84)
    m_g = _clay_mat("PropGreen", "#34A853", rough=0.84)
    m_b = _clay_mat("PropBlue", "#4285F4", rough=0.84)
    m_w = _clay_mat("PropBlade", "#FFEB3B", rough=0.65)
    m_hub = _clay_mat("PropHub", "#E5B44A", rough=0.40, metal=0.50)

    root = create_empty("PropellerCapRoot")
    # Build 4 colored dome wedges cleanly
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=6, radius=0.268)
    # Keep upper dome (z >= -0.04) and flatten bottom rim cleanly
    for v in list(bm.verts):
        if v.co.z < -0.055:
            bm.verts.remove(v)
    bmesh.ops.scale(bm, vec=Vector((1.02, 1.00, 0.72)), verts=bm.verts)
    bm.faces.ensure_lookup_table()
    mesh = bpy.data.meshes.new("PropDome")
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, True)
    dome = bpy.data.objects.new("PropDome", mesh)
    for mcol in (m_r, m_y, m_g, m_b):
        dome.data.materials.append(mcol)
    for poly in dome.data.polygons:
        c = poly.center
        ang = math.atan2(c.y, c.x)  # -pi..pi
        q = int(((ang + math.pi) / (2.0 * math.pi)) * 4.0) % 4
        poly.material_index = q
    bpy.context.scene.collection.objects.link(dome)
    dome.location = Vector((0.0, 0.0, 0.00))

    visor = rounded_box(
        "Visor", size=(0.28, 0.20, 0.026), loc=(0, -0.22, -0.025), rot=(0.14, 0, 0),
        bevel_ratio=0.30, segments=1, material=m_b
    )
    stem = cylinder("Stem", radius=0.016, depth=0.055, vertices=8, loc=(0, 0, 0.215), material=m_hub)
    _finalize_cosmetic([dome, visor, stem], "PropellerCapBody", parent=root)

    # Separate PropellerBlades child node so puppet.gd can spin it continuously!
    prop_pivot = create_empty("PropellerBlades", loc=(0.0, 0.0, 0.245), parent=root)
    b_parts = [
        faceted_sphere("Hub", radius=0.028, loc=(0, 0, 0), subdivisions=1, material=m_r),
        rounded_box("BladeA", size=(0.24, 0.046, 0.012), loc=(0, 0, 0), rot=(0.18, 0, 0), bevel_ratio=0.25, segments=1, material=m_w),
        rounded_box("BladeB", size=(0.046, 0.24, 0.012), loc=(0, 0, 0), rot=(0, 0.18, 0), bevel_ratio=0.25, segments=1, material=m_w),
    ]
    _finalize_cosmetic(b_parts, "PropBladesMesh", parent=prop_pivot)
    export_glb(os.path.join(out_dir, "hat_propeller.glb"))

    # 6. Banana Peel (hat_banana.glb) — yellow peeled banana stem + 4 splayed draping flaps (ss_12!)
    reset_scene()
    m_ban = _clay_mat("BananaYellow", "#F4D03F", rough=0.80)
    m_tip = _clay_mat("BananaStem", "#5E4322", rough=0.88)
    parts = [
        cylinder("StemBase", radius=0.042, radius2=0.028, depth=0.11, vertices=8, loc=(0, 0, 0.165), rot=(0.12, 0.10, 0), material=m_tip),
        faceted_sphere("CrownKnot", radius=0.088, loc=(0, 0, 0.105), scale=(1.1, 1.1, 0.65), subdivisions=1, material=m_ban),
    ]
    for i in range(4):
        ang = math.radians(45.0 + i * 90.0)
        ca, sa = math.cos(ang), math.sin(ang)
        # Upper arched peel segment
        parts.append(rounded_box(
            f"PeelUpper_{i}", size=(0.115, 0.16, 0.030),
            loc=(ca * 0.135, sa * 0.135, 0.075),
            rot=(0.45 * sa, -0.45 * ca, ang + math.pi * 0.5),
            bevel_ratio=0.30, segments=1, material=m_ban
        ))
        # Lower curling flap tip
        parts.append(rounded_box(
            f"PeelLower_{i}", size=(0.095, 0.145, 0.026),
            loc=(ca * 0.245, sa * 0.245, -0.018),
            rot=(1.05 * sa, -1.05 * ca, ang + math.pi * 0.5),
            bevel_ratio=0.30, segments=1, material=m_ban
        ))
        parts.append(faceted_sphere(
            f"PeelTip_{i}", radius=0.022, loc=(ca * 0.295, sa * 0.295, -0.078),
            subdivisions=1, material=m_tip
        ))
    _finalize_cosmetic(parts, "BananaPeel")
    export_glb(os.path.join(out_dir, "hat_banana.glb"))

    # 7. Bunny Hood (hat_bunny.glb) — white plush hood cap + 2 tall pink-lined ears (header.jpg!)
    reset_scene()
    m_wht = _clay_mat("BunnyWhite", "#F5F3FA", rough=0.88)
    m_pnk = _clay_mat("BunnyPink", "#F59CB6", rough=0.86)
    parts = [
        faceted_sphere("HoodCap", radius=0.268, loc=(0, 0.01, -0.055), scale=(1.02, 0.98, 0.56), subdivisions=2, material=m_wht),
        # Left tall upright ear
        rounded_box("EarL_Outer", size=(0.105, 0.056, 0.34), loc=(-0.125, 0.0, 0.22), rot=(-0.06, 0.16, 0.05), bevel_ratio=0.40, segments=1, material=m_wht),
        rounded_box("EarL_Inner", size=(0.058, 0.024, 0.24), loc=(-0.125, -0.024, 0.215), rot=(-0.06, 0.16, 0.05), bevel_ratio=0.35, segments=1, material=m_pnk),
        # Right playful half-floppy ear
        rounded_box("EarR_Base", size=(0.105, 0.056, 0.21), loc=(0.125, 0.0, 0.155), rot=(-0.04, -0.18, -0.05), bevel_ratio=0.40, segments=1, material=m_wht),
        rounded_box("EarR_Inner", size=(0.056, 0.024, 0.14), loc=(0.125, -0.024, 0.155), rot=(-0.04, -0.18, -0.05), bevel_ratio=0.35, segments=1, material=m_pnk),
        rounded_box("EarR_Tip", size=(0.098, 0.052, 0.17), loc=(0.205, -0.02, 0.255), rot=(0.25, -0.82, -0.10), bevel_ratio=0.40, segments=1, material=m_wht),
    ]
    _finalize_cosmetic(parts, "BunnyHood")
    export_glb(os.path.join(out_dir, "hat_bunny.glb"))

    # 8. Beanie (hat_beanie.glb) — faceted orange knit dome + ribbed cuff + cream pom-pom
    reset_scene()
    m_knit = _clay_mat("BeanieOrange", "#F2742B", rough=0.90)
    m_cuff = _clay_mat("BeanieCuff", "#D95B16", rough=0.92)
    m_pom = _clay_mat("BeaniePom", "#FFF4E6", rough=0.92)
    parts = [
        faceted_sphere("Crown", radius=0.268, loc=(0, 0, 0.045), scale=(1.02, 1.00, 0.88), subdivisions=2, material=m_knit),
        cylinder("Cuff", radius=0.282, radius2=0.274, depth=0.092, vertices=12, loc=(0, 0, -0.010), bevel=0.018, material=m_cuff),
        faceted_sphere("Pom", radius=0.078, loc=(0, 0, 0.305), subdivisions=1, material=m_pom),
    ]
    _finalize_cosmetic(parts, "Beanie")
    export_glb(os.path.join(out_dir, "hat_beanie.glb"))

    # 9. Shark Fin (hat_shark_fin.glb) — signature Shark's Paradise dorsal fin headband!
    reset_scene()
    m_shk = _clay_mat("SharkSlate", "#4C6A88", rough=0.82)
    m_shk2 = _clay_mat("SharkDark", "#334A63", rough=0.84)
    # Build swept dorsal shark fin mesh cleanly via bmesh
    bm = bmesh.new()
    fin_pts = [
        ( 0.00, -0.16, 0.02),  # front base
        ( 0.00, -0.04, 0.22),  # mid leading edge
        ( 0.00,  0.14, 0.34),  # swept back tip!
        ( 0.00,  0.08, 0.14),  # rear curve notch
        ( 0.00,  0.16, 0.02),  # rear base
    ]
    half_t = [0.036, 0.024, 0.010, 0.020, 0.032]
    lv = [bm.verts.new((-t, y, z)) for (_, y, z), t in zip(fin_pts, half_t)]
    rv = [bm.verts.new(( t, y, z)) for (_, y, z), t in zip(fin_pts, half_t)]
    bm.faces.new(lv)
    bm.faces.new(list(reversed(rv)))
    for i in range(len(fin_pts)):
        ni = (i + 1) % len(fin_pts)
        bm.faces.new((lv[i], rv[i], rv[ni], lv[ni]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    fmesh = bpy.data.meshes.new("SharkFinMesh")
    bm.to_mesh(fmesh)
    bm.free()
    _set_flat(fmesh, True)
    fin = bpy.data.objects.new("SharkFinMesh", fmesh)
    fin.data.materials.append(m_shk)
    bpy.context.scene.collection.objects.link(fin)

    parts = [
        cylinder("Band", radius=0.268, radius2=0.258, depth=0.068, vertices=12, loc=(0, 0, -0.012), bevel=0.012, material=m_shk2),
        fin,
    ]
    _finalize_cosmetic(parts, "SharkFin")
    export_glb(os.path.join(out_dir, "hat_shark_fin.glb"))

    # 10. Casino Visor (hat_visor.glb) — classic green casino dealer sun visor
    reset_scene()
    m_vgrn = _clay_mat("VisorEmerald", "#1CA65C", rough=0.45)
    m_vwht = _clay_mat("VisorBand", "#F4F5F8", rough=0.82)
    m_vtrm = _clay_mat("VisorTrim", "#192028", rough=0.80)
    parts = [
        cylinder("HeadBand", radius=0.274, radius2=0.266, depth=0.072, vertices=12, loc=(0, 0, -0.020), bevel=0.010, material=m_vwht),
        rounded_box("Brim", size=(0.36, 0.27, 0.026), loc=(0, -0.265, -0.046), rot=(0.28, 0, 0), bevel_ratio=0.30, segments=1, material=m_vgrn),
        rounded_box("BrimRim", size=(0.37, 0.026, 0.032), loc=(0, -0.390, -0.080), rot=(0.28, 0, 0), bevel_ratio=0.25, segments=1, material=m_vtrm),
    ]
    _finalize_cosmetic(parts, "Visor")
    export_glb(os.path.join(out_dir, "hat_visor.glb"))

    # 11. Baseball Cap (hat_cap.glb) — preserved for Phase 1 / style_preview compatibility
    reset_scene()
    m_cap = _clay_mat("CapBlue", "#2B6CE0", rough=0.84)
    m_vis = _clay_mat("CapVisor", "#1D4BA3", rough=0.82)
    m_btn = _clay_mat("CapBtn", "#FFD23F", rough=0.60)
    parts = [
        faceted_sphere("Dome", radius=0.270, loc=(0, 0, 0.015), scale=(1.02, 1.04, 0.72), subdivisions=2, material=m_cap),
        rounded_box("Visor", size=(0.31, 0.24, 0.028), loc=(0, -0.23, -0.022), rot=(0.14, 0, 0), bevel_ratio=0.30, segments=1, material=m_vis),
        faceted_sphere("TopBtn", radius=0.030, loc=(0, 0, 0.215), subdivisions=1, material=m_btn),
    ]
    _finalize_cosmetic(parts, "Cap")
    export_glb(os.path.join(out_dir, "hat_cap.glb"))


# =====================================================================
# 2. OUTFITS (7 Draped 12-Sided Conical Shells leaving bare tumbler bottom!)
# Seated at OutfitAnchor (0, 0, 0.00) relative to Torso
# =====================================================================

def build_outfits(out_dir: str):
    # 1. Tuxedo Vest (outfit_tux_vest.glb) — charcoal vest + crisp white V-shirt + 2 buttons
    reset_scene()
    m_vest = _clay_mat("TuxCharcoal", "#24222D", rough=0.86)
    m_shrt = _clay_mat("TuxWhite", "#F4F4F8", rough=0.85)
    m_btn = _clay_mat("TuxBtn", "#100E16", rough=0.68)
    parts = [
        _build_conical_shell("VestShell", m_vest, z_min=0.185, z_max=0.935, radial_offset=0.018),
        # White V-shirt front wedge sitting cleanly on upper chest (-Y)
        rounded_box("ShirtFront", size=(0.145, 0.040, 0.27), loc=(0, -0.196, 0.765), rot=(0.20, 0, 0), bevel_ratio=0.18, segments=1, material=m_shrt),
        # Left & right angled lapels framing the V
        rounded_box("LapelL", size=(0.068, 0.034, 0.30), loc=(-0.072, -0.212, 0.760), rot=(0.20, -0.26, -0.12), bevel_ratio=0.22, segments=1, material=m_vest),
        rounded_box("LapelR", size=(0.068, 0.034, 0.30), loc=( 0.072, -0.212, 0.760), rot=(0.20,  0.26,  0.12), bevel_ratio=0.22, segments=1, material=m_vest),
        faceted_sphere("Btn1", radius=0.022, loc=(0, -0.252, 0.525), subdivisions=1, material=m_btn),
        faceted_sphere("Btn2", radius=0.022, loc=(0, -0.268, 0.395), subdivisions=1, material=m_btn),
    ]
    _finalize_cosmetic(parts, "OutfitTuxVest")
    export_glb(os.path.join(out_dir, "outfit_tux_vest.glb"))

    # 2. Star Tunic (outfit_star_tunic.glb) — deep navy tunic + yellow collar V-trim + gold star (ss_7!)
    reset_scene()
    m_navy = _clay_mat("TunicNavy", "#24345A", rough=0.86)
    m_yel = _clay_mat("TunicYellow", "#F4C430", rough=0.80)
    parts = [
        _build_conical_shell("TunicShell", m_navy, z_min=0.185, z_max=0.935, radial_offset=0.018),
        # Yellow collar ring & bottom trim ring
        cylinder("CollarTrim", radius=0.186, radius2=0.176, depth=0.044, vertices=12, loc=(0, 0, 0.910), material=m_yel),
        cylinder("HemTrim", radius=0.292, radius2=0.296, depth=0.042, vertices=12, loc=(0, 0, 0.205), material=m_yel),
        # Bold golden 5-point star on chest
        _build_star_emblem("ChestStar", outer_r=0.095, inner_r=0.044, thickness=0.026, loc=(0, -0.242, 0.565), rot=(0.18, 0, 0), material=m_yel),
    ]
    _finalize_cosmetic(parts, "OutfitStarTunic")
    export_glb(os.path.join(out_dir, "outfit_star_tunic.glb"))

    # 3. Suit Jacket (outfit_suit_jacket.glb) — open slate coat + white shirt + bold blue tie (ss_12!)
    reset_scene()
    m_coat = _clay_mat("SuitSlate", "#343B4A", rough=0.86)
    m_shrt = _clay_mat("SuitShirt", "#F4F6FA", rough=0.84)
    m_tie = _clay_mat("SuitTieBlue", "#2B78E4", rough=0.78)
    parts = [
        # Inner white shirt shell
        _build_conical_shell("ShirtInner", m_shrt, z_min=0.205, z_max=0.935, radial_offset=0.014),
        # Open-front outer suit jacket shell
        _build_conical_shell("CoatOuter", m_coat, z_min=0.180, z_max=0.928, radial_offset=0.028, front_open_angle=0.42),
        # Bold blue tie down center chest
        rounded_box("TieKnot", size=(0.056, 0.032, 0.056), loc=(0, -0.192, 0.855), rot=(0.20, 0, 0), bevel_ratio=0.25, segments=1, material=m_tie),
        rounded_box("TieBlade", size=(0.068, 0.026, 0.34), loc=(0, -0.236, 0.640), rot=(0.18, 0, 0), bevel_ratio=0.22, segments=1, material=m_tie),
        # Collar lapels
        rounded_box("LapelL", size=(0.064, 0.032, 0.24), loc=(-0.105, -0.205, 0.785), rot=(0.18, -0.18, -0.35), bevel_ratio=0.20, segments=1, material=m_coat),
        rounded_box("LapelR", size=(0.064, 0.032, 0.24), loc=( 0.105, -0.205, 0.785), rot=(0.18,  0.18,  0.35), bevel_ratio=0.20, segments=1, material=m_coat),
    ]
    _finalize_cosmetic(parts, "OutfitSuitJacket")
    export_glb(os.path.join(out_dir, "outfit_suit_jacket.glb"))

    # 4. Pirate / Gambler Coat (outfit_pirate_coat.glb) — open crimson coat + gold buttons + purple scarf (ss_13!)
    reset_scene()
    m_red = _clay_mat("PirateCrimson", "#B8293D", rough=0.85)
    m_wht = _clay_mat("PirateShirt", "#EDE8DC", rough=0.86)
    m_gld = _clay_mat("PirateGold", "#F2BD38", rough=0.42, metal=0.50)
    m_prp = _clay_mat("PirateScarf", "#6B3FA0", rough=0.86)
    parts = [
        _build_conical_shell("InnerShirt", m_wht, z_min=0.210, z_max=0.930, radial_offset=0.014),
        _build_conical_shell("CrimsonCoat", m_red, z_min=0.180, z_max=0.925, radial_offset=0.028, flare_bottom=0.022, front_open_angle=0.40),
        # Gold double-breasted buttons
        faceted_sphere("GBtnL1", radius=0.022, loc=(-0.115, -0.222, 0.68), subdivisions=1, material=m_gld),
        faceted_sphere("GBtnR1", radius=0.022, loc=( 0.115, -0.222, 0.68), subdivisions=1, material=m_gld),
        faceted_sphere("GBtnL2", radius=0.022, loc=(-0.128, -0.245, 0.50), subdivisions=1, material=m_gld),
        faceted_sphere("GBtnR2", radius=0.022, loc=( 0.128, -0.245, 0.50), subdivisions=1, material=m_gld),
        # Purple neck scarf
        cylinder("ScarfCollar", radius=0.195, radius2=0.188, depth=0.068, vertices=12, loc=(0, 0, 0.910), bevel=0.015, material=m_prp),
        rounded_box("ScarfTail", size=(0.072, 0.032, 0.19), loc=(0.045, -0.210, 0.790), rot=(0.22, -0.18, 0.12), bevel_ratio=0.25, segments=1, material=m_prp),
    ]
    _finalize_cosmetic(parts, "OutfitPirateCoat")
    export_glb(os.path.join(out_dir, "outfit_pirate_coat.glb"))

    # 5. Mint Cloak / Cape (outfit_cloak.glb) — vibrant mint flared poncho + dark collar mantle (ss_10!)
    reset_scene()
    m_mnt = _clay_mat("CloakMint", "#4EC896", rough=0.86)
    m_drk = _clay_mat("CloakMantle", "#226B52", rough=0.86)
    m_gld = _clay_mat("CloakClasp", "#F2C438", rough=0.38, metal=0.55)
    parts = [
        _build_conical_shell("CloakBody", m_mnt, z_min=0.190, z_max=0.935, radial_offset=0.022, flare_bottom=0.055),
        _build_conical_shell("Mantle", m_drk, z_min=0.660, z_max=0.938, radial_offset=0.034, flare_bottom=0.025),
        faceted_sphere("Clasp", radius=0.036, loc=(0, -0.215, 0.855), scale=(1.1, 0.6, 1.1), subdivisions=1, material=m_gld),
    ]
    _finalize_cosmetic(parts, "OutfitCloak")
    export_glb(os.path.join(out_dir, "outfit_cloak.glb"))

    # 6. Casino Dealer Suit (outfit_dealer.glb) — burgundy/tan dealer vest + crisp shirt + tie (ss_4!)
    reset_scene()
    m_dlr = _clay_mat("DealerBurgundy", "#7B2234", rough=0.85)
    m_shrt = _clay_mat("DealerWhite", "#F8F6F2", rough=0.84)
    m_tie = _clay_mat("DealerBlack", "#1D1B24", rough=0.80)
    m_tag = _clay_mat("DealerBadge", "#F4CA44", rough=0.38, metal=0.55)
    parts = [
        _build_conical_shell("DealerVest", m_dlr, z_min=0.185, z_max=0.935, radial_offset=0.018),
        rounded_box("ShirtV", size=(0.140, 0.038, 0.26), loc=(0, -0.196, 0.770), rot=(0.20, 0, 0), bevel_ratio=0.18, segments=1, material=m_shrt),
        rounded_box("Tie", size=(0.052, 0.026, 0.24), loc=(0, -0.218, 0.750), rot=(0.20, 0, 0), bevel_ratio=0.22, segments=1, material=m_tie),
        rounded_box("NameTag", size=(0.072, 0.018, 0.038), loc=(0.105, -0.228, 0.700), rot=(0.18, 0, 0.35), bevel_ratio=0.20, segments=1, material=m_tag),
    ]
    _finalize_cosmetic(parts, "OutfitDealer")
    export_glb(os.path.join(out_dir, "outfit_dealer.glb"))

    # 7. Retro Arcade Tracksuit (outfit_tracksuit.glb) — vibrant cobalt jacket + white side stripes + zipper
    reset_scene()
    m_trk = _clay_mat("TrackCobalt", "#2D6AE0", rough=0.84)
    m_str = _clay_mat("TrackStripe", "#F5F7FA", rough=0.84)
    m_zip = _clay_mat("TrackZip", "#F5C438", rough=0.40, metal=0.50)
    parts = [
        _build_conical_shell("TrackShell", m_trk, z_min=0.185, z_max=0.935, radial_offset=0.019),
        cylinder("StandCollar", radius=0.184, radius2=0.178, depth=0.055, vertices=12, loc=(0, 0, 0.915), material=m_str),
        # Center gold zipper strip hugging front taper
        rounded_box("Zipper", size=(0.028, 0.024, 0.68), loc=(0, -0.244, 0.555), rot=(0.15, 0, 0), bevel_ratio=0.20, segments=1, material=m_zip),
        # Side white racing stripes hugging the bell taper inward toward top!
        rounded_box("StripeL", size=(0.026, 0.056, 0.66), loc=(-0.252, 0.0, 0.545), rot=(0,  0.15, 0), bevel_ratio=0.20, segments=1, material=m_str),
        rounded_box("StripeR", size=(0.026, 0.056, 0.66), loc=( 0.252, 0.0, 0.545), rot=(0, -0.15, 0), bevel_ratio=0.20, segments=1, material=m_str),
    ]
    _finalize_cosmetic(parts, "OutfitTracksuit")
    export_glb(os.path.join(out_dir, "outfit_tracksuit.glb"))


# =====================================================================
# 3. FACE & NECK ACCESSORIES (7 Spec Accessories + Eyepatch = 8 GLBs)
# FaceAnchor = (0, -0.315, 0.425) local to Head (eye front is ~y=-0.035 local)
# NeckAnchor = (0, -0.175, 0.90) local to Torso
# =====================================================================

def build_accessories(out_dir: str):
    # 1. Monocle (acc_monocle.glb) — gold circular ring over right eye + draping chain (ss_0, ss_15!)
    reset_scene()
    m_gld = _clay_mat("MonocleGold", "#F4C238", rough=0.36, metal=0.60)
    m_gls = _clay_mat("MonocleGlass", "#B8E6FF", rough=0.22, metal=0.10)
    parts = [
        _build_ring_torus("Ring", major_r=0.108, minor_r=0.013, major_seg=14, minor_seg=6, loc=(0.122, -0.058, 0.0), rot=(0, 0, 0.14), material=m_gld),
        # Chain links draping down right cheek
        faceted_sphere("Chain1", radius=0.013, loc=(0.232, -0.032, -0.025), subdivisions=1, material=m_gld),
        faceted_sphere("Chain2", radius=0.013, loc=(0.245, -0.010, -0.075), subdivisions=1, material=m_gld),
        faceted_sphere("Chain3", radius=0.013, loc=(0.248,  0.015, -0.130), subdivisions=1, material=m_gld),
        faceted_sphere("Chain4", radius=0.013, loc=(0.236,  0.042, -0.185), subdivisions=1, material=m_gld),
        faceted_sphere("Chain5", radius=0.013, loc=(0.212,  0.072, -0.235), subdivisions=1, material=m_gld),
        # Tiny highlight glint pill on rim
        rounded_box("Glint", size=(0.036, 0.010, 0.012), loc=(0.165, -0.062, 0.045), rot=(0, 0.65, 0.14), bevel_ratio=0.25, segments=1, material=m_gls),
    ]
    _finalize_cosmetic(parts, "AccMonocle")
    export_glb(os.path.join(out_dir, "acc_monocle.glb"))

    # 2. Handlebar Mustache (acc_mustache.glb) — big dark curly mustache framing coral mouth (ss_0, ss_16!)
    reset_scene()
    m_mst = _clay_mat("MustacheDark", "#2A1F1D", rough=0.86)
    parts = [
        # Center knot just above coral mouth (z = -0.112 relative to FaceAnchor)
        faceted_sphere("MstCenter", radius=0.042, loc=(0.0, -0.046, -0.118), scale=(1.15, 0.72, 0.85), subdivisions=1, material=m_mst),
    ]
    for side in (-1, 1):
        # Sweeping inner wing
        parts.append(rounded_box(
            f"MstWing_{side}", size=(0.125, 0.046, 0.056),
            loc=(side * 0.072, -0.038, -0.128), rot=(0, side * 0.22, side * 0.22),
            bevel_ratio=0.38, segments=1, material=m_mst
        ))
        # Outer upturned handlebar curl
        parts.append(rounded_box(
            f"MstCurl_{side}", size=(0.088, 0.040, 0.044),
            loc=(side * 0.155, -0.015, -0.130), rot=(0, side * -0.58, side * 0.35),
            bevel_ratio=0.40, segments=1, material=m_mst
        ))
        parts.append(faceted_sphere(
            f"MstTip_{side}", radius=0.026, loc=(side * 0.188, 0.002, -0.095),
            subdivisions=1, material=m_mst
        ))
    _finalize_cosmetic(parts, "AccMustache")
    export_glb(os.path.join(out_dir, "acc_mustache.glb"))

    # 3. Round Glasses (acc_round_glasses.glb) — oversized thin black round spectacles (ss_0 pink guy!)
    reset_scene()
    m_frm = _clay_mat("GlassesBlack", "#1A1822", rough=0.72)
    parts = [
        _build_ring_torus("RingL", major_r=0.112, minor_r=0.012, major_seg=14, minor_seg=6, loc=(-0.124, -0.058, 0.0), rot=(0, 0, -0.12), material=m_frm),
        _build_ring_torus("RingR", major_r=0.112, minor_r=0.012, major_seg=14, minor_seg=6, loc=( 0.124, -0.058, 0.0), rot=(0, 0,  0.12), material=m_frm),
        rounded_box("Bridge", size=(0.055, 0.018, 0.018), loc=(0.0, -0.068, 0.015), bevel_ratio=0.25, segments=1, material=m_frm),
        rounded_box("TempleL", size=(0.018, 0.24, 0.018), loc=(-0.242, 0.065, 0.015), rot=(0, 0, -0.16), bevel_ratio=0.25, segments=1, material=m_frm),
        rounded_box("TempleR", size=(0.018, 0.24, 0.018), loc=( 0.242, 0.065, 0.015), rot=(0, 0,  0.16), bevel_ratio=0.25, segments=1, material=m_frm),
    ]
    _finalize_cosmetic(parts, "AccRoundGlasses")
    export_glb(os.path.join(out_dir, "acc_round_glasses.glb"))

    # 4. Cool Shades (acc_shades.glb) — chunky dark sunglasses across both giant eyes
    reset_scene()
    m_frm = _clay_mat("ShadesFrame", "#181620", rough=0.68)
    m_lns = _clay_mat("ShadesLens", "#0C0E18", rough=0.24, metal=0.25)
    m_glt = _clay_mat("ShadesGlint", "#60C5FF", rough=0.25, emit="#60C5FF", emit_strength=0.45)
    parts = [
        rounded_box("TopBar", size=(0.455, 0.032, 0.034), loc=(0.0, -0.068, 0.066), bevel_ratio=0.25, segments=1, material=m_frm),
        rounded_box("LensL", size=(0.195, 0.026, 0.160), loc=(-0.122, -0.066, -0.002), rot=(0, 0, -0.12), bevel_ratio=0.22, segments=1, material=m_lns),
        rounded_box("LensR", size=(0.195, 0.026, 0.160), loc=( 0.122, -0.066, -0.002), rot=(0, 0,  0.12), bevel_ratio=0.22, segments=1, material=m_lns),
        rounded_box("GlintL", size=(0.085, 0.010, 0.018), loc=(-0.140, -0.080, 0.024), rot=(0, 0.55, -0.12), bevel_ratio=0.20, segments=1, material=m_glt),
        rounded_box("GlintR", size=(0.085, 0.010, 0.018), loc=( 0.104, -0.080, 0.024), rot=(0, 0.55,  0.12), bevel_ratio=0.20, segments=1, material=m_glt),
        rounded_box("ArmL", size=(0.022, 0.26, 0.028), loc=(-0.236, 0.062, 0.046), rot=(0, 0, -0.16), bevel_ratio=0.22, segments=1, material=m_frm),
        rounded_box("ArmR", size=(0.022, 0.26, 0.028), loc=( 0.236, 0.062, 0.046), rot=(0, 0,  0.16), bevel_ratio=0.22, segments=1, material=m_frm),
    ]
    _finalize_cosmetic(parts, "AccShades")
    export_glb(os.path.join(out_dir, "acc_shades.glb"))

    # 5. Spiky Party Glasses (acc_party_glasses.glb) — wild neon kaleidoscope rave goggles (ss_12!)
    reset_scene()
    m_mag = _clay_mat("PartyMagenta_Emit", "#FF3B9A", rough=0.45, emit="#FF3B9A", emit_strength=0.45)
    m_cyn = _clay_mat("PartyCyan_Emit", "#2CE8F5", rough=0.45, emit="#2CE8F5", emit_strength=0.45)
    m_yel = _clay_mat("PartyYellow_Emit", "#FFE63B", rough=0.45, emit="#FFE63B", emit_strength=0.40)
    parts = [
        rounded_box("Bridge", size=(0.085, 0.026, 0.032), loc=(0.0, -0.066, 0.005), bevel_ratio=0.25, segments=1, material=m_yel),
        rounded_box("ArmL", size=(0.022, 0.25, 0.026), loc=(-0.245, 0.060, 0.020), rot=(0, 0, -0.16), bevel_ratio=0.22, segments=1, material=m_mag),
        rounded_box("ArmR", size=(0.022, 0.25, 0.026), loc=( 0.245, 0.060, 0.020), rot=(0, 0,  0.16), bevel_ratio=0.22, segments=1, material=m_cyn),
    ]
    for side, m_rim, m_spk in [(-1, m_mag, m_cyn), (1, m_cyn, m_mag)]:
        cx = side * 0.126
        parts.append(_build_ring_torus(
            f"PartyRing_{side}", major_r=0.112, minor_r=0.020, major_seg=10, minor_seg=5,
            loc=(cx, -0.064, 0.0), rot=(0, 0, side * 0.12), material=m_rim
        ))
        # 6 wild outward spikes around each eye ring!
        for k in range(6):
            ang = math.radians(k * 60.0 + 30.0)
            sx = cx + math.cos(ang) * 0.155
            sz = math.sin(ang) * 0.155
            parts.append(cylinder(
                f"Spike_{side}_{k}", radius=0.024, radius2=0.004, depth=0.095, vertices=4,
                loc=(sx, -0.062, sz), rot=(0, -ang + math.pi * 0.5, side * 0.12),
                material=m_yel if (k % 2 == 0) else m_spk
            ))
    _finalize_cosmetic(parts, "AccPartyGlasses")
    export_glb(os.path.join(out_dir, "acc_party_glasses.glb"))

    # 6. Bowtie (acc_bowtie.glb) — chunky 3D crimson faceted bowtie on NeckAnchor (ss_0, ss_4, ss_15!)
    reset_scene()
    m_bow = _clay_mat("BowtieRed", "#D92B3E", rough=0.80)
    m_knt = _clay_mat("BowtieKnot", "#A81D2D", rough=0.82)
    parts = [
        rounded_box("Knot", size=(0.055, 0.044, 0.056), loc=(0, -0.024, 0.0), bevel_ratio=0.30, segments=1, material=m_knt),
        cylinder("WingL", radius=0.068, radius2=0.024, depth=0.115, vertices=4, loc=(-0.068, -0.022, 0.0), rot=(0, math.pi * 0.5, 0.18), material=m_bow),
        cylinder("WingR", radius=0.068, radius2=0.024, depth=0.115, vertices=4, loc=( 0.068, -0.022, 0.0), rot=(0, -math.pi * 0.5, -0.18), material=m_bow),
    ]
    _finalize_cosmetic(parts, "AccBowtie")
    export_glb(os.path.join(out_dir, "acc_bowtie.glb"))

    # 7. Gold Dollar Chain (acc_gold_chain.glb) — chunky gold chain loop + bold $ medallion on NeckAnchor
    reset_scene()
    m_gld = _clay_mat("ChainGold", "#F5C030", rough=0.34, metal=0.65)
    m_dkg = _clay_mat("ChainDarkGold", "#C48A18", rough=0.40, metal=0.55)
    parts = []
    # Necklace links draping around collar (NeckAnchor is at (0, -0.175, 0.90) -> torso center is at (0, +0.175, 0))
    n_links = 14
    for i in range(n_links):
        ang = (2.0 * math.pi * i) / n_links
        ca, sa = math.cos(ang), math.sin(ang)
        # Front links dip lower onto chest (-Y -> sa < 0)
        dip = max(0.0, -sa) * 0.145
        lx = ca * 0.198
        ly = 0.175 + sa * 0.215
        lz = 0.015 - dip
        parts.append(faceted_sphere(f"Link_{i}", radius=0.024, loc=(lx, ly, lz), scale=(1.1, 0.9, 0.9), subdivisions=1, material=m_gld))
    # Big circular gold medallion + raised $ emblem on front chest
    parts.append(cylinder("Medallion", radius=0.072, depth=0.022, vertices=10, loc=(0.0, -0.072, -0.165), rot=(math.pi * 0.5 + 0.18, 0, 0), bevel=0.005, material=m_gld))
    parts.append(rounded_box("DollarBar", size=(0.016, 0.016, 0.095), loc=(0.0, -0.084, -0.165), rot=(0.18, 0, 0), bevel_ratio=0.20, segments=1, material=m_dkg))
    parts.append(rounded_box("DollarTop", size=(0.056, 0.016, 0.020), loc=(0.0, -0.084, -0.135), rot=(0.18, 0, 0), bevel_ratio=0.20, segments=1, material=m_dkg))
    parts.append(rounded_box("DollarMid", size=(0.056, 0.016, 0.020), loc=(0.0, -0.084, -0.165), rot=(0.18, 0, 0), bevel_ratio=0.20, segments=1, material=m_dkg))
    parts.append(rounded_box("DollarBot", size=(0.056, 0.016, 0.020), loc=(0.0, -0.084, -0.195), rot=(0.18, 0, 0), bevel_ratio=0.20, segments=1, material=m_dkg))
    _finalize_cosmetic(parts, "AccGoldChain")
    export_glb(os.path.join(out_dir, "acc_gold_chain.glb"))

    # 8. Eyepatch (eyepatch.glb) — preserved compatibility for IMPLEMENTATION_MAP.md (FaceAnchor)
    reset_scene()
    m_ep = _clay_mat("EyepatchBlack", "#17151E", rough=0.84)
    parts = [
        faceted_sphere("PatchDome", radius=0.112, loc=(-0.122, -0.052, 0.0), scale=(0.98, 0.42, 1.12), subdivisions=1, material=m_ep),
        rounded_box("StrapTop", size=(0.32, 0.022, 0.024), loc=(-0.02, -0.045, 0.095), rot=(0, 0.34, 0), bevel_ratio=0.20, segments=1, material=m_ep),
        rounded_box("StrapSide", size=(0.022, 0.28, 0.024), loc=(-0.242, 0.075, 0.020), rot=(0, 0, -0.15), bevel_ratio=0.20, segments=1, material=m_ep),
    ]
    _finalize_cosmetic(parts, "Eyepatch")
    export_glb(os.path.join(out_dir, "eyepatch.glb"))


def build(out_dir: str):
    build_hats(out_dir)
    build_outfits(out_dir)
    build_accessories(out_dir)
    print(f"[m_cosmetics] Exported 11 hats + 7 outfits + 8 accessories into {out_dir}")


def _parse_out_dir():
    argv = sys.argv
    if "--" in argv:
        rest = argv[argv.index("--") + 1:]
        for i, tok in enumerate(rest):
            if tok == "--out" and i + 1 < len(rest):
                return os.path.abspath(rest[i + 1])
    return os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", "game", "assets", "models"))


if __name__ == "__main__":
    build(_parse_out_dir())
