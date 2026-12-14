import math
import os
from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    faceted_sphere, pillow_key, join_objects, export_glb
)


def build_wheel_of_fortune(out_dir: str):
    reset_scene()
    m_wood = mat("WofCabinet", "#59301F", rough=0.74)
    m_gold = mat("WofGold", "#F5BE32", rough=0.36, metal=0.60)
    m_red = mat("WofRed", "#E03A3E", rough=0.72)
    m_bg = mat("WofSignBg", "#1E162B", rough=0.70)
    m_neon = mat("WofNeon_Emit", "#FFD23F", rough=0.40, emit="#FFD23F", emit_strength=1.4)

    seg_colors = [
        "#eab308", "#475569", "#0284c7", "#1e293b", "#16a34a", "#475569",
        "#0284c7", "#d97706", "#475569", "#1e293b", "#0284c7", "#475569",
        "#9333ea", "#475569", "#0284c7", "#1e293b", "#16a34a", "#0284c7",
        "#475569", "#d97706", "#0284c7", "#1e293b", "#0284c7", "#475569",
    ]
    seg_mats = {c: mat(f"WofSeg_{c[1:]}", c, rough=0.75) for c in set(seg_colors)}

    root = create_empty("WofRoot")
    static_parts = [
        rounded_box("Pedestal", size=(1.55, 0.72, 0.92), loc=(0, 0, 0.46), bevel_ratio=0.07, segments=2, material=m_wood),
        rounded_box("PedTrim", size=(1.60, 0.76, 0.08), loc=(0, 0, 0.92), bevel_ratio=0.14, segments=1, material=m_gold),
        rounded_box("BackPost", size=(0.24, 0.20, 1.55), loc=(0, 0.24, 1.68), bevel_ratio=0.10, segments=1, material=m_wood),
        # Top clapper pointer
        rounded_box("Clapper", size=(0.10, 0.10, 0.22), loc=(0, -0.10, 2.58), bevel_ratio=0.18, segments=1, material=m_red),
        # Marquee header
        rounded_box("SignFrame", size=(1.95, 0.14, 0.36), loc=(0, 0.22, 2.86), bevel_ratio=0.10, segments=2, material=m_bg),
        rounded_box("SignTrim", size=(1.98, 0.05, 0.04), loc=(0, 0.15, 3.03), material=m_neon),
    ]
    join_objects(static_parts, "WofBody", parent=root)

    # Rotating 24-segment wheel rotor (rotates around Blender Y -> Godot Z!)
    rotor = create_empty("WheelRotor", loc=(0, -0.02, 1.76), parent=root)
    rparts = [
        cylinder("WheelBack", radius=0.78, depth=0.09, vertices=24, loc=(0, 0.03, 0), rot=(math.pi * 0.5, 0, 0), bevel=0.015, material=m_gold),
        faceted_sphere("Hub", radius=0.17, loc=(0, -0.05, 0), scale=(1, 0.6, 1), subdivisions=2, material=m_gold),
    ]
    for i, hex_c in enumerate(seg_colors):
        ang = (i + 0.5) * (math.tau / 24.0)
        wx = math.cos(ang) * 0.46
        wz = math.sin(ang) * 0.46
        rparts.append(rounded_box(
            f"Seg_{i}", size=(0.56, 0.04, 0.165),
            loc=(wx, -0.02, wz), rot=(0, -ang, 0), bevel_ratio=0.06, segments=1, material=seg_mats[hex_c]
        ))
    join_objects(rparts, "WheelRotorMesh", parent=rotor)

    create_empty("KeypadAnchor", loc=(1.22, -0.45, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.66, -0.70, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.14, 2.86), parent=root)
    export_glb(os.path.join(out_dir, "wheel_of_fortune.glb"))


def build_duck_race(out_dir: str):
    reset_scene()
    m_wood = mat("DuckCabinet", "#2B3A67", rough=0.76)
    m_water = mat("DuckWater", "#2AA9E0", rough=0.35)
    m_gold = mat("DuckGold", "#FFD23F", rough=0.40, metal=0.45)
    m_white = mat("DuckFinish", "#F8FAFC", rough=0.75)
    m_bg = mat("DuckSignBg", "#1E162B", rough=0.70)
    duck_hex = ["#FACC15", "#EF4444", "#3B82F6", "#22C55E"]
    duck_mats = [mat(f"DuckCol_{i}", c, rough=0.76) for i, c in enumerate(duck_hex)]
    m_beak = mat("DuckBeak", "#F97316", rough=0.75)

    root = create_empty("DuckRaceRoot")
    static_parts = [
        rounded_box("Base", size=(2.40, 1.15, 0.84), loc=(0, 0, 0.42), bevel_ratio=0.06, segments=2, material=m_wood),
        rounded_box("Water", size=(2.18, 0.92, 0.06), loc=(0, 0, 0.85), bevel_ratio=0.04, segments=1, material=m_water),
        rounded_box("FinishLine", size=(0.08, 0.92, 0.07), loc=(0.92, 0, 0.86), material=m_white),
        rounded_box("SignFrame", size=(2.05, 0.14, 0.36), loc=(0, 0.56, 2.02), bevel_ratio=0.10, segments=2, material=m_bg),
        cylinder("PostL", radius=0.04, depth=1.15, vertices=8, loc=(-0.95, 0.56, 1.42), material=m_gold),
        cylinder("PostR", radius=0.04, depth=1.15, vertices=8, loc=(0.95, 0.56, 1.42), material=m_gold),
    ]
    for i in range(3):
        ly = -0.22 + i * 0.22
        static_parts.append(rounded_box(f"Div_{i}", size=(2.14, 0.025, 0.06), loc=(0, ly, 0.89), material=m_gold))
    join_objects(static_parts, "DuckTrackBody", parent=root)

    # 4 movable ducks + 4 physical choice buttons on front rail
    for i in range(4):
        ly = -0.33 + i * 0.22
        duck = create_empty(f"Duck_{i}", loc=(-0.88, ly, 0.95), parent=root)
        dparts = [
            faceted_sphere(f"DBody_{i}", radius=0.075, loc=(0, 0, 0), scale=(1.25, 0.85, 0.78), subdivisions=1, material=duck_mats[i]),
            faceted_sphere(f"DHead_{i}", radius=0.052, loc=(0.075, 0, 0.062), subdivisions=1, material=duck_mats[i]),
            rounded_box(f"DBeak_{i}", size=(0.055, 0.036, 0.022), loc=(0.13, 0, 0.055), bevel_ratio=0.2, segments=1, material=m_beak),
        ]
        join_objects(dparts, f"DuckMesh_{i}", parent=duck)

        bx = -0.72 + i * 0.48
        pillow_key(f"Choice_{i}", size=(0.34, 0.14, 0.05), loc=(bx, -0.58, 0.90), material=duck_mats[i], flat=True, parent=root)

    create_empty("KeypadAnchor", loc=(1.55, -0.52, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.95, -0.82, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.48, 2.02), parent=root)
    export_glb(os.path.join(out_dir, "duck_race.glb"))


def build_blackjack(out_dir: str):
    reset_scene()
    m_wood = mat("BjWood", "#542E1E", rough=0.74)
    m_felt = mat("BjFelt", "#167A45", rough=0.88)
    m_gold = mat("BjGold", "#F5BE32", rough=0.38, metal=0.55)
    m_hit = mat("BjHit_Emit", "#2ECC71", rough=0.55, emit="#3EE06B", emit_strength=0.9)
    m_stand = mat("BjStand_Emit", "#F59E0B", rough=0.55, emit="#F59E0B", emit_strength=0.9)
    m_dbl = mat("BjDouble_Emit", "#3B82F6", rough=0.55, emit="#3B82F6", emit_strength=0.9)
    m_bg = mat("BjSignBg", "#1E162B", rough=0.70)

    root = create_empty("BlackjackRoot")
    static_parts = [
        cylinder("Pedestal", radius=0.58, depth=0.80, vertices=14, loc=(0, 0.05, 0.40), bevel=0.03, material=m_wood),
        cylinder("TableTop", radius=1.18, depth=0.14, vertices=18, loc=(0, 0.05, 0.85), bevel=0.03, material=m_wood),
        cylinder("Felt", radius=1.04, depth=0.04, vertices=18, loc=(0, 0.05, 0.92), material=m_felt),
        rounded_box("Shoe", size=(0.18, 0.28, 0.14), loc=(0.68, 0.44, 1.01), bevel_ratio=0.10, segments=1, material=m_wood),
        rounded_box("SignFrame", size=(1.80, 0.14, 0.36), loc=(0, 0.92, 2.15), bevel_ratio=0.10, segments=2, material=m_bg),
        cylinder("PostL", radius=0.04, depth=1.25, vertices=8, loc=(-0.82, 0.92, 1.50), material=m_gold),
        cylinder("PostR", radius=0.04, depth=1.25, vertices=8, loc=(0.82, 0.92, 1.50), material=m_gold),
    ]
    join_objects(static_parts, "BlackjackBody", parent=root)

    # 3 physical in-round action buttons along front rim
    pillow_key("Action_hit", size=(0.34, 0.14, 0.06), loc=(-0.44, -0.92, 0.96), material=m_hit, flat=True, parent=root)
    pillow_key("Action_stand", size=(0.34, 0.14, 0.06), loc=(0.00, -0.98, 0.96), material=m_stand, flat=True, parent=root)
    pillow_key("Action_double", size=(0.34, 0.14, 0.06), loc=(0.44, -0.92, 0.96), material=m_dbl, flat=True, parent=root)

    create_empty("DealerCardAnchor", loc=(0.0, 0.36, 0.97), parent=root)
    create_empty("PlayerCardAnchor", loc=(0.0, -0.26, 0.97), parent=root)
    create_empty("DealerAnchor", loc=(0.0, 1.32, 0.0), parent=root)
    create_empty("KeypadAnchor", loc=(1.42, -0.55, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.95, -0.95, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.84, 2.15), parent=root)
    export_glb(os.path.join(out_dir, "blackjack.glb"))


def build_slots(out_dir: str):
    reset_scene()
    m_gold = mat("SlotGold", "#EAB308", rough=0.38, metal=0.55)
    m_sand = mat("SlotSand", "#C89D54", rough=0.76)
    m_lapis = mat("SlotLapis", "#1E3A8A", rough=0.70)
    m_reel = mat("SlotReel", "#FFF8E7", rough=0.78)
    m_red = mat("SlotBall", "#E03A3E", rough=0.50)
    m_bg = mat("SlotSignBg", "#1E162B", rough=0.70)
    m_neon = mat("SlotNeon_Emit", "#FACC15", rough=0.40, emit="#FACC15", emit_strength=1.4)

    root = create_empty("SlotsRoot")
    static_parts = [
        rounded_box("LowerCab", size=(1.18, 0.78, 0.96), loc=(0, 0, 0.48), bevel_ratio=0.07, segments=2, material=m_lapis),
        rounded_box("UpperCab", size=(1.14, 0.66, 1.05), loc=(0, 0.05, 1.48), bevel_ratio=0.07, segments=2, material=m_sand),
        rounded_box("Crown", size=(1.26, 0.72, 0.24), loc=(0, 0.04, 2.10), bevel_ratio=0.10, segments=2, material=m_gold),
        rounded_box("SignFrame", size=(1.20, 0.14, 0.34), loc=(0, -0.26, 2.38), bevel_ratio=0.10, segments=2, material=m_bg),
        rounded_box("PaylineBar", size=(0.98, 0.04, 0.03), loc=(0, -0.30, 1.48), material=m_neon),
        cylinder("LeverArm", radius=0.025, depth=0.55, vertices=8, loc=(0.66, -0.02, 1.42), rot=(0.35, 0, -0.18), material=m_gold),
        faceted_sphere("LeverKnob", radius=0.075, loc=(0.71, -0.12, 1.68), subdivisions=1, material=m_red),
    ]
    join_objects(static_parts, "SlotsCabinet", parent=root)

    # 3 independent rotating reels (rotate around X)
    for i in range(3):
        rx = -0.30 + i * 0.30
        reel = create_empty(f"Reel_{i}", loc=(rx, -0.18, 1.48), parent=root)
        cylinder(f"ReelCyl_{i}", radius=0.22, depth=0.22, vertices=8, loc=(0, 0, 0), rot=(0, math.pi * 0.5, 0), material=m_reel, parent=reel)

    create_empty("KeypadAnchor", loc=(1.10, -0.45, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.55, -0.68, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, -0.34, 2.38), parent=root)
    export_glb(os.path.join(out_dir, "slots.glb"))


def build_street_craps(out_dir: str):
    reset_scene()
    m_wood = mat("CrapsWood", "#4D2B1D", rough=0.76)
    m_felt = mat("CrapsFelt", "#15803D", rough=0.88)
    m_gold = mat("CrapsGold", "#F5BE32", rough=0.38, metal=0.55)
    m_die = mat("DieWhite", "#FFFDF7", rough=0.60)
    m_pad1 = mat("CrapsPass", "#22C55E", rough=0.75)
    m_pad2 = mat("CrapsDont", "#EF4444", rough=0.75)
    m_pad3 = mat("CrapsField", "#EAB308", rough=0.75)
    m_pad4 = mat("CrapsSeven", "#A855F7", rough=0.75)
    m_bg = mat("CrapsSignBg", "#1E162B", rough=0.70)

    root = create_empty("CrapsRoot")
    static_parts = [
        rounded_box("Base", size=(2.20, 1.18, 0.78), loc=(0, 0, 0.39), bevel_ratio=0.06, segments=2, material=m_wood),
        rounded_box("Felt", size=(1.98, 0.96, 0.04), loc=(0, 0, 0.80), material=m_felt),
        # High wooden craps walls
        rounded_box("WallBack", size=(2.24, 0.12, 0.28), loc=(0, 0.55, 0.92), bevel_ratio=0.14, segments=2, material=m_wood),
        rounded_box("WallFront", size=(2.24, 0.12, 0.28), loc=(0, -0.55, 0.92), bevel_ratio=0.14, segments=2, material=m_wood),
        rounded_box("WallL", size=(0.12, 1.22, 0.28), loc=(-1.06, 0, 0.92), bevel_ratio=0.14, segments=2, material=m_wood),
        rounded_box("WallR", size=(0.12, 1.22, 0.28), loc=(1.06, 0, 0.92), bevel_ratio=0.14, segments=2, material=m_wood),
        rounded_box("SignFrame", size=(1.95, 0.14, 0.36), loc=(0, 0.58, 2.08), bevel_ratio=0.10, segments=2, material=m_bg),
        cylinder("PostL", radius=0.04, depth=1.12, vertices=8, loc=(-0.90, 0.58, 1.48), material=m_gold),
        cylinder("PostR", radius=0.04, depth=1.12, vertices=8, loc=(0.90, 0.58, 1.48), material=m_gold),
    ]
    join_objects(static_parts, "CrapsBody", parent=root)

    # 2 independent low-poly dice
    rounded_box("Die_0", size=(0.12, 0.12, 0.12), loc=(-0.22, 0.12, 0.88), bevel_ratio=0.16, segments=2, material=m_die, parent=root)
    rounded_box("Die_1", size=(0.12, 0.12, 0.12), loc=(0.22, 0.12, 0.88), bevel_ratio=0.16, segments=2, material=m_die, parent=root)

    # 4 choice pads
    for cname, cx, cm in [
        ("Choice_pass", -0.68, m_pad1),
        ("Choice_dont_pass", -0.22, m_pad2),
        ("Choice_field", 0.24, m_pad3),
        ("Choice_seven", 0.70, m_pad4),
    ]:
        pillow_key(cname, size=(0.38, 0.22, 0.04), loc=(cx, -0.32, 0.84), material=cm, flat=True, parent=root)

    create_empty("KeypadAnchor", loc=(1.46, -0.52, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.92, -0.82, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.50, 2.08), parent=root)
    export_glb(os.path.join(out_dir, "street_craps.glb"))


def build(out_dir: str):
    build_wheel_of_fortune(out_dir)
    build_duck_race(out_dir)
    build_blackjack(out_dir)
    build_slots(out_dir)
    build_street_craps(out_dir)
