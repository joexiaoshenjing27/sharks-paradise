import math
import os
from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    faceted_sphere, pillow_key, join_objects, export_glb
)


def build_wheel_of_fortune(out_dir: str):
    reset_scene()
    m_wood = mat("WofCabinet", "#59301F", rough=0.74)
    m_wood_dark = mat("WofCabinetDark", "#3B1E12", rough=0.78)
    m_gold = mat("WofGold", "#F5BE32", rough=0.36, metal=0.60)
    m_chrome = mat("WofChrome", "#E2E8F0", rough=0.25, metal=0.85)
    m_red = mat("WofRed", "#E03A3E", rough=0.65)
    m_bg = mat("WofSignBg", "#1E162B", rough=0.70)
    m_plaque = mat("WofPlaque", "#141024", rough=0.68)
    m_neon = mat("WofNeon_Emit", "#FFD23F", rough=0.40, emit="#FFD23F", emit_strength=1.5)
    m_bulb = mat("WofBulb_Emit", "#FFF7CC", rough=0.30, emit="#FACC15", emit_strength=1.6)

    # Exact 24-segment WOF_SEGMENTS order
    seg_colors = [
        "#eab308", "#475569", "#0284c7", "#1e293b", "#16a34a", "#475569",
        "#0284c7", "#d97706", "#475569", "#1e293b", "#0284c7", "#475569",
        "#9333ea", "#475569", "#0284c7", "#1e293b", "#16a34a", "#0284c7",
        "#475569", "#d97706", "#0284c7", "#1e293b", "#0284c7", "#475569",
    ]
    seg_mats = {c: mat(f"WofSeg_{c[1:]}", c, rough=0.72) for c in set(seg_colors)}

    root = create_empty("WofRoot")

    # Cabinet + twin walnut stanchions + front legend plaque + marquee
    static_parts = [
        rounded_box("Pedestal", size=(1.68, 0.78, 0.90), loc=(0, 0, 0.45), bevel_ratio=0.07, segments=2, material=m_wood),
        rounded_box("PedBase", size=(1.78, 0.86, 0.12), loc=(0, 0, 0.06), bevel_ratio=0.10, segments=1, material=m_wood_dark),
        rounded_box("PedTrim", size=(1.72, 0.82, 0.08), loc=(0, 0, 0.91), bevel_ratio=0.14, segments=1, material=m_gold),
        rounded_box("LegendFrame", size=(1.42, 0.06, 0.36), loc=(0, -0.39, 0.56), bevel_ratio=0.12, segments=1, material=m_gold),
        rounded_box("LegendBg", size=(1.34, 0.05, 0.28), loc=(0, -0.405, 0.56), bevel_ratio=0.08, segments=1, material=m_plaque),
        rounded_box("StanchionL", size=(0.16, 0.22, 1.56), loc=(-0.72, 0.18, 1.66), bevel_ratio=0.12, segments=1, material=m_wood),
        rounded_box("StanchionR", size=(0.16, 0.22, 1.56), loc=(0.72, 0.18, 1.66), bevel_ratio=0.12, segments=1, material=m_wood),
        rounded_box("BackPost", size=(0.28, 0.20, 1.58), loc=(0, 0.24, 1.68), bevel_ratio=0.10, segments=1, material=m_wood_dark),
        cylinder("OuterHalo", radius=0.86, depth=0.07, vertices=24, loc=(0, 0.08, 1.76), rot=(math.pi * 0.5, 0, 0), bevel=0.015, material=m_gold),
        rounded_box("ClapperBracket", size=(0.16, 0.16, 0.12), loc=(0, -0.04, 2.66), bevel_ratio=0.15, segments=1, material=m_gold),
        rounded_box("SignFrame", size=(1.98, 0.16, 0.38), loc=(0, 0.22, 2.94), bevel_ratio=0.10, segments=2, material=m_bg),
        rounded_box("SignTrimTop", size=(2.02, 0.05, 0.04), loc=(0, 0.14, 3.12), material=m_neon),
        rounded_box("SignTrimBot", size=(2.02, 0.05, 0.04), loc=(0, 0.14, 2.76), material=m_neon),
    ]
    join_objects(static_parts, "WofBody", parent=root)

    # 24 outer chasing bulbs joined as 1 mesh
    bulb_parts = []
    for i in range(24):
        ang = (i / 24.0) * math.tau
        bx = math.cos(ang) * 0.835
        bz = 1.76 + math.sin(ang) * 0.835
        bulb_parts.append(faceted_sphere(f"Bulb_{i}", radius=0.028, loc=(bx, 0.03, bz), subdivisions=1, material=m_bulb))
    join_objects(bulb_parts, "BulbRing", parent=root)

    # Rotating 24-segment wheel rotor (clockwise segments so Godot rot.z = PI/2 + (i+0.5)*step lands seg i at 12 o'clock)
    rotor = create_empty("WheelRotor", loc=(0, -0.02, 1.76), parent=root)
    rparts = [
        cylinder("WheelBack", radius=0.79, depth=0.08, vertices=24, loc=(0, 0.03, 0), rot=(math.pi * 0.5, 0, 0), bevel=0.015, material=m_gold),
        faceted_sphere("Hub", radius=0.16, loc=(0, -0.05, 0), scale=(1, 0.55, 1), subdivisions=2, material=m_gold),
        faceted_sphere("HubCap", radius=0.08, loc=(0, -0.095, 0), scale=(1, 0.55, 1), subdivisions=1, material=m_red),
    ]
    for i, hex_c in enumerate(seg_colors):
        ang = -(i + 0.5) * (math.tau / 24.0)
        wx = math.cos(ang) * 0.46
        wz = math.sin(ang) * 0.46
        rparts.append(rounded_box(
            f"Seg_{i}", size=(0.56, 0.042, 0.162),
            loc=(wx, -0.02, wz), rot=(0, -ang, 0), bevel_ratio=0.06, segments=1, material=seg_mats[hex_c]
        ))
        pang = -(i * (math.tau / 24.0))
        px = math.cos(pang) * 0.755
        pz = math.sin(pang) * 0.755
        rparts.append(cylinder(
            f"Peg_{i}", radius=0.015, depth=0.085, vertices=6,
            loc=(px, -0.055, pz), rot=(math.pi * 0.5, 0, 0), material=m_chrome
        ))
    join_objects(rparts, "WheelRotorMesh", parent=rotor)

    # Hinged red clapper at 12 o'clock
    clapper_pivot = create_empty("ClapperPivot", loc=(0, -0.085, 2.63), parent=root)
    cparts = [
        cylinder("ClapperPin", radius=0.028, depth=0.06, vertices=8, loc=(0, 0, 0), rot=(math.pi * 0.5, 0, 0), material=m_gold),
        cylinder("ClapperBlade", radius=0.055, radius2=0.008, depth=0.22, vertices=4, loc=(0, 0, -0.11), rot=(0, math.pi, 0), material=m_red),
    ]
    join_objects(cparts, "ClapperMesh", parent=clapper_pivot)

    # Movable pull handle on right side
    handle_pivot = create_empty("PullHandle", loc=(0.86, -0.06, 1.48), parent=root)
    hparts = [
        cylinder("HandleHub", radius=0.06, depth=0.10, vertices=10, loc=(0, 0, 0), rot=(0, math.pi * 0.5, 0), material=m_gold),
        cylinder("HandleRod", radius=0.024, depth=0.48, vertices=8, loc=(0.06, -0.04, 0.22), rot=(0.18, 0, -0.12), material=m_chrome),
        faceted_sphere("HandleBall", radius=0.078, loc=(0.09, -0.09, 0.46), subdivisions=2, material=m_red),
    ]
    join_objects(hparts, "PullHandleMesh", parent=handle_pivot)

    create_empty("LegendAnchor", loc=(0.0, -0.435, 0.56), parent=root)
    create_empty("DisplayAnchor", loc=(0.0, -0.435, 0.78), parent=root)
    create_empty("KeypadAnchor", loc=(1.26, -0.45, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.68, -0.72, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.13, 2.94), parent=root)
    export_glb(os.path.join(out_dir, "wheel_of_fortune.glb"))


def build_duck_race(out_dir: str):
    reset_scene()
    m_wood = mat("DuckCabinet", "#2B3A67", rough=0.76)
    m_trim = mat("DuckNavyDark", "#1B2545", rough=0.80)
    m_water = mat("DuckWater", "#2AA9E0", rough=0.32)
    m_gold = mat("DuckGold", "#FFD23F", rough=0.38, metal=0.50)
    m_white = mat("DuckFinish", "#F8FAFC", rough=0.75)
    m_black = mat("DuckCheckDark", "#1E293B", rough=0.78)
    m_bg = mat("DuckSignBg", "#1E162B", rough=0.70)
    m_strobe = mat("DuckStrobe_Emit", "#F8FAFC", rough=0.35, emit="#FACC15", emit_strength=1.4)
    duck_hex = ["#FACC15", "#EF4444", "#3B82F6", "#22C55E"]
    duck_mats = [mat(f"DuckCol_{i}", c, rough=0.72) for i, c in enumerate(duck_hex)]
    m_beak = mat("DuckBeak", "#F97316", rough=0.70)
    m_eye = mat("DuckEye", "#0F172A", rough=0.40)

    root = create_empty("DuckRaceRoot")
    static_parts = [
        rounded_box("Base", size=(2.52, 1.24, 0.84), loc=(0, 0, 0.42), bevel_ratio=0.06, segments=2, material=m_wood),
        rounded_box("BasePlinth", size=(2.60, 1.32, 0.10), loc=(0, 0, 0.05), bevel_ratio=0.10, segments=1, material=m_trim),
        rounded_box("RimBack", size=(2.56, 0.10, 0.18), loc=(0, 0.58, 0.91), bevel_ratio=0.16, segments=1, material=m_wood),
        rounded_box("RimFront", size=(2.56, 0.12, 0.14), loc=(0, -0.58, 0.89), bevel_ratio=0.16, segments=1, material=m_wood),
        rounded_box("RimL", size=(0.12, 1.24, 0.18), loc=(-1.22, 0, 0.91), bevel_ratio=0.16, segments=1, material=m_wood),
        rounded_box("RimR", size=(0.12, 1.24, 0.18), loc=(1.22, 0, 0.91), bevel_ratio=0.16, segments=1, material=m_wood),
        rounded_box("Water", size=(2.30, 1.00, 0.06), loc=(0, 0, 0.855), bevel_ratio=0.03, segments=1, material=m_water),
        cylinder("FinishPostF", radius=0.035, depth=0.62, vertices=8, loc=(0.94, -0.52, 1.18), material=m_gold),
        cylinder("FinishPostB", radius=0.035, depth=0.62, vertices=8, loc=(0.94, 0.52, 1.18), material=m_gold),
        rounded_box("FinishBeam", size=(0.10, 1.14, 0.11), loc=(0.94, 0, 1.48), bevel_ratio=0.12, segments=1, material=m_white),
        rounded_box("SignFrame", size=(2.15, 0.14, 0.36), loc=(0, 0.60, 2.06), bevel_ratio=0.10, segments=2, material=m_bg),
        cylinder("PostL", radius=0.04, depth=1.18, vertices=8, loc=(-0.98, 0.60, 1.46), material=m_gold),
        cylinder("PostR", radius=0.04, depth=1.18, vertices=8, loc=(0.98, 0.60, 1.46), material=m_gold),
    ]
    for k in range(8):
        cy = -0.42 + k * 0.12
        cm = m_black if k % 2 == 0 else m_white
        static_parts.append(rounded_box(f"FinTile_{k}", size=(0.07, 0.11, 0.015), loc=(0.94, cy, 0.892), material=cm))
        static_parts.append(rounded_box(f"GanTile_{k}", size=(0.11, 0.11, 0.06), loc=(0.94, cy, 1.48), material=cm))
    for i in range(3):
        ly = -0.24 + i * 0.24
        static_parts.append(rounded_box(f"Div_{i}", size=(2.24, 0.025, 0.055), loc=(0, ly, 0.895), material=m_gold))
    for i in range(4):
        ly = -0.36 + i * 0.24
        static_parts.append(cylinder(f"FlagPole_{i}", radius=0.012, depth=0.34, vertices=6, loc=(-1.08, ly, 1.06), material=m_gold))
        static_parts.append(rounded_box(f"Flag_{i}", size=(0.09, 0.02, 0.07), loc=(-1.04, ly, 1.19), bevel_ratio=0.15, segments=1, material=duck_mats[i]))
    join_objects(static_parts, "DuckTrackBody", parent=root)

    rounded_box("StrobeBar", size=(0.08, 1.02, 0.055), loc=(0.94, 0, 1.56), bevel_ratio=0.18, segments=1, material=m_strobe, parent=root)

    gate_pivot = create_empty("StartGate", loc=(-0.74, 0.0, 1.12), parent=root)
    gparts = [
        cylinder("GateShaft", radius=0.018, depth=1.08, vertices=8, loc=(0, 0, 0), rot=(math.pi * 0.5, 0, 0), material=m_gold),
        rounded_box("GateBar", size=(0.035, 1.02, 0.14), loc=(0, 0, -0.10), bevel_ratio=0.12, segments=1, material=m_white),
    ]
    for k in range(6):
        gparts.append(rounded_box(f"GateStripe_{k}", size=(0.042, 0.08, 0.14), loc=(0, -0.40 + k * 0.16, -0.10), material=m_black))
    join_objects(gparts, "StartGateMesh", parent=gate_pivot)

    for i in range(4):
        ly = -0.36 + i * 0.24
        duck = create_empty(f"Duck_{i}", loc=(-0.92, ly, 0.945), parent=root)
        dparts = [
            faceted_sphere(f"DBody_{i}", radius=0.078, loc=(0, 0, 0), scale=(1.28, 0.86, 0.78), subdivisions=1, material=duck_mats[i]),
            faceted_sphere(f"DTail_{i}", radius=0.042, loc=(-0.095, 0, 0.035), scale=(1.1, 0.65, 0.85), subdivisions=1, material=duck_mats[i]),
            faceted_sphere(f"DWingL_{i}", radius=0.048, loc=(-0.01, 0.068, 0.012), scale=(1.15, 0.35, 0.72), subdivisions=1, material=duck_mats[i]),
            faceted_sphere(f"DWingR_{i}", radius=0.048, loc=(-0.01, -0.068, 0.012), scale=(1.15, 0.35, 0.72), subdivisions=1, material=duck_mats[i]),
            faceted_sphere(f"DHead_{i}", radius=0.054, loc=(0.078, 0, 0.068), subdivisions=1, material=duck_mats[i]),
            rounded_box(f"DBeak_{i}", size=(0.058, 0.042, 0.024), loc=(0.132, 0, 0.058), bevel_ratio=0.22, segments=1, material=m_beak),
            faceted_sphere(f"DEyeL_{i}", radius=0.011, loc=(0.105, 0.034, 0.086), subdivisions=1, material=m_eye),
            faceted_sphere(f"DEyeR_{i}", radius=0.011, loc=(0.105, -0.034, 0.086), subdivisions=1, material=m_eye),
            rounded_box(f"DSaddle_{i}", size=(0.06, 0.095, 0.025), loc=(0.0, 0, 0.055), bevel_ratio=0.18, segments=1, material=m_white),
        ]
        join_objects(dparts, f"DuckMesh_{i}", parent=duck)

        bx = -0.75 + i * 0.50
        pillow_key(f"Choice_{i}", size=(0.36, 0.15, 0.055), loc=(bx, -0.60, 0.96), material=duck_mats[i], flat=True, parent=root)

    create_empty("KeypadAnchor", loc=(1.58, -0.52, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.98, -0.84, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.52, 2.06), parent=root)
    export_glb(os.path.join(out_dir, "duck_race.glb"))


def build_blackjack(out_dir: str):
    reset_scene()
    m_wood = mat("BjWood", "#542E1E", rough=0.74)
    m_wood_dark = mat("BjWoodDark", "#361C12", rough=0.78)
    m_felt = mat("BjFelt", "#167A45", rough=0.88)
    m_gold = mat("BjGold", "#F5BE32", rough=0.38, metal=0.55)
    m_card = mat("BjCardStack", "#FFFDF7", rough=0.58)
    m_card_back = mat("BjCardBack", "#B91C1C", rough=0.62)
    m_hit = mat("BjHit_Emit", "#2ECC71", rough=0.55, emit="#3EE06B", emit_strength=0.9)
    m_stand = mat("BjStand_Emit", "#F59E0B", rough=0.55, emit="#F59E0B", emit_strength=0.9)
    m_dbl = mat("BjDouble_Emit", "#3B82F6", rough=0.55, emit="#3B82F6", emit_strength=0.9)
    m_bg = mat("BjSignBg", "#1E162B", rough=0.70)
    m_plaque = mat("BjPlaque", "#0F172A", rough=0.68)

    root = create_empty("BlackjackRoot")
    static_parts = [
        cylinder("PedestalBase", radius=0.68, depth=0.10, vertices=16, loc=(0, 0.05, 0.05), bevel=0.02, material=m_wood_dark),
        cylinder("Pedestal", radius=0.54, depth=0.78, vertices=14, loc=(0, 0.05, 0.44), bevel=0.03, material=m_wood),
        cylinder("TableTop", radius=1.22, depth=0.14, vertices=20, loc=(0, 0.05, 0.85), bevel=0.035, material=m_wood),
        cylinder("Felt", radius=1.08, depth=0.04, vertices=20, loc=(0, 0.05, 0.92), material=m_felt),
        cylinder("BetCircleOuter", radius=0.17, depth=0.008, vertices=16, loc=(0, -0.58, 0.943), material=m_gold),
        cylinder("BetCircleInner", radius=0.145, depth=0.010, vertices=16, loc=(0, -0.58, 0.944), material=m_felt),
        rounded_box("ShoeBody", size=(0.17, 0.30, 0.14), loc=(0.68, 0.44, 1.01), rot=(0, 0, 0.32), bevel_ratio=0.10, segments=1, material=m_wood_dark),
        rounded_box("ShoeDeck", size=(0.12, 0.22, 0.10), loc=(0.67, 0.41, 1.01), rot=(0, 0, 0.32), bevel_ratio=0.05, segments=1, material=m_card),
        rounded_box("ShoeTopCard", size=(0.12, 0.18, 0.012), loc=(0.66, 0.39, 1.065), rot=(0, 0, 0.32), bevel_ratio=0.05, segments=1, material=m_card_back),
        rounded_box("DiscardTray", size=(0.15, 0.22, 0.09), loc=(-0.68, 0.44, 0.985), rot=(0, 0, -0.28), bevel_ratio=0.10, segments=1, material=m_wood_dark),
        rounded_box("DealerPlaque", size=(0.48, 0.14, 0.025), loc=(0.0, 0.64, 0.95), rot=(0.35, 0, 0), bevel_ratio=0.12, segments=1, material=m_plaque),
        rounded_box("PlayerPlaque", size=(0.48, 0.14, 0.025), loc=(0.0, -0.68, 0.95), rot=(-0.35, 0, 0), bevel_ratio=0.12, segments=1, material=m_plaque),
        rounded_box("SignFrame", size=(1.86, 0.14, 0.36), loc=(0, 0.94, 2.16), bevel_ratio=0.10, segments=2, material=m_bg),
        cylinder("PostL", radius=0.04, depth=1.25, vertices=8, loc=(-0.84, 0.94, 1.50), material=m_gold),
        cylinder("PostR", radius=0.04, depth=1.25, vertices=8, loc=(0.84, 0.94, 1.50), material=m_gold),
    ]
    join_objects(static_parts, "BlackjackBody", parent=root)

    pillow_key("Action_hit", size=(0.34, 0.15, 0.06), loc=(-0.44, -0.94, 0.96), material=m_hit, flat=True, parent=root)
    pillow_key("Action_stand", size=(0.34, 0.15, 0.06), loc=(0.00, -1.00, 0.96), material=m_stand, flat=True, parent=root)
    pillow_key("Action_double", size=(0.34, 0.15, 0.06), loc=(0.44, -0.94, 0.96), material=m_dbl, flat=True, parent=root)

    create_empty("ShoeAnchor", loc=(0.62, 0.36, 1.03), parent=root)
    create_empty("DealerCardAnchor", loc=(0.0, 0.32, 0.96), parent=root)
    create_empty("PlayerCardAnchor", loc=(0.0, -0.22, 0.96), parent=root)
    create_empty("DealerScoreAnchor", loc=(0.0, 0.64, 0.99), parent=root)
    create_empty("PlayerScoreAnchor", loc=(0.0, -0.68, 0.99), parent=root)
    create_empty("DealerAnchor", loc=(0.0, 1.32, 0.0), parent=root)
    create_empty("KeypadAnchor", loc=(1.44, -0.55, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.96, -0.96, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.86, 2.16), parent=root)
    export_glb(os.path.join(out_dir, "blackjack.glb"))


def build_slots(out_dir: str):
    reset_scene()
    m_gold = mat("SlotGold", "#EAB308", rough=0.36, metal=0.58)
    m_sand = mat("SlotSand", "#C89D54", rough=0.74)
    m_lapis = mat("SlotLapis", "#1E3A8A", rough=0.70)
    m_bay = mat("SlotBayDark", "#120D1F", rough=0.82)
    m_steel = mat("SlotSteel", "#CBD5E1", rough=0.32, metal=0.75)
    m_reel = mat("SlotReel", "#FFF8E7", rough=0.76)
    m_red = mat("SlotBall", "#E03A3E", rough=0.45)
    m_bg = mat("SlotSignBg", "#1E162B", rough=0.70)
    m_neon = mat("SlotNeon_Emit", "#FACC15", rough=0.40, emit="#FACC15", emit_strength=1.5)

    m_eye_bg = mat("SymEyeBg", "#1E1B4B", rough=0.72)
    m_eye_fg = mat("SymEyeFg", "#FACC15", rough=0.38, metal=0.50)
    m_ankh_bg = mat("SymAnkhBg", "#3B0764", rough=0.72)
    m_ankh_fg = mat("SymAnkhFg", "#F59E0B", rough=0.40, metal=0.45)
    m_beetle_bg = mat("SymBeetleBg", "#064E3B", rough=0.72)
    m_beetle_fg = mat("SymBeetleFg", "#4ADE80", rough=0.42)
    m_lotus_bg = mat("SymLotusBg", "#0C4A6E", rough=0.72)
    m_lotus_fg = mat("SymLotusFg", "#38BDF8", rough=0.42)

    root = create_empty("SlotsRoot")
    static_parts = [
        rounded_box("LowerCab", size=(1.28, 0.84, 0.94), loc=(0, 0, 0.47), bevel_ratio=0.07, segments=2, material=m_lapis),
        rounded_box("CoinTray", size=(0.94, 0.24, 0.14), loc=(0, -0.38, 0.32), bevel_ratio=0.14, segments=1, material=m_steel),
        rounded_box("UpperCab", size=(1.24, 0.72, 1.06), loc=(0, 0.06, 1.47), bevel_ratio=0.07, segments=2, material=m_sand),
        rounded_box("ReelBay", size=(1.02, 0.26, 0.56), loc=(0, -0.22, 1.48), bevel_ratio=0.05, segments=1, material=m_bay),
        cylinder("PillarL", radius=0.058, depth=1.02, vertices=8, loc=(-0.57, -0.27, 1.47), material=m_gold),
        cylinder("PillarR", radius=0.058, depth=1.02, vertices=8, loc=(0.57, -0.27, 1.47), material=m_gold),
        rounded_box("Crown", size=(1.38, 0.78, 0.22), loc=(0, 0.04, 2.08), bevel_ratio=0.10, segments=2, material=m_gold),
        faceted_sphere("SunDisc", radius=0.12, loc=(0, -0.36, 2.09), scale=(1.0, 0.45, 1.0), subdivisions=1, material=m_neon),
        rounded_box("WingL", size=(0.42, 0.06, 0.12), loc=(-0.34, -0.35, 2.09), rot=(0, -0.14, 0), bevel_ratio=0.18, segments=1, material=m_lapis),
        rounded_box("WingR", size=(0.42, 0.06, 0.12), loc=(0.34, -0.35, 2.09), rot=(0, 0.14, 0), bevel_ratio=0.18, segments=1, material=m_lapis),
        rounded_box("SignFrame", size=(1.26, 0.14, 0.34), loc=(0, -0.24, 2.40), bevel_ratio=0.10, segments=2, material=m_bg),
        rounded_box("PayPtrL", size=(0.08, 0.05, 0.05), loc=(-0.50, -0.34, 1.48), rot=(0, 0.78, 0), bevel_ratio=0.12, segments=1, material=m_neon),
        rounded_box("PayPtrR", size=(0.08, 0.05, 0.05), loc=(0.50, -0.34, 1.48), rot=(0, 0.78, 0), bevel_ratio=0.12, segments=1, material=m_neon),
        rounded_box("PaylineBar", size=(0.98, 0.015, 0.016), loc=(0, -0.36, 1.48), material=m_neon),
    ]
    join_objects(static_parts, "SlotsCabinet", parent=root)

    lever_pivot = create_empty("LeverPivot", loc=(0.66, -0.02, 1.24), parent=root)
    lparts = [
        cylinder("LeverHub", radius=0.065, depth=0.10, vertices=10, loc=(0, 0, 0), rot=(0, math.pi * 0.5, 0), material=m_gold),
        cylinder("LeverArm", radius=0.024, depth=0.52, vertices=8, loc=(0.06, -0.04, 0.24), rot=(0.18, 0, -0.10), material=m_steel),
        faceted_sphere("LeverKnob", radius=0.078, loc=(0.09, -0.09, 0.50), subdivisions=2, material=m_red),
    ]
    join_objects(lparts, "LeverMesh", parent=lever_pivot)

    step = math.tau / 8.0
    sym_defs = [
        (m_eye_bg, m_eye_fg, "eye"),
        (m_ankh_bg, m_ankh_fg, "ankh"),
        (m_beetle_bg, m_beetle_fg, "beetle"),
        (m_lotus_bg, m_lotus_fg, "lotus"),
    ]
    for i in range(3):
        rx = -0.30 + i * 0.30
        reel = create_empty(f"Reel_{i}", loc=(rx, -0.16, 1.48), parent=root)
        rparts = [
            cylinder(f"ReelCyl_{i}", radius=0.22, depth=0.23, vertices=8, loc=(0, 0, 0), rot=(0, math.pi * 0.5, 0), material=m_reel),
        ]
        for k in range(8):
            a_k = (k + 0.5) * step
            bg_m, fg_m, kind = sym_defs[k % 4]
            rad = 0.206
            cy = -math.cos(a_k) * rad
            cz = math.sin(a_k) * rad

            def face_pt(lx, ly, lz):
                ca = math.cos(-a_k)
                sa = math.sin(-a_k)
                ry = ly * ca - lz * sa
                rz = ly * sa + lz * ca
                return (lx, cy + ry, cz + rz)

            rparts.append(rounded_box(
                f"R{i}_S{k}_Bg", size=(0.18, 0.014, 0.135),
                loc=face_pt(0, -0.004, 0), rot=(-a_k, 0, 0), bevel_ratio=0.08, segments=1, material=bg_m
            ))
            if kind == "eye":
                rparts.append(rounded_box(f"R{i}_S{k}_E1", size=(0.115, 0.016, 0.052), loc=face_pt(0, -0.012, 0.005), rot=(-a_k, 0, 0), bevel_ratio=0.22, segments=1, material=fg_m))
                rparts.append(rounded_box(f"R{i}_S{k}_E2", size=(0.036, 0.020, 0.036), loc=face_pt(0, -0.015, 0.005), rot=(-a_k, 0, 0), bevel_ratio=0.20, segments=1, material=bg_m))
                rparts.append(rounded_box(f"R{i}_S{k}_E3", size=(0.125, 0.015, 0.016), loc=face_pt(0, -0.012, 0.044), rot=(-a_k, 0, 0), bevel_ratio=0.15, segments=1, material=fg_m))
            elif kind == "ankh":
                rparts.append(rounded_box(f"R{i}_S{k}_A1", size=(0.024, 0.016, 0.085), loc=face_pt(0, -0.012, -0.015), rot=(-a_k, 0, 0), bevel_ratio=0.18, segments=1, material=fg_m))
                rparts.append(rounded_box(f"R{i}_S{k}_A2", size=(0.095, 0.016, 0.022), loc=face_pt(0, -0.012, 0.008), rot=(-a_k, 0, 0), bevel_ratio=0.18, segments=1, material=fg_m))
                rparts.append(rounded_box(f"R{i}_S{k}_A3", size=(0.048, 0.016, 0.042), loc=face_pt(0, -0.012, 0.038), rot=(-a_k, 0, 0), bevel_ratio=0.24, segments=1, material=fg_m))
            elif kind == "beetle":
                rparts.append(rounded_box(f"R{i}_S{k}_B1", size=(0.068, 0.018, 0.082), loc=face_pt(0, -0.013, 0.0), rot=(-a_k, 0, 0), bevel_ratio=0.28, segments=1, material=fg_m))
                rparts.append(rounded_box(f"R{i}_S{k}_B2", size=(0.125, 0.014, 0.032), loc=face_pt(0, -0.010, 0.012), rot=(-a_k, 0, 0), bevel_ratio=0.20, segments=1, material=fg_m))
            else:
                rparts.append(rounded_box(f"R{i}_S{k}_L1", size=(0.032, 0.017, 0.088), loc=face_pt(0, -0.013, 0.006), rot=(-a_k, 0, 0), bevel_ratio=0.25, segments=1, material=fg_m))
                rparts.append(rounded_box(f"R{i}_S{k}_L2", size=(0.030, 0.015, 0.070), loc=face_pt(-0.038, -0.011, -0.004), rot=(-a_k, 0.35, 0), bevel_ratio=0.22, segments=1, material=fg_m))
                rparts.append(rounded_box(f"R{i}_S{k}_L3", size=(0.030, 0.015, 0.070), loc=face_pt(0.038, -0.011, -0.004), rot=(-a_k, -0.35, 0), bevel_ratio=0.22, segments=1, material=fg_m))
        join_objects(rparts, f"ReelMesh_{i}", parent=reel)

    create_empty("CoinTrayAnchor", loc=(0.0, -0.38, 0.42), parent=root)
    create_empty("KeypadAnchor", loc=(1.12, -0.45, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.55, -0.70, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, -0.32, 2.40), parent=root)
    export_glb(os.path.join(out_dir, "slots.glb"))


def _make_pipped_die(name: str, loc, m_body, m_pip, parent):
    """Build a 12cm low-poly beveled casino die matching DIE_FACE_ROTATIONS:
    Blender +Z(Godot +Y)=1, -Z=6, -Y(Godot +Z)=2, +Y=5, +X=3, -X=4."""
    s = 0.060
    off = 0.030
    pip_r = 0.0115
    die_pivot = create_empty(name, loc=loc, parent=parent)
    parts = [
        rounded_box(f"{name}_Cube", size=(0.12, 0.12, 0.12), loc=(0, 0, 0), bevel_ratio=0.16, segments=2, material=m_body),
    ]

    def add_pips(coords_2d, axis, sign):
        for idx, (u, v) in enumerate(coords_2d):
            if axis == 'z':
                p = (u * off, v * off, sign * (s + 0.001))
                sz = (pip_r * 2, pip_r * 2, 0.005)
            elif axis == 'y':
                p = (u * off, sign * (s + 0.001), v * off)
                sz = (pip_r * 2, 0.005, pip_r * 2)
            else:
                p = (sign * (s + 0.001), u * off, v * off)
                sz = (0.005, pip_r * 2, pip_r * 2)
            parts.append(rounded_box(f"{name}_P_{axis}_{sign}_{idx}", size=sz, loc=p, bevel_ratio=0.25, segments=1, material=m_pip))

    add_pips([(0, 0)], 'z', 1)
    add_pips([(-1, -1), (-1, 0), (-1, 1), (1, -1), (1, 0), (1, 1)], 'z', -1)
    add_pips([(-1, -1), (1, 1)], 'y', -1)
    add_pips([(-1, -1), (-1, 1), (0, 0), (1, -1), (1, 1)], 'y', 1)
    add_pips([(-1, -1), (0, 0), (1, 1)], 'x', 1)
    add_pips([(-1, -1), (-1, 1), (1, -1), (1, 1)], 'x', -1)

    join_objects(parts, f"{name}_Mesh", parent=die_pivot)
    return die_pivot


def build_street_craps(out_dir: str):
    reset_scene()
    m_wood = mat("CrapsWood", "#4D2B1D", rough=0.76)
    m_felt = mat("CrapsFelt", "#15803D", rough=0.88)
    m_bumper = mat("CrapsBumper", "#991B1B", rough=0.82)
    m_gold = mat("CrapsGold", "#F5BE32", rough=0.38, metal=0.55)
    m_die = mat("DieCrimson", "#DC2626", rough=0.38)
    m_pip = mat("DiePipWhite", "#FFFDF7", rough=0.55)
    m_puck_on = mat("PuckWhite", "#F8FAFC", rough=0.45)
    m_puck_off = mat("PuckBlack", "#0F172A", rough=0.55)
    m_box = mat("PointBox", "#14532D", rough=0.85)
    m_pad1 = mat("CrapsPass", "#16A34A", rough=0.72)
    m_pad2 = mat("CrapsDont", "#B91C1C", rough=0.72)
    m_pad3 = mat("CrapsField", "#2563EB", rough=0.72)
    m_pad4 = mat("CrapsSeven", "#D97706", rough=0.72)
    m_roll = mat("CrapsRoll_Emit", "#FACC15", rough=0.45, emit="#FACC15", emit_strength=1.1)
    m_bg = mat("CrapsSignBg", "#1E162B", rough=0.70)

    root = create_empty("CrapsRoot")
    static_parts = [
        rounded_box("Base", size=(2.28, 1.24, 0.78), loc=(0, 0, 0.39), bevel_ratio=0.06, segments=2, material=m_wood),
        rounded_box("Felt", size=(2.06, 1.02, 0.04), loc=(0, 0, 0.80), material=m_felt),
        rounded_box("WallBack", size=(2.32, 0.12, 0.30), loc=(0, 0.58, 0.93), bevel_ratio=0.14, segments=2, material=m_wood),
        rounded_box("WallFront", size=(2.32, 0.12, 0.24), loc=(0, -0.58, 0.90), bevel_ratio=0.14, segments=2, material=m_wood),
        rounded_box("WallL", size=(0.12, 1.28, 0.30), loc=(-1.10, 0, 0.93), bevel_ratio=0.14, segments=2, material=m_wood),
        rounded_box("WallR", size=(0.12, 1.28, 0.30), loc=(1.10, 0, 0.93), bevel_ratio=0.14, segments=2, material=m_wood),
        rounded_box("BumperStrip", size=(2.02, 0.04, 0.20), loc=(0, 0.50, 0.92), bevel_ratio=0.10, segments=1, material=m_bumper),
        rounded_box("SignFrame", size=(1.98, 0.14, 0.36), loc=(0, 0.60, 2.10), bevel_ratio=0.10, segments=2, material=m_bg),
        cylinder("PostL", radius=0.04, depth=1.12, vertices=8, loc=(-0.92, 0.60, 1.50), material=m_gold),
        cylinder("PostR", radius=0.04, depth=1.12, vertices=8, loc=(0.92, 0.60, 1.50), material=m_gold),
    ]
    for s_idx in range(14):
        sx = -0.91 + s_idx * 0.14
        static_parts.append(cylinder(
            f"BumperStud_{s_idx}", radius=0.042, radius2=0.005, depth=0.045, vertices=4,
            loc=(sx, 0.47, 0.92), rot=(math.pi * 0.5, 0, 0), material=m_bumper
        ))
    point_nums = [4, 5, 6, 8, 9, 10]
    for idx, pnum in enumerate(point_nums):
        px = -0.75 + idx * 0.30
        static_parts.append(rounded_box(f"PtFrame_{pnum}", size=(0.25, 0.20, 0.010), loc=(px, 0.31, 0.824), bevel_ratio=0.08, segments=1, material=m_gold))
        static_parts.append(rounded_box(f"PtFill_{pnum}", size=(0.22, 0.17, 0.012), loc=(px, 0.31, 0.825), bevel_ratio=0.05, segments=1, material=m_box))
        create_empty(f"PointAnchor_{pnum}", loc=(px, 0.31, 0.850), parent=root)
    join_objects(static_parts, "CrapsBody", parent=root)

    _make_pipped_die("Die_0", (-0.22, 0.02, 0.885), m_die, m_pip, root)
    _make_pipped_die("Die_1", (0.22, 0.02, 0.885), m_die, m_pip, root)

    puck = create_empty("PointPuck", loc=(-0.86, 0.02, 0.846), parent=root)
    puck_parts = [
        cylinder("PuckTop", radius=0.068, depth=0.018, vertices=14, loc=(0, 0, 0.009), bevel=0.004, material=m_puck_on),
        cylinder("PuckBot", radius=0.068, depth=0.018, vertices=14, loc=(0, 0, -0.009), bevel=0.004, material=m_puck_off),
    ]
    join_objects(puck_parts, "PointPuckMesh", parent=puck)

    for cname, cx, cm in [
        ("Choice_pass", -0.68, m_pad1),
        ("Choice_dont_pass", -0.22, m_pad2),
        ("Choice_field", 0.24, m_pad3),
        ("Choice_seven", 0.70, m_pad4),
    ]:
        pillow_key(cname, size=(0.38, 0.22, 0.042), loc=(cx, -0.30, 0.842), material=cm, flat=True, parent=root)

    pillow_key("Action_roll", size=(0.44, 0.14, 0.055), loc=(0.0, -0.58, 1.04), material=m_roll, flat=True, parent=root)

    create_empty("PuckOffAnchor", loc=(-0.86, 0.02, 0.846), parent=root)
    create_empty("KeypadAnchor", loc=(1.50, -0.52, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.94, -0.84, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.52, 2.10), parent=root)
    export_glb(os.path.join(out_dir, "street_craps.glb"))


def build(out_dir: str):
    build_wheel_of_fortune(out_dir)
    build_duck_race(out_dir)
    build_blackjack(out_dir)
    build_slots(out_dir)
    build_street_craps(out_dir)


if __name__ == "__main__":
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "game", "assets", "models"))
    build(out)
