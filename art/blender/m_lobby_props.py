import math
import os
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import (
    reset_scene, mat, create_empty, rounded_box, pillow_key, cylinder,
    faceted_sphere, faceted_capsule, join_objects, export_glb
)


def build_shark_fountain(out_dir: str):
    reset_scene()
    m_stone = mat("FountainStone", "#B8B2C4", rough=0.84)
    m_water = mat("FountainWater", "#38BDF8", rough=0.28)
    m_shark = mat("SharkBlue", "#4A7FA8", rough=0.72)
    m_belly = mat("SharkBelly", "#E2E8F0", rough=0.78)
    m_jaw = mat("SharkJaw", "#B91C1C", rough=0.70)
    m_gold = mat("FountainGold", "#F5BE32", rough=0.36, metal=0.60)
    parts = [
        cylinder("Basin", radius=2.15, depth=0.52, vertices=14, loc=(0, 0, 0.26), bevel=0.05, material=m_stone),
        cylinder("RimGold", radius=2.20, depth=0.10, vertices=14, loc=(0, 0, 0.50), material=m_gold),
        cylinder("Water", radius=1.92, depth=0.10, vertices=14, loc=(0, 0, 0.48), material=m_water),
        cylinder("Plinth", radius=0.68, depth=0.95, vertices=10, loc=(0, 0, 0.72), bevel=0.04, material=m_stone),
        # Breaching cartoon shark
        faceted_capsule("SharkBody", radius=0.42, length=1.38, loc=(0, 0, 1.78), rot=(0.35, 0, 0), scale=(0.86, 1.0, 1.0), segments=8, rings=3, material=m_shark),
        faceted_sphere("SharkBelly", radius=0.34, loc=(0, -0.14, 1.64), scale=(0.76, 0.65, 1.25), subdivisions=1, material=m_belly),
        # Open cartoon jaws + white teeth
        rounded_box("MouthRecess", size=(0.42, 0.22, 0.24), loc=(0, -0.34, 2.02), rot=(0.32, 0, 0), bevel_ratio=0.15, segments=1, material=m_jaw),
        cylinder("Tooth1", radius=0.04, radius2=0.004, depth=0.12, vertices=4, loc=(-0.12, -0.44, 2.10), rot=(math.pi + 0.3, 0, 0), material=m_belly),
        cylinder("Tooth2", radius=0.04, radius2=0.004, depth=0.12, vertices=4, loc=(0.0, -0.46, 2.12), rot=(math.pi + 0.3, 0, 0), material=m_belly),
        cylinder("Tooth3", radius=0.04, radius2=0.004, depth=0.12, vertices=4, loc=(0.12, -0.44, 2.10), rot=(math.pi + 0.3, 0, 0), material=m_belly),
        # Dorsal, pectoral & tail fins
        rounded_box("DorsalFin", size=(0.10, 0.46, 0.56), loc=(0, 0.34, 2.02), rot=(-0.45, 0, 0), bevel_ratio=0.22, segments=1, material=m_shark),
        rounded_box("FinL", size=(0.58, 0.24, 0.08), loc=(-0.48, -0.05, 1.65), rot=(0, 0.35, -0.25), bevel_ratio=0.20, segments=1, material=m_shark),
        rounded_box("FinR", size=(0.58, 0.24, 0.08), loc=(0.48, -0.05, 1.65), rot=(0, -0.35, 0.25), bevel_ratio=0.20, segments=1, material=m_shark),
        rounded_box("TailL", size=(0.10, 0.42, 0.38), loc=(-0.14, 0.22, 1.05), rot=(0.55, 0.35, 0), bevel_ratio=0.18, segments=1, material=m_shark),
        rounded_box("TailR", size=(0.10, 0.42, 0.38), loc=(0.14, 0.22, 1.05), rot=(0.55, -0.35, 0), bevel_ratio=0.18, segments=1, material=m_shark),
        # Gold crown atop shark head
        cylinder("SharkCrown", radius=0.18, radius2=0.22, depth=0.18, vertices=6, loc=(0, -0.10, 2.48), rot=(0.35, 0, 0), material=m_gold),
    ]
    join_objects(parts, "SharkFountain")
    export_glb(os.path.join(out_dir, "shark_fountain.glb"))


def build_phone_booth(out_dir: str):
    reset_scene()
    m_red = mat("BoothRed", "#D93030", rough=0.72)
    m_glass = mat("BoothGlass", "#7DD3FC", rough=0.28)
    m_dark = mat("PhoneDark", "#1E1B24", rough=0.72)
    m_gold = mat("PhoneGold", "#FFD23F", rough=0.38, metal=0.55)
    m_beacon = mat("PhoneBeacon_Emit", "#FACC15", rough=0.25, emit="#FACC15", emit_strength=1.8)

    root = create_empty("PhoneBoothRoot")
    parts = [
        rounded_box("Base", size=(1.12, 1.12, 0.14), loc=(0, 0, 0.07), bevel_ratio=0.10, segments=1, material=m_red),
        rounded_box("BackWall", size=(1.04, 0.10, 2.25), loc=(0, 0.48, 1.24), bevel_ratio=0.06, segments=1, material=m_red),
        rounded_box("SideL", size=(0.10, 0.96, 2.25), loc=(-0.48, 0.0, 1.24), bevel_ratio=0.06, segments=1, material=m_glass),
        rounded_box("SideR", size=(0.10, 0.96, 2.25), loc=(0.48, 0.0, 1.24), bevel_ratio=0.06, segments=1, material=m_glass),
        rounded_box("PostFL", size=(0.11, 0.11, 2.25), loc=(-0.48, -0.48, 1.24), bevel_ratio=0.10, segments=1, material=m_red),
        rounded_box("PostFR", size=(0.11, 0.11, 2.25), loc=(0.48, -0.48, 1.24), bevel_ratio=0.10, segments=1, material=m_red),
        rounded_box("Roof", size=(1.24, 1.24, 0.22), loc=(0, 0, 2.46), bevel_ratio=0.14, segments=2, material=m_red),
        rounded_box("RoofCrown", size=(0.76, 0.76, 0.14), loc=(0, 0, 2.64), bevel_ratio=0.16, segments=1, material=m_gold),
        rounded_box("PhoneBox", size=(0.36, 0.22, 0.50), loc=(0, 0.34, 1.38), bevel_ratio=0.10, segments=1, material=m_dark),
        rounded_box("KeypadStub", size=(0.20, 0.06, 0.18), loc=(0.04, 0.22, 1.32), bevel_ratio=0.10, segments=1, material=m_gold),
        rounded_box("Handset", size=(0.10, 0.10, 0.36), loc=(-0.19, 0.26, 1.44), bevel_ratio=0.25, segments=1, material=m_gold),
    ]
    join_objects(parts, "PhoneBooth", parent=root)
    faceted_sphere("PhoneBeacon", radius=0.13, loc=(0, 0, 2.82), subdivisions=1, material=m_beacon, parent=root)
    export_glb(os.path.join(out_dir, "phone_booth.glb"))


def build_item_trailer(out_dir: str):
    """Upgraded GWYF Item Trailer with 4 display pads, hollow Checkout Box, and physical BUY/REROLL buttons."""
    reset_scene()
    m_cream = mat("TrailerCream", "#F4EFE6", rough=0.76)
    m_red = mat("TrailerRed", "#E03A3E", rough=0.72)
    m_wood = mat("TrailerCounter", "#6D3B24", rough=0.78)
    m_tire = mat("TrailerTire", "#1E1D24", rough=0.88)
    m_dark = mat("TrailerInterior", "#181524", rough=0.88)
    m_gold = mat("TrailerGold", "#F5BE32", rough=0.38, metal=0.60)
    m_pad = mat("TrailerPad", "#312E81", rough=0.60)
    m_buy = mat("TrailerBuy_Emit", "#22C55E", rough=0.40, emit="#22C55E", emit_strength=1.4)
    m_reroll = mat("TrailerReroll_Emit", "#38BDF8", rough=0.40, emit="#38BDF8", emit_strength=1.4)

    root = create_empty("ItemTrailerRoot")
    parts = [
        # Main streamlined trailer hull
        rounded_box("Body", size=(5.8, 2.5, 2.40), loc=(0, 0, 1.54), bevel_ratio=0.08, segments=2, material=m_cream),
        rounded_box("Stripe", size=(5.86, 2.54, 0.36), loc=(0, 0, 0.78), bevel_ratio=0.08, segments=1, material=m_red),
        # Service window recess facing -Y
        rounded_box("WindowRecess", size=(4.30, 0.16, 1.15), loc=(0, -1.20, 1.62), bevel_ratio=0.04, segments=1, material=m_dark),
        rounded_box("WindowFrame", size=(4.46, 0.10, 0.10), loc=(0, -1.26, 2.22), material=m_gold),
        # Striped awning panels (red + cream)
        rounded_box("AwningBase", size=(4.8, 1.32, 0.12), loc=(0, -1.78, 2.40), rot=(0.24, 0, 0), bevel_ratio=0.10, segments=1, material=m_red),
        rounded_box("AwningStripe1", size=(0.72, 1.34, 0.14), loc=(-1.45, -1.78, 2.41), rot=(0.24, 0, 0), material=m_cream),
        rounded_box("AwningStripe2", size=(0.72, 1.34, 0.14), loc=(0.0, -1.78, 2.41), rot=(0.24, 0, 0), material=m_cream),
        rounded_box("AwningStripe3", size=(0.72, 1.34, 0.14), loc=(1.45, -1.78, 2.41), rot=(0.24, 0, 0), material=m_cream),
        # Wide wooden display counter
        rounded_box("Counter", size=(4.65, 0.88, 0.98), loc=(0, -1.48, 0.49), bevel_ratio=0.05, segments=1, material=m_wood),
        rounded_box("CounterTop", size=(4.75, 0.96, 0.08), loc=(0, -1.48, 0.98), bevel_ratio=0.08, segments=1, material=m_gold),
        # Roof marquee sign frame
        rounded_box("SignBoard", size=(3.8, 0.14, 0.82), loc=(0, -1.15, 3.05), bevel_ratio=0.08, segments=1, material=m_dark),
        rounded_box("SignRim", size=(3.94, 0.10, 0.94), loc=(0, -1.12, 3.05), bevel_ratio=0.08, segments=1, material=m_gold),
        # Wheels + axles
        cylinder("WheelL", radius=0.45, depth=0.28, vertices=12, loc=(-1.55, -1.26, 0.45), rot=(math.pi * 0.5, 0, 0), material=m_tire),
        cylinder("WheelR", radius=0.45, depth=0.28, vertices=12, loc=(1.55, -1.26, 0.45), rot=(math.pi * 0.5, 0, 0), material=m_tire),
        cylinder("HubL", radius=0.20, depth=0.31, vertices=8, loc=(-1.55, -1.26, 0.45), rot=(math.pi * 0.5, 0, 0), material=m_gold),
        cylinder("HubR", radius=0.20, depth=0.31, vertices=8, loc=(1.55, -1.26, 0.45), rot=(math.pi * 0.5, 0, 0), material=m_gold),
        # 4 counter display pads
        cylinder("Pad0", radius=0.26, depth=0.04, vertices=10, loc=(-1.72, -1.46, 1.04), material=m_pad),
        cylinder("Pad1", radius=0.26, depth=0.04, vertices=10, loc=(-0.94, -1.46, 1.04), material=m_pad),
        cylinder("Pad2", radius=0.26, depth=0.04, vertices=10, loc=(-0.16, -1.46, 1.04), material=m_pad),
        cylinder("Pad3", radius=0.26, depth=0.04, vertices=10, loc=(0.62, -1.46, 1.04), material=m_pad),
    ]
    join_objects(parts, "ItemTrailer", parent=root)

    # Hollow open-top Checkout Box on right side of counter
    crate_parts = [
        rounded_box("CrateFloor", size=(0.88, 0.66, 0.05), loc=(1.68, -1.46, 1.045), material=m_wood),
        rounded_box("CrateFront", size=(0.88, 0.06, 0.28), loc=(1.68, -1.76, 1.16), material=m_wood),
        rounded_box("CrateBack", size=(0.88, 0.06, 0.28), loc=(1.68, -1.16, 1.16), material=m_wood),
        rounded_box("CrateL", size=(0.06, 0.66, 0.28), loc=(1.27, -1.46, 1.16), material=m_wood),
        rounded_box("CrateR", size=(0.06, 0.66, 0.28), loc=(2.09, -1.46, 1.16), material=m_wood),
        rounded_box("CrateTrim", size=(0.92, 0.70, 0.04), loc=(1.68, -1.46, 1.30), material=m_gold),
    ]
    join_objects(crate_parts, "CheckoutBox", parent=root)

    # Physical BUY (green) & REROLL (blue) counter pads
    pillow_key("BuyButton", size=(0.38, 0.26, 0.12), loc=(1.38, -1.96, 0.96), rot=(0.35, 0, 0), material=m_buy, parent=root)
    pillow_key("RerollButton", size=(0.38, 0.26, 0.12), loc=(1.94, -1.96, 0.96), rot=(0.35, 0, 0), material=m_reroll, parent=root)

    # Empties for Godot LobbyPropsController
    create_empty("ItemSlot_0", loc=(-1.72, -1.46, 1.06), parent=root)
    create_empty("ItemSlot_1", loc=(-0.94, -1.46, 1.06), parent=root)
    create_empty("ItemSlot_2", loc=(-0.16, -1.46, 1.06), parent=root)
    create_empty("ItemSlot_3", loc=(0.62, -1.46, 1.06), parent=root)
    create_empty("CheckoutAnchor", loc=(1.68, -1.46, 1.08), parent=root)
    create_empty("BuyAnchor", loc=(1.38, -1.96, 1.06), parent=root)
    create_empty("RerollAnchor", loc=(1.94, -1.96, 1.06), parent=root)
    create_empty("SignAnchor", loc=(0.0, -1.24, 3.05), parent=root)

    export_glb(os.path.join(out_dir, "item_trailer.glb"))


def build_body_shredder(out_dir: str):
    """Upgraded GWYF Body Shredder with open hopper, cartoon silver/crimson toothed rollers & SELL/BUY panel."""
    reset_scene()
    m_yellow = mat("ShredYellow", "#FACC15", rough=0.70)
    m_dark = mat("ShredDark", "#1F1D26", rough=0.78)
    m_steel = mat("ShredSteel", "#CBD5E1", rough=0.30, metal=0.80)
    m_red = mat("ShredRed_Emit", "#EF4444", rough=0.45, emit="#DC2626", emit_strength=0.9)
    m_green = mat("ShredGreen_Emit", "#22C55E", rough=0.45, emit="#16A34A", emit_strength=0.9)

    root = create_empty("BodyShredderRoot")
    parts = [
        rounded_box("Hull", size=(1.95, 1.55, 1.52), loc=(0, 0, 0.76), bevel_ratio=0.06, segments=2, material=m_yellow),
        rounded_box("Stripe1", size=(2.00, 1.58, 0.22), loc=(0, 0, 0.34), material=m_dark),
        rounded_box("Stripe2", size=(2.00, 1.58, 0.22), loc=(0, 0, 1.18), material=m_dark),
        # Open-top flared hopper walls (4 sides so toothed rollers are visible inside!)
        rounded_box("HopperF", size=(1.65, 0.10, 0.56), loc=(0, -0.62, 1.78), rot=(-0.22, 0, 0), material=m_dark),
        rounded_box("HopperB", size=(1.65, 0.10, 0.56), loc=(0, 0.62, 1.78), rot=(0.22, 0, 0), material=m_dark),
        rounded_box("HopperL", size=(0.10, 1.32, 0.56), loc=(-0.78, 0, 1.78), rot=(0, -0.22, 0), material=m_dark),
        rounded_box("HopperR", size=(0.10, 1.32, 0.56), loc=(0.78, 0, 1.78), rot=(0, 0.22, 0), material=m_dark),
        # Front SELL/BUY control panel + lower ticket chute
        rounded_box("CtrlPanel", size=(0.98, 0.14, 0.58), loc=(-0.18, -0.80, 1.02), bevel_ratio=0.08, segments=1, material=m_dark),
        pillow_key("SellBtn", size=(0.30, 0.10, 0.18), loc=(-0.40, -0.88, 1.06), rot=(math.pi * 0.5, 0, 0), material=m_red),
        pillow_key("BuyBtn", size=(0.30, 0.10, 0.18), loc=(0.04, -0.88, 1.06), rot=(math.pi * 0.5, 0, 0), material=m_green),
        rounded_box("Chute", size=(0.72, 0.26, 0.30), loc=(-0.18, -0.82, 0.42), bevel_ratio=0.06, segments=1, material=m_steel),
        # Emergency stop dome on right front
        cylinder("StopBase", radius=0.14, depth=0.08, vertices=10, loc=(0.64, -0.80, 1.02), rot=(math.pi * 0.5, 0, 0), material=m_dark),
        faceted_sphere("StopDome", radius=0.11, loc=(0.64, -0.86, 1.02), subdivisions=1, material=m_red),
    ]
    join_objects(parts, "BodyShredder", parent=root)

    # Twin toothed rollers inside hopper (separate nodes so controller can rotate them)
    for side_name, sy in [("Roller_L", -0.22), ("Roller_R", 0.22)]:
        r_parts = [
            cylinder(f"{side_name}_Axle", radius=0.14, depth=1.36, vertices=8, loc=(0, sy, 1.62), rot=(0, math.pi * 0.5, 0), material=m_steel),
        ]
        for ti in range(5):
            tx = -0.48 + ti * 0.24
            r_parts.append(cylinder(f"{side_name}_Gear{ti}", radius=0.22, depth=0.08, vertices=6, loc=(tx, sy, 1.62), rot=(0, math.pi * 0.5, ti * 0.5), material=m_red if ti % 2 == 0 else m_steel))
        join_objects(r_parts, side_name, parent=root)

    create_empty("PanelAnchor", loc=(-0.18, -0.90, 1.38), parent=root)
    export_glb(os.path.join(out_dir, "body_shredder.glb"))


def build_wardrobe(out_dir: str):
    reset_scene()
    m_teal = mat("WardrobeTeal", "#14B8A6", rough=0.76)
    m_gold = mat("WardrobeGold", "#FFD23F", rough=0.40, metal=0.50)
    m_mirror = mat("WardrobeMirror", "#BAE6FD", rough=0.18, metal=0.25)
    parts = [
        rounded_box("Cabinet", size=(2.2, 1.1, 2.45), loc=(0, 0, 1.22), bevel_ratio=0.06, segments=2, material=m_teal),
        rounded_box("Mirror", size=(0.95, 0.06, 1.75), loc=(0, -0.55, 1.28), bevel_ratio=0.08, segments=1, material=m_mirror),
        rounded_box("TopTrim", size=(2.32, 1.22, 0.16), loc=(0, 0, 2.50), bevel_ratio=0.12, segments=1, material=m_gold),
    ]
    join_objects(parts, "Wardrobe")
    export_glb(os.path.join(out_dir, "wardrobe.glb"))


def build_house_and_tree(out_dir: str):
    reset_scene()
    m_wall = mat("HouseWall", "#F5D0A9", rough=0.84)
    m_roof = mat("HouseRoof", "#C94A38", rough=0.82)
    m_win = mat("HouseWin", "#7DD3FC", rough=0.35)
    m_door = mat("HouseDoor", "#5C3A21", rough=0.80)
    parts = [
        rounded_box("Walls", size=(6.4, 5.2, 3.8), loc=(0, 0, 1.9), bevel_ratio=0.03, segments=1, material=m_wall),
        cylinder("Roof", radius=4.6, radius2=0.15, depth=2.1, vertices=4, loc=(0, 0, 4.82), rot=(0, 0, math.pi * 0.25), material=m_roof),
        rounded_box("Door", size=(1.1, 0.14, 2.1), loc=(0, -2.62, 1.05), bevel_ratio=0.08, segments=1, material=m_door),
        rounded_box("WinL", size=(1.2, 0.12, 1.1), loc=(-1.9, -2.62, 2.15), bevel_ratio=0.08, segments=1, material=m_win),
        rounded_box("WinR", size=(1.2, 0.12, 1.1), loc=(1.9, -2.62, 2.15), bevel_ratio=0.08, segments=1, material=m_win),
    ]
    join_objects(parts, "CartoonHouse")
    export_glb(os.path.join(out_dir, "house.glb"))

    reset_scene()
    m_trunk = mat("TreeTrunk", "#6E472B", rough=0.88)
    m_leaf = mat("TreeLeaf", "#2E9E47", rough=0.86)
    parts = [
        cylinder("Trunk", radius=0.28, radius2=0.18, depth=2.3, vertices=7, loc=(0, 0, 1.15), material=m_trunk),
        faceted_sphere("Crown1", radius=1.25, loc=(0, 0, 2.85), subdivisions=1, material=m_leaf),
        faceted_sphere("Crown2", radius=0.92, loc=(0.68, 0.25, 2.55), subdivisions=1, material=m_leaf),
        faceted_sphere("Crown3", radius=0.88, loc=(-0.62, -0.25, 2.65), subdivisions=1, material=m_leaf),
    ]
    join_objects(parts, "CartoonTree")
    export_glb(os.path.join(out_dir, "tree.glb"))


def build_sport_props(out_dir: str):
    # Basketball hoop with shooter's square, rim, white net & pole Ball Return button
    reset_scene()
    m_pole = mat("HoopPole", "#3D3A47", rough=0.72)
    m_board = mat("HoopBoard", "#F8FAFC", rough=0.62)
    m_rim = mat("HoopRim", "#F97316", rough=0.48)
    m_net = mat("HoopNet", "#E2E8F0", rough=0.85)
    m_btn = mat("HoopReturn_Emit", "#F97316", rough=0.40, emit="#F97316", emit_strength=1.3)

    root = create_empty("HoopRoot")
    parts = [
        rounded_box("BasePad", size=(0.75, 0.90, 0.24), loc=(0, 0.10, 0.12), bevel_ratio=0.12, segments=1, material=m_pole),
        cylinder("Pole", radius=0.09, depth=3.55, vertices=8, loc=(0, 0, 1.78), material=m_pole),
        rounded_box("Arm", size=(0.14, 0.42, 0.14), loc=(0, -0.18, 3.22), material=m_pole),
        rounded_box("Backboard", size=(1.68, 0.08, 1.10), loc=(0, -0.38, 3.28), bevel_ratio=0.08, segments=1, material=m_board),
        # Red/orange shooter's square on backboard
        rounded_box("SqTop", size=(0.62, 0.02, 0.05), loc=(0, -0.43, 3.36), material=m_rim),
        rounded_box("SqBot", size=(0.62, 0.02, 0.05), loc=(0, -0.43, 2.94), material=m_rim),
        rounded_box("SqL", size=(0.05, 0.02, 0.44), loc=(-0.29, -0.43, 3.15), material=m_rim),
        rounded_box("SqR", size=(0.05, 0.02, 0.44), loc=(0.29, -0.43, 3.15), material=m_rim),
        # Rim ring (4 thick beveled bars forming octagon/ring)
        rounded_box("RimF", size=(0.56, 0.06, 0.06), loc=(0, -1.00, 2.94), material=m_rim),
        rounded_box("RimB", size=(0.56, 0.06, 0.06), loc=(0, -0.48, 2.94), material=m_rim),
        rounded_box("RimL", size=(0.06, 0.56, 0.06), loc=(-0.26, -0.74, 2.94), material=m_rim),
        rounded_box("RimR", size=(0.06, 0.56, 0.06), loc=(0.26, -0.74, 2.94), material=m_rim),
        # Tapered cartoon net cylinder
        cylinder("Net", radius=0.16, radius2=0.26, depth=0.46, vertices=8, loc=(0, -0.74, 2.68), material=m_net),
    ]
    join_objects(parts, "BasketballHoop", parent=root)
    pillow_key("ReturnButton", size=(0.22, 0.14, 0.22), loc=(0, -0.14, 1.24), rot=(math.pi * 0.5, 0, 0), material=m_btn, parent=root)
    create_empty("HoopSensorAnchor", loc=(0, -0.74, 2.86), parent=root)
    create_empty("ReturnButtonAnchor", loc=(0, -0.22, 1.24), parent=root)
    export_glb(os.path.join(out_dir, "hoop.glb"))

    # Basketball with dark seam rings
    reset_scene()
    m_ball = mat("BasketballOrange", "#F97316", rough=0.76)
    m_seam = mat("BasketballSeam", "#1E1B24", rough=0.86)
    b_parts = [
        faceted_sphere("BallCore", radius=0.145, loc=(0, 0, 0), subdivisions=2, material=m_ball),
        cylinder("SeamH", radius=0.148, depth=0.014, vertices=12, loc=(0, 0, 0), material=m_seam),
        cylinder("SeamV", radius=0.148, depth=0.014, vertices=12, loc=(0, 0, 0), rot=(math.pi * 0.5, 0, 0), material=m_seam),
    ]
    join_objects(b_parts, "Basketball")
    export_glb(os.path.join(out_dir, "basketball.glb"))

    # Baseball bat with pommel knob & taped grip
    reset_scene()
    m_bat = mat("BatWood", "#C2854C", rough=0.70)
    m_grip = mat("BatGrip", "#1E1B24", rough=0.88)
    m_band = mat("BatBand", "#E03A3E", rough=0.65)
    parts = [
        cylinder("Pommel", radius=0.032, radius2=0.024, depth=0.04, vertices=10, loc=(0, 0, 0.02), material=m_grip),
        cylinder("Grip", radius=0.022, radius2=0.026, depth=0.28, vertices=10, loc=(0, 0, 0.17), material=m_grip),
        cylinder("TapeRing", radius=0.028, radius2=0.029, depth=0.05, vertices=10, loc=(0, 0, 0.32), material=m_band),
        cylinder("Barrel", radius=0.027, radius2=0.050, depth=0.66, vertices=10, loc=(0, 0, 0.66), bevel=0.015, material=m_bat),
    ]
    join_objects(parts, "BaseballBat")
    export_glb(os.path.join(out_dir, "bat.glb"))


def build_sketchy_guy(out_dir: str):
    """Shady trench-coat & fedora NPC for the Casino Elevator."""
    reset_scene()
    m_coat = mat("SketchyCoat", "#2E1A47", rough=0.82)
    m_hat = mat("SketchyHat", "#1E1B24", rough=0.76)
    m_gold = mat("SketchyGold", "#FACC15", rough=0.35, metal=0.65)
    m_skin = mat("SketchySkin", "#C4A484", rough=0.78)
    m_eye = mat("SketchyEyes_Emit", "#FDE047", rough=0.20, emit="#FDE047", emit_strength=1.7)

    parts = [
        # Boots
        rounded_box("BootL", size=(0.18, 0.28, 0.14), loc=(-0.15, -0.04, 0.07), bevel_ratio=0.16, segments=1, material=m_hat),
        rounded_box("BootR", size=(0.18, 0.28, 0.14), loc=(0.15, -0.04, 0.07), bevel_ratio=0.16, segments=1, material=m_hat),
        # Long flared trench coat
        cylinder("CoatLower", radius=0.40, radius2=0.28, depth=0.88, vertices=10, loc=(0, 0, 0.58), material=m_coat),
        cylinder("CoatUpper", radius=0.30, radius2=0.26, depth=0.52, vertices=10, loc=(0, 0, 1.24), material=m_coat),
        # Belt & gold buckle
        cylinder("Belt", radius=0.305, depth=0.08, vertices=10, loc=(0, 0, 1.00), material=m_hat),
        rounded_box("Buckle", size=(0.12, 0.06, 0.10), loc=(0, -0.30, 1.00), material=m_gold),
        # Upturned shady collar
        cylinder("Collar", radius=0.25, radius2=0.29, depth=0.24, vertices=10, loc=(0, 0.02, 1.54), material=m_coat),
        # Sleeves holding coat slightly open
        faceted_capsule("ArmL", radius=0.10, length=0.44, loc=(-0.34, -0.06, 1.18), rot=(0.35, 0.25, 0), segments=6, rings=2, material=m_coat),
        faceted_capsule("ArmR", radius=0.10, length=0.44, loc=(0.34, -0.06, 1.18), rot=(0.35, -0.25, 0), segments=6, rings=2, material=m_coat),
        # Head + glowing suspicious eyes peering under hat brim
        faceted_sphere("Head", radius=0.21, loc=(0, 0, 1.66), subdivisions=1, material=m_skin),
        rounded_box("Shades", size=(0.28, 0.08, 0.08), loc=(0, -0.19, 1.68), material=m_hat),
        rounded_box("EyeL", size=(0.06, 0.03, 0.03), loc=(-0.07, -0.23, 1.68), material=m_eye),
        rounded_box("EyeR", size=(0.06, 0.03, 0.03), loc=(0.07, -0.23, 1.68), material=m_eye),
        # Wide-brim fedora + gold hatband
        cylinder("HatBrim", radius=0.36, depth=0.04, vertices=12, loc=(0, -0.02, 1.80), rot=(0.12, 0, 0), material=m_hat),
        cylinder("HatBand", radius=0.22, depth=0.06, vertices=10, loc=(0, -0.01, 1.84), rot=(0.12, 0, 0), material=m_gold),
        cylinder("HatCrown", radius=0.21, radius2=0.16, depth=0.20, vertices=10, loc=(0, 0.0, 1.94), rot=(0.12, 0, 0), material=m_hat),
    ]
    join_objects(parts, "SketchyGuy")
    export_glb(os.path.join(out_dir, "sketchy_guy.glb"))


def build_test_buddy(out_dir: str):
    """Articulated cartoon plush Test Buddy dummy on spring base for baseball bat whacks."""
    reset_scene()
    m_base = mat("BuddyBase", "#334155", rough=0.65, metal=0.40)
    m_plush = mat("BuddyPlush", "#E6C29F", rough=0.88)
    m_red = mat("BuddyTarget", "#EF4444", rough=0.72)
    m_white = mat("BuddyWhite", "#F8FAFC", rough=0.80)
    m_dark = mat("BuddyButton", "#1E1B24", rough=0.70)

    root = create_empty("TestBuddyRoot")
    base_parts = [
        cylinder("BasePlate", radius=0.42, depth=0.12, vertices=10, loc=(0, 0, 0.06), bevel=0.03, material=m_base),
        cylinder("SpringPost", radius=0.09, depth=0.22, vertices=8, loc=(0, 0, 0.20), material=m_base),
    ]
    join_objects(base_parts, "BuddyBase", parent=root)

    # Separate pivot for knockdown & spring-back animation
    pivot = create_empty("BuddyPivot", loc=(0, 0, 0.26), parent=root)
    body_parts = [
        faceted_capsule("Torso", radius=0.28, length=0.58, loc=(0, 0, 0.45), segments=8, rings=2, material=m_plush),
        # Chest bullseye target facing -Y
        cylinder("TargetOut", radius=0.20, depth=0.04, vertices=10, loc=(0, -0.27, 0.50), rot=(math.pi * 0.5, 0, 0), material=m_red),
        cylinder("TargetMid", radius=0.13, depth=0.05, vertices=10, loc=(0, -0.28, 0.50), rot=(math.pi * 0.5, 0, 0), material=m_white),
        cylinder("TargetIn", radius=0.06, depth=0.06, vertices=8, loc=(0, -0.29, 0.50), rot=(math.pi * 0.5, 0, 0), material=m_red),
        # Floppy outstretched plush arms
        faceted_capsule("ArmL", radius=0.09, length=0.38, loc=(-0.44, 0, 0.62), rot=(0, math.pi * 0.5 - 0.25, 0), segments=6, rings=2, material=m_plush),
        faceted_capsule("ArmR", radius=0.09, length=0.38, loc=(0.44, 0, 0.62), rot=(0, -math.pi * 0.5 + 0.25, 0), segments=6, rings=2, material=m_plush),
        # Stitched plush head + button eyes + stitched grin
        faceted_sphere("Head", radius=0.24, loc=(0, 0, 1.06), subdivisions=1, material=m_plush),
        cylinder("EyeL", radius=0.045, depth=0.03, vertices=6, loc=(-0.09, -0.22, 1.10), rot=(math.pi * 0.5, 0, 0), material=m_dark),
        cylinder("EyeR", radius=0.045, depth=0.03, vertices=6, loc=(0.09, -0.22, 1.10), rot=(math.pi * 0.5, 0, 0), material=m_dark),
        rounded_box("Smile", size=(0.16, 0.03, 0.03), loc=(0, -0.23, 0.98), material=m_dark),
    ]
    join_objects(body_parts, "BuddyBody", parent=pivot)
    export_glb(os.path.join(out_dir, "test_buddy.glb"))


def build_social_decor(out_dir: str):
    # 1. Open Cardboard Spawn Box
    reset_scene()
    m_card = mat("Cardboard", "#C89D66", rough=0.90)
    m_tape = mat("CardTape", "#9A6B3B", rough=0.82)
    parts = [
        rounded_box("Floor", size=(1.15, 1.15, 0.05), loc=(0, 0, 0.025), material=m_card),
        rounded_box("WallF", size=(1.15, 0.05, 0.85), loc=(0, -0.55, 0.45), material=m_card),
        rounded_box("WallB", size=(1.15, 0.05, 0.85), loc=(0, 0.55, 0.45), material=m_card),
        rounded_box("WallL", size=(0.05, 1.15, 0.85), loc=(-0.55, 0, 0.45), material=m_card),
        rounded_box("WallR", size=(0.05, 1.15, 0.85), loc=(0.55, 0, 0.45), material=m_card),
        # Open angled top flaps
        rounded_box("FlapF", size=(1.12, 0.42, 0.04), loc=(0, -0.74, 0.94), rot=(0.45, 0, 0), material=m_tape),
        rounded_box("FlapB", size=(1.12, 0.42, 0.04), loc=(0, 0.74, 0.94), rot=(-0.45, 0, 0), material=m_tape),
        rounded_box("FlapL", size=(0.42, 1.12, 0.04), loc=(-0.74, 0, 0.94), rot=(0, -0.45, 0), material=m_card),
        rounded_box("FlapR", size=(0.42, 1.12, 0.04), loc=(0.74, 0, 0.94), rot=(0, 0.45, 0), material=m_card),
    ]
    join_objects(parts, "CardboardBox")
    export_glb(os.path.join(out_dir, "cardboard_box.glb"))

    # 2. Cedar Hot Tub
    reset_scene()
    m_cedar = mat("HotTubCedar", "#8B5A2B", rough=0.82)
    m_band = mat("HotTubBand", "#334155", rough=0.45, metal=0.65)
    m_water = mat("HotTubWater_Emit", "#38BDF8", rough=0.22, emit="#0284C7", emit_strength=0.45)
    parts = [
        cylinder("TubWall", radius=1.55, depth=0.98, vertices=10, loc=(0, 0, 0.49), bevel=0.04, material=m_cedar),
        cylinder("BandBot", radius=1.58, depth=0.07, vertices=10, loc=(0, 0, 0.25), material=m_band),
        cylinder("BandTop", radius=1.58, depth=0.07, vertices=10, loc=(0, 0, 0.75), material=m_band),
        cylinder("Water", radius=1.38, depth=0.10, vertices=10, loc=(0, 0, 0.88), material=m_water),
        rounded_box("Step", size=(0.95, 0.46, 0.36), loc=(0, -1.72, 0.18), bevel_ratio=0.08, segments=1, material=m_cedar),
    ]
    join_objects(parts, "HotTub")
    export_glb(os.path.join(out_dir, "hot_tub.glb"))

    # 3. Park Checkers Table
    reset_scene()
    m_wood = mat("CheckersWood", "#7C4A27", rough=0.80)
    m_cream = mat("CheckersLight", "#F8FAFC", rough=0.72)
    m_dark = mat("CheckersDark", "#1E1B24", rough=0.72)
    m_red = mat("CheckersRed", "#EF4444", rough=0.65)
    parts = [
        rounded_box("TableTop", size=(1.35, 1.35, 0.10), loc=(0, 0, 0.82), bevel_ratio=0.06, segments=1, material=m_wood),
        cylinder("TablePed", radius=0.14, depth=0.80, vertices=8, loc=(0, 0, 0.40), material=m_wood),
        rounded_box("BenchL", size=(0.38, 1.15, 0.08), loc=(-1.05, 0, 0.46), material=m_wood),
        rounded_box("BenchR", size=(0.38, 1.15, 0.08), loc=(1.05, 0, 0.46), material=m_wood),
        rounded_box("BoardBase", size=(0.92, 0.92, 0.03), loc=(0, 0, 0.885), material=m_cream),
    ]
    # 4x4 bold cartoon checker squares + a few pieces
    for r in range(4):
        for c in range(4):
            if (r + c) % 2 == 1:
                parts.append(rounded_box(f"Sq_{r}_{c}", size=(0.21, 0.21, 0.036), loc=(-0.315 + c * 0.21, -0.315 + r * 0.21, 0.892), material=m_dark))
    for i, px in enumerate([-0.315, 0.105]):
        parts.append(cylinder(f"PieceR_{i}", radius=0.07, depth=0.03, vertices=8, loc=(px, -0.315, 0.925), material=m_red))
        parts.append(cylinder(f"PieceB_{i}", radius=0.07, depth=0.03, vertices=8, loc=(-px, 0.315, 0.925), material=m_dark))
    join_objects(parts, "CheckersTable")
    export_glb(os.path.join(out_dir, "checkers_table.glb"))


def build_elevator(out_dir: str):
    """Low-poly cartoon casino elevator cabin with clean non-Z-fighting sliding doors."""
    reset_scene()
    m_wall = mat("ElevWall", "#3B314C", rough=0.74)
    m_gold = mat("ElevGold", "#F5BE32", rough=0.38, metal=0.55)
    m_floor = mat("ElevFloor", "#231B33", rough=0.84)
    m_door = mat("ElevDoor", "#6B5E80", rough=0.55, metal=0.35)
    m_btn = mat("ElevBtn_Emit", "#3EE06B", rough=0.45, emit="#3EE06B", emit_strength=1.5)

    root = create_empty("ElevatorRoot")
    static_parts = [
        rounded_box("Floor", size=(4.6, 4.6, 0.20), loc=(0, 0, -0.10), material=m_floor),
        rounded_box("Ceiling", size=(4.6, 4.6, 0.20), loc=(0, 0, 3.30), material=m_wall),
        rounded_box("WallBack", size=(4.6, 0.18, 3.20), loc=(0, 2.25, 1.60), material=m_wall),
        rounded_box("WallL", size=(0.18, 4.6, 3.20), loc=(-2.25, 0, 1.60), material=m_wall),
        rounded_box("WallR", size=(0.18, 4.6, 3.20), loc=(2.25, 0, 1.60), material=m_wall),
        rounded_box("FrontFrameL", size=(1.15, 0.22, 3.20), loc=(-1.72, -2.25, 1.60), material=m_wall),
        rounded_box("FrontFrameR", size=(1.15, 0.22, 3.20), loc=(1.72, -2.25, 1.60), material=m_wall),
        rounded_box("FrontHeader", size=(2.40, 0.22, 0.65), loc=(0, -2.25, 2.88), material=m_gold),
        rounded_box("RailBack", size=(3.9, 0.08, 0.08), loc=(0, 2.08, 1.02), material=m_gold),
        rounded_box("RailL", size=(0.08, 3.6, 0.08), loc=(-2.08, 0.10, 1.02), material=m_gold),
        rounded_box("RailR", size=(0.08, 3.6, 0.08), loc=(2.08, 0.10, 1.02), material=m_gold),
    ]
    join_objects(static_parts, "ElevatorCabin", parent=root)

    # Doors offset cleanly by 0.04m in Y from frame -> ZERO Z-fighting!
    rounded_box("Door_L", size=(1.14, 0.08, 2.55), loc=(-0.57, -2.14, 1.28), bevel_ratio=0.05, segments=1, material=m_door, parent=root)
    rounded_box("Door_R", size=(1.14, 0.08, 2.55), loc=(0.57, -2.14, 1.28), bevel_ratio=0.05, segments=1, material=m_door, parent=root)
    rounded_box("DoorButton", size=(0.18, 0.08, 0.18), loc=(1.32, -2.10, 1.24), bevel_ratio=0.20, segments=1, material=m_btn, parent=root)
    create_empty("FloorSignAnchor", loc=(0.0, -2.10, 2.88), parent=root)
    create_empty("SketchyAnchor", loc=(-1.35, 1.15, 0.0), parent=root)

    export_glb(os.path.join(out_dir, "elevator.glb"))


def build(out_dir: str):
    build_shark_fountain(out_dir)
    build_phone_booth(out_dir)
    build_item_trailer(out_dir)
    build_body_shredder(out_dir)
    build_wardrobe(out_dir)
    build_house_and_tree(out_dir)
    build_sport_props(out_dir)
    build_sketchy_guy(out_dir)
    build_test_buddy(out_dir)
    build_social_decor(out_dir)
    build_elevator(out_dir)


if __name__ == "__main__":
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "game", "assets", "models"))
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1:]
        if "--out" in args:
            out_dir = os.path.abspath(args[args.index("--out") + 1])
    build(out_dir)
