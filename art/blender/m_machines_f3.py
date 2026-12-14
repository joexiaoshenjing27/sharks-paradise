import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    faceted_sphere, pillow_key, join_objects, export_glb
)


def build_dragon_tower(out_dir: str):
    """Floor 3: Stepped imperial dragon pagoda tower with 6x4 tile pads, difficulty buttons, cash out, and golden dragon crest."""
    reset_scene()
    m_lacquer = mat("DtLacquer", "#7F1D1D", rough=0.66)
    m_dark = mat("DtObsidian", "#1C1216", rough=0.76)
    m_gold = mat("DtGold", "#F59E0B", rough=0.36, metal=0.58)
    m_roof = mat("DtRoof", "#991B1B", rough=0.68)
    m_tile = mat("DtTileStone", "#3F2B30", rough=0.78)
    m_easy = mat("DtEasy", "#22C55E", rough=0.65)
    m_med = mat("DtMed", "#F59E0B", rough=0.65)
    m_hard = mat("DtHard", "#EF4444", rough=0.65)
    m_cash = mat("DtCash_Emit", "#22C55E", rough=0.50, emit="#3EE06B", emit_strength=1.1)
    m_bg = mat("DtSignBg", "#1A0D10", rough=0.70)
    m_neon = mat("DtNeon_Emit", "#FACC15", rough=0.38, emit="#FACC15", emit_strength=1.45)
    m_eye = mat("DtDragonEye_Emit", "#FF5722", rough=0.30, emit="#FF6D00", emit_strength=1.8)

    root = create_empty("DragonTowerRoot")
    static_parts = [
        # Stepped imperial pedestal plinth
        rounded_box("PlinthLow", size=(2.02, 1.06, 0.14), loc=(0.0, 0.0, 0.07), bevel_ratio=0.10, segments=2, material=m_dark),
        rounded_box("Pedestal", size=(1.86, 0.90, 0.72), loc=(0.0, 0.02, 0.50), bevel_ratio=0.06, segments=2, material=m_lacquer),
        rounded_box("ControlLedge", size=(1.94, 0.44, 0.12), loc=(0.0, -0.34, 0.88), bevel_ratio=0.12, segments=2, material=m_dark),
        rounded_box("LedgeGoldTrim", size=(1.98, 0.06, 0.05), loc=(0.0, -0.56, 0.92), bevel_ratio=0.14, segments=1, material=m_gold),
        # Main vertical pagoda tower body (recessed dark board backing)
        rounded_box("TowerCore", size=(1.46, 0.46, 1.48), loc=(0.14, 0.14, 1.66), bevel_ratio=0.06, segments=2, material=m_dark),
        rounded_box("TowerFrameL", size=(0.12, 0.52, 1.50), loc=(-0.60, 0.12, 1.66), bevel_ratio=0.12, segments=1, material=m_lacquer),
        rounded_box("TowerFrameR", size=(0.12, 0.52, 1.50), loc=(0.88, 0.12, 1.66), bevel_ratio=0.12, segments=1, material=m_lacquer),
        # Ornate golden pagoda columns
        cylinder("ColL", radius=0.065, depth=1.52, vertices=10, loc=(-0.64, -0.14, 1.66), bevel=0.01, material=m_gold),
        cylinder("ColR", radius=0.065, depth=1.52, vertices=10, loc=(0.92, -0.14, 1.66), bevel=0.01, material=m_gold),
        # Left side multiplier ladder board frame
        rounded_box("LadderPanel", size=(0.44, 0.12, 1.38), loc=(-0.94, -0.06, 1.64), rot=(0.0, 0.0, 0.18), bevel_ratio=0.08, segments=1, material=m_bg),
        rounded_box("LadderTrim", size=(0.46, 0.04, 0.04), loc=(-0.94, -0.12, 2.32), rot=(0.0, 0.0, 0.18), material=m_neon),
        # Stepped upturned pagoda eaves (2 tiers)
        rounded_box("RoofTier1", size=(2.06, 0.88, 0.14), loc=(0.12, 0.10, 2.46), bevel_ratio=0.14, segments=2, material=m_roof),
        rounded_box("RoofEave1L", size=(0.30, 0.86, 0.08), loc=(-0.96, 0.10, 2.52), rot=(0.0, -0.28, 0.0), bevel_ratio=0.16, segments=1, material=m_gold),
        rounded_box("RoofEave1R", size=(0.30, 0.86, 0.08), loc=(1.20, 0.10, 2.52), rot=(0.0, 0.28, 0.0), bevel_ratio=0.16, segments=1, material=m_gold),
        rounded_box("RoofTier2", size=(1.54, 0.68, 0.14), loc=(0.12, 0.12, 2.64), bevel_ratio=0.14, segments=2, material=m_roof),
        rounded_box("RoofEave2L", size=(0.24, 0.66, 0.07), loc=(-0.68, 0.12, 2.69), rot=(0.0, -0.32, 0.0), bevel_ratio=0.16, segments=1, material=m_gold),
        rounded_box("RoofEave2R", size=(0.24, 0.66, 0.07), loc=(0.92, 0.12, 2.69), rot=(0.0, 0.32, 0.0), bevel_ratio=0.16, segments=1, material=m_gold),
        # Golden Dragon Crest on pagoda top (sculpted low-poly head, snout, horns, mane ridges, glowing eyes)
        rounded_box("DragonPedestal", size=(0.62, 0.36, 0.10), loc=(0.12, 0.08, 2.76), bevel_ratio=0.14, segments=1, material=m_gold),
        rounded_box("DragonSkull", size=(0.34, 0.32, 0.24), loc=(0.12, 0.06, 2.92), bevel_ratio=0.14, segments=2, material=m_gold),
        rounded_box("DragonSnout", size=(0.22, 0.24, 0.15), loc=(0.12, -0.14, 2.88), bevel_ratio=0.16, segments=1, material=m_gold),
        rounded_box("DragonJaw", size=(0.18, 0.18, 0.06), loc=(0.12, -0.13, 2.79), bevel_ratio=0.18, segments=1, material=m_lacquer),
        cylinder("DragonHornL", radius=0.032, radius2=0.008, depth=0.28, vertices=6, loc=(-0.02, 0.16, 3.12), rot=(-0.45, -0.35, 0.0), material=m_gold),
        cylinder("DragonHornR", radius=0.032, radius2=0.008, depth=0.28, vertices=6, loc=(0.26, 0.16, 3.12), rot=(-0.45, 0.35, 0.0), material=m_gold),
        rounded_box("DragonManeL", size=(0.12, 0.20, 0.22), loc=(-0.10, 0.14, 2.94), rot=(0.0, -0.25, -0.25), bevel_ratio=0.16, segments=1, material=m_roof),
        rounded_box("DragonManeR", size=(0.12, 0.20, 0.22), loc=(0.34, 0.14, 2.94), rot=(0.0, 0.25, 0.25), bevel_ratio=0.16, segments=1, material=m_roof),
        faceted_sphere("DragonEyeL", radius=0.032, loc=(0.02, -0.09, 2.96), subdivisions=1, material=m_eye),
        faceted_sphere("DragonEyeR", radius=0.032, loc=(0.22, -0.09, 2.96), subdivisions=1, material=m_eye),
        # Marquee Sign backing mounted on lower pagoda fascia
        rounded_box("SignFrame", size=(1.50, 0.12, 0.28), loc=(0.12, -0.24, 2.48), bevel_ratio=0.10, segments=2, material=m_bg),
        rounded_box("SignNeonTop", size=(1.46, 0.04, 0.03), loc=(0.12, -0.30, 2.61), material=m_neon),
    ]
    # Horizontal shelf dividers between the 6 tower rows
    for r in range(7):
        rz = 1.00 + r * 0.22
        static_parts.append(rounded_box(f"RowBar_{r}", size=(1.38, 0.10, 0.025), loc=(0.14, -0.07, rz), material=m_gold))
    join_objects(static_parts, "DragonTowerBody", parent=root)

    # 6 rows x 4 columns of physical beveled tile pads (Row 0 = bottom, Row 5 = top)
    for r in range(6):
        rz = 1.11 + r * 0.22
        for c in range(4):
            cx = -0.34 + c * 0.32
            pillow_key(
                f"Tile_{r}_{c}",
                size=(0.26, 0.09, 0.165),
                loc=(cx, -0.10, rz),
                material=m_tile,
                flat=True,
                parent=root,
            )

    # Difficulty selector pads + Cash Out pad on front control ledge
    pillow_key("Choice_easy", size=(0.32, 0.18, 0.06), loc=(-0.62, -0.38, 0.96), material=m_easy, flat=True, parent=root)
    pillow_key("Choice_medium", size=(0.32, 0.18, 0.06), loc=(-0.22, -0.38, 0.96), material=m_med, flat=True, parent=root)
    pillow_key("Choice_hard", size=(0.32, 0.18, 0.06), loc=(0.18, -0.38, 0.96), material=m_hard, flat=True, parent=root)
    pillow_key("Action_cashout", size=(0.44, 0.20, 0.07), loc=(0.66, -0.38, 0.965), material=m_cash, flat=True, parent=root)

    # Anchors
    create_empty("LadderAnchor", loc=(-0.94, -0.14, 1.64), rot=(0.0, 0.0, 0.18), parent=root)
    create_empty("StatusAnchor", loc=(0.14, -0.14, 0.96), parent=root)
    create_empty("KeypadAnchor", loc=(1.42, -0.46, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.90, -0.82, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.12, -0.31, 2.48), parent=root)
    export_glb(os.path.join(out_dir, "dragon_tower.glb"))


def build_poker_1p(out_dir: str):
    """Floor 3: 5-card Jacks-or-Better casino table with 5 tilted card slots, 5 HOLD pads + lamps, DRAW pad, backlit paytable marquee."""
    reset_scene()
    m_wood = mat("PokerWood", "#4C2618", rough=0.72)
    m_leather = mat("PokerLeather", "#231926", rough=0.68)
    m_felt = mat("PokerFelt", "#1E3A8A", rough=0.88)
    m_gold = mat("PokerGold", "#F5BE32", rough=0.36, metal=0.58)
    m_slot = mat("PokerSlot", "#172554", rough=0.78)
    m_card = mat("PokerCardFace", "#F8FAFC", rough=0.60)
    m_hold = mat("PokerHold", "#B45309", rough=0.60)
    m_lamp = mat("PokerLampOff", "#451A03", rough=0.55)
    m_draw = mat("PokerDraw_Emit", "#22C55E", rough=0.50, emit="#3EE06B", emit_strength=1.1)
    m_bg = mat("PokerSignBg", "#141026", rough=0.72)
    m_neon = mat("PokerNeon_Emit", "#FACC15", rough=0.38, emit="#FACC15", emit_strength=1.35)
    m_shoe = mat("PokerShoe", "#1E293B", rough=0.45, metal=0.20)

    root = create_empty("Poker1PRoot")
    static_parts = [
        # Turned table legs & pedestal stretcher
        cylinder("LegFL", radius=0.07, depth=0.78, vertices=10, loc=(-0.92, -0.46, 0.39), bevel=0.012, material=m_wood),
        cylinder("LegFR", radius=0.07, depth=0.78, vertices=10, loc=(0.92, -0.46, 0.39), bevel=0.012, material=m_wood),
        cylinder("LegBL", radius=0.07, depth=0.78, vertices=10, loc=(-0.92, 0.46, 0.39), bevel=0.012, material=m_wood),
        cylinder("LegBR", radius=0.07, depth=0.78, vertices=10, loc=(0.92, 0.46, 0.39), bevel=0.012, material=m_wood),
        rounded_box("Apron", size=(2.06, 1.12, 0.14), loc=(0.0, 0.0, 0.78), bevel_ratio=0.08, segments=2, material=m_wood),
        # Plush leather rail surround + sapphire felt deck
        rounded_box("RailOuter", size=(2.28, 1.32, 0.14), loc=(0.0, 0.0, 0.89), bevel_ratio=0.20, segments=2, material=m_leather),
        rounded_box("FeltDeck", size=(2.02, 1.04, 0.05), loc=(0.0, 0.02, 0.94), bevel_ratio=0.04, segments=1, material=m_felt),
        rounded_box("GoldInlayF", size=(1.92, 0.03, 0.02), loc=(0.0, -0.44, 0.968), material=m_gold),
        rounded_box("GoldInlayB", size=(1.92, 0.03, 0.02), loc=(0.0, 0.48, 0.968), material=m_gold),
        # Left card shoe & right discard tray
        rounded_box("CardShoe", size=(0.18, 0.28, 0.14), loc=(-0.88, 0.24, 1.03), rot=(0.0, 0.0, -0.22), bevel_ratio=0.10, segments=1, material=m_shoe),
        rounded_box("DiscardTray", size=(0.18, 0.24, 0.10), loc=(0.88, 0.24, 1.01), rot=(0.0, 0.0, 0.22), bevel_ratio=0.10, segments=1, material=m_shoe),
        # Rear tall backlit Paytable backboard + Sign Marquee
        cylinder("BackPostL", radius=0.04, depth=1.22, vertices=8, loc=(-0.86, 0.56, 1.54), material=m_gold),
        cylinder("BackPostR", radius=0.04, depth=1.22, vertices=8, loc=(0.86, 0.56, 1.54), material=m_gold),
        rounded_box("PaytableFrame", size=(1.88, 0.12, 0.78), loc=(0.0, 0.56, 1.52), bevel_ratio=0.08, segments=2, material=m_bg),
        rounded_box("PaytableTrim", size=(1.92, 0.05, 0.04), loc=(0.0, 0.49, 1.91), material=m_neon),
        rounded_box("SignFrame", size=(1.94, 0.14, 0.34), loc=(0.0, 0.56, 2.16), bevel_ratio=0.10, segments=2, material=m_bg),
        rounded_box("SignNeonTop", size=(1.90, 0.04, 0.03), loc=(0.0, 0.48, 2.33), material=m_neon),
    ]
    # 5 tilted card cradle bases on felt
    for i in range(5):
        cx = -0.60 + i * 0.30
        static_parts.append(
            rounded_box(f"CardCradle_{i}", size=(0.24, 0.32, 0.035), loc=(cx, 0.02, 0.975), rot=(0.22, 0.0, 0.0), bevel_ratio=0.12, segments=1, material=m_slot)
        )
    join_objects(static_parts, "Poker1PBody", parent=root)

    # 5 independent physical tilted cards + 5 HOLD toggle pads + 5 overhead amber lamps
    for i in range(5):
        cx = -0.60 + i * 0.30
        rounded_box(
            f"Card_{i}",
            size=(0.20, 0.28, 0.016),
            loc=(cx, 0.02, 1.01),
            rot=(0.22, 0.0, 0.0),
            bevel_ratio=0.14,
            segments=1,
            material=m_card,
            parent=root,
        )
        pillow_key(
            f"Action_hold_{i}",
            size=(0.22, 0.13, 0.05),
            loc=(cx, -0.34, 0.975),
            material=m_hold,
            flat=True,
            parent=root,
        )
        faceted_sphere(
            f"HoldLamp_{i}",
            radius=0.034,
            loc=(cx, 0.26, 1.02),
            scale=(1.2, 1.0, 0.75),
            subdivisions=1,
            material=m_lamp,
            parent=root,
        )

    # Central front DRAW button on front leather apron
    pillow_key("Action_draw", size=(0.56, 0.18, 0.065), loc=(0.0, -0.58, 0.965), material=m_draw, flat=True, parent=root)

    # Anchors
    create_empty("PaytableAnchor", loc=(0.0, 0.49, 1.52), parent=root)
    create_empty("ShoeAnchor", loc=(-0.88, 0.24, 1.08), parent=root)
    create_empty("DiscardAnchor", loc=(0.88, 0.24, 1.06), parent=root)
    create_empty("KeypadAnchor", loc=(1.46, -0.50, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.94, -0.84, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.48, 2.16), parent=root)
    export_glb(os.path.join(out_dir, "poker_1p.glb"))


def build_mine_sweeper(out_dir: str):
    """Floor 3: Armored vault grid console with 5x5=25 beveled tiles, mine-count selector (3/5/10/15), Cash Out, warning beacon dome."""
    reset_scene()
    m_steel = mat("MsSteel", "#374151", rough=0.62, metal=0.45)
    m_dark = mat("MsVaultDark", "#1F2937", rough=0.72, metal=0.35)
    m_hazard = mat("MsHazard", "#F59E0B", rough=0.65)
    m_red = mat("MsDanger", "#DC2626", rough=0.62)
    m_tile = mat("MsTilePlate", "#4B5563", rough=0.66, metal=0.30)
    m_opt = mat("MsMineOpt", "#991B1B", rough=0.65)
    m_cash = mat("MsCash_Emit", "#22C55E", rough=0.48, emit="#3EE06B", emit_strength=1.1)
    m_bg = mat("MsHudBg", "#091714", rough=0.70)
    m_beacon = mat("MsBeacon_Emit", "#EF4444", rough=0.30, emit="#FF3B30", emit_strength=1.7)
    m_neon = mat("MsNeon_Emit", "#10B981", rough=0.38, emit="#10B981", emit_strength=1.35)

    root = create_empty("MineSweeperRoot")
    deck_pitch = 0.42  # tilted toward player (-Y front) so all 25 tiles are clearly visible
    static_parts = [
        # Heavy armored vault console base
        rounded_box("VaultPlinth", size=(2.02, 1.18, 0.14), loc=(0.0, 0.0, 0.07), bevel_ratio=0.10, segments=2, material=m_dark),
        rounded_box("VaultBase", size=(1.88, 1.04, 0.72), loc=(0.0, 0.02, 0.50), bevel_ratio=0.06, segments=2, material=m_steel),
        # Side armor cheek plates + hazard stripes
        rounded_box("ArmorSideL", size=(0.14, 1.10, 0.86), loc=(-0.98, 0.0, 0.58), bevel_ratio=0.14, segments=2, material=m_dark),
        rounded_box("ArmorSideR", size=(0.14, 1.10, 0.86), loc=(0.98, 0.0, 0.58), bevel_ratio=0.14, segments=2, material=m_dark),
        rounded_box("HazardStripeL", size=(0.05, 0.88, 0.07), loc=(-1.04, 0.0, 0.82), material=m_hazard),
        rounded_box("HazardStripeR", size=(0.05, 0.88, 0.07), loc=(1.04, 0.0, 0.82), material=m_hazard),
        # Slanted armored 5x5 grid tray
        rounded_box("GridTray", size=(1.56, 1.18, 0.12), loc=(0.0, 0.06, 1.14), rot=(deck_pitch, 0.0, 0.0), bevel_ratio=0.08, segments=2, material=m_dark),
        rounded_box("GridRimF", size=(1.60, 0.06, 0.06), loc=(0.0, -0.46, 0.92), bevel_ratio=0.12, segments=1, material=m_red),
        # Front control bar
        rounded_box("ControlBar", size=(1.90, 0.34, 0.10), loc=(0.0, -0.56, 0.86), bevel_ratio=0.12, segments=2, material=m_dark),
        # Rear HUD hood + Marquee sign + Warning Beacon collar
        rounded_box("HudHood", size=(1.76, 0.24, 0.52), loc=(0.0, 0.56, 1.72), bevel_ratio=0.08, segments=2, material=m_steel),
        rounded_box("HudScreen", size=(1.54, 0.06, 0.40), loc=(0.0, 0.44, 1.72), bevel_ratio=0.06, segments=1, material=m_bg),
        rounded_box("HudNeon", size=(1.56, 0.04, 0.03), loc=(0.0, 0.42, 1.94), material=m_neon),
        rounded_box("SignFrame", size=(1.64, 0.14, 0.32), loc=(-0.10, 0.56, 2.22), bevel_ratio=0.10, segments=2, material=m_bg),
        cylinder("BeaconCollar", radius=0.11, depth=0.08, vertices=12, loc=(0.86, 0.54, 2.02), bevel=0.015, material=m_hazard),
    ]
    join_objects(static_parts, "MineSweeperBody", parent=root)

    # Prominent animated Warning Beacon Dome on top-right of hood
    faceted_sphere("BeaconDome", radius=0.11, loc=(0.86, 0.54, 2.13), scale=(1.0, 1.0, 1.25), subdivisions=2, material=m_beacon, parent=root)

    # 5x5 = 25 physical beveled pressure-plate tiles tilted along the deck plane
    deck_center = (0.0, 0.06, 1.20)
    cos_p = math.cos(deck_pitch)
    sin_p = math.sin(deck_pitch)
    for row in range(5):
        # row 0 = back/top of grid, row 4 = front/bottom of grid
        local_y = 0.42 - row * 0.21
        wy = deck_center[1] + local_y * cos_p
        wz = deck_center[2] + local_y * sin_p
        for col in range(5):
            idx = row * 5 + col
            wx = -0.48 + col * 0.24
            pillow_key(
                f"Tile_{idx}",
                size=(0.195, 0.175, 0.055),
                loc=(wx, wy, wz),
                rot=(deck_pitch, 0.0, 0.0),
                material=m_tile,
                flat=True,
                parent=root,
            )

    # 4 mine-count selector buttons (3 / 5 / 10 / 15) + Cash Out button on front bar
    for opt_val, ox in [(3, -0.74), (5, -0.44), (10, -0.14), (15, 0.16)]:
        pillow_key(f"Choice_mines_{opt_val}", size=(0.24, 0.16, 0.055), loc=(ox, -0.58, 0.935), material=m_opt, flat=True, parent=root)
    pillow_key("Action_cashout", size=(0.46, 0.18, 0.065), loc=(0.64, -0.58, 0.94), material=m_cash, flat=True, parent=root)

    # Anchors
    create_empty("HudAnchor", loc=(0.0, 0.40, 1.72), parent=root)
    create_empty("KeypadAnchor", loc=(1.44, -0.52, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.94, -0.88, 0.0), parent=root)
    create_empty("SignAnchor", loc=(-0.10, 0.48, 2.22), parent=root)
    export_glb(os.path.join(out_dir, "mine_sweeper.glb"))


def build_baccarat(out_dir: str):
    """Floor 3: Imperial emerald/mahogany oval high-roller table with 3 bet zone pads, 3D shoe, 6 card slots, score plaques & Bead Road."""
    reset_scene()
    m_wood = mat("BacMahogany", "#4A2518", rough=0.70)
    m_leather = mat("BacLeather", "#2E1218", rough=0.66)
    m_felt = mat("BacEmerald", "#0F6B46", rough=0.88)
    m_gold = mat("BacGold", "#EAB308", rough=0.35, metal=0.62)
    m_shoe = mat("BacShoe", "#1F2937", rough=0.42, metal=0.22)
    m_card = mat("BacCard", "#F8FAFC", rough=0.58)
    m_player = mat("BacPlayer", "#2563EB", rough=0.68)
    m_tie = mat("BacTie", "#16A34A", rough=0.68)
    m_banker = mat("BacBanker", "#DC2626", rough=0.68)
    m_bg = mat("BacSignBg", "#160B10", rough=0.70)
    m_neon = mat("BacNeon_Emit", "#FACC15", rough=0.38, emit="#FACC15", emit_strength=1.35)

    root = create_empty("BaccaratRoot")
    static_parts = [
        # Twin ornate mahogany pedestal columns + gold footrail
        cylinder("PedL", radius=0.28, depth=0.78, vertices=12, loc=(-0.56, 0.04, 0.39), bevel=0.025, material=m_wood),
        cylinder("PedR", radius=0.28, depth=0.78, vertices=12, loc=(0.56, 0.04, 0.39), bevel=0.025, material=m_wood),
        rounded_box("FootBar", size=(1.55, 0.16, 0.08), loc=(0.0, 0.04, 0.06), bevel_ratio=0.18, segments=1, material=m_gold),
        # Oval high-roller tabletop (center box + two circular end caps -> clean oval!)
        rounded_box("TopMid", size=(1.10, 1.36, 0.14), loc=(0.0, 0.04, 0.85), bevel_ratio=0.12, segments=2, material=m_wood),
        cylinder("TopCapL", radius=0.68, depth=0.14, vertices=16, loc=(-0.55, 0.04, 0.85), bevel=0.02, material=m_wood),
        cylinder("TopCapR", radius=0.68, depth=0.14, vertices=16, loc=(0.55, 0.04, 0.85), bevel=0.02, material=m_wood),
        # Plush leather rim caps
        rounded_box("RimMid", size=(1.12, 1.42, 0.10), loc=(0.0, 0.04, 0.92), bevel_ratio=0.20, segments=2, material=m_leather),
        cylinder("RimCapL", radius=0.71, depth=0.10, vertices=16, loc=(-0.56, 0.04, 0.92), bevel=0.025, material=m_leather),
        cylinder("RimCapR", radius=0.71, depth=0.10, vertices=16, loc=(0.56, 0.04, 0.92), bevel=0.025, material=m_leather),
        # Recessed Imperial Emerald oval felt
        rounded_box("FeltMid", size=(1.04, 1.12, 0.04), loc=(0.0, 0.04, 0.96), material=m_felt),
        cylinder("FeltCapL", radius=0.56, depth=0.04, vertices=16, loc=(-0.52, 0.04, 0.96), material=m_felt),
        cylinder("FeltCapR", radius=0.56, depth=0.04, vertices=16, loc=(0.52, 0.04, 0.96), material=m_felt),
        # Gold center divider strip separating Player and Banker zones
        rounded_box("CenterGoldDiv", size=(0.03, 0.62, 0.015), loc=(0.0, 0.06, 0.985), material=m_gold),
        # 3D Card Shoe (dealer right) & Discard Tray (dealer left)
        rounded_box("CardShoe", size=(0.18, 0.30, 0.14), loc=(0.74, 0.30, 1.04), rot=(0.0, 0.0, 0.28), bevel_ratio=0.10, segments=1, material=m_shoe),
        rounded_box("ShoeGoldLip", size=(0.19, 0.04, 0.14), loc=(0.68, 0.16, 1.04), rot=(0.0, 0.0, 0.28), material=m_gold),
        rounded_box("DiscardTray", size=(0.18, 0.24, 0.10), loc=(-0.74, 0.30, 1.02), rot=(0.0, 0.0, -0.28), bevel_ratio=0.10, segments=1, material=m_shoe),
        # Score Plaque pedestals (Player left, Banker right)
        rounded_box("PlayerPlaqueFrame", size=(0.48, 0.06, 0.18), loc=(-0.44, 0.42, 1.07), rot=(-0.38, 0.0, 0.0), bevel_ratio=0.12, segments=1, material=m_bg),
        rounded_box("BankerPlaqueFrame", size=(0.48, 0.06, 0.18), loc=(0.44, 0.42, 1.07), rot=(-0.38, 0.0, 0.0), bevel_ratio=0.12, segments=1, material=m_bg),
        # Standing Bead Road history board on back-left
        cylinder("RoadPost", radius=0.03, depth=0.45, vertices=8, loc=(-0.92, 0.56, 1.18), material=m_gold),
        rounded_box("BeadRoadFrame", size=(0.62, 0.06, 0.34), loc=(-0.92, 0.56, 1.52), rot=(0.0, 0.0, 0.24), bevel_ratio=0.08, segments=1, material=m_bg),
        # Overhead Imperial Marquee Arch
        cylinder("PostL", radius=0.04, depth=1.22, vertices=8, loc=(-0.88, 0.72, 1.54), material=m_gold),
        cylinder("PostR", radius=0.04, depth=1.22, vertices=8, loc=(0.88, 0.72, 1.54), material=m_gold),
        rounded_box("SignFrame", size=(1.92, 0.14, 0.34), loc=(0.0, 0.72, 2.16), bevel_ratio=0.10, segments=2, material=m_bg),
        rounded_box("SignNeonTop", size=(1.88, 0.04, 0.03), loc=(0.0, 0.64, 2.33), material=m_neon),
    ]
    # 6 inlaid gold card slot trims on felt (3 Player left + 3 Banker right)
    for i in range(3):
        px = -0.62 + i * 0.19
        bx = 0.24 + i * 0.19
        static_parts.append(rounded_box(f"PSlotTrim_{i}", size=(0.16, 0.22, 0.01), loc=(px, 0.08, 0.985), material=m_gold))
        static_parts.append(rounded_box(f"BSlotTrim_{i}", size=(0.16, 0.22, 0.01), loc=(bx, 0.08, 0.985), material=m_gold))
    join_objects(static_parts, "BaccaratBody", parent=root)

    # 3 physical beveled bet zone pads along front felt arc (Player / Tie / Banker)
    pillow_key("Choice_player", size=(0.48, 0.22, 0.045), loc=(-0.56, -0.34, 1.00), material=m_player, flat=True, parent=root)
    pillow_key("Choice_tie", size=(0.40, 0.22, 0.045), loc=(0.00, -0.38, 1.00), material=m_tie, flat=True, parent=root)
    pillow_key("Choice_banker", size=(0.48, 0.22, 0.045), loc=(0.56, -0.34, 1.00), material=m_banker, flat=True, parent=root)

    # 6 reusable physical 3D cards (3 Player + 3 Banker) positioned on their slots
    for i in range(3):
        px = -0.62 + i * 0.19
        bx = 0.24 + i * 0.19
        rounded_box(f"PlayerCard_{i}", size=(0.145, 0.205, 0.014), loc=(px, 0.08, 1.00), bevel_ratio=0.14, segments=1, material=m_card, parent=root)
        rounded_box(f"BankerCard_{i}", size=(0.145, 0.205, 0.014), loc=(bx, 0.08, 1.00), bevel_ratio=0.14, segments=1, material=m_card, parent=root)

    # Anchors
    create_empty("PlayerPlaqueAnchor", loc=(-0.44, 0.38, 1.09), rot=(-0.38, 0.0, 0.0), parent=root)
    create_empty("BankerPlaqueAnchor", loc=(0.44, 0.38, 1.09), rot=(-0.38, 0.0, 0.0), parent=root)
    create_empty("BeadRoadAnchor", loc=(-0.90, 0.52, 1.52), rot=(0.0, 0.0, 0.24), parent=root)
    create_empty("ShoeAnchor", loc=(0.74, 0.30, 1.12), parent=root)
    create_empty("DiscardAnchor", loc=(-0.74, 0.30, 1.08), parent=root)
    create_empty("DealerAnchor", loc=(0.0, 1.24, 0.0), parent=root)
    create_empty("KeypadAnchor", loc=(1.50, -0.52, 0.0), parent=root)
    create_empty("BetButtonAnchor", loc=(0.98, -0.88, 0.0), parent=root)
    create_empty("SignAnchor", loc=(0.0, 0.64, 2.16), parent=root)
    export_glb(os.path.join(out_dir, "baccarat.glb"))


def build(out_dir: str):
    build_dragon_tower(out_dir)
    build_poker_1p(out_dir)
    build_mine_sweeper(out_dir)
    build_baccarat(out_dir)


if __name__ == "__main__":
    out_dir = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", "game", "assets", "models"))
    os.makedirs(out_dir, exist_ok=True)
    build(out_dir)
