import math
import os
from lib import (
    reset_scene, mat, create_empty, rounded_box, pillow_key,
    cylinder, join_objects, export_glb
)


def build_keypad(out_dir: str):
    """Unified Betting Terminal matching reference screenshot:
    - Dark charcoal beveled casing on short pedestal (~1.05m high, tilted ~30 deg)
    - Left 4x3 plump beige pillow keys (1-9, red C, 0, 000)
    - Center recessed dark CRT screen
    - Right 4x1 glowing amber/gold pillow preset keys (MIN, 1/4, 1/2, ALL IN)
    Blender -Y = front facing player (becomes Godot +Z).
    """
    reset_scene()
    m_body = mat("KeypadBody", "#2E262B", rough=0.76, metal=0.05)
    m_post = mat("KeypadPost", "#3D343A", rough=0.72, metal=0.10)
    m_screen = mat("KeypadScreen", "#130F17", rough=0.55, metal=0.0)
    m_key_beige = mat("KeyBeige", "#DDD0C2", rough=0.82, metal=0.0)
    m_key_red = mat("KeyRed", "#D92B2B", rough=0.76, metal=0.0)
    m_key_amber = mat("KeyAmber_Emit", "#F5A623", rough=0.55, metal=0.0, emit="#FFAA22", emit_strength=1.15)
    m_screw = mat("KeypadScrew", "#665E66", rough=0.50, metal=0.45)

    root = create_empty("KeypadRoot")

    # Pedestal post + base plate (static joined) — lowered to comfortable eye height (0.86m)
    base_parts = [
        cylinder("BasePlate", radius=0.16, depth=0.035, vertices=12, loc=(0, 0, 0.018), bevel=0.008, material=m_post),
        rounded_box("Post", size=(0.08, 0.08, 0.72), loc=(0, 0.03, 0.37), bevel_ratio=0.12, segments=1, material=m_post),
    ]
    join_objects(base_parts, "Pedestal", parent=root)

    # Tilted console head (face normal points along -Y/+Z at ~32 deg)
    # In local head space: X=right, Y=up along face, Z=outward from face (wait: rotate X by +58 deg so +Z points toward -Y/+Z!)
    # Check: vector (0, 0, 1) rotated around +X by +58 deg -> (0, -sin(58), cos(58)) = (0, -0.848, +0.530) -> faces -Y (front) and tilted 32 deg up!
    head = create_empty("Head", loc=(0, 0.0, 0.86), rot=(math.radians(58.0), 0.0, 0.0), parent=root)

    # Main terminal casing
    w_total = 0.70
    h_total = 0.42
    d_body = 0.075
    casing_parts = [
        rounded_box("Casing", size=(w_total, h_total, d_body), loc=(0, 0, 0), bevel_ratio=0.06, segments=2, material=m_body),
        # Center CRT screen recess bezel
        rounded_box("ScreenPanel", size=(0.245, 0.365, 0.012), loc=(0.085, 0.0, d_body * 0.5 + 0.002), bevel_ratio=0.05, segments=1, material=m_screen),
    ]
    for sx in (-w_total * 0.46, w_total * 0.46):
        for sy in (-h_total * 0.44, h_total * 0.44):
            casing_parts.append(cylinder(f"Screw_{sx}_{sy}", radius=0.009, depth=0.01, vertices=8, loc=(sx, sy, d_body * 0.5 + 0.003), material=m_screw))
    join_objects(casing_parts, "CasingMesh", parent=head)

    # Anchor for screen Label3D in Godot
    create_empty("ScreenAnchor", loc=(0.085, 0.0, d_body * 0.5 + 0.012), parent=head)

    # Left 4x3 numpad pillow keys
    # Rows from top (+Y) to bottom (-Y)
    numpad_rows = [
        ["1", "2", "3"],
        ["4", "5", "6"],
        ["7", "8", "9"],
        ["C", "0", "000"],
    ]
    kx_start = -0.268
    kx_step = 0.092
    ky_start = 0.136
    ky_step = -0.091
    kz = d_body * 0.5 + 0.016

    for r_idx, row in enumerate(numpad_rows):
        for c_idx, label in enumerate(row):
            kx = kx_start + c_idx * kx_step
            ky = ky_start + r_idx * ky_step
            km = m_key_red if label == "C" else m_key_beige
            pillow_key(
                f"Key_{label}",
                size=(0.084, 0.082, 0.036),
                loc=(kx, ky, kz),
                material=km,
                flat=True,
                parent=head,
            )

    # Right 4x1 glowing amber preset keys
    presets = ["MIN", "QTR", "HALF", "ALL"]
    px = 0.278
    for r_idx, ptag in enumerate(presets):
        py = ky_start + r_idx * ky_step
        pillow_key(
            f"Preset_{ptag}",
            size=(0.102, 0.082, 0.038),
            loc=(px, py, kz),
            material=m_key_amber,
            flat=True,
            parent=head,
        )

    export_glb(os.path.join(out_dir, "keypad.glb"))


def build_bet_button(out_dir: str):
    """Dedicated physical 3D Bet Button (SPIN / DEAL / START / ROLL)."""
    reset_scene()
    m_post = mat("BtnPost", "#3D343A", rough=0.74, metal=0.10)
    m_housing = mat("BtnHousing", "#2E262B", rough=0.76)
    m_trim = mat("BtnTrimGold", "#F5B82E", rough=0.40, metal=0.55)
    m_btn = mat("BtnGreen_Emit", "#2ECC71", rough=0.55, emit="#3EE06B", emit_strength=1.1)

    root = create_empty("BetButtonRoot")
    static_parts = [
        cylinder("Base", radius=0.13, depth=0.03, vertices=12, loc=(0, 0, 0.015), bevel=0.006, material=m_post),
        rounded_box("Post", size=(0.07, 0.07, 0.70), loc=(0, 0, 0.36), bevel_ratio=0.14, segments=1, material=m_post),
    ]
    join_objects(static_parts, "Stand", parent=root)

    head = create_empty("Head", loc=(0, 0, 0.80), rot=(math.radians(52.0), 0.0, 0.0), parent=root)
    head_parts = [
        rounded_box("Housing", size=(0.32, 0.22, 0.07), loc=(0, 0, 0), bevel_ratio=0.09, segments=2, material=m_housing),
        rounded_box("Trim", size=(0.28, 0.18, 0.02), loc=(0, 0, 0.034), bevel_ratio=0.08, segments=1, material=m_trim),
    ]
    join_objects(head_parts, "HousingMesh", parent=head)
    pillow_key("Btn_Main", size=(0.24, 0.14, 0.044), loc=(0, 0, 0.056), material=m_btn, flat=True, parent=head)

    export_glb(os.path.join(out_dir, "bet_button.glb"))


def build(out_dir: str):
    build_keypad(out_dir)
    build_bet_button(out_dir)
