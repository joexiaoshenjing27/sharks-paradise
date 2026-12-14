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
    """Upgraded low-poly beveled cartoon European Roulette table (37 pockets + full multi-spot felt grid)."""
    reset_scene()
    m_wood = mat("CasinoWood", "#5C3322", rough=0.72, metal=0.0)
    m_wood_dark = mat("CasinoWoodDark", "#3B2016", rough=0.76, metal=0.0)
    m_felt = mat("FeltGreen", "#19874B", rough=0.88, metal=0.0)
    m_felt_line = mat("FeltGoldLine", "#E2C066", rough=0.62, metal=0.25)
    m_gold = mat("GoldTrim", "#F2BE38", rough=0.35, metal=0.60)
    m_chrome = mat("ChromeDeflector", "#E2E8F0", rough=0.25, metal=0.85)
    m_red = mat("RouletteRed", "#D93030", rough=0.78)
    m_black = mat("RouletteBlack", "#1D1B26", rough=0.78)
    m_green0 = mat("RouletteZero", "#1E9E52", rough=0.78)
    m_outside = mat("RouletteOutside", "#14693A", rough=0.84)
    m_ivory = mat("BallIvory", "#FFFDF7", rough=0.35)
    m_dolly = mat("DollyGlass_Emit", "#7DD3FC", rough=0.18, metal=0.10, emit="#38BDF8", emit_strength=0.45)
    m_neon = mat("NeonGold_Emit", "#FFD23F", rough=0.40, emit="#FFD23F", emit_strength=1.5)
    m_sign_bg = mat("SignBg", "#1E162B", rough=0.70)

    root = create_empty("RouletteRoot")

    static_parts = [
        # Chunky pedestal legs & apron
        rounded_box("LegL", size=(0.42, 0.90, 0.78), loc=(-0.78, 0.0, 0.39), bevel_ratio=0.08, segments=2, material=m_wood_dark),
        rounded_box("LegR", size=(0.42, 0.90, 0.78), loc=(0.78, 0.0, 0.39), bevel_ratio=0.08, segments=2, material=m_wood_dark),
        rounded_box("Apron", size=(2.24, 1.08, 0.16), loc=(0.0, 0.0, 0.80), bevel_ratio=0.08, segments=2, material=m_wood),
        # Outer padded wood bumper rim
        rounded_box("RimBack", size=(2.42, 0.14, 0.14), loc=(0.0, 0.64, 0.91), bevel_ratio=0.18, segments=2, material=m_wood),
        rounded_box("RimFront", size=(2.42, 0.14, 0.14), loc=(0.0, -0.64, 0.91), bevel_ratio=0.18, segments=2, material=m_wood),
        rounded_box("RimLeft", size=(0.14, 1.42, 0.14), loc=(-1.14, 0.0, 0.91), bevel_ratio=0.18, segments=2, material=m_wood),
        rounded_box("RimRight", size=(0.14, 1.42, 0.14), loc=(1.14, 0.0, 0.91), bevel_ratio=0.18, segments=2, material=m_wood),
        # Green felt betting surface
        rounded_box("Felt", size=(2.16, 1.16, 0.04), loc=(0.0, 0.0, 0.885), bevel_ratio=0.04, segments=1, material=m_felt),
        # Wheel outer bowl + stepped upper ball track + gold lip
        cylinder("BowlBase", radius=0.45, depth=0.16, vertices=24, loc=(-0.60, 0.02, 0.96), bevel=0.02, material=m_wood),
        cylinder("BowlTrack", radius=0.42, radius2=0.39, depth=0.07, vertices=24, loc=(-0.60, 0.02, 1.035), material=m_wood_dark),
        cylinder("BowlRim", radius=0.46, radius2=0.43, depth=0.045, vertices=24, loc=(-0.60, 0.02, 1.065), material=m_gold),
        # Marquee arch pillars + sign header at back (+Y in Blender -> -Z in Godot)
        cylinder("ArchL", radius=0.045, depth=1.35, vertices=10, loc=(-0.96, 0.66, 1.56), material=m_gold),
        cylinder("ArchR", radius=0.045, depth=1.35, vertices=10, loc=(0.96, 0.66, 1.56), material=m_gold),
        rounded_box("SignFrame", size=(2.12, 0.14, 0.42), loc=(0.0, 0.66, 2.28), bevel_ratio=0.10, segments=2, material=m_sign_bg),
        rounded_box("SignNeonTop", size=(2.04, 0.04, 0.04), loc=(0.0, 0.59, 2.46), bevel_ratio=0.20, segments=1, material=m_neon),
        rounded_box("SignNeonBot", size=(2.04, 0.04, 0.04), loc=(0.0, 0.59, 2.10), bevel_ratio=0.20, segments=1, material=m_neon),
    ]

    # 8 small chrome diamond deflectors around upper ball track
    for i in range(8):
        ang = (i / 8.0) * math.tau + (math.pi / 8.0)
        dx = -0.60 + math.cos(ang) * 0.395
        dy = 0.02 + math.sin(ang) * 0.395
        static_parts.append(rounded_box(
            f"Deflector_{i}", size=(0.022, 0.042, 0.018),
            loc=(dx, dy, 1.065), rot=(0, 0, ang), bevel_ratio=0.2, segments=1, material=m_chrome
        ))

    # Full felt betting grid visuals (all joined into TableBody for 0 extra draw calls)
    grid_z = 0.908
    static_parts.append(rounded_box("GridFrame", size=(1.10, 0.86, 0.008), loc=(0.48, -0.02, grid_z - 0.002), bevel_ratio=0.05, segments=1, material=m_felt_line))
    static_parts.append(rounded_box("GridInner", size=(1.06, 0.82, 0.009), loc=(0.48, -0.02, grid_z - 0.001), bevel_ratio=0.02, segments=1, material=m_felt))

    # Zero tile
    zero_x, zero_y = 0.00, 0.17
    static_parts.append(rounded_box("Tile_0", size=(0.075, 0.34, 0.014), loc=(zero_x, zero_y, grid_z + 0.003), bevel_ratio=0.12, segments=1, material=m_green0))
    create_empty("Choice_zero", loc=(zero_x, zero_y, grid_z + 0.014), parent=root)

    # 1..36 number tiles: 12 cols x 3 rows
    cell_w = 0.072
    cell_h = 0.105
    start_x = 0.088
    top_y = 0.285
    for c in range(12):
        for r in range(3):
            num = c * 3 + (3 - r)
            cx = start_x + c * cell_w
            cy = top_y - r * cell_h
            nm = m_red if num in ROULETTE_RED else m_black
            static_parts.append(rounded_box(
                f"TileNum_{num}", size=(cell_w - 0.009, cell_h - 0.010, 0.014),
                loc=(cx, cy, grid_z + 0.003), bevel_ratio=0.10, segments=1, material=nm
            ))
            create_empty(f"Choice_num_{num}", loc=(cx, cy, grid_z + 0.014), parent=root)

    # 3 Column pads (2:1)
    col_x = start_x + 12 * cell_w + 0.012
    for idx, (cname, r) in enumerate([("Choice_col3", 0), ("Choice_col2", 1), ("Choice_col1", 2)]):
        cy = top_y - r * cell_h
        static_parts.append(rounded_box(
            f"TileCol_{idx}", size=(0.078, cell_h - 0.010, 0.014),
            loc=(col_x, cy, grid_z + 0.003), bevel_ratio=0.10, segments=1, material=m_outside
        ))
        create_empty(cname, loc=(col_x, cy, grid_z + 0.014), parent=root)

    # 3 Dozen pads
    doz_y = -0.065
    doz_w = cell_w * 4.0 - 0.012
    for d in range(3):
        dx = start_x + (d * 4 + 1.5) * cell_w
        static_parts.append(rounded_box(
            f"TileDoz_{d}", size=(doz_w, 0.115, 0.014),
            loc=(dx, doz_y, grid_z + 0.003), bevel_ratio=0.10, segments=1, material=m_outside
        ))
        create_empty(f"Choice_dozen{d + 1}", loc=(dx, doz_y, grid_z + 0.014), parent=root)

    # 6 Even-money outside pads along front edge
    out_y = -0.225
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
        static_parts.append(rounded_box(
            f"TileOut_{idx}", size=(out_w, 0.145, 0.016),
            loc=(ox, out_y, grid_z + 0.004), bevel_ratio=0.12, segments=1, material=om
        ))
        create_empty(cname, loc=(ox, out_y, grid_z + 0.016), parent=root)

    join_objects(static_parts, "TableBody", parent=root)

    # Rotating 37-pocket European wheel rotor
    rotor = create_empty("Rotor", loc=(-0.60, 0.02, 1.02), parent=root)
    rotor_parts = [
        cylinder("RotorDish", radius=0.365, depth=0.045, vertices=37, loc=(0, 0, 0), material=m_wood_dark),
        cylinder("RotorCone", radius=0.22, radius2=0.06, depth=0.075, vertices=20, loc=(0, 0, 0.042), material=m_wood),
        cylinder("Turret", radius=0.065, radius2=0.032, depth=0.15, vertices=12, loc=(0, 0, 0.085), material=m_gold),
        rounded_box("CrossA", size=(0.24, 0.022, 0.022), loc=(0, 0, 0.125), bevel_ratio=0.2, segments=1, material=m_gold),
        rounded_box("CrossB", size=(0.022, 0.24, 0.022), loc=(0, 0, 0.125), bevel_ratio=0.2, segments=1, material=m_gold),
        faceted_sphere("TurretCap", radius=0.036, loc=(0, 0, 0.165), subdivisions=1, material=m_gold),
    ]
    for i, num in enumerate(ROULETTE_WHEEL):
        ang = (i / 37.0) * math.tau
        wm = m_green0 if num == 0 else (m_red if num in ROULETTE_RED else m_black)
        wx = math.cos(ang) * 0.275
        wy = math.sin(ang) * 0.275
        rotor_parts.append(rounded_box(
            f"Pocket_{i}", size=(0.115, 0.042, 0.022),
            loc=(wx, wy, 0.030), rot=(0, 0, ang), bevel_ratio=0.08, segments=1, material=wm
        ))
        fang = ((i + 0.5) / 37.0) * math.tau
        fx = math.cos(fang) * 0.275
        fy = math.sin(fang) * 0.275
        rotor_parts.append(rounded_box(
            f"Fret_{i}", size=(0.120, 0.006, 0.028),
            loc=(fx, fy, 0.033), rot=(0, 0, fang), bevel_ratio=0.1, segments=1, material=m_gold
        ))
    join_objects(rotor_parts, "RotorMesh", parent=rotor)

    # Ball pivot + Ball child
    ball_pivot = create_empty("BallPivot", loc=(-0.60, 0.02, 1.065), parent=root)
    faceted_sphere("Ball", radius=0.020, loc=(0.275, 0, 0), subdivisions=1, material=m_ivory, flat=True, parent=ball_pivot)

    # Winning marker glass dolly
    dolly = create_empty("Dolly", loc=(0.0, 0.42, grid_z + 0.008), parent=root)
    dolly_parts = [
        cylinder("DollyBase", radius=0.024, radius2=0.016, depth=0.055, vertices=10, loc=(0, 0, 0.028), material=m_dolly),
        faceted_sphere("DollyTop", radius=0.022, loc=(0, 0, 0.062), subdivisions=1, material=m_dolly),
    ]
    join_objects(dolly_parts, "DollyMesh", parent=dolly)

    # Anchors
    create_empty("KeypadAnchor", loc=(1.48, -0.58, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.88, -0.84, 0.0), parent=root)
    create_empty("DealerAnchor", loc=(0.0, 0.98, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.58, 2.28), parent=root)

    export_glb(os.path.join(out_dir, "roulette.glb"))


if __name__ == "__main__":
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "game", "assets", "models"))
    build(out)