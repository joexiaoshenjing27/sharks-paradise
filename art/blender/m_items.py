import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    faceted_sphere, join_objects, export_glb, _link_obj, _set_flat
)


def _poly_torus(name: str, major_r: float, minor_r: float, major_seg: int = 10, minor_seg: int = 4,
                loc=(0, 0, 0), rot=(0, 0, 0), arc: float = math.tau, material=None, parent=None):
    """Ultra-lean low-poly faceted torus or handle arc."""
    bm = bmesh.new()
    full = abs(arc - math.tau) < 1e-4
    ring_count = major_seg if full else major_seg + 1
    rings = []
    for i in range(ring_count):
        a = (i / major_seg) * arc
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(minor_seg):
            b = (j / minor_seg) * math.tau
            cb, sb = math.cos(b), math.sin(b)
            r = major_r + minor_r * cb
            v = bm.verts.new((r * ca, r * sa, minor_r * sb))
            ring.append(v)
        rings.append(ring)
    for i in range(major_seg):
        r0 = rings[i]
        r1 = rings[(i + 1) % ring_count]
        for j in range(minor_seg):
            jn = (j + 1) % minor_seg
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    if not full:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, True)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    if material is not None:
        obj.data.materials.append(material)
    return _link_obj(obj, parent)


def _box(name: str, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel: float = 0.0, material=None, parent=None):
    return rounded_box(name, size, loc=loc, rot=rot, bevel_ratio=bevel, segments=1, material=material, flat=True, parent=parent)


def _cone(name: str, r1: float, r2: float, depth: float, verts: int = 6,
          loc=(0, 0, 0), rot=(0, 0, 0), material=None, parent=None):
    return cylinder(name, radius=r1, radius2=r2, depth=depth, vertices=verts, loc=loc, rot=rot, material=material, flat=True, parent=parent)


def _ground_and_verify(obj, item_id: str, out_dir: str):
    """Ground mesh cleanly so min Z == 0, check tris <= 300 & mats <= 3, export GLB."""
    bpy.context.view_layer.update()
    bbox = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    min_z = min(v.z for v in bbox)
    if abs(min_z) > 1e-4:
        obj.location.z -= min_z
        bpy.context.view_layer.update()

    mesh = obj.data
    mesh.calc_loop_triangles()
    tri_count = len(mesh.loop_triangles)
    mat_count = len(mesh.materials)
    filepath = os.path.join(out_dir, f"item_{item_id}.glb")
    export_glb(filepath)
    print(f"  [ITEM] {item_id}: {tri_count} tris, {mat_count} mats")
    if tri_count > 300:
        raise RuntimeError(f"Item {item_id} exceeded 300 tris: {tri_count}")
    if mat_count > 3:
        raise RuntimeError(f"Item {item_id} exceeded 3 mats: {mat_count}")


# 1. ANGEL'S REEL — Pearly white & gold mini slot drum with angel wings and glowing halo
def build_angels_reel(out_dir: str):
    reset_scene()
    m_pearl = mat("AngelPearl", "#F8FAFC", rough=0.45)
    m_gold = mat("AngelGold", "#F5C542", rough=0.30, metal=0.75)
    m_halo = mat("AngelHalo_Emit", "#FEF08A", rough=0.25, emit="#FDE047", emit_strength=1.6)
    parts = [
        _cone("Base", 0.13, 0.10, 0.045, 8, loc=(0, 0, 0.0225), material=m_pearl),
        _cone("Stem", 0.045, 0.032, 0.07, 6, loc=(0, 0, 0.075), material=m_gold),
        _box("Cross", (0.20, 0.045, 0.026), loc=(0, 0, 0.115), material=m_gold),
        _box("ArmL", (0.024, 0.042, 0.11), loc=(-0.09, 0, 0.17), material=m_gold),
        _box("ArmR", (0.024, 0.042, 0.11), loc=(0.09, 0, 0.17), material=m_gold),
        # Spinning drum along X
        _cone("Drum", 0.078, 0.078, 0.145, 8, loc=(0, 0, 0.195), rot=(0, math.pi * 0.5, 0), material=m_pearl),
        # Angel wings (2 sculpted tapered feathers per side)
        _box("WingL1", (0.11, 0.020, 0.048), loc=(-0.145, 0.015, 0.235), rot=(0, -0.45, 0), material=m_pearl),
        _box("WingL2", (0.095, 0.018, 0.036), loc=(-0.140, 0.015, 0.185), rot=(0, -0.10, 0), material=m_pearl),
        _box("WingR1", (0.11, 0.020, 0.048), loc=(0.145, 0.015, 0.235), rot=(0, 0.45, 0), material=m_pearl),
        _box("WingR2", (0.095, 0.018, 0.036), loc=(0.140, 0.015, 0.185), rot=(0, 0.10, 0), material=m_pearl),
        # Floating emissive halo
        _poly_torus("Halo", 0.072, 0.012, major_seg=8, minor_seg=4, loc=(0, 0, 0.325), material=m_halo),
    ]
    obj = join_objects(parts, "ItemAngelsReel")
    _ground_and_verify(obj, "angels_reel", out_dir)


# 2. DEVIL'S REEL — Hexagonal dark-iron & crimson drum with curved horns, bat fins & glowing ruby
def build_devils_reel(out_dir: str):
    reset_scene()
    m_iron = mat("DevilIron", "#1F2937", rough=0.45, metal=0.65)
    m_crimson = mat("DevilCrimson", "#DC2626", rough=0.42, metal=0.15)
    m_ruby = mat("DevilRuby_Emit", "#F97316", rough=0.25, emit="#EF4444", emit_strength=1.6)
    parts = [
        _cone("Base", 0.14, 0.11, 0.05, 6, loc=(0, 0, 0.025), material=m_iron),
        _cone("Stem", 0.05, 0.038, 0.07, 6, loc=(0, 0, 0.08), material=m_iron),
        _box("Cross", (0.21, 0.05, 0.028), loc=(0, 0, 0.118), material=m_iron),
        _box("SideL", (0.024, 0.046, 0.12), loc=(-0.095, 0, 0.175), material=m_crimson),
        _box("SideR", (0.024, 0.046, 0.12), loc=(0.095, 0, 0.175), material=m_crimson),
        _cone("Drum", 0.080, 0.080, 0.145, 8, loc=(0, 0, 0.198), rot=(0, math.pi * 0.5, 0), material=m_crimson),
        # Curved devil horns
        _cone("HornL1", 0.024, 0.014, 0.08, 5, loc=(-0.085, 0, 0.27), rot=(0, -0.45, 0), material=m_iron),
        _cone("HornL2", 0.015, 0.002, 0.07, 5, loc=(-0.105, 0, 0.33), rot=(0, 0.25, 0), material=m_crimson),
        _cone("HornR1", 0.024, 0.014, 0.08, 5, loc=(0.085, 0, 0.27), rot=(0, 0.45, 0), material=m_iron),
        _cone("HornR2", 0.015, 0.002, 0.07, 5, loc=(0.105, 0, 0.33), rot=(0, -0.25, 0), material=m_crimson),
        # Jagged bat-wing fins
        _cone("FinL", 0.045, 0.004, 0.11, 4, loc=(-0.15, 0.01, 0.19), rot=(0, -1.35, 0), material=m_crimson),
        _cone("FinR", 0.045, 0.004, 0.11, 4, loc=(0.15, 0.01, 0.19), rot=(0, 1.35, 0), material=m_crimson),
        # Glowing ruby crystal
        _cone("JewelTop", 0.024, 0.002, 0.032, 4, loc=(0, -0.05, 0.305), material=m_ruby),
        _cone("JewelBot", 0.002, 0.024, 0.032, 4, loc=(0, -0.05, 0.273), material=m_ruby),
    ]
    obj = join_objects(parts, "ItemDevilsReel")
    _ground_and_verify(obj, "devils_reel", out_dir)


# 3. TASER — Tactical yellow & gunmetal stun-gun with twin steel prongs & cyan electric arc
def build_taser(out_dir: str):
    reset_scene()
    m_yellow = mat("TaserYellow", "#FACC15", rough=0.44)
    m_dark = mat("TaserDark", "#1E293B", rough=0.58, metal=0.25)
    m_arc = mat("TaserArc_Emit", "#38BDF8", rough=0.20, emit="#38BDF8", emit_strength=1.9)
    # Oriented with front pointing -Y (Godot +Z)
    parts = [
        _box("Grip", (0.064, 0.078, 0.15), loc=(0, 0.055, 0.075), rot=(0.24, 0, 0), bevel=0.10, material=m_dark),
        _box("GripBase", (0.074, 0.092, 0.024), loc=(0, 0.072, 0.012), material=m_yellow),
        _box("Chassis", (0.088, 0.23, 0.092), loc=(0, -0.01, 0.172), bevel=0.10, material=m_yellow),
        _box("TopSlide", (0.072, 0.21, 0.026), loc=(0, -0.008, 0.222), material=m_dark),
        _box("Muzzle", (0.080, 0.034, 0.080), loc=(0, -0.132, 0.172), material=m_dark),
        _box("Guard", (0.024, 0.068, 0.052), loc=(0, -0.02, 0.112), material=m_dark),
        _box("SideLedL", (0.008, 0.10, 0.020), loc=(-0.046, 0.01, 0.180), material=m_arc),
        _box("SideLedR", (0.008, 0.10, 0.020), loc=(0.046, 0.01, 0.180), material=m_arc),
        # Twin prongs + cyan electric arc
        _cone("ProngL", 0.008, 0.006, 0.075, 5, loc=(-0.024, -0.182, 0.175), rot=(math.pi * 0.5, 0, 0), material=m_dark),
        _cone("ProngR", 0.008, 0.006, 0.075, 5, loc=(0.024, -0.182, 0.175), rot=(math.pi * 0.5, 0, 0), material=m_dark),
        _box("Spark1", (0.028, 0.010, 0.010), loc=(-0.012, -0.205, 0.182), rot=(0, 0.35, 0), material=m_arc),
        _box("Spark2", (0.028, 0.010, 0.010), loc=(0.012, -0.205, 0.174), rot=(0, -0.35, 0), material=m_arc),
    ]
    obj = join_objects(parts, "ItemTaser")
    _ground_and_verify(obj, "taser", out_dir)


# 4. MYSTERY BOX — Beveled purple gift box with overhanging lid, gold ribbons, 4-loop bow & ? badges
def build_mystery_box(out_dir: str):
    reset_scene()
    m_purple = mat("MysteryPurple", "#9333EA", rough=0.45)
    m_gold = mat("MysteryGold", "#FACC15", rough=0.28, metal=0.75)
    m_glow = mat("MysteryGlow_Emit", "#FEF08A", rough=0.25, emit="#FDE047", emit_strength=1.5)
    parts = [
        _box("Body", (0.23, 0.23, 0.19), loc=(0, 0, 0.095), bevel=0.08, material=m_purple),
        _box("Lid", (0.255, 0.255, 0.056), loc=(0, 0, 0.208), bevel=0.08, material=m_purple),
        _box("RibX", (0.264, 0.042, 0.242), loc=(0, 0, 0.121), material=m_gold),
        _box("RibY", (0.042, 0.264, 0.242), loc=(0, 0, 0.121), material=m_gold),
        _box("Knot", (0.046, 0.046, 0.038), loc=(0, 0, 0.250), material=m_gold),
        # 4 sculpted bow loops
        _box("Bow1", (0.075, 0.028, 0.036), loc=(0.045, 0.045, 0.268), rot=(0.25, -0.25, math.pi * 0.25), material=m_gold),
        _box("Bow2", (0.075, 0.028, 0.036), loc=(-0.045, 0.045, 0.268), rot=(0.25, 0.25, -math.pi * 0.25), material=m_gold),
        _box("Bow3", (0.075, 0.028, 0.036), loc=(0.045, -0.045, 0.268), rot=(-0.25, -0.25, -math.pi * 0.25), material=m_gold),
        _box("Bow4", (0.075, 0.028, 0.036), loc=(-0.045, -0.045, 0.268), rot=(-0.25, 0.25, math.pi * 0.25), material=m_gold),
        # Glowing front & back '?' medallion studs
        _cone("BadgeF", 0.052, 0.052, 0.016, 8, loc=(0, -0.122, 0.105), rot=(math.pi * 0.5, 0, 0), material=m_glow),
        _cone("BadgeB", 0.052, 0.052, 0.016, 8, loc=(0, 0.122, 0.105), rot=(math.pi * 0.5, 0, 0), material=m_glow),
    ]
    obj = join_objects(parts, "ItemMysteryBox")
    _ground_and_verify(obj, "mystery_box", out_dir)


# 5. GOLDEN CHIP — Oversized gleaming gold casino chip with crimson edge stripes & '$' center on navy cradle
def build_golden_chip(out_dir: str):
    reset_scene()
    m_gold = mat("ChipGold_Emit", "#F5C542", rough=0.22, metal=0.88, emit="#B45309", emit_strength=0.45)
    m_red = mat("ChipCrimson", "#B91C1C", rough=0.40)
    m_navy = mat("ChipStand", "#1E1B4B", rough=0.82)
    parts = [
        _box("Stand", (0.18, 0.11, 0.036), loc=(0, 0, 0.018), bevel=0.08, material=m_navy),
        _box("BackRest", (0.13, 0.024, 0.072), loc=(0, 0.036, 0.054), rot=(0.22, 0, 0), material=m_navy),
        # Upright giant coin
        _cone("Coin", 0.145, 0.145, 0.034, 12, loc=(0, -0.005, 0.175), rot=(math.pi * 0.5 - 0.14, 0, 0), material=m_gold),
        # Center embossed medallion disc
        _cone("Center", 0.082, 0.082, 0.040, 10, loc=(0, -0.005, 0.175), rot=(math.pi * 0.5 - 0.14, 0, 0), material=m_red),
        # Embossed '$' vertical & S bars
        _box("DollarV", (0.014, 0.048, 0.095), loc=(0, -0.005, 0.175), rot=(-0.14, 0, 0), material=m_gold),
        _box("DollarH1", (0.056, 0.048, 0.016), loc=(0, -0.009, 0.205), rot=(-0.14, 0, 0), material=m_gold),
        _box("DollarH2", (0.056, 0.048, 0.016), loc=(0, -0.005, 0.175), rot=(-0.14, 0, 0), material=m_gold),
        _box("DollarH3", (0.056, 0.048, 0.016), loc=(0, -0.001, 0.145), rot=(-0.14, 0, 0), material=m_gold),
    ]
    # 6 crimson rim edge stripes
    for i in range(6):
        a = (i / 6.0) * math.tau
        sx = math.cos(a) * 0.136
        sz = 0.175 + math.sin(a) * 0.136
        parts.append(_box(f"Stripe{i}", (0.026, 0.040, 0.024), loc=(sx, -0.005, sz), rot=(-0.14, a, 0), material=m_red))
    obj = join_objects(parts, "ItemGoldenChip")
    _ground_and_verify(obj, "golden_chip", out_dir)


# 6. QUOTA GUN — Retro sci-fi bright-orange & gunmetal raygun with cooling fins & glowing green cash core
def build_quota_gun(out_dir: str):
    reset_scene()
    m_orange = mat("QuotaOrange", "#F97316", rough=0.40)
    m_metal = mat("QuotaGunmetal", "#334155", rough=0.35, metal=0.78)
    m_core = mat("QuotaCash_Emit", "#22C55E", rough=0.22, emit="#22C55E", emit_strength=1.6)
    parts = [
        _box("Grip", (0.062, 0.075, 0.142), loc=(0, 0.068, 0.072), rot=(0.28, 0, 0), bevel=0.08, material=m_metal),
        _box("Receiver", (0.084, 0.185, 0.090), loc=(0, 0.01, 0.172), bevel=0.08, material=m_orange),
        _cone("Barrel", 0.036, 0.030, 0.155, 8, loc=(0, -0.14, 0.176), rot=(math.pi * 0.5, 0, 0), material=m_metal),
        # 2 cooling rings + flared raygun muzzle
        _cone("Ring1", 0.048, 0.048, 0.016, 8, loc=(0, -0.115, 0.176), rot=(math.pi * 0.5, 0, 0), material=m_orange),
        _cone("Ring2", 0.044, 0.044, 0.016, 8, loc=(0, -0.165, 0.176), rot=(math.pi * 0.5, 0, 0), material=m_orange),
        _cone("Muzzle", 0.030, 0.048, 0.042, 8, loc=(0, -0.225, 0.176), rot=(math.pi * 0.5, 0, 0), material=m_orange),
        _cone("MuzzleGlow", 0.032, 0.032, 0.012, 8, loc=(0, -0.246, 0.176), rot=(math.pi * 0.5, 0, 0), material=m_core),
        # Glowing green energy core on top
        _cone("Core", 0.026, 0.026, 0.11, 8, loc=(0, 0.005, 0.232), rot=(math.pi * 0.5, 0, 0), material=m_core),
        _box("Trigger", (0.022, 0.062, 0.044), loc=(0, -0.005, 0.112), material=m_metal),
    ]
    obj = join_objects(parts, "ItemQuotaGun")
    _ground_and_verify(obj, "quota_gun", out_dir)


# 7. DRINK — Gold-rimmed frothy beer stein with glowing emerald brew, chunky handle & foam crown
def build_drink(out_dir: str):
    reset_scene()
    m_gold = mat("DrinkGold", "#EAB308", rough=0.30, metal=0.78)
    m_brew = mat("DrinkBrew_Emit", "#22C55E", rough=0.28, emit="#16A34A", emit_strength=0.95)
    m_foam = mat("DrinkFoam", "#FEFCE8", rough=0.85)
    parts = [
        _cone("Base", 0.105, 0.095, 0.034, 10, loc=(0, 0, 0.017), material=m_gold),
        _cone("Mug", 0.088, 0.094, 0.22, 10, loc=(0, 0, 0.144), material=m_brew),
        _cone("Rim", 0.098, 0.098, 0.020, 10, loc=(0, 0, 0.258), material=m_gold),
        # Chunky C-handle on +X
        _box("HandleTop", (0.065, 0.028, 0.024), loc=(0.118, 0, 0.215), material=m_gold),
        _box("HandleVert", (0.026, 0.028, 0.145), loc=(0.142, 0, 0.152), material=m_gold),
        _box("HandleBot", (0.065, 0.028, 0.024), loc=(0.118, 0, 0.090), material=m_gold),
        # Bubbling foam crown (low-poly chunks)
        _cone("FoamMain", 0.092, 0.072, 0.055, 8, loc=(0, 0, 0.292), material=m_foam),
        _box("FoamPuff1", (0.068, 0.068, 0.056), loc=(-0.035, -0.025, 0.305), rot=(0.2, 0.2, 0.3), material=m_foam),
        _box("FoamPuff2", (0.062, 0.062, 0.052), loc=(0.042, 0.022, 0.300), rot=(-0.2, -0.1, 0.5), material=m_foam),
        _box("FoamDrip", (0.038, 0.034, 0.068), loc=(-0.062, -0.068, 0.242), material=m_foam),
        # Front badge plaque
        _box("Label", (0.088, 0.020, 0.078), loc=(0, -0.092, 0.145), material=m_foam),
    ]
    obj = join_objects(parts, "ItemDrink")
    _ground_and_verify(obj, "drink", out_dir)


# 8. TIME MACHINE — Brass & cobalt pocket chronometer with glowing cyan dial, clock hands & coils
def build_time_machine(out_dir: str):
    reset_scene()
    m_brass = mat("TimeBrass", "#D99B26", rough=0.28, metal=0.84)
    m_cobalt = mat("TimeCobalt", "#1D4ED8", rough=0.40, metal=0.30)
    m_cyan = mat("TimeCyan_Emit", "#38BDF8", rough=0.18, emit="#38BDF8", emit_strength=1.6)
    parts = [
        _cone("Base", 0.13, 0.105, 0.036, 8, loc=(0, 0, 0.018), material=m_cobalt),
        _box("Strut", (0.058, 0.058, 0.065), loc=(0, 0, 0.062), material=m_brass),
        # Main round brass casing facing -Y
        _cone("Body", 0.125, 0.125, 0.070, 12, loc=(0, 0, 0.195), rot=(math.pi * 0.5, 0, 0), material=m_brass),
        # Glowing cyan clock dial
        _cone("Dial", 0.102, 0.102, 0.014, 10, loc=(0, -0.035, 0.195), rot=(math.pi * 0.5, 0, 0), material=m_cyan),
        # Clock hands
        _box("HourHand", (0.014, 0.012, 0.056), loc=(0, -0.044, 0.218), material=m_cobalt),
        _box("MinHand", (0.072, 0.012, 0.012), loc=(0.028, -0.044, 0.195), rot=(0, 0.35, 0), material=m_brass),
        # Stopwatch crown + ring
        _cone("Crown", 0.022, 0.022, 0.040, 6, loc=(0, 0, 0.335), material=m_brass),
        _box("CrownTop", (0.054, 0.018, 0.018), loc=(0, 0, 0.362), material=m_brass),
        # Twin temporal coils + glowing orbs
        _cone("CoilL", 0.018, 0.014, 0.072, 6, loc=(-0.105, 0, 0.295), rot=(0, -0.48, 0), material=m_cobalt),
        _cone("CoilR", 0.018, 0.014, 0.072, 6, loc=(0.105, 0, 0.295), rot=(0, 0.48, 0), material=m_cobalt),
        _box("OrbL", (0.032, 0.032, 0.032), loc=(-0.128, 0, 0.335), rot=(0.4, 0.4, 0.4), material=m_cyan),
        _box("OrbR", (0.032, 0.032, 0.032), loc=(0.128, 0, 0.335), rot=(0.4, 0.4, 0.4), material=m_cyan),
    ]
    obj = join_objects(parts, "ItemTimeMachine")
    _ground_and_verify(obj, "time_machine", out_dir)


# 9. CAMERA — Chunky retro silver & black-leather SLR camera with protruding blue-glass lens & flash
def build_camera(out_dir: str):
    reset_scene()
    m_dark = mat("CamLeather", "#1F2937", rough=0.78)
    m_silver = mat("CamSilver", "#D1D5DB", rough=0.28, metal=0.80)
    m_glow = mat("CamFlash_Emit", "#38BDF8", rough=0.18, emit="#38BDF8", emit_strength=1.4)
    parts = [
        _box("Body", (0.275, 0.122, 0.165), loc=(0, 0, 0.0825), bevel=0.08, material=m_dark),
        _box("TopPlate", (0.280, 0.126, 0.048), loc=(0, 0, 0.168), bevel=0.06, material=m_silver),
        _box("Prism", (0.110, 0.102, 0.052), loc=(0, 0.005, 0.208), bevel=0.08, material=m_silver),
        # Protruding lens facing -Y
        _cone("LensOut", 0.068, 0.064, 0.056, 10, loc=(0, -0.082, 0.095), rot=(math.pi * 0.5, 0, 0), material=m_dark),
        _cone("LensRing", 0.068, 0.068, 0.014, 10, loc=(0, -0.108, 0.095), rot=(math.pi * 0.5, 0, 0), material=m_silver),
        _cone("LensIn", 0.052, 0.048, 0.026, 10, loc=(0, -0.122, 0.095), rot=(math.pi * 0.5, 0, 0), material=m_glow),
        # Flash window, shutter button, dial
        _box("Flash", (0.060, 0.018, 0.034), loc=(0.085, -0.064, 0.168), material=m_glow),
        _cone("Shutter", 0.018, 0.018, 0.024, 6, loc=(-0.092, -0.015, 0.202), material=m_dark),
        _cone("Dial", 0.022, 0.022, 0.024, 6, loc=(0.095, 0.015, 0.202), material=m_silver),
    ]
    obj = join_objects(parts, "ItemCamera")
    _ground_and_verify(obj, "camera", out_dir)


# 10. MICROPHONE — Vintage lounge-singer chrome ball mic with hot-pink handle & glowing collar
def build_microphone(out_dir: str):
    reset_scene()
    m_dark = mat("MicBase", "#1E293B", rough=0.50, metal=0.35)
    m_pink = mat("MicPink_Emit", "#EC4899", rough=0.32, emit="#F472B6", emit_strength=0.65)
    m_chrome = mat("MicChrome", "#E2E8F0", rough=0.20, metal=0.88)
    parts = [
        _cone("StandBase", 0.102, 0.086, 0.026, 10, loc=(0, 0, 0.013), material=m_dark),
        _cone("CollarBase", 0.044, 0.030, 0.028, 8, loc=(0, 0, 0.038), material=m_chrome),
        # Tapered handle
        _cone("Handle", 0.022, 0.034, 0.175, 8, loc=(0, -0.012, 0.132), rot=(-0.12, 0, 0), material=m_pink),
        _box("Switch", (0.014, 0.016, 0.032), loc=(0, -0.036, 0.135), rot=(-0.12, 0, 0), material=m_dark),
        _cone("GlowCollar", 0.038, 0.038, 0.018, 8, loc=(0, -0.022, 0.222), rot=(-0.12, 0, 0), material=m_pink),
        # Bulbous chrome mic grille head
        faceted_sphere("Head", radius=0.068, loc=(0, -0.030, 0.285), scale=(1.0, 1.0, 1.12), subdivisions=1, material=m_chrome),
        _cone("EqBand", 0.072, 0.072, 0.016, 10, loc=(0, -0.030, 0.285), rot=(-0.12, 0, 0), material=m_dark),
    ]
    obj = join_objects(parts, "ItemMicrophone")
    _ground_and_verify(obj, "microphone", out_dir)


# 11. HOLY STATUE — Sacred marble & gold moai/idol statuette on stepped plinth with glowing eyes & halo
def build_holy_statue(out_dir: str):
    reset_scene()
    m_marble = mat("StatueMarble", "#FEF9C3", rough=0.45)
    m_gold = mat("StatueGold", "#F5C542", rough=0.26, metal=0.84)
    m_glow = mat("StatueHalo_Emit", "#FEF08A", rough=0.18, emit="#FDE047", emit_strength=1.7)
    parts = [
        _box("Step1", (0.22, 0.20, 0.038), loc=(0, 0, 0.019), material=m_gold),
        _box("Step2", (0.175, 0.16, 0.032), loc=(0, 0, 0.052), material=m_marble),
        _cone("Robe", 0.086, 0.060, 0.155, 8, loc=(0, 0, 0.145), material=m_marble),
        _cone("Sash", 0.078, 0.078, 0.022, 8, loc=(0, 0, 0.145), material=m_gold),
        # Moai/idol head facing -Y
        _box("Head", (0.105, 0.095, 0.125), loc=(0, 0, 0.275), bevel=0.14, material=m_gold),
        _box("Brow", (0.096, 0.032, 0.020), loc=(0, -0.044, 0.305), material=m_gold),
        _box("Nose", (0.024, 0.028, 0.046), loc=(0, -0.048, 0.275), material=m_gold),
        _box("EyeL", (0.018, 0.018, 0.018), loc=(-0.026, -0.048, 0.288), material=m_glow),
        _box("EyeR", (0.018, 0.018, 0.018), loc=(0.026, -0.048, 0.288), material=m_glow),
        # Folded prayer arms
        _box("ArmL", (0.032, 0.032, 0.075), loc=(-0.048, -0.040, 0.165), rot=(0.45, 0.55, 0), material=m_marble),
        _box("ArmR", (0.032, 0.032, 0.075), loc=(0.048, -0.040, 0.165), rot=(0.45, -0.55, 0), material=m_marble),
        # Floating radiant halo
        _poly_torus("Halo", 0.070, 0.012, major_seg=8, minor_seg=4, loc=(0, 0, 0.382), material=m_glow),
    ]
    obj = join_objects(parts, "ItemHolyStatue")
    _ground_and_verify(obj, "holy_statue", out_dir)


# 12. STAKE HOLDER — Purple & gold executive trophy with 4 rising stock bars & glowing emerald arrow
def build_stake_holder(out_dir: str):
    reset_scene()
    m_purple = mat("StakePurple", "#4C1D95", rough=0.45)
    m_gold = mat("StakeGold", "#F5C542", rough=0.25, metal=0.84)
    m_arrow = mat("StakeArrow_Emit", "#34D399", rough=0.22, emit="#10B981", emit_strength=1.5)
    parts = [
        _box("Base", (0.28, 0.16, 0.046), loc=(0, 0, 0.023), bevel=0.08, material=m_purple),
        _box("Trim", (0.25, 0.13, 0.018), loc=(0, 0, 0.054), material=m_gold),
        _box("Back", (0.25, 0.026, 0.215), loc=(0, 0.04, 0.165), material=m_purple),
        # 4 rising 3D stock bars
        _box("Bar0", (0.040, 0.040, 0.065), loc=(-0.082, -0.005, 0.095), material=m_gold),
        _box("Bar1", (0.040, 0.040, 0.105), loc=(-0.027, -0.005, 0.115), material=m_gold),
        _box("Bar2", (0.040, 0.040, 0.155), loc=(0.028, -0.005, 0.140), material=m_gold),
        _box("Bar3", (0.040, 0.040, 0.215), loc=(0.083, -0.005, 0.170), material=m_gold),
        # Glowing emerald diagonal upward trend arrow
        _box("Shaft", (0.22, 0.020, 0.020), loc=(-0.005, -0.042, 0.195), rot=(0, -0.62, 0), material=m_arrow),
        _cone("ArrowHead", 0.036, 0.002, 0.068, 4, loc=(0.095, -0.042, 0.268), rot=(0, 0.95, 0), material=m_arrow),
    ]
    obj = join_objects(parts, "ItemStakeHolder")
    _ground_and_verify(obj, "stake_holder", out_dir)


# 13. INSURANCE — Armored steel-rimmed heraldic heater shield with teal face & embossed golden cross
def build_insurance(out_dir: str):
    reset_scene()
    m_steel = mat("InsSteel", "#CBD5E1", rough=0.26, metal=0.85)
    m_teal = mat("InsTeal", "#14B8A6", rough=0.38, metal=0.22)
    m_gold = mat("InsGold", "#FACC15", rough=0.26, metal=0.84)
    parts = [
        _box("Plinth", (0.16, 0.11, 0.032), loc=(0, 0, 0.016), material=m_steel),
        # Upper heater shield body + tapered lower point (facing -Y)
        _box("ShieldTopRim", (0.24, 0.038, 0.155), loc=(0, 0, 0.220), rot=(-0.08, 0, 0), bevel=0.10, material=m_steel),
        _cone("ShieldBotRim", 0.135, 0.012, 0.135, 4, loc=(0, 0.010, 0.098), rot=(math.pi - 0.08, 0, math.pi * 0.25), material=m_steel),
        # Teal enamel face proud of rim
        _box("ShieldTopFace", (0.195, 0.046, 0.130), loc=(0, -0.004, 0.220), rot=(-0.08, 0, 0), material=m_teal),
        _cone("ShieldBotFace", 0.108, 0.010, 0.110, 4, loc=(0, 0.004, 0.108), rot=(math.pi - 0.08, 0, math.pi * 0.25), material=m_teal),
        # Embossed golden guardian cross
        _box("CrossV", (0.034, 0.022, 0.165), loc=(0, -0.026, 0.190), rot=(-0.08, 0, 0), material=m_gold),
        _box("CrossH", (0.130, 0.022, 0.034), loc=(0, -0.028, 0.215), rot=(-0.08, 0, 0), material=m_gold),
        _box("Boss", (0.044, 0.028, 0.044), loc=(0, -0.032, 0.215), rot=(-0.08, 0, 0), material=m_gold),
    ]
    obj = join_objects(parts, "ItemInsurance")
    _ground_and_verify(obj, "insurance", out_dir)


# 14. GAMBLER'S CONFIDENCE — Dark-steel & gold chalice with sculpted blazing flame tongues & tilted white die
def build_gamblers_confidence(out_dir: str):
    reset_scene()
    m_gold = mat("ConfGold", "#F5C542", rough=0.28, metal=0.84)
    m_flame = mat("ConfFlame_Emit", "#F97316", rough=0.22, emit="#EA580C", emit_strength=1.5)
    m_die = mat("ConfDie", "#FFFBEB", rough=0.38)
    parts = [
        _cone("Base", 0.125, 0.100, 0.045, 8, loc=(0, 0, 0.0225), material=m_gold),
        _cone("Cup", 0.055, 0.095, 0.072, 8, loc=(0, 0, 0.080), material=m_gold),
        # Blazing flame tongues
        _cone("FlameMain", 0.078, 0.004, 0.215, 6, loc=(0, 0, 0.220), material=m_flame),
        _cone("FlameL", 0.050, 0.004, 0.150, 5, loc=(-0.048, -0.01, 0.185), rot=(0, -0.32, 0), material=m_flame),
        _cone("FlameR", 0.050, 0.004, 0.160, 5, loc=(0.050, 0.01, 0.190), rot=(0, 0.34, 0), material=m_flame),
        _cone("FlameCore", 0.044, 0.004, 0.145, 5, loc=(0, -0.024, 0.195), material=m_gold),
        # Tilted lucky white die at front
        _box("Die", (0.068, 0.068, 0.068), loc=(0, -0.070, 0.132), rot=(0.35, 0.20, 0.45), bevel=0.12, material=m_die),
    ]
    obj = join_objects(parts, "ItemGamblersConfidence")
    _ground_and_verify(obj, "gamblers_confidence", out_dir)


# 15. BONUS DRAW — Fan of 3 chunky emerald & gold VIP raffle tickets clipped together on stand
def build_bonus_draw(out_dir: str):
    reset_scene()
    m_dark = mat("BonusStand", "#064E3B", rough=0.72)
    m_emerald = mat("BonusTicket", "#10B981", rough=0.40)
    m_gold = mat("BonusGold_Emit", "#FACC15", rough=0.25, metal=0.82, emit="#CA8A04", emit_strength=0.45)
    parts = [
        _box("Base", (0.24, 0.11, 0.036), loc=(0, 0, 0.018), bevel=0.08, material=m_dark),
        # 3 fanned chunky tickets
        _box("TicketL", (0.20, 0.016, 0.112), loc=(-0.042, 0.018, 0.135), rot=(-0.12, -0.24, 0.08), material=m_emerald),
        _box("TicketM", (0.20, 0.016, 0.112), loc=(0.000, 0.000, 0.152), rot=(-0.12, 0.00, 0.00), material=m_emerald),
        _box("TicketR", (0.20, 0.016, 0.112), loc=(0.042, -0.018, 0.135), rot=(-0.12, 0.24, -0.08), material=m_emerald),
        # Gold trim & star accent on center ticket
        _box("TrimTop", (0.19, 0.022, 0.014), loc=(0.0, 0.0, 0.200), rot=(-0.12, 0, 0), material=m_gold),
        _box("TrimBot", (0.19, 0.022, 0.014), loc=(0.0, 0.0, 0.104), rot=(-0.12, 0, 0), material=m_gold),
        _box("StarBadge", (0.042, 0.024, 0.042), loc=(0.0, 0.0, 0.152), rot=(-0.12, math.pi * 0.25, 0), material=m_gold),
        # Golden clasp clip
        _box("Clip", (0.058, 0.058, 0.048), loc=(0, -0.006, 0.052), bevel=0.08, material=m_gold),
    ]
    obj = join_objects(parts, "ItemBonusDraw")
    _ground_and_verify(obj, "bonus_draw", out_dir)


def build(out_dir: str):
    build_angels_reel(out_dir)
    build_devils_reel(out_dir)
    build_taser(out_dir)
    build_mystery_box(out_dir)
    build_golden_chip(out_dir)
    build_quota_gun(out_dir)
    build_drink(out_dir)
    build_time_machine(out_dir)
    build_camera(out_dir)
    build_microphone(out_dir)
    build_holy_statue(out_dir)
    build_stake_holder(out_dir)
    build_insurance(out_dir)
    build_gamblers_confidence(out_dir)
    build_bonus_draw(out_dir)


if __name__ == "__main__":
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "game", "assets", "models"))
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1:]
        if "--out" in args:
            out_dir = os.path.abspath(args[args.index("--out") + 1])
    build(out_dir)
