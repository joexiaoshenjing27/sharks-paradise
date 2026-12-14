import math
import os
import shutil
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from lib import (
    reset_scene, mat, create_empty, rounded_box, join_objects, export_glb, _set_flat
)
from m_hands import build_sculpted_muppet_hand, _set_matte_clay


def _uv_sphere(name: str, radius: float, u_seg: int, v_seg: int,
               loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1),
               material=None, flat: bool = True, parent=None,
               chin_bulge: float = 0.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=radius)
    if abs(chin_bulge) > 1e-5:
        for v in bm.verts:
            if v.co.z < 0.0:
                t = min(1.0, abs(v.co.z) / max(1e-4, radius))
                bulge = 1.0 + chin_bulge * math.sin(t * math.pi)
                v.co.x *= bulge
                v.co.y *= bulge
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, flat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    if material is not None:
        obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _build_bell_torso(name: str, material, parent=None):
    """12-sided flat-shaded tapered bell/chess-pawn tumbler body (ZERO legs, ZERO arms).
    Spans Blender Z = 0.00m to 0.96m with a rounded dome/bowl bottom that peeks
    cleanly beneath draped conical outfits.
    """
    segments = 12
    # (z, rx, ry) profile rings per CHARACTER_SPEC.md Section 3.2
    rings = [
        (0.035, 0.165, 0.155),  # base contact bevel
        (0.110, 0.245, 0.230),  # rounded dome bottom (visible beneath coats!)
        (0.220, 0.275, 0.258),  # widest belly
        (0.420, 0.260, 0.242),  # gentle inward cone taper
        (0.660, 0.225, 0.210),  # tapered chest wall
        (0.860, 0.185, 0.175),  # narrow puppet shoulder slope
        (0.960, 0.155, 0.148),  # neck collar tucked 0.02m into HeadMesh
    ]

    bm = bmesh.new()
    bottom_pole = bm.verts.new((0.0, 0.0, 0.000))
    top_pole = bm.verts.new((0.0, 0.0, 0.960))

    ring_verts = []
    for z, rx, ry in rings:
        row = []
        for i in range(segments):
            ang = (2.0 * math.pi * i) / segments
            row.append(bm.verts.new((math.cos(ang) * rx, math.sin(ang) * ry, z)))
        ring_verts.append(row)

    # Bottom dome fan (outward normal -Z)
    r0 = ring_verts[0]
    for i in range(segments):
        ni = (i + 1) % segments
        bm.faces.new((bottom_pole, r0[ni], r0[i]))

    # Side quad bands
    for ri in range(len(ring_verts) - 1):
        ra = ring_verts[ri]
        rb = ring_verts[ri + 1]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((ra[i], ra[ni], rb[ni], rb[i]))

    # Top collar cap (closed manifold inside head)
    r_top = ring_verts[-1]
    for i in range(segments):
        ni = (i + 1) % segments
        bm.faces.new((r_top[i], r_top[ni], top_pole))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, True)

    obj = bpy.data.objects.new(name, mesh)
    if material is not None:
        obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def build_puppet(out_dir: str):
    """Faithful Gamble With Your Friends legless bell/chess-pawn puppet.
    Blender coords: front = -Y (exports to Godot +Z), up = +Z (exports to Godot +Y).
    Total bare height: 1.66m (head ~44% of height).
    """
    reset_scene()

    # Exact shared material names per CHARACTER_SPEC.md Section 2.3
    m_body = mat("PuppetBody", "#EFA3B4", rough=0.86, metal=0.0)
    _set_matte_clay(m_body, rough=0.86, spec=0.20)

    m_white = mat("EyeWhite", "#FFFFFF", rough=0.62, metal=0.0, emit="#FFFFFF", emit_strength=0.16)
    _set_matte_clay(m_white, rough=0.62, spec=0.20)

    m_pupil = mat("EyePupil", "#16131D", rough=0.72, metal=0.0)
    _set_matte_clay(m_pupil, rough=0.72, spec=0.20)

    m_brow = mat("PuppetBrow", "#2B2633", rough=0.84, metal=0.0)
    _set_matte_clay(m_brow, rough=0.84, spec=0.20)

    m_mouth = mat("PuppetMouth", "#F2647D", rough=0.78, metal=0.0)
    _set_matte_clay(m_mouth, rough=0.78, spec=0.20)

    m_mouth_inner = mat("MouthInner", "#4A1220", rough=0.95, metal=0.0)
    _set_matte_clay(m_mouth_inner, rough=0.95, spec=0.10)

    m_eye_x = mat("EyeXDark", "#1E1A26", rough=0.78, metal=0.0)
    _set_matte_clay(m_eye_x, rough=0.78, spec=0.20)

    root = create_empty("PuppetRoot")

    # 1. Legless Bell / Chess-Pawn Torso (pivot at ground z=0.00 for roly-poly wobble-hop)
    torso = create_empty("Torso", loc=(0.0, 0.0, 0.0), parent=root)
    _build_bell_torso("TorsoMesh", material=m_body, parent=torso)
    create_empty("OutfitAnchor", loc=(0.0, 0.0, 0.0), parent=torso)
    create_empty("NeckAnchor", loc=(0.0, -0.175, 0.90), parent=torso)

    # 2. Oversized Spherical Head (~44% of 1.66m height, pivot at neck z=0.94 -> drops to z=0 when body=false!)
    head = create_empty("Head", loc=(0.0, 0.0, 0.94), parent=root)
    _uv_sphere(
        "HeadMesh",
        radius=0.335,
        u_seg=12,
        v_seg=8,
        loc=(0.0, 0.0, 0.36),
        scale=(0.96, 0.94, 1.07),
        material=m_body,
        flat=True,
        parent=head,
        chin_bulge=0.04,
    )

    # 3. Enormous Protruding White Googly Eyes (nearly touching at bridge!) + Huge Charcoal Pupils + EyeX_L
    # Convention: side=-1 -> _L (x < 0, viewer's left); side=+1 -> _R (x > 0, viewer's right)
    # R_z(theta) * (0, -1, 0) = (sin(theta), -cos(theta), 0), so rot_z = side * 0.18 splays eyes slightly outward.
    for side, tag in [(-1, "L"), (1, "R")]:
        eye_pivot = create_empty(
            f"Eye_{tag}",
            loc=(side * 0.118, -0.282, 0.425),
            rot=(0.0, 0.0, side * 0.16),
            parent=head,
        )
        # Giant bulging white sclera (~0.203m W x 0.242m H x 0.134m D)
        _uv_sphere(
            f"Sclera_{tag}",
            radius=0.108,
            u_seg=10,
            v_seg=6,
            loc=(0.0, 0.0, 0.0),
            scale=(0.94, 0.62, 1.12),
            material=m_white,
            flat=True,
            parent=eye_pivot,
        )
        # Huge charcoal pupil (~56% of sclera diameter, slightly inward for derpy manic gaze)
        _uv_sphere(
            f"Pupil_{tag}",
            radius=0.062,
            u_seg=8,
            v_seg=4,
            loc=(-side * 0.008, -0.056, -0.005),
            scale=(0.92, 0.36, 1.08),
            material=m_pupil,
            flat=True,
            parent=eye_pivot,
        )
        # Shredded-Eye bold 3D black 'X' on Eye_L (scaled to 0.0001 at rest so raw puppet.glb looks intact;
        # puppet.gd restores scale=Vector3.ONE and toggles visible when has_eye=false!)
        if tag == "L":
            bar_a = rounded_box(
                "EyeX_BarA",
                size=(0.128, 0.020, 0.030),
                loc=(0.0, 0.0, 0.0),
                rot=(0.0, math.radians(45.0), 0.0),
                bevel_ratio=0.22,
                segments=1,
                material=m_eye_x,
                flat=True,
            )
            bar_b = rounded_box(
                "EyeX_BarB",
                size=(0.128, 0.020, 0.030),
                loc=(0.0, 0.0, 0.0),
                rot=(0.0, math.radians(-45.0), 0.0),
                bevel_ratio=0.22,
                segments=1,
                material=m_eye_x,
                flat=True,
            )
            eye_x = join_objects([bar_a, bar_b], "EyeX_L", parent=eye_pivot)
            eye_x.data.name = "EyeX_L"
            eye_x.location = Vector((0.0, -0.066, 0.0))
            eye_x.scale = Vector((0.0001, 0.0001, 0.0001))

    # 4. Massive Thick Rectangular Pillow Eyebrows resting right atop the giant eye rims
    for side, tag in [(-1, "L"), (1, "R")]:
        rounded_box(
            f"Brow_{tag}",
            size=(0.175, 0.064, 0.066),
            loc=(side * 0.126, -0.312, 0.562),
            rot=(0.08, side * -0.10, side * 0.16),
            bevel_ratio=0.30,
            segments=1,
            material=m_brow,
            flat=True,
            parent=head,
        )

    # 5. ONE Plump Coral-Pink Pill Mouth tucked right beneath the eyes (NO separate nose, NO black line!)
    mouth = create_empty("Mouth", loc=(0.0, -0.326, 0.252), parent=head)
    _uv_sphere(
        "MouthLip",
        radius=0.052,
        u_seg=8,
        v_seg=5,
        loc=(0.0, 0.0, 0.0),
        scale=(1.32, 0.72, 0.72),
        material=m_mouth,
        flat=True,
        parent=mouth,
    )
    # Dark inner mouth tucked just behind MouthLip (hidden inside lip until talking!)
    mouth_inner = _uv_sphere(
        "MouthInner",
        radius=0.044,
        u_seg=8,
        v_seg=4,
        loc=(0.0, 0.012, 0.0),
        scale=(1.08, 0.35, 0.85),
        material=m_mouth_inner,
        flat=True,
        parent=mouth,
    )
    mouth_inner.scale = Vector((0.0001, 0.0001, 0.0001))

    # 6. Head Cosmetic Attachment Anchors
    create_empty("FaceAnchor", loc=(0.0, -0.315, 0.425), parent=head)
    create_empty("HairAnchor", loc=(0.0, 0.0, 0.36), parent=head)
    create_empty("HatAnchor", loc=(0.0, 0.0, 0.69), parent=head)

    # 7. Two Detached Floating 4-Digit Clay Paws (sharing exact sculpted silhouette from m_hands.py!)
    # Puppet faces -Y (opposite of FP view +Y), so pass -side for anatomical left/right handedness,
    # and orient palms facing inward + slightly forward toward front camera (-Y).
    for side, tag in [(-1, "Hand_L"), (1, "Hand_R")]:
        hp = create_empty(
            tag,
            loc=(side * 0.44, -0.14, 0.72),
            rot=(0.14, side * 0.12, -side * 2.55),
            parent=root,
        )
        build_sculpted_muppet_hand(
            f"{tag}_Mesh",
            side=-side,
            material=m_body,
            scale_factor=0.88,
            parent=hp,
            add_rig=False,
        )
        if tag == "Hand_R":
            create_empty("ItemAnchor_R", loc=(0.0, 0.06, 0.04), parent=hp)

    # Print total polygon & triangle budget report
    total_tris = 0
    mesh_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            mesh_count += 1
            total_tris += sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"[m_puppet] Base puppet: {mesh_count} mesh nodes, {total_tris} tris")

    out_primary = os.path.join(out_dir, "puppet.glb")
    out_alias = os.path.join(out_dir, "puppet_base.glb")
    export_glb(out_primary)
    shutil.copy2(out_primary, out_alias)
    print(f"[GLB] Copied alias {out_alias}")


def build(out_dir: str):
    build_puppet(out_dir)
    # Also build cosmetics if m_cosmetics is available so build_all.py always generates upgraded hats/outfits/accessories
    try:
        import m_cosmetics
        m_cosmetics.build(out_dir)
    except ImportError:
        pass


def _parse_out_dir():
    argv = sys.argv
    if "--" in argv:
        rest = argv[argv.index("--") + 1:]
        for i, tok in enumerate(rest):
            if tok == "--out" and i + 1 < len(rest):
                return os.path.abspath(rest[i + 1])
    return os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", "game", "assets", "models"))


if __name__ == "__main__":
    build_puppet(_parse_out_dir())
