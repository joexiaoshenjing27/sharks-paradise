import math
import os
from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    faceted_sphere, join_objects, export_glb
)

ROULETTE_WHEEL = [
    0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
    5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
]
ROULETTE_RED = {
    1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
}


def build(out_dir: str):
    """Separated two-station European Roulette:
    - Left station: low (0.68m), open, 18-deg forward-tilted big 37-pocket wheel so players clearly see the ball drop into the exact pocket.
    - Right station: independent 32-deg forward-tilted betting desk (0.76m center) facing the player for effortless 66-spot selection.
    Blender -Y = front facing player (becomes Godot +Z).
    """
    reset_scene()
    m_wood = mat("CasinoWood", "#5C3322", rough=0.72, metal=0.0)
    m_wood_dark = mat("CasinoWoodDark", "#3B2016", rough=0.76, metal=0.0)
    m_felt = mat("FeltGreen", "#19874B", rough=0.88, metal=0.0)
    m_felt_line = mat("FeltGoldLine", "#E2C066", rough=0.62, metal=0.25)
    m_gold = mat("GoldTrim", "#F2BE38", rough=0.35, metal=0.60)
    m_chrome = mat("ChromeDeflector", "#E2E8F0", rough=0.25, metal=0.85)
    m_red = mat("RouletteRed", "#D93030", rough=0.76)
    m_black = mat("RouletteBlack", "#1D1B26", rough=0.76)
    m_green0 = mat("RouletteZero", "#1E9E52", rough=0.76)
    m_outside = mat("RouletteOutside", "#14693A", rough=0.84)
    m_ivory = mat("BallIvory_Emit", "#FFFFFF", rough=0.22, emit="#FFFBEB", emit_strength=0.65)
    m_dolly = mat("DollyGlass_Emit", "#7DD3FC", rough=0.18, metal=0.10, emit="#38BDF8", emit_strength=0.60)
    m_neon = mat("NeonGold_Emit", "#FFD23F", rough=0.40, emit="#FFD23F", emit_strength=1.5)
    m_sign_bg = mat("SignBg", "#1E162B", rough=0.70)

    root = create_empty("RouletteRoot")

    # ── 1. LEFT STATION: Low, Open, Slightly Tilted Wheel Pedestal ───────────
    wx_center = -0.82
    wy_center = 0.04
    wz_top = 0.68

    stand_parts = [
        # Heavy octagonal pedestal for the wheel
        cylinder("WheelBase", radius=0.46, depth=0.08, vertices=12, loc=(wx_center, wy_center, 0.04), bevel=0.015, material=m_wood_dark),
        cylinder("WheelPillar", radius=0.26, depth=0.58, vertices=12, loc=(wx_center, wy_center, 0.36), material=m_wood),
        # Right station (Betting Desk) separate legs & support frame
        rounded_box("DeskLegL", size=(0.14, 0.56, 0.64), loc=(0.06, -0.04, 0.32), bevel_ratio=0.10, segments=1, material=m_wood_dark),
        rounded_box("DeskLegR", size=(0.14, 0.56, 0.64), loc=(1.10, -0.04, 0.32), bevel_ratio=0.10, segments=1, material=m_wood_dark),
        rounded_box("DeskBar", size=(1.12, 0.16, 0.12), loc=(0.58, -0.04, 0.22), bevel_ratio=0.10, segments=1, material=m_wood),
        # Marquee arch & sign behind the two stations (+Y in Blender -> -Z in Godot)
        cylinder("ArchL", radius=0.045, depth=1.82, vertices=10, loc=(-1.12, 0.66, 0.91), material=m_gold),
        cylinder("ArchR", radius=0.045, depth=1.82, vertices=10, loc=(1.12, 0.66, 0.91), material=m_gold),
        rounded_box("SignFrame", size=(2.36, 0.14, 0.42), loc=(0.0, 0.66, 1.98), bevel_ratio=0.10, segments=2, material=m_sign_bg),
        rounded_box("SignNeonTop", size=(2.28, 0.04, 0.04), loc=(0.0, 0.59, 2.16), bevel_ratio=0.20, segments=1, material=m_neon),
        rounded_box("SignNeonBot", size=(2.28, 0.04, 0.04), loc=(0.0, 0.59, 1.80), bevel_ratio=0.20, segments=1, material=m_neon),
        # Result display board directly above the wheel so winning number is unmistakable
        rounded_box("ResultFrame", size=(0.76, 0.10, 0.34), loc=(wx_center, 0.56, 1.36), bevel_ratio=0.10, segments=2, material=m_sign_bg),
        rounded_box("ResultTrim", size=(0.72, 0.04, 0.03), loc=(wx_center, 0.51, 1.51), bevel_ratio=0.15, segments=1, material=m_gold),
    ]
    join_objects(stand_parts, "TableBody", parent=root)

    # WheelTilt: tilted +18 deg around X so +Z normal leans toward -Y (player side)
    wheel_tilt = create_empty("WheelTilt", loc=(wx_center, wy_center, wz_top), rot=(math.radians(18.0), 0.0, 0.0), parent=root)

    bowl_parts = [
        cylinder("BowlBase", radius=0.54, depth=0.12, vertices=28, loc=(0.0, 0.0, 0.0), bevel=0.02, material=m_wood),
        cylinder("BowlTrack", radius=0.50, radius2=0.46, depth=0.055, vertices=28, loc=(0.0, 0.0, 0.06), material=m_wood_dark),
        cylinder("BowlRim", radius=0.55, radius2=0.51, depth=0.035, vertices=28, loc=(0.0, 0.0, 0.085), material=m_gold),
    ]
    for i in range(8):
        ang = (i / 8.0) * math.tau + (math.pi / 8.0)
        dx = math.cos(ang) * 0.475
        dy = math.sin(ang) * 0.475
        bowl_parts.append(rounded_box(
            f"Deflector_{i}", size=(0.024, 0.048, 0.018),
            loc=(dx, dy, 0.088), rot=(0, 0, ang), bevel_ratio=0.2, segments=1, material=m_chrome
        ))
    join_objects(bowl_parts, "WheelBowl", parent=wheel_tilt)

    # Rotating 37-pocket European wheel rotor (child of WheelTilt)
    rotor = create_empty("Rotor", loc=(0.0, 0.0, 0.045), parent=wheel_tilt)
    rotor_parts = [
        cylinder("RotorDish", radius=0.43, depth=0.040, vertices=37, loc=(0, 0, 0), material=m_wood_dark),
        cylinder("RotorCone", radius=0.24, radius2=0.06, depth=0.070, vertices=20, loc=(0, 0, 0.038), material=m_wood),
        cylinder("Turret", radius=0.065, radius2=0.032, depth=0.13, vertices=12, loc=(0, 0, 0.075), material=m_gold),
        rounded_box("CrossA", size=(0.24, 0.022, 0.022), loc=(0, 0, 0.115), bevel_ratio=0.2, segments=1, material=m_gold),
        rounded_box("CrossB", size=(0.022, 0.24, 0.022), loc=(0, 0, 0.115), bevel_ratio=0.2, segments=1, material=m_gold),
        faceted_sphere("TurretCap", radius=0.036, loc=(0, 0, 0.148), subdivisions=1, material=m_gold),
    ]
    pocket_r = 0.335
    for i, num in enumerate(ROULETTE_WHEEL):
        ang = (i / 37.0) * math.tau
        wm = m_green0 if num == 0 else (m_red if num in ROULETTE_RED else m_black)
        px = math.cos(ang) * pocket_r
        py = math.sin(ang) * pocket_r
        rotor_parts.append(rounded_box(
            f"Pocket_{i}", size=(0.145, 0.052, 0.024),
            loc=(px, py, 0.028), rot=(0, 0, ang), bevel_ratio=0.08, segments=1, material=wm
        ))
        # Exact pocket anchor in Rotor space for ball alignment + 3D pocket number label
        create_empty(f"PocketAnchor_{i}", loc=(px, py, 0.044), rot=(0, 0, ang), parent=rotor)

        fang = ((i + 0.5) / 37.0) * math.tau
        fx = math.cos(fang) * pocket_r
        fy = math.sin(fang) * pocket_r
        rotor_parts.append(rounded_box(
            f"Fret_{i}", size=(0.150, 0.007, 0.030),
            loc=(fx, fy, 0.032), rot=(0, 0, fang), bevel_ratio=0.1, segments=1, material=m_gold
        ))
    join_objects(rotor_parts, "RotorMesh", parent=rotor)

    # Ball pivot + larger glowing ivory Ball (child of WheelTilt so it tilts with the wheel)
    ball_pivot = create_empty("BallPivot", loc=(0.0, 0.0, 0.095), parent=wheel_tilt)
    faceted_sphere("Ball", radius=0.026, loc=(pocket_r, 0, 0), subdivisions=2, material=m_ivory, flat=True, parent=ball_pivot)

    # ── 2. RIGHT STATION: Independent 32-deg Player-Facing Tilted Betting Desk
    bet_board = create_empty("BetBoard", loc=(0.58, -0.04, 0.78), rot=(math.radians(32.0), 0.0, 0.0), parent=root)

    board_parts = [
        # Chunky wooden bevel frame & green felt backing
        rounded_box("BoardBase", size=(1.34, 0.94, 0.07), loc=(0.0, 0.0, -0.035), bevel_ratio=0.08, segments=2, material=m_wood),
        rounded_box("BoardRimT", size=(1.36, 0.06, 0.08), loc=(0.0, 0.46, 0.0), bevel_ratio=0.18, segments=1, material=m_wood_dark),
        rounded_box("BoardRimB", size=(1.36, 0.06, 0.08), loc=(0.0, -0.46, 0.0), bevel_ratio=0.18, segments=1, material=m_wood_dark),
        rounded_box("BoardRimL", size=(0.06, 0.96, 0.08), loc=(-0.66, 0.0, 0.0), bevel_ratio=0.18, segments=1, material=m_wood_dark),
        rounded_box("BoardRimR", size=(0.06, 0.96, 0.08), loc=(0.66, 0.0, 0.0), bevel_ratio=0.18, segments=1, material=m_wood_dark),
        rounded_box("BoardFelt", size=(1.26, 0.86, 0.016), loc=(0.0, 0.0, 0.002), bevel_ratio=0.02, segments=1, material=m_felt),
        rounded_box("GridFrame", size=(1.22, 0.80, 0.008), loc=(0.0, -0.01, 0.010), bevel_ratio=0.04, segments=1, material=m_felt_line),
        rounded_box("GridInner", size=(1.18, 0.76, 0.009), loc=(0.0, -0.01, 0.011), bevel_ratio=0.02, segments=1, material=m_felt),
    ]

    grid_z = 0.016
    cell_w = 0.082
    cell_h = 0.118
    start_x = -0.44
    top_y = 0.24

    # Zero tile
    zero_x, zero_y = start_x - 0.086, top_y - cell_h
    board_parts.append(rounded_box("Tile_0", size=(0.080, cell_h * 3.0 - 0.012, 0.014), loc=(zero_x, zero_y, grid_z + 0.003), bevel_ratio=0.12, segments=1, material=m_green0))
    create_empty("Choice_zero", loc=(zero_x, zero_y, grid_z + 0.014), parent=bet_board)

    # 1..36 number tiles: 12 cols x 3 rows
    for c in range(12):
        for r in range(3):
            num = c * 3 + (3 - r)
            cx = start_x + c * cell_w
            cy = top_y - r * cell_h
            nm = m_red if num in ROULETTE_RED else m_black
            board_parts.append(rounded_box(
                f"TileNum_{num}", size=(cell_w - 0.010, cell_h - 0.010, 0.014),
                loc=(cx, cy, grid_z + 0.003), bevel_ratio=0.10, segments=1, material=nm
            ))
            create_empty(f"Choice_num_{num}", loc=(cx, cy, grid_z + 0.014), parent=bet_board)

    # 3 Column pads (2:1)
    col_x = start_x + 12 * cell_w + 0.006
    for idx, (cname, r) in enumerate([("Choice_col3", 0), ("Choice_col2", 1), ("Choice_col1", 2)]):
        cy = top_y - r * cell_h
        board_parts.append(rounded_box(
            f"TileCol_{idx}", size=(0.080, cell_h - 0.010, 0.014),
            loc=(col_x, cy, grid_z + 0.003), bevel_ratio=0.10, segments=1, material=m_outside
        ))
        create_empty(cname, loc=(col_x, cy, grid_z + 0.014), parent=bet_board)

    # 3 Dozen pads
    doz_y = top_y - 3.0 * cell_h - 0.012
    doz_w = cell_w * 4.0 - 0.012
    for d in range(3):
        dx = start_x + (d * 4 + 1.5) * cell_w
        board_parts.append(rounded_box(
            f"TileDoz_{d}", size=(doz_w, 0.115, 0.014),
            loc=(dx, doz_y, grid_z + 0.003), bevel_ratio=0.10, segments=1, material=m_outside
        ))
        create_empty(f"Choice_dozen{d + 1}", loc=(dx, doz_y, grid_z + 0.014), parent=bet_board)

    # 6 Even-money outside pads along bottom/front edge
    out_y = doz_y - 0.145
    out_w = cell_w * 2.0 - 0.010
    outside_defs = [
        ("Choice_low", m_outside),
        ("Choice_even", m_outside),
        ("Choice_red", m_red),
        ("Choice_black", m_black),
        ("Choice_odd", m_outside),
        ("Choice_high", m_outside),
    ]
    for idx, (cname, om) in enumerate(outside_defs):
        ox = start_x + (idx * 2 + 0.5) * cell_w
        board_parts.append(rounded_box(
            f"TileOut_{idx}", size=(out_w, 0.135, 0.016),
            loc=(ox, out_y, grid_z + 0.004), bevel_ratio=0.12, segments=1, material=om
        ))
        create_empty(cname, loc=(ox, out_y, grid_z + 0.016), parent=bet_board)

    join_objects(board_parts, "BetBoardMesh", parent=bet_board)

    # Winning marker glass dolly (child of BetBoard so it stands perpendicular to the tilted desk)
    dolly = create_empty("Dolly", loc=(zero_x, top_y + 0.11, grid_z + 0.008), parent=bet_board)
    dolly_parts = [
        cylinder("DollyBase", radius=0.024, radius2=0.016, depth=0.055, vertices=10, loc=(0, 0, 0.028), material=m_dolly),
        faceted_sphere("DollyTop", radius=0.022, loc=(0, 0, 0.062), subdivisions=1, material=m_dolly),
    ]
    join_objects(dolly_parts, "DollyMesh", parent=dolly)

    # Anchors
    create_empty("ResultAnchor", loc=(wx_center, 0.50, 1.36), parent=root)
    create_empty("KeypadAnchor", loc=(1.58, -0.58, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.94, -0.82, 0.0), parent=root)
    create_empty("DealerAnchor", loc=(0.0, 0.98, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.58, 1.98), parent=root)

    export_glb(os.path.join(out_dir, "roulette.glb"))


if __name__ == "__main__":
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "game", "assets", "models"))
    build(out)
