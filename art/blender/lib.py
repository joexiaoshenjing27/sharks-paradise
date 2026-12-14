import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")


def hex_to_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    # Convert sRGB to linear for Blender Principled BSDF
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), alpha)


def mat(name: str, hex_color: str, rough: float = 0.82, metal: float = 0.0,
        emit: str = None, emit_strength: float = 1.6):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba(hex_color)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.30
        if emit is not None:
            bsdf.inputs["Emission Color"].default_value = hex_to_rgba(emit)
            bsdf.inputs["Emission Strength"].default_value = emit_strength
    return m


def _link_obj(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _set_flat(mesh, flat: bool = True):
    vals = [not flat] * len(mesh.polygons)
    mesh.polygons.foreach_set("use_smooth", vals)


def create_empty(name: str, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    return _link_obj(obj, parent)


def rounded_box(name: str, size, loc=(0, 0, 0), rot=(0, 0, 0),
                bevel_ratio: float = 0.06, segments: int = 2,
                material=None, flat: bool = True, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    b_width = min(size[0], size[1], size[2]) * bevel_ratio
    if b_width > 1e-4:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=b_width,
            offset_type='OFFSET',
            segments=segments,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, flat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    if material is not None:
        obj.data.materials.append(material)
    return _link_obj(obj, parent)


def pillow_key(name: str, size, loc=(0, 0, 0), rot=(0, 0, 0),
               material=None, flat: bool = True, parent=None):
    """Chunky rounded pillow keycap matching Gamble With Your Friends keypad keys."""
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    # Slightly taper top face inward for keycap silhouette
    for v in bm.verts:
        if v.co.z > 0:
            v.co.x *= 0.88
            v.co.y *= 0.88
    bmesh.ops.scale(bm, vec=Vector((sx, sy, sz)), verts=bm.verts)
    b_width = min(sx, sy, sz) * 0.24
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=b_width,
        offset_type='OFFSET',
        segments=2,
        profile=0.55,
        affect='EDGES',
        clamp_overlap=True,
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, flat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    if material is not None:
        obj.data.materials.append(material)
    return _link_obj(obj, parent)


def faceted_sphere(name: str, radius: float = 0.1, loc=(0, 0, 0),
                   scale=(1, 1, 1), subdivisions: int = 2,
                   material=None, flat: bool = True, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, flat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    if material is not None:
        obj.data.materials.append(material)
    return _link_obj(obj, parent)


def faceted_capsule(name: str, radius: float, length: float, loc=(0, 0, 0),
                    rot=(0, 0, 0), scale=(1, 1, 1), segments: int = 8,
                    rings: int = 3, material=None, flat: bool = True,
                    origin_at_base: bool = False, parent=None):
    """Low-poly faceted capsule along +Z (Blender Z-up -> Godot Y-up on export)."""
    bm = bmesh.new()
    half_len = max(0.0, length * 0.5)
    # Build capsule via UV sphere stretched along Z
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings * 2 + 2, radius=radius)
    for v in bm.verts:
        if v.co.z > 0:
            v.co.z += half_len
        elif v.co.z < 0:
            v.co.z -= half_len
    if origin_at_base:
        shift = half_len + radius * 0.7
        for v in bm.verts:
            v.co.z += shift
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
    return _link_obj(obj, parent)


def cylinder(name: str, radius: float, depth: float, vertices: int = 16,
             loc=(0, 0, 0), rot=(0, 0, 0), radius2: float = None,
             bevel: float = 0.0, material=None, flat: bool = True, parent=None):
    bm = bmesh.new()
    r2 = radius if radius2 is None else radius2
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=vertices,
        radius1=radius,
        radius2=r2,
        depth=depth,
    )
    if bevel > 1e-4:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _set_flat(mesh, flat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    if material is not None:
        obj.data.materials.append(material)
    return _link_obj(obj, parent)


def join_objects(objs, name: str, parent=None):
    objs = [o for o in objs if o is not None and o.type == 'MESH']
    if not objs:
        return None
    if len(objs) == 1:
        objs[0].name = name
        if parent is not None:
            objs[0].parent = parent
        return objs[0]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    if parent is not None:
        joined.parent = parent
    return joined


def export_glb(filepath: str):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_cameras=False,
        export_lights=False,
        export_materials='EXPORT',
    )
    print(f"[GLB] Exported {filepath} ({os.path.getsize(filepath)} bytes)")
