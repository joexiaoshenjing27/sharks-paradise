import math
import os
from lib import reset_scene, mat, create_empty, faceted_sphere, faceted_capsule, export_glb


def build_one_hand(side: int, m_pink):
    """Build faceted pink muppet mitten hand (side=-1 Left, side=+1 Right).
    Blender coords: X=right, Y=forward(away), Z=up.
    """
    tag = "Hand_L" if side < 0 else "Hand_R"
    root = create_empty(tag, loc=(side * 0.34, 0.0, 0.0))

    # Plump faceted palm cushion (no sleeve!)
    palm = faceted_sphere(
        "Palm", radius=0.095, loc=(0, 0, 0),
        scale=(1.14, 0.56, 0.94), subdivisions=2, material=m_pink, flat=True, parent=root
    )
    # Rounded wrist nub
    faceted_capsule(
        "Wrist", radius=0.056, length=0.055, loc=(0, 0.004, -0.088),
        scale=(1.08, 0.74, 1.0), segments=8, rings=2, material=m_pink, flat=True, parent=palm
    )

    # 3 plump stubby fingers (each 2 segments for curling/pressing animation)
    finger_specs = [
        ("Finger1", -side * 0.068, 0.064, side * 0.30, 0.044, 0.032),  # inner/index
        ("Finger2",  side * 0.006, 0.080, -side * 0.04, 0.050, 0.034), # middle
        ("Finger3",  side * 0.074, 0.058, -side * 0.34, 0.042, 0.031), # outer/pinky
    ]
    for fname, fx, fz, rot_y, seg_len, rad in finger_specs:
        j1 = create_empty(f"{fname}_1", loc=(fx, 0.008, fz), rot=(0.12, rot_y, 0.0), parent=palm)
        faceted_capsule(
            f"{fname}_Seg1", radius=rad, length=seg_len,
            segments=8, rings=2, material=m_pink, flat=True, origin_at_base=True, parent=j1
        )
        j2 = create_empty(f"{fname}_2", loc=(0, 0, seg_len + rad * 0.55), rot=(0.16, 0.0, 0.0), parent=j1)
        faceted_capsule(
            f"{fname}_Seg2", radius=rad * 0.94, length=seg_len * 0.72,
            segments=8, rings=2, material=m_pink, flat=True, origin_at_base=True, parent=j2
        )

    # Plump inward thumb (2 segments)
    t1 = create_empty(
        "Thumb_1",
        loc=(-side * 0.095, 0.014, -0.006),
        rot=(0.24, side * 0.82, 0.0),
        parent=palm
    )
    faceted_capsule(
        "Thumb_Seg1", radius=0.031, length=0.036,
        segments=8, rings=2, material=m_pink, flat=True, origin_at_base=True, parent=t1
    )
    t2 = create_empty("Thumb_2", loc=(0, 0, 0.036 + 0.018), rot=(0.18, 0.0, 0.0), parent=t1)
    faceted_capsule(
        "Thumb_Seg2", radius=0.029, length=0.028,
        segments=8, rings=2, material=m_pink, flat=True, origin_at_base=True, parent=t2
    )
    return root


def build(out_dir: str):
    reset_scene()
    m_pink = mat("PuppetPink", "#EFA3B4", rough=0.84, metal=0.0)
    build_one_hand(-1, m_pink)
    build_one_hand(1, m_pink)
    export_glb(os.path.join(out_dir, "hands_fp.glb"))
