import math
import os
from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    join_objects, export_glb
)


def build(out_dir: str):
    """Stylized chunky low-poly stretch limousine (Jeff's Limo)."""
    reset_scene()
    m_body = mat("LimoBody", "#1C1A24", rough=0.42, metal=0.15)
    m_gold = mat("LimoGold", "#F5BE32", rough=0.35, metal=0.60)
    m_glass = mat("LimoGlass", "#4CB5F5", rough=0.25, metal=0.10)
    m_tire = mat("LimoTire", "#18171D", rough=0.88)
    m_rim = mat("LimoRim", "#E8ECF2", rough=0.40, metal=0.50)
    m_head = mat("Headlight_Emit", "#FFF4C2", rough=0.30, emit="#FFF2B2", emit_strength=2.2)
    m_tail = mat("Taillight_Emit", "#FF3B3B", rough=0.30, emit="#FF3B3B", emit_strength=2.0)

    root = create_empty("LimoRoot")

    parts = [
        # Lower stretch chassis
        rounded_box("Chassis", size=(6.8, 2.15, 0.86), loc=(0, 0, 0.78), bevel_ratio=0.10, segments=2, material=m_body),
        # Upper cabin greenhouse
        rounded_box("Cabin", size=(4.35, 1.92, 0.74), loc=(-0.25, 0, 1.48), bevel_ratio=0.12, segments=2, material=m_body),
        # Gold trim beltline
        rounded_box("TrimL", size=(6.85, 0.06, 0.08), loc=(0, -1.07, 0.86), bevel_ratio=0.2, segments=1, material=m_gold),
        rounded_box("TrimR", size=(6.85, 0.06, 0.08), loc=(0, 1.07, 0.86), bevel_ratio=0.2, segments=1, material=m_gold),
        # Front chrome/gold grille
        rounded_box("Grille", size=(0.14, 1.25, 0.46), loc=(3.38, 0, 0.78), bevel_ratio=0.12, segments=1, material=m_gold),
        # Front & rear bumpers
        rounded_box("BumperF", size=(0.24, 2.22, 0.22), loc=(3.42, 0, 0.48), bevel_ratio=0.20, segments=1, material=m_gold),
        rounded_box("BumperR", size=(0.24, 2.22, 0.22), loc=(-3.42, 0, 0.48), bevel_ratio=0.20, segments=1, material=m_gold),
        # Bold cartoon tinted windows (front windshield, rear, and 3 side windows per side)
        rounded_box("WindshieldF", size=(0.12, 1.66, 0.52), loc=(1.91, 0, 1.48), rot=(0, -0.20, 0), bevel_ratio=0.1, segments=1, material=m_glass),
        rounded_box("WindshieldR", size=(0.12, 1.66, 0.50), loc=(-2.41, 0, 1.48), rot=(0, 0.16, 0), bevel_ratio=0.1, segments=1, material=m_glass),
        # Headlights & taillights
        rounded_box("HeadL", size=(0.10, 0.34, 0.22), loc=(3.41, -0.76, 0.88), bevel_ratio=0.2, segments=1, material=m_head),
        rounded_box("HeadR", size=(0.10, 0.34, 0.22), loc=(3.41,  0.76, 0.88), bevel_ratio=0.2, segments=1, material=m_head),
        rounded_box("TailL", size=(0.10, 0.38, 0.20), loc=(-3.41, -0.76, 0.86), bevel_ratio=0.2, segments=1, material=m_tail),
        rounded_box("TailR", size=(0.10, 0.38, 0.20), loc=(-3.41,  0.76, 0.86), bevel_ratio=0.2, segments=1, material=m_tail),
    ]

    for sy in (-0.96, 0.96):
        for wx in (-1.55, -0.25, 1.05):
            parts.append(rounded_box(f"Win_{sy}_{wx}", size=(1.05, 0.06, 0.48), loc=(wx, sy, 1.48), bevel_ratio=0.12, segments=1, material=m_glass))

    # 4 chunky wheels
    for wx in (-2.25, 2.25):
        for wy in (-1.06, 1.06):
            parts.append(cylinder(f"Tire_{wx}_{wy}", radius=0.42, depth=0.28, vertices=14, loc=(wx, wy, 0.42), rot=(math.pi * 0.5, 0, 0), bevel=0.04, material=m_tire))
            parts.append(cylinder(f"Rim_{wx}_{wy}", radius=0.24, depth=0.30, vertices=10, loc=(wx, wy, 0.42), rot=(math.pi * 0.5, 0, 0), material=m_rim))

    join_objects(parts, "LimoMesh", parent=root)
    create_empty("SignAnchor", loc=(0, 0, 2.35), parent=root)

    export_glb(os.path.join(out_dir, "limo.glb"))
