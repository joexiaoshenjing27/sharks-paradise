import math
import os
import shutil
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from lib import reset_scene, mat, create_empty, _set_flat


def _set_matte_clay(material, rough: float = 0.86, spec: float = 0.20):
    if material is None or not material.use_nodes:
        return
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = 0.0
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = spec


def _extrude_digit(bm, face, steps):
    """Extrude a quad face cleanly (100% manifold, zero internal faces) along
    a list of (center_target, rx, ry, rot_x, rot_y, rot_z) rings.
    Returns list of ring centers for bone placement."""
    cur_face = face
    ring_centers = []
    for target_pos, rx, ry, rot_x, rot_y, rot_z in steps:
        res = bmesh.ops.extrude_discrete_faces(bm, faces=[cur_face])
        new_faces = res["faces"]
        if not new_faces:
            break
        cur_face = new_faces[0]
        new_verts = list(cur_face.verts)
        old_c = sum((v.co for v in new_verts), Vector()) / max(1, len(new_verts))
        rot_m = Euler((rot_x, rot_y, rot_z), 'XYZ').to_matrix()
        u_axis = rot_m @ Vector((1, 0, 0))
        v_axis = rot_m @ Vector((0, 1, 0))
        for v in new_verts:
            rel = v.co - old_c
            su = 1.0 if rel.dot(u_axis) >= 0.0 else -1.0
            sv = 1.0 if rel.dot(v_axis) >= 0.0 else -1.0
            v.co = Vector(target_pos) + u_axis * (su * rx) + v_axis * (sv * ry)
        ring_centers.append(Vector(target_pos))
    return ring_centers


def _point_seg_dist(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / len_sq))
    proj = a + ab * t
    return (p - proj).length


def build_sculpted_muppet_hand(
    name: str,
    side: int,
    material,
    scale_factor: float = 1.0,
    parent=None,
    add_rig: bool = False,
):
    """Build ONE unified, manifold, box-extruded + 1x Catmull-Clark Subsurf + Flat-Shaded
    plump 4-digit clay/plush paw (matching Gamble With Your Friends 1:1).

    Local space (before mirroring for side=-1):
      -X = inner/thumb side (for Right hand, side=+1)
      +X = outer/pinky side (for Right hand, side=+1)
      +Y = palm side (forward away from FP camera -> Godot -Z)
      -Y = back-of-hand side (facing FP camera -> Godot +Z)
      +Z = fingers pointing up (Godot +Y)

    When side == -1 (Left hand), geometry & bones are mirrored cleanly across X
    so thumb is on +X (inner, toward screen center) and pinky on -X (outer).
    """
    bm = bmesh.new()

    # --- 1. Base Chubby 3x2 Palm Cage (ZERO wrist stub, rounded heel dome) ---
    # 4 X columns (3 finger bays), 3 Z rows (heel, mid-palm, knuckle arch), 2 Y layers (back, palm)
    # Build right-hand canonical space first (thumb on -X, pinky on +X), then mirror if side < 0.
    x_cols_z0 = [-0.058, -0.020, 0.020, 0.056]  # rounded tapered bottom heel (no wrist tube!)
    x_cols_z1 = [-0.084, -0.028, 0.028, 0.080]  # widest chubby lower/mid palm
    x_cols_z2 = [-0.082, -0.027, 0.027, 0.078]  # knuckle arch

    z_rows_base = [
        [-0.068, -0.076, -0.076, -0.068],  # z0: soft rounded heel curve
        [-0.014, -0.010, -0.010, -0.016],  # z1: mid palm / thumb-top line
        [ 0.044,  0.058,  0.058,  0.040],  # z2: arched knuckle line (middle highest!)
    ]
    hy_rows = [
        [0.034, 0.040, 0.040, 0.034],  # heel thickness (plump!)
        [0.042, 0.050, 0.050, 0.042],  # mid palm puffiness (chubby cushion!)
        [0.036, 0.044, 0.044, 0.036],  # knuckle thickness
    ]
    # Slight cup offset along Y (back slightly convex -Y, palm slightly cupped +Y)
    y_shift_rows = [
        [ 0.002,  0.000,  0.000,  0.002],
        [ 0.003, -0.002, -0.002,  0.003],
        [ 0.005,  0.001,  0.001,  0.005],
    ]

    x_grid = [x_cols_z0, x_cols_z1, x_cols_z2]

    # Create grid verts: grid[row][col][side_y] where side_y=0 is back (-Y), side_y=1 is palm (+Y)
    grid = [[[None, None] for _ in range(4)] for _ in range(3)]
    for r in range(3):
        for c in range(4):
            x = x_grid[r][c]
            z = z_rows_base[r][c]
            hy = hy_rows[r][c]
            ys = y_shift_rows[r][c]
            grid[r][c][0] = bm.verts.new((x, ys - hy, z))  # back (-Y)
            grid[r][c][1] = bm.verts.new((x, ys + hy, z))  # palm (+Y)

    # Back faces (-Y, outward normal -Y)
    for r in range(2):
        for c in range(3):
            bm.faces.new((grid[r][c][0], grid[r][c + 1][0], grid[r + 1][c + 1][0], grid[r + 1][c][0]))
    # Palm faces (+Y, outward normal +Y)
    for r in range(2):
        for c in range(3):
            bm.faces.new((grid[r][c + 1][1], grid[r][c][1], grid[r + 1][c][1], grid[r + 1][c + 1][1]))
    # Bottom heel faces (-Z, outward normal -Z)
    for c in range(3):
        bm.faces.new((grid[0][c][1], grid[0][c + 1][1], grid[0][c + 1][0], grid[0][c][0]))
    # Outer (+X, pinky) side faces
    for r in range(2):
        bm.faces.new((grid[r][3][0], grid[r][3][1], grid[r + 1][3][1], grid[r + 1][3][0]))
    # Inner (-X, thumb) side faces: lower = thumb root, upper = side wall
    thumb_face = bm.faces.new((grid[0][0][1], grid[0][0][0], grid[1][0][0], grid[1][0][1]))
    bm.faces.new((grid[1][0][1], grid[1][0][0], grid[2][0][0], grid[2][0][1]))
    # Top knuckle faces (+Z): Index (c=0), Middle (c=1), Pinky (c=2)
    f1_face = bm.faces.new((grid[2][0][0], grid[2][1][0], grid[2][1][1], grid[2][0][1]))
    f2_face = bm.faces.new((grid[2][1][0], grid[2][2][0], grid[2][2][1], grid[2][1][1]))
    f3_face = bm.faces.new((grid[2][2][0], grid[2][3][0], grid[2][3][1], grid[2][2][1]))

    bm.faces.ensure_lookup_table()
    bm.normal_update()

    # --- 2. Extrude 3 Plump Stubby Splayed Fingers + 1 Plump Inward Thumb ---
    # Each digit has 2 clean rings (knuckle/mid-joint + bulbous rounded fingertip),
    # yielding a compact ~420 tris/hand after 1x Catmull-Clark with ZERO pinched joints!
    # Negative rot_x tilts +Z fingers slightly forward toward palm (+Y) for relaxed cartoon pose.
    # Positive rot_y tilts +Z toward +X (outer), negative rot_y tilts +Z toward -X (inner).

    # Finger 1 (Index — inner, splayed ~20 deg toward -X, plump marshmallow silhouette!)
    f1_steps = [
        ((-0.072, 0.012, 0.102), 0.032, 0.032, -0.12, -0.34, 0.0),  # chunky mid-joint
        ((-0.092, 0.024, 0.146), 0.035, 0.034, -0.24, -0.38, 0.0),  # bulbous plump tip!
    ]
    f1_pts = _extrude_digit(bm, f1_face, f1_steps)

    # Finger 2 (Middle — center, tallest & chunkiest)
    f2_steps = [
        (( 0.000, 0.012, 0.114), 0.034, 0.033, -0.12,  0.00, 0.0),  # chunky mid-joint
        (( 0.000, 0.026, 0.166), 0.036, 0.035, -0.26,  0.00, 0.0),  # bulbous plump tip!
    ]
    f2_pts = _extrude_digit(bm, f2_face, f2_steps)

    # Finger 3 (Outer/Pinky — outer, splayed ~23 deg toward +X, stubby & plump)
    f3_steps = [
        (( 0.070, 0.012, 0.096), 0.031, 0.031, -0.12,  0.38, 0.0),  # chunky mid-joint
        (( 0.092, 0.024, 0.138), 0.033, 0.032, -0.24,  0.42, 0.0),  # bulbous plump tip!
    ]
    f3_pts = _extrude_digit(bm, f3_face, f3_steps)

    # Thumb (inner-lower side, thick plump stub angling inward/upward & forward toward palm)
    thumb_steps = [
        ((-0.122, 0.018, -0.006), 0.033, 0.032, -0.20, -1.05, 0.0),  # chunky mid-joint
        ((-0.158, 0.032,  0.028), 0.035, 0.034, -0.26, -0.92, 0.0),  # bulbous plump thumb tip!
    ]
    thumb_pts = _extrude_digit(bm, thumb_face, thumb_steps)

    # Mirror X if Left hand (side == -1) and fix normals
    if side < 0:
        bmesh.ops.scale(bm, vec=Vector((-1.0, 1.0, 1.0)), verts=bm.verts)
        bmesh.ops.reverse_faces(bm, faces=bm.faces)

    if abs(scale_factor - 1.0) > 1e-5:
        bmesh.ops.scale(bm, vec=Vector((scale_factor, scale_factor, scale_factor)), verts=bm.verts)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)

    # --- 3. Apply 1-Level Catmull-Clark Subsurf & Enforce 100% Crisp Flat Shading ---
    subsurf = obj.modifiers.new(name="Subsurf", type='SUBSURF')
    subsurf.subdivision_type = 'CATMULL_CLARK'
    subsurf.levels = 1
    subsurf.render_levels = 1

    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Subsurf")

    # Enforce 100% crisp flat facets across every polygon
    _set_flat(obj.data, True)
    obj.data.update()

    # --- 4. Optional Lightweight 9-Bone Armature with Deterministic Capsule Weights ---
    if not add_rig:
        if parent is not None:
            obj.parent = parent
        return obj, None

    sx = -1.0 if side < 0 else 1.0
    sf = scale_factor

    def pt(v):
        return Vector((v[0] * sx * sf, v[1] * sf, v[2] * sf))

    # Bone definitions: (name, parent_name, head, tail)
    bone_defs = [
        ("Palm", None, pt((0.0, 0.0, -0.055)), pt((0.0, 0.0, 0.048))),
        ("F1_1", "Palm", pt((-0.054, 0.004, 0.050)), pt(f1_pts[0])),
        ("F1_2", "F1_1", pt(f1_pts[0]), pt(f1_pts[1])),
        ("F2_1", "Palm", pt((0.000, 0.004, 0.058)), pt(f2_pts[0])),
        ("F2_2", "F2_1", pt(f2_pts[0]), pt(f2_pts[1])),
        ("F3_1", "Palm", pt((0.052, 0.004, 0.048)), pt(f3_pts[0])),
        ("F3_2", "F3_1", pt(f3_pts[0]), pt(f3_pts[1])),
        ("Thumb_1", "Palm", pt((-0.074, 0.006, -0.036)), pt(thumb_pts[0])),
        ("Thumb_2", "Thumb_1", pt(thumb_pts[0]), pt(thumb_pts[1])),
    ]

    arm_name = f"Armature_{'L' if side < 0 else 'R'}"
    arm_data = bpy.data.armatures.new(arm_name)
    arm_obj = bpy.data.objects.new(arm_name, arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    if parent is not None:
        arm_obj.parent = parent

    bpy.ops.object.select_all(action='DESELECT')
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    ebones = {}
    for bname, pname, head, tail in bone_defs:
        eb = arm_data.edit_bones.new(bname)
        eb.head = head
        eb.tail = tail
        if pname is not None:
            eb.parent = ebones[pname]
            eb.use_connect = (pname != "Palm")
        ebones[bname] = eb

    bpy.ops.object.mode_set(mode='OBJECT')

    # Assign deterministic, smooth capsule-distance vertex weights (100% headless-safe)
    vgroups = {bname: obj.vertex_groups.new(name=bname) for bname, _, _, _ in bone_defs}
    palm_seg = (pt((0.0, 0.0, -0.055)), pt((0.0, 0.0, 0.030)))
    digit_defs = [
        ("F1_1", "F1_2", pt((-0.054, 0.004, 0.050)), pt(f1_pts[0]), pt(f1_pts[1])),
        ("F2_1", "F2_2", pt((0.000, 0.004, 0.058)), pt(f2_pts[0]), pt(f2_pts[1])),
        ("F3_1", "F3_2", pt((0.052, 0.004, 0.048)), pt(f3_pts[0]), pt(f3_pts[1])),
        ("Thumb_1", "Thumb_2", pt((-0.074, 0.006, -0.036)), pt(thumb_pts[0]), pt(thumb_pts[1])),
    ]

    for v in obj.data.vertices:
        p = v.co
        # Find nearest bone segment with inverse-power falloff for crisp yet seamless bending
        weights = {}
        # Palm bias for vertices below knuckle line and inside palm x-span
        d_palm = _point_seg_dist(p, palm_seg[0], palm_seg[1])
        # Slightly broaden palm influence horizontally across palm width
        p_palm_proj = Vector((max(-0.068 * sf, min(0.068 * sf, p.x)), 0.0, max(-0.065 * sf, min(0.038 * sf, p.z))))
        d_palm = min(d_palm, (p - p_palm_proj).length)
        weights["Palm"] = 1.0 / ((d_palm + 0.012 * sf) ** 3.2)

        for b1, b2, h0, h1, h2 in digit_defs:
            d1 = _point_seg_dist(p, h0, h1)
            d2 = _point_seg_dist(p, h1, h2)
            # Only let digits strongly influence vertices reasonably near that digit
            if d1 < 0.085 * sf:
                weights[b1] = 1.0 / ((d1 + 0.009 * sf) ** 3.8)
            if d2 < 0.085 * sf:
                weights[b2] = 1.0 / ((d2 + 0.009 * sf) ** 3.8)

        # Keep top 3 weights and normalize
        top = sorted(weights.items(), key=lambda kv: kv[1], reverse=True)[:3]
        total = sum(w for _, w in top)
        if total > 1e-9:
            for bname, w in top:
                nw = w / total
                if nw >= 0.02:
                    vgroups[bname].add([v.index], nw, 'REPLACE')

    # Parent mesh to armature and add Armature modifier
    obj.parent = arm_obj
    mod = obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj

    return obj, arm_obj


def _export_hands_glb(filepath: str):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        export_yup=True,
        export_apply=False,  # preserve Armature modifier for Skeleton3D skinning!
        export_skins=True,
        export_cameras=False,
        export_lights=False,
        export_materials='EXPORT',
    )
    print(f"[GLB] Exported {filepath} ({os.path.getsize(filepath)} bytes)")


def build(out_dir: str):
    reset_scene()
    # Material MUST be named PuppetBody so viewmodel_hands.gd recolors live to player color!
    m_body = mat("PuppetBody", "#EFA3B4", rough=0.86, metal=0.0)
    _set_matte_clay(m_body, rough=0.86, spec=0.20)

    # Hand_L at -X (left side of FP screen), Hand_R at +X (right side of FP screen)
    # Slight natural inward yaw & roll framing matching Gamble With Your Friends FP view
    for side, tag in [(-1, "Hand_L"), (1, "Hand_R")]:
        root = create_empty(
            tag,
            loc=(side * 0.34, 0.0, 0.0),
            rot=(0.0, side * -0.14, side * -0.24),
        )
        mesh_obj, _arm = build_sculpted_muppet_hand(
            f"{tag}_Mesh",
            side=side,
            material=m_body,
            scale_factor=1.0,
            parent=root,
            add_rig=True,
        )
        # Item socket on right hand palm for attaching held items in Godot
        if side > 0:
            create_empty("ItemSocket_R", loc=(-0.03, 0.075, 0.04), parent=root)

        tri_count = sum(len(p.vertices) - 2 for p in mesh_obj.data.polygons)
        print(f"[m_hands] {tag}_Mesh: {len(mesh_obj.data.polygons)} polys, {tri_count} tris")

    out_primary = os.path.join(out_dir, "hands_fp.glb")
    out_alias = os.path.join(out_dir, "fp_hands.glb")
    _export_hands_glb(out_primary)
    shutil.copy2(out_primary, out_alias)
    print(f"[GLB] Copied alias {out_alias}")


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
