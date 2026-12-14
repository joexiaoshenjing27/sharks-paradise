import math
import os
from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    faceted_sphere, pillow_key, join_objects, export_glb
)


def build_penguin_cross(out_dir: str):
    """Floor 2: Penguin Cross — glacier cabinet, 6 sinkable ice floes, penguin, orbiting shark fin, golden fish."""
    reset_scene()
    m_cab = mat("PengCab", "#0369A1", rough=0.72)
    m_cab_dark = mat("PengCabDark", "#0C4A6E", rough=0.78)
    m_frost = mat("PengFrost", "#BAE6FD", rough=0.58)
    m_snow = mat("PengSnow", "#F0F9FF", rough=0.76)
    m_ice = mat("PengIceFloe", "#E0F2FE", rough=0.42)
    m_water = mat("PengWater", "#0284C7", rough=0.28)
    m_gold = mat("PengGold_Emit", "#FACC15", rough=0.32, metal=0.65, emit="#FACC15", emit_strength=0.6)
    m_black = mat("PengBlack", "#1E293B", rough=0.68)
    m_white = mat("PengWhite", "#FFFDF7", rough=0.74)
    m_orange = mat("PengOrange", "#F97316", rough=0.65)
    m_scarf = mat("PengScarf", "#EF4444", rough=0.72)
    m_shark = mat("PengSharkFin", "#64748B", rough=0.55)
    m_hop = mat("PengHop_Emit", "#0284C7", rough=0.45, emit="#38BDF8", emit_strength=0.9)
    m_cash = mat("PengCash_Emit", "#16A34A", rough=0.45, emit="#4ADE80", emit_strength=0.9)
    m_bg = mat("PengSignBg", "#0F172A", rough=0.70)

    root = create_empty("PenguinCrossRoot")
    static_parts = [
        rounded_box("Base", size=(2.62, 1.30, 0.84), loc=(0, 0, 0.42), bevel_ratio=0.06, segments=2, material=m_cab),
        rounded_box("BasePlinth", size=(2.70, 1.38, 0.10), loc=(0, 0, 0.05), bevel_ratio=0.10, segments=1, material=m_cab_dark),
        rounded_box("RimBack", size=(2.66, 0.10, 0.20), loc=(0, 0.61, 0.92), bevel_ratio=0.16, segments=1, material=m_frost),
        rounded_box("RimFront", size=(2.66, 0.12, 0.16), loc=(0, -0.61, 0.90), bevel_ratio=0.16, segments=1, material=m_frost),
        rounded_box("RimL", size=(0.12, 1.32, 0.20), loc=(-1.27, 0, 0.92), bevel_ratio=0.16, segments=1, material=m_frost),
        rounded_box("RimR", size=(0.12, 1.32, 0.20), loc=(1.27, 0, 0.92), bevel_ratio=0.16, segments=1, material=m_frost),
        rounded_box("Water", size=(2.42, 1.06, 0.06), loc=(0, 0, 0.845), bevel_ratio=0.03, segments=1, material=m_water),
        # Starting & Goal snowbanks
        rounded_box("StartBank", size=(0.36, 1.04, 0.11), loc=(-1.02, 0, 0.895), bevel_ratio=0.18, segments=1, material=m_snow),
        rounded_box("GoalBank", size=(0.36, 1.04, 0.11), loc=(1.02, 0, 0.895), bevel_ratio=0.18, segments=1, material=m_snow),
        cylinder("TrophyPed", radius=0.10, depth=0.10, vertices=8, loc=(1.04, 0, 0.99), material=m_frost),
        # Marquee sign
        rounded_box("SignFrame", size=(2.18, 0.14, 0.36), loc=(0, 0.62, 2.08), bevel_ratio=0.10, segments=2, material=m_bg),
        cylinder("PostL", radius=0.04, depth=1.16, vertices=8, loc=(-0.98, 0.62, 1.48), material=m_frost),
        cylinder("PostR", radius=0.04, depth=1.16, vertices=8, loc=(0.98, 0.62, 1.48), material=m_frost),
    ]
    join_objects(static_parts, "PenguinCabinet", parent=root)

    # 6 independent sinkable octagonal ice floes along x = -0.64 .. +0.64
    for i in range(6):
        fx = -0.64 + i * 0.256
        floe = create_empty(f"Floe_{i}", loc=(fx, 0.0, 0.885), parent=root)
        cylinder(f"FloeMesh_{i}", radius=0.115, depth=0.055, vertices=7, loc=(0, 0, 0), bevel=0.012, material=m_ice, parent=floe)

    # Cartoon Penguin on starting snowbank
    penguin = create_empty("Penguin", loc=(-1.00, 0.0, 0.955), parent=root)
    pparts = [
        faceted_sphere("PBody", radius=0.095, loc=(0, 0, 0.105), scale=(0.92, 0.92, 1.25), subdivisions=2, material=m_black),
        faceted_sphere("PBelly", radius=0.075, loc=(0.038, 0, 0.095), scale=(0.75, 0.82, 1.10), subdivisions=1, material=m_white),
        faceted_sphere("PHead", radius=0.072, loc=(0.01, 0, 0.235), subdivisions=2, material=m_black),
        faceted_sphere("PEyeL", radius=0.014, loc=(0.064, 0.028, 0.252), subdivisions=1, material=m_white),
        faceted_sphere("PEyeR", radius=0.014, loc=(0.064, -0.028, 0.252), subdivisions=1, material=m_white),
        rounded_box("PBeak", size=(0.055, 0.036, 0.024), loc=(0.095, 0, 0.230), bevel_ratio=0.22, segments=1, material=m_orange),
        rounded_box("PScarf", size=(0.13, 0.13, 0.032), loc=(0.0, 0, 0.178), bevel_ratio=0.22, segments=1, material=m_scarf),
        rounded_box("PFlipL", size=(0.045, 0.035, 0.10), loc=(0.0, 0.095, 0.115), rot=(0.28, 0, 0), bevel_ratio=0.22, segments=1, material=m_black),
        rounded_box("PFlipR", size=(0.045, 0.035, 0.10), loc=(0.0, -0.095, 0.115), rot=(-0.28, 0, 0), bevel_ratio=0.22, segments=1, material=m_black),
        rounded_box("PFootL", size=(0.07, 0.045, 0.022), loc=(0.02, 0.042, 0.012), bevel_ratio=0.20, segments=1, material=m_orange),
        rounded_box("PFootR", size=(0.07, 0.045, 0.022), loc=(0.02, -0.042, 0.012), bevel_ratio=0.20, segments=1, material=m_orange),
    ]
    join_objects(pparts, "PenguinMesh", parent=penguin)

    # Golden Fish Trophy at GoalBank
    fish = create_empty("GoldFish", loc=(1.04, 0.0, 1.15), parent=root)
    fparts = [
        faceted_sphere("FishBody", radius=0.068, loc=(0, 0, 0), scale=(1.55, 0.45, 0.85), subdivisions=1, material=m_gold),
        rounded_box("FishTail", size=(0.06, 0.02, 0.09), loc=(-0.10, 0, 0), rot=(0, 0.4, 0), bevel_ratio=0.18, segments=1, material=m_gold),
    ]
    join_objects(fparts, "GoldFishMesh", parent=fish)

    # Orbiting Shark Fin in Arctic water
    shark = create_empty("SharkFin", loc=(0.0, 0.34, 0.89), parent=root)
    cylinder("SharkFinMesh", radius=0.065, radius2=0.008, depth=0.14, vertices=3, loc=(0, 0, 0.05), rot=(0, -0.25, 0), material=m_shark, parent=shark)

    # Front rail action buttons: HOP & CASH OUT
    pillow_key("Action_hop", size=(0.48, 0.16, 0.06), loc=(-0.38, -0.62, 0.99), material=m_hop, flat=True, parent=root)
    pillow_key("Action_cashout", size=(0.48, 0.16, 0.06), loc=(0.38, -0.62, 0.99), material=m_cash, flat=True, parent=root)

    create_empty("KeypadAnchor", loc=(1.64, -0.52, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(1.02, -0.84, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.54, 2.08), parent=root)
    export_glb(os.path.join(out_dir, "penguin_cross.glb"))


def build_crash(out_dir: str):
    """Floor 2: Crash — aerospace console, twin-rail launch gantry, climbing rocket, thruster flame, EJECT button."""
    reset_scene()
    m_slate = mat("CrashSlate", "#1E293B", rough=0.72)
    m_dark = mat("CrashDark", "#0F172A", rough=0.78)
    m_orange = mat("CrashOrange", "#F97316", rough=0.58)
    m_steel = mat("CrashSteel", "#CBD5E1", rough=0.32, metal=0.72)
    m_white = mat("CrashHull", "#F8FAFC", rough=0.52)
    m_red = mat("CrashRed", "#EF4444", rough=0.52)
    m_window = mat("CrashWindow", "#38BDF8", rough=0.25, metal=0.20)
    m_flame = mat("CrashFlame_Emit", "#FB923C", rough=0.35, emit="#F97316", emit_strength=2.2)
    m_eject = mat("CrashEject_Emit", "#EF4444", rough=0.45, emit="#EF4444", emit_strength=1.1)
    m_neon = mat("CrashNeon_Emit", "#F97316", rough=0.40, emit="#F97316", emit_strength=1.4)

    root = create_empty("CrashRoot")
    static_parts = [
        rounded_box("ConsoleBase", size=(1.82, 1.12, 0.90), loc=(0, 0, 0.45), bevel_ratio=0.06, segments=2, material=m_slate),
        rounded_box("ConsoleTrim", size=(1.86, 1.16, 0.08), loc=(0, 0, 0.91), bevel_ratio=0.14, segments=1, material=m_orange),
        # Launch pad plate
        cylinder("LaunchPad", radius=0.26, depth=0.05, vertices=12, loc=(-0.44, -0.05, 0.96), bevel=0.01, material=m_steel),
        # Twin vertical steel launch gantry rails (left side, z = 0.95..2.22)
        cylinder("RailL", radius=0.025, depth=1.32, vertices=8, loc=(-0.64, 0.08, 1.62), material=m_steel),
        cylinder("RailR", radius=0.025, depth=1.32, vertices=8, loc=(-0.24, 0.08, 1.62), material=m_steel),
        rounded_box("GantryTop", size=(0.52, 0.16, 0.08), loc=(-0.44, 0.08, 2.28), bevel_ratio=0.14, segments=1, material=m_orange),
        # Tall rear telemetry multiplier screen (right-center)
        rounded_box("ScreenFrame", size=(1.05, 0.16, 1.18), loc=(0.30, 0.24, 1.56), bevel_ratio=0.08, segments=2, material=m_slate),
        rounded_box("ScreenPanel", size=(0.94, 0.04, 1.06), loc=(0.30, 0.16, 1.56), bevel_ratio=0.04, segments=1, material=m_dark),
        rounded_box("ScreenNeonTop", size=(0.98, 0.04, 0.04), loc=(0.30, 0.15, 2.13), material=m_neon),
        # Marquee header
        rounded_box("SignFrame", size=(1.78, 0.14, 0.34), loc=(0, 0.32, 2.48), bevel_ratio=0.10, segments=2, material=m_dark),
    ]
    join_objects(static_parts, "CrashCabinet", parent=root)

    # Low-poly chunky cartoon Rocket (climbs along Z in Blender -> Y in Godot)
    rocket = create_empty("Rocket", loc=(-0.44, -0.05, 1.06), parent=root)
    rparts = [
        cylinder("RocketHull", radius=0.095, depth=0.28, vertices=10, loc=(0, 0, 0.14), bevel=0.015, material=m_white),
        cylinder("RocketNose", radius=0.095, radius2=0.008, depth=0.16, vertices=10, loc=(0, 0, 0.36), material=m_red),
        faceted_sphere("RocketWindow", radius=0.042, loc=(0, -0.088, 0.18), scale=(1, 0.45, 1), subdivisions=1, material=m_window),
        rounded_box("FinL", size=(0.08, 0.022, 0.13), loc=(-0.115, 0, 0.06), rot=(0, -0.25, 0), bevel_ratio=0.15, segments=1, material=m_red),
        rounded_box("FinR", size=(0.08, 0.022, 0.13), loc=(0.115, 0, 0.06), rot=(0, 0.25, 0), bevel_ratio=0.15, segments=1, material=m_red),
        rounded_box("FinB", size=(0.022, 0.08, 0.13), loc=(0, 0.115, 0.06), rot=(0.25, 0, 0), bevel_ratio=0.15, segments=1, material=m_red),
        cylinder("Nozzle", radius=0.062, radius2=0.042, depth=0.05, vertices=8, loc=(0, 0, -0.02), material=m_dark),
    ]
    join_objects(rparts, "RocketMesh", parent=rocket)

    # Emissive thruster flame cone (child of Rocket so Godot flickers/scales it)
    cylinder("ThrusterFlame", radius=0.008, radius2=0.058, depth=0.16, vertices=8, loc=(0, 0, -0.11), material=m_flame, parent=rocket)

    # Oversized front deck EJECT / CASH OUT mushroom button
    eject = create_empty("Action_eject", loc=(0.28, -0.34, 0.96), parent=root)
    eparts = [
        cylinder("EjectBezel", radius=0.17, depth=0.045, vertices=14, loc=(0, 0, 0.02), material=m_dark),
        cylinder("EjectCap", radius=0.135, depth=0.075, vertices=14, loc=(0, 0, 0.065), bevel=0.02, material=m_eject),
    ]
    join_objects(eparts, "Action_eject_Mesh", parent=eject)

    create_empty("TelemetryAnchor", loc=(0.30, 0.13, 1.56), parent=root)
    create_empty("KeypadAnchor", loc=(1.28, -0.45, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.76, -0.78, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.24, 2.48), parent=root)
    export_glb(os.path.join(out_dir, "crash.glb"))


def build_hilo(out_dir: str):
    """Floor 2: HiLo — royal-indigo arcade cabinet with physical straight 0-100 track, draggable 3D SliderDisc, Low/High bars, Nudge caps."""
    reset_scene()
    m_indigo = mat("HiLoIndigo", "#1E1B4B", rough=0.72)
    m_indigo2 = mat("HiLoIndigoMid", "#312E81", rough=0.74)
    m_gold = mat("HiLoGold", "#F5BE32", rough=0.36, metal=0.58)
    m_chrome = mat("HiLoChrome", "#E2E8F0", rough=0.25, metal=0.82)
    m_screen = mat("HiLoScreen", "#0F172A", rough=0.65)
    m_green = mat("HiLoGreen_Emit", "#16A34A", rough=0.45, emit="#22C55E", emit_strength=0.8)
    m_red = mat("HiLoRed_Emit", "#DC2626", rough=0.45, emit="#EF4444", emit_strength=0.7)
    m_low = mat("HiLoBtnLow_Emit", "#0284C7", rough=0.50, emit="#38BDF8", emit_strength=0.8)
    m_high = mat("HiLoBtnHigh_Emit", "#D97706", rough=0.50, emit="#F59E0B", emit_strength=0.8)
    m_disc = mat("HiLoDisc", "#FACC15", rough=0.35, metal=0.55)
    m_marker = mat("HiLoMarker_Emit", "#38BDF8", rough=0.35, emit="#38BDF8", emit_strength=1.5)
    m_nudge = mat("HiLoNudge", "#475569", rough=0.55)

    root = create_empty("HiLoRoot")
    static_parts = [
        rounded_box("LowerCab", size=(1.76, 1.18, 0.94), loc=(0, 0, 0.47), bevel_ratio=0.06, segments=2, material=m_indigo),
        rounded_box("UpperCab", size=(1.70, 0.68, 1.10), loc=(0, 0.22, 1.48), bevel_ratio=0.07, segments=2, material=m_indigo2),
        # Upper telemetry screen recess
        rounded_box("ScreenFrame", size=(1.42, 0.08, 0.52), loc=(0, -0.12, 1.72), bevel_ratio=0.10, segments=1, material=m_gold),
        rounded_box("ScreenBg", size=(1.32, 0.06, 0.44), loc=(0, -0.14, 1.72), bevel_ratio=0.05, segments=1, material=m_screen),
        # Center tilted straight-line slider deck backing
        rounded_box("SliderDeck", size=(1.52, 0.46, 0.12), loc=(0, -0.24, 1.14), rot=(0.42, 0, 0), bevel_ratio=0.10, segments=2, material=m_indigo2),
        rounded_box("SliderFrame", size=(1.42, 0.34, 0.06), loc=(0, -0.26, 1.18), rot=(0.42, 0, 0), bevel_ratio=0.12, segments=1, material=m_gold),
        rounded_box("SliderRecess", size=(1.14, 0.18, 0.05), loc=(0, -0.27, 1.19), rot=(0.42, 0, 0), bevel_ratio=0.08, segments=1, material=m_screen),
        # Chrome guide rod across track
        cylinder("GuideRod", radius=0.012, depth=1.14, vertices=8, loc=(0, -0.29, 1.22), rot=(0, math.pi * 0.5, 0), material=m_chrome),
        # Marquee header
        rounded_box("SignFrame", size=(1.74, 0.14, 0.32), loc=(0, 0.18, 2.20), bevel_ratio=0.10, segments=2, material=m_screen),
    ]
    join_objects(static_parts, "HiLoCabinet", parent=root)

    # Tilted straight-line slider stage (track_width = 1.08m -> x in [-0.54, +0.54])
    track = create_empty("SliderTrack", loc=(0, -0.28, 1.215), rot=(0.42, 0, 0), parent=root)
    # Dynamically scaled LowBar (left) & HighBar (right) — unit width 1.0 along X so Godot scales X directly!
    rounded_box("LowBar", size=(0.54, 0.12, 0.025), loc=(-0.27, 0.0, 0.0), bevel_ratio=0.12, segments=1, material=m_red, parent=track)
    rounded_box("HighBar", size=(0.54, 0.12, 0.025), loc=(0.27, 0.0, 0.0), bevel_ratio=0.12, segments=1, material=m_green, parent=track)

    # Draggable 3D circular disc puck (default x=0 -> dial=50)
    disc = create_empty("SliderDisc", loc=(0.0, 0.0, 0.032), parent=track)
    dparts = [
        cylinder("DiscRim", radius=0.082, depth=0.040, vertices=16, loc=(0, 0, 0), bevel=0.008, material=m_disc),
        cylinder("DiscCore", radius=0.062, depth=0.044, vertices=16, loc=(0, 0, 0.002), material=m_indigo),
    ]
    join_objects(dparts, "SliderDiscMesh", parent=disc)

    # Fine nudge end-cap buttons (-5% / +5%)
    cylinder("NudgeDown", radius=0.055, depth=0.038, vertices=12, loc=(-0.62, 0.0, 0.016), bevel=0.008, material=m_nudge, parent=track)
    cylinder("NudgeUp", radius=0.055, depth=0.038, vertices=12, loc=(0.62, 0.0, 0.016), bevel=0.008, material=m_nudge, parent=track)

    # Overhead sweeping ResultMarker diamond pointer
    cylinder("ResultMarker", radius=0.042, radius2=0.006, depth=0.10, vertices=4, loc=(0.0, 0.095, 0.075), rot=(math.pi * 0.5, 0, 0), material=m_marker, parent=track)

    # Front action rail: LOW & HIGH selector buttons
    pillow_key("Choice_low", size=(0.52, 0.16, 0.06), loc=(-0.38, -0.52, 0.96), material=m_low, flat=True, parent=root)
    pillow_key("Choice_high", size=(0.52, 0.16, 0.06), loc=(0.38, -0.52, 0.96), material=m_high, flat=True, parent=root)

    create_empty("ScreenAnchor", loc=(0.0, -0.18, 1.72), parent=root)
    create_empty("KeypadAnchor", loc=(1.26, -0.45, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.72, -0.78, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.10, 2.20), parent=root)
    export_glb(os.path.join(out_dir, "hilo.glb"))


def build_keno(out_dir: str):
    """Floor 2: Keno — teal & gold lounge cabinet, blower dome with tumbling balls, 5-ball rack, 4x5=20 backlit tile board."""
    reset_scene()
    m_teal = mat("KenoTeal", "#0F766E", rough=0.72)
    m_teal_dark = mat("KenoTealDark", "#115E59", rough=0.78)
    m_gold = mat("KenoGold", "#F5BE32", rough=0.36, metal=0.58)
    m_neon = mat("KenoNeon_Emit", "#5EEAD4", rough=0.40, emit="#5EEAD4", emit_strength=1.4)
    m_screen = mat("KenoScreen", "#0F172A", rough=0.68)
    m_tile = mat("KenoTile", "#1E293B", rough=0.62)
    m_glass = mat("KenoGlass", "#99F6E4", rough=0.18, metal=0.10)
    m_ball_gold = mat("KenoBallGold", "#FACC15", rough=0.38)
    m_ball_cyan = mat("KenoBallCyan", "#38BDF8", rough=0.38)
    m_ball_coral = mat("KenoBallCoral", "#FB7185", rough=0.38)

    root = create_empty("KenoRoot")
    static_parts = [
        rounded_box("LowerCab", size=(1.92, 1.20, 0.88), loc=(0, 0, 0.44), bevel_ratio=0.06, segments=2, material=m_teal),
        rounded_box("UpperCab", size=(1.88, 0.64, 1.18), loc=(0, 0.28, 1.48), bevel_ratio=0.07, segments=2, material=m_teal_dark),
        rounded_box("NeonStripL", size=(0.04, 0.04, 1.14), loc=(-0.93, -0.04, 1.48), material=m_neon),
        rounded_box("NeonStripR", size=(0.04, 0.04, 1.14), loc=(0.93, -0.04, 1.48), material=m_neon),
        # Upper-left paytable screen
        rounded_box("ScreenFrame", size=(0.92, 0.08, 0.62), loc=(-0.40, -0.05, 1.72), bevel_ratio=0.10, segments=1, material=m_gold),
        rounded_box("ScreenBg", size=(0.84, 0.06, 0.54), loc=(-0.40, -0.07, 1.72), bevel_ratio=0.05, segments=1, material=m_screen),
        # Upper-right blower pedestal
        cylinder("BlowerBase", radius=0.28, depth=0.12, vertices=14, loc=(0.48, -0.02, 1.42), bevel=0.015, material=m_gold),
        # Middle 5-ball showcase rack
        rounded_box("BallRack", size=(1.04, 0.14, 0.10), loc=(0.0, -0.14, 1.28), bevel_ratio=0.14, segments=1, material=m_gold),
        # Lower angled 4x5 tile deck backing
        rounded_box("DeckBase", size=(1.56, 0.72, 0.10), loc=(0.0, -0.28, 0.96), rot=(0.30, 0, 0), bevel_ratio=0.08, segments=2, material=m_gold),
        rounded_box("DeckInner", size=(1.48, 0.64, 0.09), loc=(0.0, -0.28, 0.97), rot=(0.30, 0, 0), bevel_ratio=0.05, segments=1, material=m_screen),
        # Marquee header
        rounded_box("SignFrame", size=(1.88, 0.14, 0.34), loc=(0, 0.24, 2.26), bevel_ratio=0.10, segments=2, material=m_screen),
    ]

    # 4x5 = 20 tile visuals joined into KenoCabinet + 20 Empties Choice_1..20 (0 extra mesh nodes!)
    # Deck center at (0, -0.28, 1.02) tilted +0.30 rad around X
    tilt = 0.30
    ct, st = math.cos(tilt), math.sin(tilt)
    deck_cx, deck_cy, deck_cz = 0.0, -0.28, 1.02
    for row in range(4):
        for col in range(5):
            num = row * 5 + col + 1
            lx = -0.54 + col * 0.27
            ly = 0.21 - row * 0.14
            lz = 0.012
            wx = deck_cx + lx
            wy = deck_cy + ly * ct - lz * st
            wz = deck_cz + ly * st + lz * ct
            static_parts.append(rounded_box(
                f"KTile_{num}", size=(0.22, 0.11, 0.028),
                loc=(wx, wy, wz), rot=(tilt, 0, 0), bevel_ratio=0.18, segments=1, material=m_tile
            ))
            create_empty(f"Choice_{num}", loc=(wx, wy - 0.01 * st, wz + 0.016 * ct), rot=(tilt, 0, 0), parent=root)

    join_objects(static_parts, "KenoCabinet", parent=root)

    # Faceted glass blower dome + rotating cluster of tumbling balls inside
    faceted_sphere("BlowerDome", radius=0.30, loc=(0.48, -0.02, 1.72), subdivisions=2, material=m_glass, parent=root)
    balls_pivot = create_empty("BlowerBalls", loc=(0.48, -0.02, 1.72), parent=root)
    bparts = []
    bmats = [m_ball_gold, m_ball_cyan, m_ball_coral]
    for i in range(12):
        ang = (i / 12.0) * math.tau
        rad = 0.11 + (i % 3) * 0.045
        bz = -0.10 + (i % 4) * 0.065
        bparts.append(faceted_sphere(f"BBall_{i}", radius=0.036, loc=(math.cos(ang) * rad, math.sin(ang) * rad, bz), subdivisions=1, material=bmats[i % 3]))
    join_objects(bparts, "BlowerBallsMesh", parent=balls_pivot)

    # 5 drawn showcase balls on rack
    for i in range(5):
        bx = -0.38 + i * 0.19
        faceted_sphere(f"DrawnBall_{i}", radius=0.052, loc=(bx, -0.16, 1.36), subdivisions=1, material=m_ball_gold, parent=root)

    create_empty("ScreenAnchor", loc=(-0.40, -0.11, 1.72), parent=root)
    create_empty("KeypadAnchor", loc=(1.36, -0.45, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.82, -0.82, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.16, 2.26), parent=root)
    export_glb(os.path.join(out_dir, "keno.glb"))


def build_plinko(out_dir: str):
    """Floor 2: Plinko — magenta & walnut upright peg pyramid (8 rows = 52 pegs, 9 bins), golden ball, LOW/MED/HIGH."""
    reset_scene()
    m_wood = mat("PlinkoWood", "#4D2B1D", rough=0.74)
    m_magenta = mat("PlinkoMagenta", "#BE185D", rough=0.62)
    m_back = mat("PlinkoBoard", "#1E162B", rough=0.78)
    m_peg = mat("PlinkoPeg", "#E2E8F0", rough=0.25, metal=0.85)
    m_gold = mat("PlinkoGold", "#F5BE32", rough=0.36, metal=0.58)
    m_ball = mat("PlinkoBall_Emit", "#FACC15", rough=0.30, metal=0.55, emit="#FACC15", emit_strength=1.2)
    m_bulb = mat("PlinkoBulb_Emit", "#FDE047", rough=0.35, emit="#FDE047", emit_strength=1.4)
    m_low = mat("PlinkoLow", "#16A34A", rough=0.62)
    m_med = mat("PlinkoMed", "#D97706", rough=0.62)
    m_high = mat("PlinkoHigh", "#DC2626", rough=0.62)
    m_bg = mat("PlinkoSignBg", "#140D22", rough=0.70)

    # 9 bin colors (symmetric outer=red/gold -> center=slate/blue)
    bin_hex = ["#DC2626", "#EA580C", "#D97706", "#16A34A", "#475569", "#16A34A", "#D97706", "#EA580C", "#DC2626"]
    bin_mats = {c: mat(f"PlinkoBin_{c[1:]}", c, rough=0.62) for c in set(bin_hex)}

    root = create_empty("PlinkoRoot")
    static_parts = [
        rounded_box("Base", size=(1.82, 1.08, 0.82), loc=(0, 0, 0.41), bevel_ratio=0.06, segments=2, material=m_wood),
        rounded_box("BoardFrame", size=(1.76, 0.34, 1.56), loc=(0, 0.14, 1.58), bevel_ratio=0.06, segments=2, material=m_magenta),
        rounded_box("BoardBack", size=(1.58, 0.10, 1.40), loc=(0, 0.08, 1.58), bevel_ratio=0.03, segments=1, material=m_back),
        rounded_box("RailL", size=(0.08, 0.24, 1.48), loc=(-0.82, 0.02, 1.58), bevel_ratio=0.14, segments=1, material=m_gold),
        rounded_box("RailR", size=(0.08, 0.24, 1.48), loc=(0.82, 0.02, 1.58), bevel_ratio=0.14, segments=1, material=m_gold),
        rounded_box("SignFrame", size=(1.82, 0.14, 0.34), loc=(0, 0.10, 2.54), bevel_ratio=0.10, segments=2, material=m_bg),
    ]
    # Border neon bulbs along left/right frame
    for i in range(8):
        bz = 1.02 + i * 0.16
        static_parts.append(faceted_sphere(f"PBulbL_{i}", radius=0.022, loc=(-0.82, -0.10, bz), subdivisions=1, material=m_bulb))
        static_parts.append(faceted_sphere(f"PBulbR_{i}", radius=0.022, loc=(0.82, -0.10, bz), subdivisions=1, material=m_bulb))

    # 8 rows of chrome pegs (row r has r+3 pegs; dx=0.145, dz=0.125)
    dx = 0.145
    dz = 0.125
    top_z = 2.02
    peg_y = -0.02
    for r in range(8):
        count = r + 3
        rz = top_z - r * dz
        start_x = -0.5 * (count - 1) * dx
        for c in range(count):
            px = start_x + c * dx
            static_parts.append(cylinder(
                f"Peg_{r}_{c}", radius=0.015, depth=0.09, vertices=8,
                loc=(px, peg_y, rz), rot=(math.pi * 0.5, 0, 0), material=m_peg
            ))

    # 9 bottom multiplier bins (x = (b - 4) * dx, z = 0.97)
    bin_z = 0.97
    for b in range(9):
        bx = (b - 4) * dx
        static_parts.append(rounded_box(
            f"BinPad_{b}", size=(dx - 0.022, 0.14, 0.12),
            loc=(bx, -0.02, bin_z), bevel_ratio=0.12, segments=1, material=bin_mats[bin_hex[b]]
        ))
        create_empty(f"Bin_{b}", loc=(bx, -0.10, bin_z), parent=root)
    # 10 bin divider walls
    for d in range(10):
        wx = (d - 4.5) * dx
        static_parts.append(rounded_box(f"BinWall_{d}", size=(0.016, 0.16, 0.18), loc=(wx, -0.02, bin_z + 0.03), material=m_gold))

    join_objects(static_parts, "PlinkoCabinet", parent=root)

    # Top DropperCarriage & PlinkoBall
    rounded_box("DropperCarriage", size=(0.24, 0.16, 0.09), loc=(0, -0.02, 2.20), bevel_ratio=0.15, segments=1, material=m_gold, parent=root)
    faceted_sphere("PlinkoBall", radius=0.036, loc=(0, -0.03, 2.13), subdivisions=2, material=m_ball, parent=root)

    # Front rail Risk Mode buttons: LOW / MED / HIGH
    pillow_key("Choice_LOW", size=(0.38, 0.16, 0.055), loc=(-0.48, -0.44, 0.85), material=m_low, flat=True, parent=root)
    pillow_key("Choice_MED", size=(0.38, 0.16, 0.055), loc=(0.00, -0.44, 0.85), material=m_med, flat=True, parent=root)
    pillow_key("Choice_HIGH", size=(0.38, 0.16, 0.055), loc=(0.48, -0.44, 0.85), material=m_high, flat=True, parent=root)

    create_empty("PegGridAnchor", loc=(0.0, peg_y, top_z), parent=root)
    create_empty("KeypadAnchor", loc=(1.30, -0.42, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.76, -0.74, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.02, 2.54), parent=root)
    export_glb(os.path.join(out_dir, "plinko.glb"))


def build_money_wheel(out_dir: str):
    """Floor 2: Money Wheel — emerald & gold giant vertical wheel + 4 color bet pads (green/blue/purple/gold)."""
    reset_scene()
    m_emerald = mat("MwEmerald", "#15803D", rough=0.70)
    m_em_dark = mat("MwEmeraldDark", "#14532D", rough=0.76)
    m_gold = mat("MwGold", "#FACC15", rough=0.35, metal=0.62)
    m_chrome = mat("MwChrome", "#E2E8F0", rough=0.25, metal=0.85)
    m_bg = mat("MwSignBg", "#0F172A", rough=0.70)
    m_neon = mat("MwNeon_Emit", "#4ADE80", rough=0.40, emit="#4ADE80", emit_strength=1.4)
    m_bulb = mat("MwBulb_Emit", "#FEF08A", rough=0.30, emit="#FACC15", emit_strength=1.6)

    col_hex = {
        "green": "#16A34A",
        "blue": "#2563EB",
        "purple": "#9333EA",
        "gold": "#EAB308",
    }
    col_mats = {k: mat(f"MwCol_{k}", v, rough=0.68) for k, v in col_hex.items()}

    # Exact 24-segment COLOR_ORDER from legacy/js/machines/money_wheel/logic.js
    color_order = [
        "gold", "green", "blue", "green", "purple", "green",
        "blue", "green", "blue", "green", "purple", "green",
        "gold", "green", "blue", "green", "purple", "green",
        "blue", "green", "blue", "green", "purple", "blue",
    ]

    root = create_empty("MoneyWheelRoot")
    static_parts = [
        rounded_box("Pedestal", size=(1.86, 1.08, 0.88), loc=(0, 0, 0.44), bevel_ratio=0.07, segments=2, material=m_emerald),
        rounded_box("PedBase", size=(1.94, 1.16, 0.10), loc=(0, 0, 0.05), bevel_ratio=0.10, segments=1, material=m_em_dark),
        rounded_box("PedTrim", size=(1.90, 1.12, 0.07), loc=(0, 0, 0.89), bevel_ratio=0.14, segments=1, material=m_gold),
        # Angled front 4-color button deck
        rounded_box("ColorDeck", size=(1.62, 0.34, 0.09), loc=(0, -0.44, 0.94), rot=(0.25, 0, 0), bevel_ratio=0.10, segments=1, material=m_em_dark),
        # Twin emerald stanchions + back spine
        rounded_box("StanchionL", size=(0.16, 0.22, 1.56), loc=(-0.78, 0.24, 1.66), bevel_ratio=0.12, segments=1, material=m_emerald),
        rounded_box("StanchionR", size=(0.16, 0.22, 1.56), loc=(0.78, 0.24, 1.66), bevel_ratio=0.12, segments=1, material=m_emerald),
        rounded_box("BackPost", size=(0.28, 0.20, 1.58), loc=(0, 0.30, 1.68), bevel_ratio=0.10, segments=1, material=m_em_dark),
        cylinder("OuterHalo", radius=0.88, depth=0.07, vertices=24, loc=(0, 0.14, 1.78), rot=(math.pi * 0.5, 0, 0), bevel=0.015, material=m_gold),
        rounded_box("ClapperBracket", size=(0.16, 0.16, 0.12), loc=(0, 0.02, 2.70), bevel_ratio=0.15, segments=1, material=m_gold),
        rounded_box("SignFrame", size=(2.02, 0.16, 0.38), loc=(0, 0.28, 2.98), bevel_ratio=0.10, segments=2, material=m_bg),
        rounded_box("SignTrimTop", size=(2.06, 0.05, 0.04), loc=(0, 0.20, 3.16), material=m_neon),
    ]
    join_objects(static_parts, "MoneyWheelBody", parent=root)

    # 24 outer chasing bulbs joined as 1 mesh
    bulb_parts = []
    for i in range(24):
        ang = (i / 24.0) * math.tau
        bx = math.cos(ang) * 0.855
        bz = 1.78 + math.sin(ang) * 0.855
        bulb_parts.append(faceted_sphere(f"MwBulb_{i}", radius=0.028, loc=(bx, 0.09, bz), subdivisions=1, material=m_bulb))
    join_objects(bulb_parts, "BulbRing", parent=root)

    # Rotating 24-segment Money Wheel rotor (clockwise so Godot rot.z = PI/2 + (i+0.5)*step lands seg i at 12 o'clock)
    rotor = create_empty("WheelRotor", loc=(0, 0.04, 1.78), parent=root)
    rparts = [
        cylinder("WheelBack", radius=0.81, depth=0.08, vertices=24, loc=(0, 0.03, 0), rot=(math.pi * 0.5, 0, 0), bevel=0.015, material=m_gold),
        faceted_sphere("Hub", radius=0.17, loc=(0, -0.05, 0), scale=(1, 0.55, 1), subdivisions=2, material=m_gold),
        faceted_sphere("HubGem", radius=0.09, loc=(0, -0.095, 0), scale=(1, 0.55, 1), subdivisions=1, material=m_emerald),
    ]
    for i, cid in enumerate(color_order):
        ang = -(i + 0.5) * (math.tau / 24.0)
        wx = math.cos(ang) * 0.47
        wz = math.sin(ang) * 0.47
        rparts.append(rounded_box(
            f"MwSeg_{i}", size=(0.58, 0.042, 0.166),
            loc=(wx, -0.02, wz), rot=(0, -ang, 0), bevel_ratio=0.06, segments=1, material=col_mats[cid]
        ))
        pang = -(i * (math.tau / 24.0))
        px = math.cos(pang) * 0.775
        pz = math.sin(pang) * 0.775
        rparts.append(cylinder(
            f"MwPeg_{i}", radius=0.015, depth=0.085, vertices=6,
            loc=(px, -0.055, pz), rot=(math.pi * 0.5, 0, 0), material=m_chrome
        ))
    join_objects(rparts, "WheelRotorMesh", parent=rotor)

    # Hinged clapper at 12 o'clock
    clapper_pivot = create_empty("ClapperPivot", loc=(0, -0.025, 2.67), parent=root)
    cparts = [
        cylinder("ClapperPin", radius=0.028, depth=0.06, vertices=8, loc=(0, 0, 0), rot=(math.pi * 0.5, 0, 0), material=m_gold),
        cylinder("ClapperBlade", radius=0.055, radius2=0.008, depth=0.22, vertices=4, loc=(0, 0, -0.11), rot=(0, math.pi, 0), material=m_gold),
    ]
    join_objects(cparts, "ClapperMesh", parent=clapper_pivot)

    # Movable right-rim pull handle
    handle_pivot = create_empty("PullHandle", loc=(0.88, 0.00, 1.50), parent=root)
    hparts = [
        cylinder("HandleHub", radius=0.06, depth=0.10, vertices=10, loc=(0, 0, 0), rot=(0, math.pi * 0.5, 0), material=m_gold),
        cylinder("HandleRod", radius=0.024, depth=0.48, vertices=8, loc=(0.06, -0.04, 0.22), rot=(0.18, 0, -0.12), material=m_chrome),
        faceted_sphere("HandleBall", radius=0.078, loc=(0.09, -0.09, 0.46), subdivisions=2, material=m_emerald),
    ]
    join_objects(hparts, "PullHandleMesh", parent=handle_pivot)

    # Front 4-color bet pads (GREEN 2x, BLUE 3x, PURPLE 5x, GOLD 12x)
    for idx, cid in enumerate(["green", "blue", "purple", "gold"]):
        bx = -0.57 + idx * 0.38
        pillow_key(f"Choice_{cid}", size=(0.32, 0.20, 0.06), loc=(bx, -0.45, 1.00), rot=(0.25, 0, 0), material=col_mats[cid], flat=True, parent=root)

    create_empty("KeypadAnchor", loc=(1.34, -0.46, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.76, -0.78, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.19, 2.98), parent=root)
    export_glb(os.path.join(out_dir, "money_wheel.glb"))


def build(out_dir: str):
    build_penguin_cross(out_dir)
    build_crash(out_dir)
    build_hilo(out_dir)
    build_keno(out_dir)
    build_plinko(out_dir)
    build_money_wheel(out_dir)


if __name__ == "__main__":
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "game", "assets", "models"))
    build(out)
