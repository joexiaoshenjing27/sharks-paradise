import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import (
    reset_scene, mat, create_empty, rounded_box, pillow_key, cylinder,
    join_objects, export_glb
)


def build_debt_atm(out_dir: str):
    """Giant Emerald & Gold $14,000,000 Debt Payoff ATM for Day 13 Apex Penthouse."""
    reset_scene()
    m_gold = mat("AtmGold", "#F5BE32", rough=0.28, metal=0.82)
    m_emerald = mat("AtmEmerald", "#059669", rough=0.45, metal=0.18)
    m_dark = mat("AtmBezel", "#0F172A", rough=0.55, metal=0.35)
    m_screen = mat("AtmScreen_Emit", "#34D399", rough=0.20, emit="#10B981", emit_strength=1.45)
    m_chrome = mat("AtmChrome", "#E2E8F0", rough=0.22, metal=0.88)

    root = create_empty("DebtAtmRoot")
    parts = [
        # Stepped gold plinth
        rounded_box("Plinth", size=(2.72, 1.72, 0.24), loc=(0, 0, 0.12), bevel_ratio=0.12, segments=2, material=m_gold),
        # Emerald sculpted ATM tower
        rounded_box("Body", size=(2.42, 1.44, 3.20), loc=(0, 0, 1.82), bevel_ratio=0.06, segments=2, material=m_emerald),
        # Side gold columns
        rounded_box("ColL", size=(0.22, 1.50, 3.16), loc=(-1.18, 0, 1.82), bevel_ratio=0.10, segments=1, material=m_gold),
        rounded_box("ColR", size=(0.22, 1.50, 3.16), loc=(1.18, 0, 1.82), bevel_ratio=0.10, segments=1, material=m_gold),
        # Crown hood
        rounded_box("Hood", size=(2.62, 1.66, 0.28), loc=(0, -0.06, 3.52), bevel_ratio=0.12, segments=2, material=m_gold),
        # Recessed CRT bezel & glowing emerald display facing -Y (Godot +Z)
        rounded_box("ScreenBezel", size=(1.88, 0.14, 1.18), loc=(0, -0.70, 2.34), bevel_ratio=0.06, segments=1, material=m_dark),
        rounded_box("ScreenFace", size=(1.68, 0.06, 0.98), loc=(0, -0.75, 2.34), material=m_screen),
        # Cash deposit slot & keypad deck
        rounded_box("SlotTray", size=(1.46, 0.30, 0.16), loc=(0, -0.78, 1.42), bevel_ratio=0.10, segments=1, material=m_chrome),
        rounded_box("SlotMouth", size=(1.10, 0.08, 0.06), loc=(0, -0.88, 1.44), material=m_dark),
        pillow_key("PayButton", size=(0.66, 0.22, 0.14), loc=(0, -0.82, 1.06), rot=(0.45, 0, 0), material=m_gold),
    ]
    join_objects(parts, "DebtATM", parent=root)
    create_empty("ScreenAnchor", loc=(0, -0.82, 2.34), parent=root)
    create_empty("SignAnchor", loc=(0, -0.45, 4.15), parent=root)
    export_glb(os.path.join(out_dir, "debt_atm.glb"))


def build_giant_coin(out_dir: str):
    """Double-or-Nothing Marble Pedestal + Giant Spinning Gold Flip Coin."""
    reset_scene()
    m_marble = mat("PedestalMarble", "#1E1B2B", rough=0.35, metal=0.15)
    m_gold = mat("GiantCoinGold_Emit", "#F5BE32", rough=0.22, metal=0.88, emit="#B45309", emit_strength=0.40)
    m_crimson = mat("GiantCoinRim", "#DC2626", rough=0.40)

    root = create_empty("GiantCoinRoot")
    ped_parts = [
        cylinder("Base1", radius=1.22, depth=0.22, vertices=12, loc=(0, 0, 0.11), bevel=0.04, material=m_gold),
        cylinder("Column", radius=0.78, depth=0.82, vertices=12, loc=(0, 0, 0.62), material=m_marble),
        cylinder("Cap", radius=1.08, depth=0.18, vertices=12, loc=(0, 0, 1.12), bevel=0.04, material=m_gold),
    ]
    join_objects(ped_parts, "CoinPedestal", parent=root)

    # Separate CoinMesh pivot floating above pedestal for spin & launch-flip animation
    coin_pivot = create_empty("CoinPivot", loc=(0, 0, 2.15), parent=root)
    coin_parts = [
        cylinder("CoinDisc", radius=0.82, depth=0.16, vertices=18, loc=(0, 0, 0), rot=(math.pi * 0.5, 0, 0), bevel=0.03, material=m_gold),
        cylinder("CoinInner", radius=0.64, depth=0.18, vertices=16, loc=(0, 0, 0), rot=(math.pi * 0.5, 0, 0), material=m_crimson),
        # Embossed '$' relief on both faces
        rounded_box("DollarV", size=(0.11, 0.22, 0.78), loc=(0, 0, 0), material=m_gold),
        rounded_box("DollarTop", size=(0.46, 0.22, 0.12), loc=(0, 0, 0.24), material=m_gold),
        rounded_box("DollarMid", size=(0.46, 0.22, 0.12), loc=(0, 0, 0.0), material=m_gold),
        rounded_box("DollarBot", size=(0.46, 0.22, 0.12), loc=(0, 0, -0.24), material=m_gold),
    ]
    for i in range(8):
        a = (i / 8.0) * math.tau
        coin_parts.append(
            rounded_box(f"RimNotch_{i}", size=(0.12, 0.19, 0.12), loc=(math.cos(a) * 0.78, 0, math.sin(a) * 0.78), rot=(0, a, 0), material=m_crimson)
        )
    join_objects(coin_parts, "CoinMesh", parent=coin_pivot)
    create_empty("SignAnchor", loc=(0, 0, 3.45), parent=root)
    export_glb(os.path.join(out_dir, "giant_coin.glb"))


def build_penthouse_throne(out_dir: str):
    """Obsidian & Gold Shark King Throne for the Day 13 Apex Penthouse."""
    reset_scene()
    m_obsidian = mat("ThroneObsidian", "#14151E", rough=0.38, metal=0.30)
    m_gold = mat("ThroneGold", "#F5BE32", rough=0.26, metal=0.84)
    m_velvet = mat("ThroneVelvet", "#991B1B", rough=0.86)

    parts = [
        # Stepped dais
        rounded_box("Dais1", size=(3.20, 2.60, 0.22), loc=(0, 0, 0.11), bevel_ratio=0.08, segments=1, material=m_obsidian),
        rounded_box("DaisTrim", size=(3.28, 2.68, 0.06), loc=(0, 0, 0.22), material=m_gold),
        # Throne seat & plush crimson cushion
        rounded_box("SeatBase", size=(1.55, 1.25, 0.62), loc=(0, 0.10, 0.54), bevel_ratio=0.08, segments=1, material=m_obsidian),
        rounded_box("SeatCushion", size=(1.32, 1.06, 0.22), loc=(0, 0.06, 0.92), bevel_ratio=0.18, segments=2, material=m_velvet),
        # Towering backrest + velvet inlay
        rounded_box("BackFrame", size=(1.62, 0.26, 2.35), loc=(0, 0.64, 1.92), bevel_ratio=0.08, segments=2, material=m_obsidian),
        rounded_box("BackTrim", size=(1.70, 0.18, 2.42), loc=(0, 0.68, 1.92), bevel_ratio=0.08, segments=1, material=m_gold),
        rounded_box("BackVelvet", size=(1.28, 0.18, 1.90), loc=(0, 0.54, 1.94), bevel_ratio=0.14, segments=1, material=m_velvet),
        # Armrests with gold finials
        rounded_box("ArmL", size=(0.24, 1.22, 0.56), loc=(-0.74, 0.08, 1.08), bevel_ratio=0.10, segments=1, material=m_obsidian),
        rounded_box("ArmR", size=(0.24, 1.22, 0.56), loc=(0.74, 0.08, 1.08), bevel_ratio=0.10, segments=1, material=m_obsidian),
        rounded_box("ArmCapL", size=(0.28, 1.28, 0.10), loc=(-0.74, 0.06, 1.38), bevel_ratio=0.14, segments=1, material=m_gold),
        rounded_box("ArmCapR", size=(0.28, 1.28, 0.10), loc=(0.74, 0.06, 1.38), bevel_ratio=0.14, segments=1, material=m_gold),
        # Golden Shark-Fin Crown topper
        rounded_box("FinCrown", size=(0.18, 0.52, 0.72), loc=(0, 0.64, 3.42), rot=(-0.28, 0, 0), bevel_ratio=0.22, segments=1, material=m_gold),
        rounded_box("CrownSpikeL", size=(0.16, 0.22, 0.44), loc=(-0.44, 0.64, 3.26), rot=(0, -0.25, 0), bevel_ratio=0.18, segments=1, material=m_gold),
        rounded_box("CrownSpikeR", size=(0.16, 0.22, 0.44), loc=(0.44, 0.64, 3.26), rot=(0, 0.25, 0), bevel_ratio=0.18, segments=1, material=m_gold),
    ]
    join_objects(parts, "PenthouseThrone")
    export_glb(os.path.join(out_dir, "penthouse_throne.glb"))


def build(out_dir: str):
    build_debt_atm(out_dir)
    build_giant_coin(out_dir)
    build_penthouse_throne(out_dir)


if __name__ == "__main__":
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "game", "assets", "models"))
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1:]
        if "--out" in args:
            out_dir = os.path.abspath(args[args.index("--out") + 1])
    build(out_dir)
