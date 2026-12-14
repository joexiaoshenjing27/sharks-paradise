import math
import os
from lib import (
    reset_scene, mat, create_empty, faceted_sphere, faceted_capsule,
    cylinder, rounded_box, join_objects, export_glb
)


def build_puppet(out_dir: str):
    """Low-poly faceted puppet bean character matching commit 22a35b8 & Gamble With Your Friends."""
    reset_scene()
    m_body = mat("PuppetBody", "#EFA3B4", rough=0.84, metal=0.0)
    m_nose = mat("PuppetNose", "#F2798F", rough=0.80, metal=0.0)
    m_white = mat("EyeWhite", "#F8FAFC", rough=0.55, metal=0.0)
    m_dark = mat("PuppetDark", "#181520", rough=0.75, metal=0.0)

    root = create_empty("PuppetRoot")

    # Bean-shaped torso (origin at waist/hips z=0.62)
    torso_pivot = create_empty("Torso", loc=(0, 0, 0.62), parent=root)
    faceted_capsule(
        "TorsoMesh", radius=0.25, length=0.38, loc=(0, 0, 0.14),
        scale=(1.04, 0.90, 1.0), segments=10, rings=3, material=m_body, flat=True, parent=torso_pivot
    )

    # Short stubby legs (pivoted at hip)
    for side, tag in [(-1, "Leg_L"), (1, "Leg_R")]:
        leg = create_empty(tag, loc=(side * 0.125, 0, 0.36), parent=root)
        faceted_capsule(
            f"{tag}_Mesh", radius=0.088, length=0.20, loc=(0, 0, -0.17),
            segments=8, rings=2, material=m_body, flat=True, parent=leg
        )

    # Oversized round faceted head (pivoted at neck)
    head = create_empty("Head", loc=(0, 0, 1.14), parent=root)
    faceted_sphere("HeadMesh", radius=0.265, loc=(0, 0, 0.18), scale=(1.02, 0.98, 1.0),
                   subdivisions=2, material=m_body, flat=True, parent=head)

    # Expressive face facing -Y in Blender (which becomes +Z or -Z; let's face -Y so front is -Y, Godot +Z!)
    # Wait: Blender (X, Y, Z) -> glTF Y-up: (X, Z, -Y). So Blender -Y becomes Godot +Z (forward/front)!
    face_parts = []
    for side in (-1, 1):
        # Big oval white eyes
        face_parts.append(faceted_sphere(
            f"EyeW_{side}", radius=0.072, loc=(side * 0.095, -0.225, 0.225),
            scale=(0.86, 0.55, 1.18), subdivisions=2, material=m_white, flat=True
        ))
        # Dark pupils
        face_parts.append(faceted_sphere(
            f"Pupil_{side}", radius=0.036, loc=(side * 0.092, -0.262, 0.222),
            scale=(0.88, 0.55, 1.05), subdivisions=1, material=m_dark, flat=True
        ))
        # Thick dark cartoon eyebrows
        face_parts.append(rounded_box(
            f"Brow_{side}", size=(0.125, 0.036, 0.034),
            loc=(side * 0.098, -0.242, 0.325), rot=(0.0, side * -0.14, 0.0),
            bevel_ratio=0.22, segments=1, material=m_dark, flat=True
        ))
    # Cute oval coral nose
    face_parts.append(faceted_sphere(
        "Nose", radius=0.056, loc=(0.0, -0.258, 0.145),
        scale=(1.18, 0.88, 0.85), subdivisions=2, material=m_nose, flat=True
    ))
    # Simple dark smile arc
    face_parts.append(rounded_box(
        "Mouth", size=(0.11, 0.025, 0.022), loc=(0.0, -0.246, 0.068),
        bevel_ratio=0.25, segments=1, material=m_dark, flat=True
    ))
    join_objects(face_parts, "FaceDetails", parent=head)

    # Hat anchor on top of head
    create_empty("HatAnchor", loc=(0, 0, 0.43), parent=head)

    # Floating 4-digit plush puppet hands on left & right
    for side, tag in [(-1, "Hand_L"), (1, "Hand_R")]:
        hp = create_empty(tag, loc=(side * 0.40, -0.08, 0.78), parent=root)
        hparts = [
            faceted_sphere(f"{tag}_Palm", radius=0.075, loc=(0, 0, 0),
                           scale=(1.08, 0.65, 0.95), subdivisions=1, material=m_body, flat=True),
            faceted_capsule(f"{tag}_F1", radius=0.024, length=0.042, loc=(-side * 0.045, 0, 0.065),
                            rot=(0, side * 0.25, 0), segments=6, rings=2, material=m_body, flat=True),
            faceted_capsule(f"{tag}_F2", radius=0.025, length=0.048, loc=(0, 0, 0.075),
                            segments=6, rings=2, material=m_body, flat=True),
            faceted_capsule(f"{tag}_F3", radius=0.024, length=0.042, loc=(side * 0.045, 0, 0.065),
                            rot=(0, -side * 0.25, 0), segments=6, rings=2, material=m_body, flat=True),
            faceted_capsule(f"{tag}_Thumb", radius=0.024, length=0.036, loc=(-side * 0.072, -0.01, 0.005),
                            rot=(0, side * 0.85, 0), segments=6, rings=2, material=m_body, flat=True),
        ]
        join_objects(hparts, f"{tag}_Mesh", parent=hp)

    export_glb(os.path.join(out_dir, "puppet.glb"))


def build_hats(out_dir: str):
    # 1. Top Hat
    reset_scene()
    m_black = mat("HatBlack", "#1A1822", rough=0.78)
    m_band = mat("HatBandRed", "#E03A3E", rough=0.72)
    parts = [
        cylinder("Brim", radius=0.33, depth=0.035, vertices=14, loc=(0, 0, 0.018), bevel=0.008, material=m_black),
        cylinder("Crown", radius=0.20, radius2=0.22, depth=0.30, vertices=14, loc=(0, 0, 0.17), bevel=0.015, material=m_black),
        cylinder("Band", radius=0.208, radius2=0.212, depth=0.055, vertices=14, loc=(0, 0, 0.065), material=m_band),
    ]
    join_objects(parts, "TopHat")
    export_glb(os.path.join(out_dir, "hat_top_hat.glb"))

    # 2. Baseball Cap
    reset_scene()
    m_cap = mat("CapBlue", "#2B6CE0", rough=0.80)
    m_visor = mat("CapVisor", "#1D4BA3", rough=0.78)
    m_btn = mat("CapBtn", "#FFD23F", rough=0.55)
    parts = [
        faceted_sphere("Dome", radius=0.255, loc=(0, 0, 0.05), scale=(1.02, 1.05, 0.72), subdivisions=2, material=m_cap),
        rounded_box("Visor", size=(0.30, 0.24, 0.028), loc=(0, -0.22, 0.015), rot=(0.12, 0, 0), bevel_ratio=0.30, segments=2, material=m_visor),
        faceted_sphere("TopBtn", radius=0.03, loc=(0, 0, 0.23), subdivisions=1, material=m_btn),
    ]
    join_objects(parts, "Cap")
    export_glb(os.path.join(out_dir, "hat_cap.glb"))

    # 3. Beanie
    reset_scene()
    m_knit = mat("BeanieOrange", "#F2742B", rough=0.88)
    m_cuff = mat("BeanieCuff", "#D95B16", rough=0.90)
    m_pom = mat("BeaniePom", "#FFF4E6", rough=0.92)
    parts = [
        faceted_sphere("Crown", radius=0.255, loc=(0, 0, 0.08), scale=(1.0, 1.0, 0.92), subdivisions=2, material=m_knit),
        cylinder("Cuff", radius=0.268, depth=0.09, vertices=14, loc=(0, 0, 0.035), bevel=0.018, material=m_cuff),
        faceted_sphere("Pom", radius=0.072, loc=(0, 0, 0.33), subdivisions=1, material=m_pom),
    ]
    join_objects(parts, "Beanie")
    export_glb(os.path.join(out_dir, "hat_beanie.glb"))


def build(out_dir: str):
    build_puppet(out_dir)
    build_hats(out_dir)
