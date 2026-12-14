import math
import os
from lib import (
    reset_scene, mat, create_empty, rounded_box, cylinder,
    faceted_sphere, faceted_capsule, join_objects, export_glb
)


def build_shark_fountain(out_dir: str):
    reset_scene()
    m_stone = mat("FountainStone", "#B8B2C4", rough=0.84)
    m_water = mat("FountainWater", "#38BDF8", rough=0.30)
    m_shark = mat("SharkBlue", "#5B8FB9", rough=0.76)
    m_belly = mat("SharkBelly", "#E2E8F0", rough=0.80)
    parts = [
        cylinder("Basin", radius=2.15, depth=0.52, vertices=14, loc=(0, 0, 0.26), bevel=0.05, material=m_stone),
        cylinder("Water", radius=1.92, depth=0.10, vertices=14, loc=(0, 0, 0.48), material=m_water),
        cylinder("Plinth", radius=0.68, depth=0.95, vertices=10, loc=(0, 0, 0.72), bevel=0.04, material=m_stone),
        # Breaching cartoon shark
        faceted_capsule("SharkBody", radius=0.42, length=1.35, loc=(0, 0, 1.75), rot=(0.35, 0, 0), scale=(0.85, 1.0, 1.0), segments=8, rings=3, material=m_shark),
        faceted_sphere("SharkBelly", radius=0.34, loc=(0, -0.14, 1.62), scale=(0.75, 0.65, 1.3), subdivisions=1, material=m_belly),
        rounded_box("DorsalFin", size=(0.10, 0.45, 0.55), loc=(0, 0.34, 1.98), rot=(-0.45, 0, 0), bevel_ratio=0.22, segments=1, material=m_shark),
        rounded_box("FinL", size=(0.55, 0.22, 0.08), loc=(-0.48, -0.05, 1.65), rot=(0, 0.35, -0.25), bevel_ratio=0.20, segments=1, material=m_shark),
        rounded_box("FinR", size=(0.55, 0.22, 0.08), loc=(0.48, -0.05, 1.65), rot=(0, -0.35, 0.25), bevel_ratio=0.20, segments=1, material=m_shark),
    ]
    join_objects(parts, "SharkFountain")
    export_glb(os.path.join(out_dir, "shark_fountain.glb"))


def build_phone_booth(out_dir: str):
    reset_scene()
    m_red = mat("BoothRed", "#D93030", rough=0.72)
    m_glass = mat("BoothGlass", "#7DD3FC", rough=0.28)
    m_dark = mat("PhoneDark", "#1E1B24", rough=0.72)
    m_gold = mat("PhoneGold", "#FFD23F", rough=0.38, metal=0.55)
    parts = [
        rounded_box("Base", size=(1.12, 1.12, 0.14), loc=(0, 0, 0.07), bevel_ratio=0.10, segments=1, material=m_red),
        rounded_box("BackWall", size=(1.04, 0.10, 2.25), loc=(0, 0.48, 1.24), bevel_ratio=0.06, segments=1, material=m_red),
        rounded_box("SideL", size=(0.10, 0.96, 2.25), loc=(-0.48, 0.0, 1.24), bevel_ratio=0.06, segments=1, material=m_glass),
        rounded_box("SideR", size=(0.10, 0.96, 2.25), loc=(0.48, 0.0, 1.24), bevel_ratio=0.06, segments=1, material=m_glass),
        rounded_box("Roof", size=(1.22, 1.22, 0.22), loc=(0, 0, 2.46), bevel_ratio=0.14, segments=2, material=m_red),
        rounded_box("PhoneBox", size=(0.34, 0.22, 0.48), loc=(0, 0.34, 1.38), bevel_ratio=0.10, segments=1, material=m_dark),
        rounded_box("Handset", size=(0.10, 0.10, 0.34), loc=(-0.18, 0.26, 1.44), bevel_ratio=0.25, segments=1, material=m_gold),
    ]
    join_objects(parts, "PhoneBooth")
    export_glb(os.path.join(out_dir, "phone_booth.glb"))


def build_item_trailer(out_dir: str):
    reset_scene()
    m_cream = mat("TrailerCream", "#F4EFE6", rough=0.78)
    m_red = mat("TrailerRed", "#E03A3E", rough=0.74)
    m_wood = mat("TrailerCounter", "#6D3B24", rough=0.78)
    m_tire = mat("TrailerTire", "#1E1D24", rough=0.88)
    parts = [
        rounded_box("Body", size=(5.6, 2.5, 2.35), loc=(0, 0, 1.52), bevel_ratio=0.08, segments=2, material=m_cream),
        rounded_box("Stripe", size=(5.66, 2.54, 0.36), loc=(0, 0, 0.82), bevel_ratio=0.08, segments=1, material=m_red),
        rounded_box("Awning", size=(4.4, 1.25, 0.12), loc=(0, -1.72, 2.38), rot=(0.24, 0, 0), bevel_ratio=0.12, segments=1, material=m_red),
        rounded_box("Counter", size=(4.1, 0.65, 0.96), loc=(0, -1.35, 0.48), bevel_ratio=0.06, segments=1, material=m_wood),
        cylinder("WheelL", radius=0.45, depth=0.26, vertices=12, loc=(-1.4, -1.26, 0.45), rot=(math.pi * 0.5, 0, 0), material=m_tire),
        cylinder("WheelR", radius=0.45, depth=0.26, vertices=12, loc=(1.4, -1.26, 0.45), rot=(math.pi * 0.5, 0, 0), material=m_tire),
    ]
    join_objects(parts, "ItemTrailer")
    export_glb(os.path.join(out_dir, "item_trailer.glb"))


def build_body_shredder(out_dir: str):
    reset_scene()
    m_yellow = mat("ShredYellow", "#FACC15", rough=0.72)
    m_dark = mat("ShredDark", "#1F1D26", rough=0.78)
    m_red = mat("ShredRed", "#E03A3E", rough=0.68)
    parts = [
        rounded_box("Hull", size=(1.9, 1.5, 1.55), loc=(0, 0, 0.78), bevel_ratio=0.06, segments=2, material=m_yellow),
        rounded_box("Stripe1", size=(1.94, 1.54, 0.22), loc=(0, 0, 0.36), material=m_dark),
        rounded_box("Stripe2", size=(1.94, 1.54, 0.22), loc=(0, 0, 1.18), material=m_dark),
        rounded_box("Hopper", size=(1.45, 1.15, 0.55), loc=(0, 0, 1.80), bevel_ratio=0.08, segments=1, material=m_dark),
        rounded_box("StopBtn", size=(0.22, 0.14, 0.22), loc=(0.62, -0.78, 1.05), bevel_ratio=0.20, segments=1, material=m_red),
    ]
    join_objects(parts, "BodyShredder")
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
    # House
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

    # Tree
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
    # Basketball hoop
    reset_scene()
    m_pole = mat("HoopPole", "#3D3A47", rough=0.72)
    m_board = mat("HoopBoard", "#F8FAFC", rough=0.68)
    m_rim = mat("HoopRim", "#F97316", rough=0.55)
    parts = [
        cylinder("Pole", radius=0.09, depth=3.4, vertices=8, loc=(0, 0, 1.7), material=m_pole),
        rounded_box("Backboard", size=(1.65, 0.10, 1.08), loc=(0, -0.35, 3.25), bevel_ratio=0.08, segments=1, material=m_board),
        rounded_box("Rim", size=(0.56, 0.56, 0.06), loc=(0, -0.72, 2.95), bevel_ratio=0.30, segments=2, material=m_rim),
    ]
    join_objects(parts, "BasketballHoop")
    export_glb(os.path.join(out_dir, "hoop.glb"))

    # Basketball
    reset_scene()
    m_ball = mat("BasketballOrange", "#F97316", rough=0.78)
    faceted_sphere("Basketball", radius=0.145, loc=(0, 0, 0), subdivisions=2, material=m_ball)
    export_glb(os.path.join(out_dir, "basketball.glb"))

    # Baseball bat
    reset_scene()
    m_bat = mat("BatWood", "#C2854C", rough=0.72)
    m_grip = mat("BatGrip", "#1E1B24", rough=0.88)
    parts = [
        cylinder("Grip", radius=0.022, radius2=0.026, depth=0.28, vertices=10, loc=(0, 0, 0.14), material=m_grip),
        cylinder("Barrel", radius=0.026, radius2=0.048, depth=0.68, vertices=10, loc=(0, 0, 0.62), bevel=0.015, material=m_bat),
    ]
    join_objects(parts, "BaseballBat")
    export_glb(os.path.join(out_dir, "bat.glb"))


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
    ]
    join_objects(static_parts, "ElevatorCabin", parent=root)

    # Doors offset cleanly by 0.04m in Y from frame -> ZERO Z-fighting!
    rounded_box("Door_L", size=(1.14, 0.08, 2.55), loc=(-0.57, -2.14, 1.28), bevel_ratio=0.05, segments=1, material=m_door, parent=root)
    rounded_box("Door_R", size=(1.14, 0.08, 2.55), loc=(0.57, -2.14, 1.28), bevel_ratio=0.05, segments=1, material=m_door, parent=root)
    rounded_box("DoorButton", size=(0.18, 0.08, 0.18), loc=(1.32, -2.10, 1.24), bevel_ratio=0.20, segments=1, material=m_btn, parent=root)

    export_glb(os.path.join(out_dir, "elevator.glb"))


def build(out_dir: str):
    build_shark_fountain(out_dir)
    build_phone_booth(out_dir)
    build_item_trailer(out_dir)
    build_body_shredder(out_dir)
    build_wardrobe(out_dir)
    build_house_and_tree(out_dir)
    build_sport_props(out_dir)
    build_elevator(out_dir)
