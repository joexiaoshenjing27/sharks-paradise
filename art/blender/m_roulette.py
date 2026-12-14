import math
import os
from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    faceted_sphere, join_objects, export_glb
)


def build(out_dir: str):
    """Stylized low-poly Roulette table (showcase machine for M3)."""
    reset_scene()
    m_wood = mat("CasinoWood", "#5C3322", rough=0.72, metal=0.0)
    m_wood_dark = mat("CasinoWoodDark", "#3B2016", rough=0.76, metal=0.0)
    m_felt = mat("FeltGreen", "#19874B", rough=0.88, metal=0.0)
    m_gold = mat("GoldTrim", "#F2BE38", rough=0.35, metal=0.60)
    m_red = mat("RouletteRed", "#D93030", rough=0.78)
    m_black = mat("RouletteBlack", "#1D1B26", rough=0.78)
    m_green0 = mat("RouletteZero", "#1E9E52", rough=0.78)
    m_ivory = mat("BallIvory", "#FFFDF7", rough=0.35)
    m_neon = mat("NeonGold_Emit", "#FFD23F", rough=0.40, emit="#FFD23F", emit_strength=1.5)
    m_sign_bg = mat("SignBg", "#1E162B", rough=0.70)

    root = create_empty("RouletteRoot")

    # Table base + padded rail + emerald felt + marquee arch (joined static)
    static_parts = [
        # Chunky pedestal legs
        rounded_box("LegL", size=(0.42, 0.90, 0.78), loc=(-0.78, 0.0, 0.39), bevel_ratio=0.08, segments=2, material=m_wood_dark),
        rounded_box("LegR", size=(0.42, 0.90, 0.78), loc=(0.78, 0.0, 0.39), bevel_ratio=0.08, segments=2, material=m_wood_dark),
        rounded_box("Apron", size=(2.20, 1.05, 0.16), loc=(0.0, 0.0, 0.80), bevel_ratio=0.08, segments=2, material=m_wood),
        # Outer padded wood bumper rim
        rounded_box("RimBack", size=(2.38, 0.14, 0.14), loc=(0.0, 0.62, 0.91), bevel_ratio=0.18, segments=2, material=m_wood),
        rounded_box("RimFront", size=(2.38, 0.14, 0.14), loc=(0.0, -0.62, 0.91), bevel_ratio=0.18, segments=2, material=m_wood),
        rounded_box("RimLeft", size=(0.14, 1.38, 0.14), loc=(-1.12, 0.0, 0.91), bevel_ratio=0.18, segments=2, material=m_wood),
        rounded_box("RimRight", size=(0.14, 1.38, 0.14), loc=(1.12, 0.0, 0.91), bevel_ratio=0.18, segments=2, material=m_wood),
        # Green felt betting surface
        rounded_box("Felt", size=(2.12, 1.12, 0.04), loc=(0.0, 0.0, 0.885), bevel_ratio=0.04, segments=1, material=m_felt),
        # Wheel outer bowl
        cylinder("BowlBase", radius=0.44, depth=0.16, vertices=20, loc=(-0.58, 0.02, 0.96), bevel=0.02, material=m_wood),
        cylinder("BowlRim", radius=0.45, radius2=0.42, depth=0.05, vertices=20, loc=(-0.58, 0.02, 1.05), material=m_gold),
        # Marquee arch pillars + sign header at back (+Y in Blender -> -Z in Godot)
        cylinder("ArchL", radius=0.045, depth=1.35, vertices=10, loc=(-0.95, 0.64, 1.56), material=m_gold),
        cylinder("ArchR", radius=0.045, depth=1.35, vertices=10, loc=(0.95, 0.64, 1.56), material=m_gold),
        rounded_box("SignFrame", size=(2.10, 0.14, 0.42), loc=(0.0, 0.64, 2.28), bevel_ratio=0.10, segments=2, material=m_sign_bg),
        rounded_box("SignNeonTop", size=(2.02, 0.04, 0.04), loc=(0.0, 0.57, 2.46), bevel_ratio=0.20, segments=1, material=m_neon),
        rounded_box("SignNeonBot", size=(2.02, 0.04, 0.04), loc=(0.0, 0.57, 2.10), bevel_ratio=0.20, segments=1, material=m_neon),
    ]
    join_objects(static_parts, "TableBody", parent=root)

    # Rotating wheel rotor (separate node so Godot spins it!)
    rotor = create_empty("Rotor", loc=(-0.58, 0.02, 1.02), parent=root)
    rotor_parts = [
        cylinder("RotorDish", radius=0.35, depth=0.05, vertices=20, loc=(0, 0, 0), material=m_wood_dark),
        cylinder("Turret", radius=0.075, radius2=0.035, depth=0.14, vertices=12, loc=(0, 0, 0.08), material=m_gold),
        rounded_box("CrossA", size=(0.24, 0.024, 0.024), loc=(0, 0, 0.12), bevel_ratio=0.2, segments=1, material=m_gold),
        rounded_box("CrossB", size=(0.024, 0.24, 0.024), loc=(0, 0, 0.12), bevel_ratio=0.2, segments=1, material=m_gold),
    ]
    # 18 alternating red/black/green low-poly wedges on rotor
    for i in range(18):
        ang = (i / 18.0) * math.tau
        wm = m_green0 if i == 0 else (m_red if i % 2 == 1 else m_black)
        wx = math.cos(ang) * 0.26
        wy = math.sin(ang) * 0.26
        rotor_parts.append(rounded_box(
            f"Pocket_{i}", size=(0.11, 0.065, 0.025),
            loc=(wx, wy, 0.032), rot=(0, 0, ang), bevel_ratio=0.1, segments=1, material=wm
        ))
    join_objects(rotor_parts, "RotorMesh", parent=rotor)

    # Ball pivot (Godot rotates this independently)
    ball_pivot = create_empty("BallPivot", loc=(-0.58, 0.02, 1.06), parent=root)
    faceted_sphere("Ball", radius=0.024, loc=(0.30, 0, 0), subdivisions=1, material=m_ivory, flat=True, parent=ball_pivot)

    # Choice pad meshes on felt (Red / Black / Even / Odd / Low / High / Zero)
    choices = [
        ("Choice_red",   0.22,  0.22, m_red),
        ("Choice_black", 0.62,  0.22, m_black),
        ("Choice_even",  0.22, -0.02, m_wood),
        ("Choice_odd",   0.62, -0.02, m_wood),
        ("Choice_low",   0.22, -0.26, m_wood_dark),
        ("Choice_high",  0.62, -0.26, m_wood_dark),
        ("Choice_zero",  0.92,  0.00, m_green0),
    ]
    for cname, cx, cy, cm in choices:
        sx = 0.16 if cname == "Choice_zero" else 0.34
        sy = 0.68 if cname == "Choice_zero" else 0.19
        rounded_box(cname, size=(sx, sy, 0.025), loc=(cx, cy, 0.912), bevel_ratio=0.14, segments=1, material=cm, parent=root)

    # Anchors for Keypad, BetButton, Dealer, SignText
    create_empty("KeypadAnchor", loc=(1.48, -0.58, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.88, -0.82, 0.0), parent=root)
    create_empty("DealerAnchor", loc=(0.0, 0.98, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.56, 2.28), parent=root)

    export_glb(os.path.join(out_dir, "roulette.glb"))
