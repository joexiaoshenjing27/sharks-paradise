# Shark's Paradise — Character & First-Person Hands 3D Specification

> **Ground-Truth Reference**: Steam's *Gamble With Your Friends* (Steam App ID `3892270`, TENSTACK), verified directly against all 17 official Steam store 1080p screenshots and key art (`header.jpg`, `ss_0`–`ss_16`), cross-referenced against the user's first-person hand reference screenshot and our existing Godot 4.8 + Blender codebase.
>
> **Core Directive**: The character model and first-person hands MUST match the original *Gamble With Your Friends* puppet aesthetic 1:1 — **NOT** generic Fall Guys / Among Us beans with legs, and **NOT** realistic gloved/sleeved human hands.

---

## 1. Visual Ground Truth — What Original *Gamble With Your Friends* Characters Actually Look Like

Direct visual inspection of the official *Gamble With Your Friends* screenshots reveals five unmistakable, non-negotiable visual pillars:

1. **Legless Bell / Chess-Pawn / Tumbler Body (ZERO Legs)**
   - Characters do **not** have legs or feet.
   - The torso is a single continuous **tapered bell / chess-pawn / bowling-pin frustum**: narrow at the neck/shoulder junction, flaring wider toward the lower belly/hip, and curving cleanly into a **rounded dome/bowl underside** that sits on (or hovers slightly above) the floor.
   - Locomotion is a **tabletop pawn wobble-hop** (vertical bounce + slight side-to-side roll tilt + tiny floor dust puffs), never a bipedal leg stride.
2. **Armless Floating 4-Digit Plush/Clay Hands (ZERO Arms, ZERO Wrists, ZERO Sleeves)**
   - Characters have **no arms, no shoulders, no forearms, and no sleeves**.
   - Two detached, floating, Rayman-style **4-digit (3 chunky fingers + 1 plump thumb) cartoon mitten/paw hands** hover beside the chest.
   - **Critical rule**: Both 3rd-person floating hands and 1st-person viewmodel hands use the **exact same chunky faceted paw silhouette** and **always inherit the player's chosen body/skin color** (`PuppetBody`).
3. **Oversized Spherical Head (~44%–46% of Total Height)**
   - The head is a large, slightly vertical low-poly faceted sphere sitting almost directly atop the narrow top of the bell torso (minimal neck crease, no giraffe neck).
   - Total bare-head standing height is **`1.66 m`** (~`1.7 m`), placing the collar at casino table height (`~0.92 m`) and the giant eyes cleanly above Roulette, Craps, Blackjack, and Keypad tops (`~1.34 m`).
4. **Iconic Manic Googly-Eye Face (Enormous Touching Eyes + Chunky Block Brows + Single Coral-Pink Pill Mouth)**
   - **Eyes**: **HUGE**, protruding white sclera ovals spanning **~68% of total face width**, placed almost touching at the nose bridge, bulging distinctly outward in side profile, with **very large** dark charcoal pupils (~55% of sclera diameter) that give the signature wide-eyed panic/manic expression.
   - **Eyebrows**: **Massive, thick, beveled rectangular dark charcoal pillow bars** resting directly against the top rim of the giant eyes (protruding boldly from the forehead).
   - **Mouth (NO Separate Nose, NO Black Line Mouth)**: A **single plump horizontal coral-pink oval/pill (`#F2647D`)** tucked directly beneath and between the lower curves of the two giant eyes. There is **no separate black line mouth beneath it** and **no separate nose**. When talking, this coral-pink mouth opens/flaps vertically; when holding a cigar or drinking a bottle, items meet this coral-pink mouth directly; when the **Mouth** is shredded at the Body Shredder, this coral-pink pill disappears completely.
5. **Draped Cone-Shell Outfits + Crisp Flat-Shaded Low-Poly Facets**
   - Because there are no arms or legs, all clothing items (tuxedo vests, star tunics, open suit jackets, pirate coats, cloaks/capes) are **tailored conical shells** draped around the bell torso, deliberately leaving the **rounded bare body-colored tumbler bottom peeking out underneath**.
   - **100% Flat Shading (`use_smooth = False`)** with matte clay/plush PBR response (`roughness = 0.86`, `metallic = 0.0`, `specular = 0.20`). Every polygon facet catches directional light cleanly.

---

## 2. Coordinate Convention, Proportions & Polygon Budget

### 2.1 Blender ↔ Godot Axis Mapping
`art/blender/lib.py` exports GLB with `export_yup=True`:
- **Blender `(X, Y, Z)`** → **Godot `(X, Z, -Y)`**
- **Character Front (Face Direction)**: **Blender `-Y`** → **Godot `+Z`**.
  - Keeping face = Godot `+Z` matches `style_preview.gd` (`cam` at `+Z` looking at origin) and `DealerAnchor` on casino tables (`DealerAnchor` stands behind the table at `-Z` facing `+Z` toward the player).
  - **CRITICAL BUG FIX REQUIRED IN `game/characters/puppet.gd`**: `player.gd` treats `-Z` as forward (`-basis.z`), so `Net.send_local_pose(global_position, rotation.y)` transmits a `-Z`-forward yaw. Because `puppet.glb` faces `+Z`, `puppet.gd` MUST apply **`rotation.y = target_rot_y + PI`** (180° offset) when orienting remote player avatars so they face where they actually look instead of backwards!
- **Left vs Right in Blender (`-Y` front)**:
  - Character's own **Right** = Blender **`-X`** (viewer's left when looking at the face).
  - Character's own **Left** = Blender **`+X`** (viewer's right when looking at the face).
  - Keep existing naming (`Hand_L` at `-X` or `+X` consistently paired with `Eye_L` / `Brow_L`): in existing `m_puppet.py`, `side = -1` is tagged `_L` (`x < 0`, viewer's left) and `side = +1` is tagged `_R` (`x > 0`, viewer's right). **Preserve this exact `side = -1 -> _L`, `side = +1 -> _R` convention** so existing code stays consistent, while noting clearly in `m_hands.py` (which faces away from camera along `-Z` Godot / `+Y` Blender) that `Hand_L` sits at **`-X`** (left side of screen) and `Hand_R` sits at **`+X`** (right side of screen).

### 2.2 Master Dimension & Proportion Table (Bare Standing Avatar)

| Region | Blender Z Range (Godot Y) | Dimensions (W × D × H) | Ratio of Total Height |
| :--- | :--- | :--- | :--- |
| **Total Bare Height** | `0.00 m` → `1.66 m` | `0.62 m` W × `0.60 m` D × `1.66 m` H | `100%` |
| **Torso Base Dome (bare peek)** | `0.00 m` → `0.18 m` | Radius `0.19 m` (bottom cap) → `0.27 m` (belly max) | `10.8%` |
| **Torso Bell Body** | `0.18 m` → `0.94 m` | Tapers smoothly from `r = 0.27 m` (at `z=0.22`) to `r = 0.165 m` (at `z=0.94` neck) | `45.8%` |
| **Neck Collar Junction** | `z = 0.94 m` | Radius `0.165 m` (subtle crease where head seats onto torso) | — |
| **Head Sphere** | `0.94 m` → `1.66 m` | Center `z = 1.30 m`, `r = 0.34 m`, scale `(0.96, 0.94, 1.06)` → `0.65 m` W × `0.64 m` D × `0.72 m` H | `43.4%` |
| **Eye Level (Center)** | `z = 1.36 m` | Twin protruding ovals centered at `x = ±0.125 m`, `y = -0.285 m` | — |
| **Mouth Center** | `z = 1.19 m` | Single coral-pink pill at `x = 0.0`, `y = -0.325 m` | — |
| **Floating Hands (Idle)** | `z = 0.72 m` | Centered at `x = ±0.43 m`, `y = -0.14 m` (hovering clearly outside torso) | — |
| **HatAnchor** | `z = 1.63 m` | Top crown of head (`loc = (0, 0, 0.69)` relative to `Head` pivot at `z = 0.94`) | — |
| **Rolling Head Mode (`body=false`)** | `0.00 m` → `0.72 m` | `Head` pivot drops to `z = 0.00 m` (center at `z = 0.36 m`); hands drop to `z = 0.28 m` | `43.4%` |

*Alignment check with existing casino props*: Roulette rim = `0.91 m`, Keypad head = `1.02 m`, Player `STAND_EYE_Y` = `1.58 m`–`1.65 m`, Player `CROUCH_EYE_Y` = `0.95 m`, Player `ROLL_EYE_Y` = `0.42 m`. At `1.66 m` bare height (`~1.95 m` with Top Hat), the puppet's neck aligns cleanly with table edges and its giant face towers right over every casino machine, matching `ss_4`, `ss_7`, and `ss_10` 1:1.

### 2.3 Shading, Material & Polygon Budget Rules

#### Shading Rules
- **100% Flat Shading (`mesh.polygons.foreach_set("use_smooth", [False] * n)`)** on every mesh in `puppet.glb`, `hands_fp.glb`, and all cosmetic GLBs. No smooth normals, no normal maps, no bevel-weight smooth shading.
- **No Glossy Plastic Look**: All body/clothing/hand materials use matte clay/plush response (`rough = 0.86`, `metal = 0.0`, `Specular IOR Level = 0.20`).
- **Luminous Eye Pop**: `EyeWhite` uses a subtle emission lift (`emit="#FFFFFF"`, `emit_strength=0.16`) so the giant cartoon eyes remain brightly readable even in dark neon casino rooms (directly matching `ss_4` and `ss_7`).

#### Shared Material Palette Names (Exact Names Required for Runtime Recoloring)
| Material Name | Default Hex | Roughness | Metallic | Emission | Recolored at Runtime? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `PuppetBody` | `#EFA3B4` | `0.86` | `0.0` | None | **YES** — overridden on Head, Torso, 3P Hands, AND **1P `hands_fp.glb`** to match `GameState.local_color_hex` / peer color! |
| `EyeWhite` | `#FFFFFF` | `0.62` | `0.0` | `#FFFFFF` (`0.16`) | No |
| `EyePupil` | `#16131D` | `0.72` | `0.0` | None | No |
| `PuppetBrow` | `#2B2633` | `0.84` | `0.0` | None | No (optional hair-color tint later) |
| `PuppetMouth` | `#F2647D` | `0.78` | `0.0` | None | No (stays coral-pink across all skin colors) |
| `MouthInner` | `#4A1220` | `0.95` | `0.0` | None | No |
| `EyeXDark` | `#1E1A26` | `0.78` | `0.0` | None | No |

#### Vertex & Triangle Budget (Preserving 60 FPS WebGL2 / `<= 350` Draw Calls / `<= 400k` Primitives)
| Asset | Target Triangles | Hard Cap | Draw Calls (Materials) |
| :--- | :--- | :--- | :--- |
| `puppet.glb` (complete base avatar) | `1,100 – 1,450` tris | `<= 1,800` tris | `<= 8` mesh nodes (only 6 unique materials) |
| Single Hat / Hair GLB | `120 – 320` tris | `<= 450` tris | `1 – 2` |
| Single Outfit Shell GLB | `180 – 380` tris | `<= 550` tris | `1 – 3` |
| Single Accessory GLB | `60 – 220` tris | `<= 320` tris | `1 – 2` |
| **Fully Dressed 3P Avatar** | **`1,500 – 2,200` tris** | **`<= 2,800` tris** | `<= 12` (6 players + 4 dealers ≈ `20k` tris total) |
| `hands_fp.glb` (both 1P viewmodel hands) | `520 – 680` tris total (`260–340`/hand) | `<= 900` tris | `2` (1 unified mesh per hand, 1 shared `PuppetBody` material!) |

---

## 3. Exact 3rd-Person Avatar Anatomy & Node Hierarchy (`art/blender/m_puppet.py` → `puppet.glb`)

Every animated or toggleable anatomical part MUST be its own named child node (NEVER merge eyes, pupils, brows, mouth, or X-bars into one static `FaceDetails` mesh!).

### 3.1 Exact Node Hierarchy Tree
```text
PuppetRoot (Empty at 0, 0, 0)
├── Torso (Empty at 0, 0, 0.00 — pivot at ground contact so wobble tilts naturally around base!)
│   ├── TorsoMesh (Mesh: 12-sided faceted lathe bell/tumbler, material: PuppetBody)
│   ├── OutfitAnchor (Empty at 0, 0, 0.00 — attaches outfit cone-shell GLBs)
│   └── NeckAnchor (Empty at 0, -0.175, 0.90 — attaches bowtie / gold chain / cravat)
├── Head (Empty at 0, 0, 0.94 — pivot at neck base; drops to z=0.00 when body=false!)
│   ├── HeadMesh (Mesh: icosphere subdiv=2, center (0, 0, 0.36), material: PuppetBody)
│   ├── Eye_L (Empty at -0.125, -0.285, 0.42)
│   │   ├── Sclera_L (Mesh: protruding white oval dome, material: EyeWhite)
│   │   ├── Pupil_L (Mesh: large dark charcoal oval cap, material: EyePupil)
│   │   └── EyeX_L (Mesh: bold 3D black 'X' cross, material: EyeXDark — hidden by default in Godot!)
│   ├── Eye_R (Empty at +0.125, -0.285, 0.42)
│   │   ├── Sclera_R (Mesh: protruding white oval dome, material: EyeWhite)
│   │   └── Pupil_R (Mesh: large dark charcoal oval cap, material: EyePupil)
│   ├── Brow_L (Mesh: chunky beveled dark pillow bar at -0.130, -0.320, 0.565, material: PuppetBrow)
│   ├── Brow_R (Mesh: chunky beveled dark pillow bar at +0.130, -0.320, 0.565, material: PuppetBrow)
│   ├── Mouth (Empty at 0, -0.325, 0.25)
│   │   ├── MouthLip (Mesh: plump horizontal coral-pink bean/pill, material: PuppetMouth)
│   │   └── MouthInner (Mesh: dark burgundy inner mouth disc tucked 0.008m behind lip, hidden until talking!)
│   ├── FaceAnchor (Empty at 0, -0.315, 0.42 — attaches glasses, shades, monocle, mustache)
│   ├── HairAnchor (Empty at 0, 0, 0.36 — centered on head sphere for hairpieces)
│   └── HatAnchor (Empty at 0, 0, 0.69 — seated cleanly on crown of head)
├── Hand_L (Empty at -0.43, -0.14, 0.72)
│   └── Hand_L_Mesh (Mesh: unified sculpted 4-digit low-poly paw, material: PuppetBody)
└── Hand_R (Empty at +0.43, -0.14, 0.72)
    ├── Hand_R_Mesh (Mesh: unified sculpted 4-digit low-poly paw, material: PuppetBody)
    └── ItemAnchor_R (Empty at 0.0, -0.08, 0.04 — attaches held 3P item models like bat/drink/gun)
```

### 3.2 Exact Geometry Recipes (Blender Coordinates, Meters)

1. **`TorsoMesh` (Legless Faceted Bell / Chess-Pawn Tumbler)**
   - Build via **custom `bmesh` 12-sided radial profile loft** (flat-shaded quads/tris, `segments = 12`) along Blender `Z` from `0.00 m` to `0.96 m` (slightly tucked `0.02 m` into `Head` so tilting never reveals a gap).
   - **Profile rings `(z, radius_x, radius_y)`**:
     | Ring | Blender Z | `radius_x` | `radius_y` | Purpose |
     | :--- | :--- | :--- | :--- | :--- |
     | 0 (bottom pole) | `0.000` | `0.000` | `0.000` | Closed bottom center |
     | 1 (base bevel) | `0.035` | `0.165` | `0.155` | Flat-ish tumbler contact rim |
     | 2 (lower curve) | `0.110` | `0.245` | `0.230` | Rounded dome bottom (visible beneath coats!) |
     | 3 (widest belly) | `0.220` | `0.275` | `0.258` | Maximum pawn width |
     | 4 (lower torso) | `0.420` | `0.260` | `0.242` | Gentle inward cone taper |
     | 5 (mid chest) | `0.660` | `0.225` | `0.210` | Straight-ish tapered chest wall |
     | 6 (shoulders) | `0.860` | `0.185` | `0.175` | Narrow puppet shoulder slope |
     | 7 (neck collar) | `0.960` | `0.155` | `0.148` | Seats cleanly inside bottom of `HeadMesh` |
   - **Triangle count**: ~`168` tris. Flat shaded! Clean polygonal facets match `ss_7`, `ss_10`, `ss_12`, `ss_15`.

2. **`HeadMesh` (Giant Faceted Egg-Sphere)**
   - `bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.335)`
   - Scale `(0.96, 0.94, 1.07)` → width `0.643 m`, depth `0.630 m`, height `0.717 m`.
   - Center at `(0, 0, 0.36)` relative to `Head` pivot (`z = 0.94` world → head spans `0.94 m` to `1.66 m`).
   - Apply subtle slight chin-fullness (optional `+4%` X/Y bulge on lower hemisphere `z < 0.34`, matching the cute round bottom cheek silhouette visible in `ss_16`).
   - **Triangle count**: `80` tris (subdiv 2 icosphere = 80 crisp, uniform flat triangles — ZERO polar pinching!). Note: if facets feel slightly too coarse on close-up, use a `u_segments=14, v_segments=9` UV sphere (`~224` tris) which matches the exact smooth-yet-faceted horizontal bands seen in `ss_7` and `ss_16`! **Recommended: UV sphere `u=14, v=9` with top/bottom poles softly flattened** (~224 tris) — look closely at `ss_7` (green cheeks) and `ss_16` (yellow chin): the facets form clean quad-grid rings around the equator!

3. **`Eye_L` & `Eye_R` (Giant Protruding Googly Eyes)**
   - Pivot at `loc = (side * 0.122, -0.282, 0.425)` relative to `Head`, rotated slightly outward around Z (`rot_z = side * -0.18 rad` ≈ `±10°`) so they hug the curved forehead while bulging forward.
   - **`Sclera_L` / `Sclera_R`**:
     - `u_segments=12, v_segments=8` UV sphere (or icosphere `subdivisions=2`), `radius = 0.108 m`, `scale = (0.94, 0.62, 1.12)` → **`0.203 m` wide × `0.242 m` tall × `0.134 m` deep**!
     - Inner edges sit at `x = ±(0.122 - 0.101) = ±0.021 m` → only `~4 cm` separation (`~1.5 cm` visual gap at center due to outward splay), creating the iconic touching/almost-touching Muppet googly-eye silhouette seen in `ss_7`, `ss_0`, and `ss_16`!
   - **`Pupil_L` / `Pupil_R`**:
     - Child of `Eye_L` / `Eye_R` at `loc = (-side * 0.010, -0.056, -0.006)` (slightly inward for cute slightly cross-eyed/derpy focus, sitting flush on front of sclera without Z-fighting).
     - `u_segments=12, v_segments=6` UV sphere, `radius = 0.062 m`, `scale = (0.92, 0.36, 1.08)` → **`0.114 m` wide × `0.134 m` tall** (~**56% of sclera size**!).
   - **`EyeX_L` (Shredded Eye Overlay)**:
     - Child of `Eye_L` at `loc = (0.0, -0.068, 0.0)`.
     - Two crossed dark-charcoal beveled bars (`rounded_box`, `size = (0.115, 0.018, 0.028)`, `rot_y = ±45°`, `material = EyeXDark`), joined into one `EyeX_L` mesh.
     - Exported inside `puppet.glb` and hidden by default (`_eye_x_l.visible = false` in `puppet.gd`); toggled ON when `body_parts.eye == false` (while `Pupil_L.visible = false`), matching the exact `X`-eye brown puppet in `ss_0`!

4. **`Brow_L` & `Brow_R` (Chunky Pillowy Block Eyebrows)**
   - Pivot at `loc = (side * 0.128, -0.312, 0.562)` relative to `Head`, slight worried/expressive tilt `rot = (0.08, side * -0.10, side * -0.16)` (curved gently around forehead).
   - `rounded_box`, `size = (0.175, 0.064, 0.066)`, `bevel_ratio = 0.30`, `segments = 2`, `flat = True`, `material = PuppetBrow`.
   - Notice how thick and substantial these are (`6.6 cm` tall, `17.5 cm` wide, `6.4 cm` deep!) — resting right on top of the giant sclera rims just like `ss_7` and `ss_16`.

5. **`Mouth` (Single Plump Coral-Pink Pill Mouth — NO Separate Nose or Black Line!)**
   - Pivot at `loc = (0.0, -0.326, 0.252)` relative to `Head` (tucked directly beneath and slightly overlapping the bottom gap between the two giant eyes!).
   - **`MouthLip`**: `u_segments=10, v_segments=6` UV sphere (or rounded pillow), `radius = 0.052 m`, `scale = (1.32, 0.72, 0.72)` → **`0.137 m` wide × `0.075 m` tall × `0.075 m` deep**, `material = PuppetMouth` (`#F2647D`), flat-shaded.
   - **`MouthInner`**: Dark burgundy flattened oval (`radius = 0.044`, `scale = (1.10, 0.35, 0.85)`, `loc = (0, +0.008, 0)`, `material = MouthInner`) tucked just behind/inside `MouthLip`.
     - **Idle**: `MouthLip` at `scale = (1.0, 1.0, 1.0)`, `MouthInner.visible = false` → clean plump coral-pink pill matching `ss_7`, `ss_0`, `ss_4`, `ss_13`, `ss_16`!
     - **Talking (`talk_level > 0.05`)**: `MouthLip` stretches/flaps open (`scale.y = 1.0 + talk * 0.95`, `scale.x = 1.0 - talk * 0.12`) and `MouthInner.visible = true` (`scale.y = 0.6 + talk * 1.1`, shifted slightly `-Y` forward by `0.015 m` so a dark open "O" talking mouth reads clearly like a Muppet/South Park/GWYF talking puppet!).
     - **Shredded Mouth (`mouth == false`)**: `Mouth.visible = false` → completely missing mouth!

6. **`Hand_L` & `Hand_R` (3rd-Person Floating 4-Digit Paws)**
   - Built by calling the **EXACT SAME unified low-poly sculpted hand generator** as `m_hands.py` (see Section 4.1 below!), scaled to `0.78×` for 3rd-person world scale (`~0.24 m` span finger-tip to thumb-tip).
   - Positioned at `loc = (side * 0.43, -0.14, 0.72)` relative to `PuppetRoot`, palms rotated facing forward/slightly inward (`rot = (0.18, 0.0, side * -0.28)`) so the 3 splayed stubby fingers + inward thumb read immediately in silhouette like `ss_0`, `ss_7`, and `ss_16`!
   - Material: **`PuppetBody`** (automatically recolored with the character!).

### 3.3 Body Shredder Visual & Gameplay State Matrix

| Shredded Part | Visual Mutation on `PuppetAvatar` (3rd Person) | Visual / Camera Effect (1st Person) | Gameplay Handicap |
| :--- | :--- | :--- | :--- |
| **All Intact** | Full bell `Torso` + `Head` at `y=0.94` + both pupils + coral `Mouth` + both floating hands at `y=0.72`. | `STAND_EYE_Y = 1.58`, normal viewmodel hands, clear viewport. | None. |
| **Eye (`eye=false`)** | `Pupil_L.visible = false`; **`EyeX_L.visible = true`** (bold black `X` on white sclera, matching `ss_0` brown character & `header.jpg`). | Dark opaque eyepatch/blindspot vignette blocking ~40% of left viewport edge. | Reduced peripheral vision; can buy back at Shredder. |
| **Mouth (`mouth=false`)** | **`Mouth.visible = false`** (smooth bare lower face beneath giant eyes). | HUD mute-mouth icon; voice/quick-chat disabled or muffled. | Cannot use voice/chat/Microphone boost; emotes only. |
| **Body (`body=false`)** | **`Torso.visible = false`** (hides torso + outfit + neck accessory); **`Head.position.y` drops from `0.94` → `0.00`** (head rests directly on ground!); **`Hand_L` & `Hand_R` STAY VISIBLE** and drop to `y = 0.28`, `x = ±0.38` hovering right beside the head (verified directly in `ss_0` bottom-left & `ss_4` center!). Head rolls/pitches dynamically with movement velocity! | Camera eye height drops to **`ROLL_EYE_Y = 0.42 m`** (floor-level view!); camera adds subtle rolling sway when moving; 1st-person hands still visible at bottom of screen. | Slower movement speed (`ROLL_SPEED = 4.5`), low jump height, must look up sharply to reach casino keypads; teammates can punt/bat your rolling head! |
| **Combined** | All 3 flags compose cleanly (e.g., `eye=false + body=false` produces the exact rolling X-eye head with floating hands seen in `ss_0`!). | Both blindspot overlay + `0.42 m` floor camera + muted mouth active simultaneously. | All penalties stack; each part can be bought back independently. |

### 3.4 Third-Person Procedural Animation Spec (`puppet.gd`)
1. **Pawn Wobble-Hop Locomotion (Replaces Leg Stride!)**:
   - When `speed > 0.20`:
     - Advance `_hop_t += delta * clampf(speed * 2.4, 5.0, 14.0)`.
     - **Normal (`body == true`)**:
       - `Torso.position.y = absf(sin(_hop_t)) * 0.085` (bouncy pawn hop!)
       - `Torso.rotation.z = sin(_hop_t) * 0.11` (playful roly-poly side-to-side wobble!)
       - `Torso.rotation.x = clampf(speed * 0.025, 0.0, 0.14)` (slight forward lean when sprinting)
       - `Head.position.y = 0.94 + absf(sin(_hop_t - 0.35)) * 0.095` (slight follow-through bounce!)
       - `Head.rotation.z = sin(_hop_t - 0.25) * 0.08`
       - `Hand_L` / `Hand_R` bob opposite in phase (`y = 0.72 + sin(_hop_t) * 0.07`, `z = 0.14 + cos(_hop_t) * 0.08` Godot `+Z` forward).
     - **Rolling Head (`body == false`)**:
       - `Head.position.y = 0.0 + absf(sin(_hop_t * 1.2)) * 0.05`
       - `Head.rotation.z = sin(_hop_t * 1.2) * 0.28` and subtle forward pitch tilt `Head.rotation.x = 0.18 + sin(_hop_t * 2.4) * 0.12` (tumbles adorably while keeping the face readable to friends!).
   - When **Idle (`speed <= 0.20`)**:
     - Gentle breathing bob on `Torso.scale.y = 1.0 + sin(_idle_t * 2.2) * 0.015`, soft hovering figure-8 float on `Hand_L` & `Hand_R`, subtle head look-around yaw `±0.08 rad`.
2. **Eye Blink & Gaze**:
   - Every `2.4–5.0 s`, squash `Eye_L.scale.y` and `Eye_R.scale.y` down to `0.08` for `0.11 s` and snap back.
   - Slight pupil darting inside sclera (`Pupil_L/R` local X/Y offset `±0.012 m`) every `1.5–3.5 s`.
3. **Expression Presets (`set_expression(mode)`)**:
   - `"neutral"`: Brows slightly raised/soft (`rot_z = ±0.08`).
   - `"worried"` / `"panic"` (default gambling tension / near quota end, matching `ss_7` & `ss_16`): Inner brow corners angled UP (`Brow_L.rot.z = -0.22`, `Brow_R.rot.z = +0.22`), pupils slightly widened.
   - `"angry"` (when hit by bat / mobster enforcers in `ss_5`): Inner brow corners angled sharply DOWN (`Brow_L.rot.z = +0.34`, `Brow_R.rot.z = -0.34`), brows lowered `0.025 m`.
   - `"celebrate"` (big win): Both floating hands shoot UP (`y = 1.38`), rapid joyful hops, mouth wide open!
4. **Talking Flap**:
   - `set_talking(level: float)` drives `MouthLip.scale.y` + `MouthInner.visible` whenever `body_parts.mouth == true`.
5. **Ragdoll / Bat Launch**:
   - When struck by Baseball Bat or Taser, tip `PuppetRoot` onto its back (`rotation.x -> PI * 0.48`), splay floating hands outward/upward in panic (`y = 1.05`, `x = ±0.58`), bounce with gravity, then spring upright after `ragdoll_timer` expires (matching `ss_11` & `ss_13`!).

---

## 4. First-Person Viewmodel Hands (`art/blender/m_hands.py` → `hands_fp.glb` & `viewmodel_hands.gd`)

### 4.1 Exact Unified Sculpted Mesh Topology (Matching Reference Screenshot + `ss_4`, `ss_6`, `ss_7`, `ss_16`)

Look directly at the user's reference screenshot AND `steam_full_4`, `steam_full_6`, `steam_full_7`, and `steam_full_16`:
- The original hand is **NOT** a flat disc with 6 disconnected capsule sticks poked into it, and **NOT** a hand with a wrist cylinder sticking out the bottom!
- It is a **SINGLE CONTINUOUS, CHUBBY, MARSHMALLOW-LIKE 4-DIGIT LOW-POLY CLAY PAW** with crisp flat-shaded facets!

#### Exact Blender Construction Recipe (`build_sculpted_muppet_hand(side, material)` in `m_hands.py` & shared with `m_puppet.py`)
Build ONE seamless manifold mesh per hand using **box-extrusion + 1-level Catmull-Clark Subdivision Surface + Flat Shading** (yields ~`260–320` crisp flat-shaded triangles per hand with **ZERO seams, ZERO gaps, ZERO wrist tube**, and smooth organic finger webbing!):

1. **Base Control Cage (in Blender local hand space: `+X` = outer/pinky side for Right hand, `-X` = inner/thumb side for Right hand; `+Y` = palm thickness / back-of-hand to palm; `+Z` = finger pointing direction)**:
   - Start with a **chubby 3×1×2 subdivided palm block** (`width = 0.165 m` X, `thickness = 0.088 m` Y, `height = 0.135 m` Z):
     - Bottom of palm (`z = -0.075 m`) tapers gently inward (`scale X = 0.72, Y = 0.85`) and closes as a **soft rounded heel dome** — **NO separate wrist cylinder!**
     - Top of palm (`z = +0.060 m`) is divided into **3 equal top faces** (Inner/Index, Middle, Outer/Pinky) arranged along a slight knuckle arc (Middle highest by `+0.012 m`, Index & Pinky angled outward by `±24°`).
     - Inner lower side face (`x = -side * 0.082 m`, `z = -0.025 m` to `+0.025 m`) forms the **Thumb root**.
2. **Extrude the 3 Plump Stubby Fingers (2 ring loops per finger for knuckle bend + bulbous rounded tip)**:
   - **Finger 1 (Index — inner)**: Extrude out at `angle = +24°` inward/upward, total length **`0.105 m`**, cross-section width **`0.056 m`**, thickness **`0.054 m`** (thick & stubby!), widen slightly (`+6%`) near distal tip before closing so the fingertip looks **plump and club-like**, NOT pointy!
   - **Finger 2 (Middle — center)**: Extrude straight up (`0°`), total length **`0.118 m`**, width **`0.058 m`**, thickness **`0.056 m`**, bulbous rounded tip.
   - **Finger 3 (Ring/Pinky — outer)**: Extrude out at `angle = -26°` outward/upward, total length **`0.098 m`**, width **`0.054 m`**, thickness **`0.052 m`**, bulbous rounded tip.
   - Give all 3 fingers a **subtle natural relaxed forward curve** (`~12°` toward palm `-Y` at mid-joint, matching `ss_4`, `ss_7`, `ss_16`).
3. **Extrude the Plump Inward Thumb (2 ring loops)**:
   - Extrude from inner-lower palm face (`x = -side * 0.082`, `z = -0.012`, shifted slightly toward palm side by `0.014 m`), angling **`55°` inward/upward** and **`18°` forward toward palm**.
   - Total length **`0.092 m`**, width **`0.056 m`**, thickness **`0.054 m`**, bulbous rounded tip.
4. **Apply Modifier Stack**:
   - Add **Subdivision Surface (`levels = 1`, Catmull-Clark)** → rounds the entire palm + finger webbing + bulbous fingertips into **one cohesive, plump clay/plush mitten paw** with ~`260–320` faces!
   - Apply modifier, then **enforce crisp flat shading (`use_smooth = False`)** across every polygon!
   - Mirror cleanly along `X` for `Hand_L` (`side = -1`) vs `Hand_R` (`side = +1`) (recalculate outward normals after mirror!).
   - Assign material **`PuppetBody`** (default `#EFA3B4` pastel pink so standalone previews match the user's pink reference screenshot, while Godot recolors it live to `GameState.local_color_hex`!).

#### Rigging for First-Person Curl / Poke Animation (`hands_fp.glb`)
To preserve **ZERO capsule seams** during finger curling/poking/item gripping:
- **Preferred Approach (Lightweight `Skeleton3D` Armature — 10 bones per hand, 1 mesh per hand)**:
  - `Hand_L` contains `Skeleton3D` (`Armature_L`) + skinned `Hand_L_Mesh`; `Hand_R` contains `Skeleton3D` (`Armature_R`) + skinned `Hand_R_Mesh`.
  - Bones per hand:
    - `Palm` (root bone at `(0, 0, 0)`)
    - `F1_1` → `F1_2` (Index proximal & distal)
    - `F2_1` → `F2_2` (Middle proximal & distal)
    - `F3_1` → `F3_2` (Outer proximal & distal)
    - `Thumb_1` → `Thumb_2` (Thumb proximal & distal)
  - Assign clean vertex weight groups in Blender by region (automatic bone heat or deterministic distance-to-bone capsule weights in Python `m_hands.py` so it runs 100% headlessly and deterministically!).
  - Cost in Godot 4.8: 2 skinned meshes × ~280 tris = **560 tris total, 2 draw calls, `< 0.03 ms` CPU skinning**.
  - In `viewmodel_hands.gd`, curling fingers is a single clean helper: `set_hand_curl(skel, curl: float, thumb_curl: float, index_extend: float)` rotating `F1/F2/F3` around local X (`0.0` splayed open → `1.15 rad` tight fist/grip), while setting `index_extend = 1.0` straightens `F1` to poke buttons/keypads!
  - *(Fallback note: Even if animated without skinning via whole-hand tilt/scale, the unified flat-shaded mesh silhouette still looks 10× closer to the original game than disjointed spheres/capsules — but deterministic Python vertex weights + `Skeleton3D` takes only ~40 lines of Python in `m_hands.py` and makes bottle/bat/gun grips look genuinely awesome!)*

### 4.2 Default First-Person Framing, Sway & Motion (`viewmodel_hands.gd`)
Look at `steam_full_4` and `steam_full_7`:
- **Camera FOV**: `72°`.
- **Root Placement (`ViewmodelHands` child of `Camera3D`)**:
  - `Hand_L` rest local position: **`Vector3(-0.34, -0.32, -0.46)`**, rest rotation: **`deg(-28, +18, -14)`** (palm facing slightly inward/away, chunky splayed fingers pointing UP-AND-FORWARD framing the bottom-left foreground!).
  - `Hand_R` rest local position: **`Vector3(+0.34, -0.32, -0.46)`**, rest rotation: **`deg(-28, -18, +14)`** (mirror on bottom-right foreground!).
  - Scale: `1.0` (size baked directly to real world meters in `m_hands.py` so `style_preview.gd` and `viewmodel_hands.gd` match!).
- **Live Color Sync (MISSING IN CURRENT CODE!)**:
  - On `_ready()` AND whenever `GameState.appearance_changed` fires, `viewmodel_hands.gd` MUST override the `"PuppetBody"` surface material on both `Hand_L_Mesh` and `Hand_R_Mesh` with `Color(GameState.local_color_hex)`!
- **Motion Feel**:
  - **Idle breath**: Gentle anti-phase bob (`amp = 0.006 m`, `freq = 1.8 rad/s`).
  - **Walk / Sprint bob**: Distance-locked figure-8 sway (`amp_x = 0.014 m`, `amp_y = 0.018 m` walk; `1.5×` sprint; `0.5×` crouch).
  - **Mouse-turn lag (sway inertia)**: Smoothly lags `±0.025 m` opposite to mouse delta (`lerp` speed `10.0`) so the chunky paws feel tactile and alive!
  - **Interact / Button Poke (`trigger_poke()`)**:
    - Look at `steam_full_6`: when empty-handed, `Hand_R` lunges forward-inward (`Δpos = (-0.11, +0.09, -0.18)`, `index_extend = 1.0`, other fingers curled `0.55`) to physically tap the keypad/button!
    - **When holding an item in `Hand_R` (like the Drink bottle in `steam_full_6`!)**: **`Hand_L` performs the button poke instead** (`Δpos = (+0.14, +0.11, -0.18)`), exactly as shown in `steam_full_6`! That detail is SO faithful!

### 4.3 Complete Per-Item First-Person Grip Pose Table

All held items attach to **`ItemSocket_R`** (child of `Hand_R`, or `ViewmodelHands` center for two-handed items) so they inherit idle breath, walk bob, and mouse sway automatically.

| Item(s) | Grip Archetype | `Hand_L` Pose (Pos / Curl) | `Hand_R` Pose (Pos / Curl) | Item Local Offset & Use Animation |
| :--- | :--- | :--- | :--- | :--- |
| **Empty Hands** | `idle` | Bottom-left rest `(-0.34, -0.32, -0.46)`, curl `0.15` | Bottom-right rest `(+0.34, -0.32, -0.46)`, curl `0.15` | `Hand_R` pokes forward on interact (`E`/LMB). |
| **Baseball Bat** (`bat`) | `bat_swing` | Relaxed bottom-left `(-0.36, -0.34, -0.46)`, curl `0.35` | Raised right `(+0.28, -0.24, -0.48)`, rot `deg(-12, -28, +16)`, tight curl `0.95` | Bat upright-angled across right side; LMB triggers windup (`+0.35 rad`) → fast horizontal cross-swing (`-1.45 rad` yaw + forward lunge) → recovery. |
| **Basketball** (`basketball`) | `two_hand_ball` | Cupping left side `(-0.18, -0.24, -0.52)`, rot `deg(-18, +58, -12)`, curl `0.42` | Cupping right side `(+0.18, -0.24, -0.52)`, rot `deg(-18, -58, +12)`, curl `0.42` | Ball centered `(0.0, -0.20, -0.54)`; charge throw pulls both hands + ball down/back `Δz = +0.10, Δy = -0.06`, release thrusts forward `Δz = -0.16`! |
| **Lobby Shop Carry Item / Box** (`mystery_box`, `holy_statue`, `stake_holder`, `insurance`, `gamblers_confidence`, `bonus_draw`) | `two_hand_cradle` (or `cradle_right`) | Supports left-bottom `(-0.19, -0.28, -0.50)`, palm tilted up, curl `0.30` | Supports right-bottom `(+0.19, -0.28, -0.50)`, palm tilted up, curl `0.30` | Item floats/rests cleanly between both palms `(0.0, -0.22, -0.52)` so player can inspect it and drop into Trailer Checkout Box; `Q` tosses forward. |
| **Quota Gun** (`quota_gun`) & **Taser** (`taser`) | `pistol` (verified in `ss_13`!) | Lowered left guard `(-0.36, -0.36, -0.46)`, curl `0.40` | Centered-right aim `(+0.16, -0.25, -0.46)`, rot `deg(-8, -12, +6)`, tight curl `0.95` (Index `0.60` on trigger) | Gun barrel points straight down crosshair (matching `ss_13`!); fire snaps crisp upward recoil (`pitch +0.28 rad`, `Δz +0.06 m`) + muzzle flash. |
| **Drink** (`drink`) | `bottle_drink` (verified in `ss_6`!) | Free to poke buttons! Rests left `(-0.34, -0.32, -0.46)`, lunges forward on machine interact | Gripping bottle body `(+0.22, -0.30, -0.44)`, rot `deg(-14, -36, +12)`, curl `0.88` | Bottle tilted slightly inward on bottom-right (exact `ss_6` framing!); use tips bottle up toward camera/mouth (`pitch +0.75 rad`, `Δy +0.16`) with gulp bob! |
| **Microphone** (`microphone`) | `mic_handle` (verified in `ss_9`!) | Playfully raised near mic top `(-0.16, -0.18, -0.48)`, curl `0.25` (exact `ss_9` pose!) | Gripping mic handle at bottom-center `(+0.08, -0.34, -0.46)`, curl `0.90` | Mic upright near center-bottom (exact `ss_9` framing!); active aura pulses mic glow & bounces gently to speech/beat. |
| **Camera** (`camera`) | `camera_two_hand` | Gripping left body `(-0.16, -0.20, -0.46)`, curl `0.70` | Gripping right body + index on shutter `(+0.16, -0.20, -0.46)`, curl `0.70`, `F1` tap | Camera held centered `(0.0, -0.18, -0.46)`; use snaps shutter click + brief raise toward eye + blinding flash! |
| **Golden Chip** (`golden_chip`), **Angel's Reel** (`angels_reel`), **Devil's Reel** (`devils_reel`), **Time Machine** (`time_machine`) | `present_right` | Free to poke buttons (`-0.34, -0.32, -0.46`) | Open-palm cradle on right `(+0.26, -0.27, -0.48)`, palm angled upward `deg(-52, -24, +14)`, curl `0.38` | Item hovers slightly above right palm (`+0.08 m` Y) with gentle idle spin (`0.8 rad/s`); use thrusts right hand forward toward target machine (`Δz -0.15 m`)! |

---

## 5. Cosmetics Catalog & Exact Attachment Sockets

All cosmetics are flat-shaded low-poly GLBs built in `art/blender/m_puppet.py` (or a dedicated `m_cosmetics.py` if split later) and attached cleanly to the puppet's named anchors.

### 5.1 Body / Skin Color Presets (10 Colors — Verified from Official Screenshots)
Recolors **`PuppetBody`** across **Head + Torso + 3P Hands + 1P Viewmodel Hands**:
1. `pink` (`#EFA3B4`) — Bubblegum Pink *(default, matches reference screenshot & `ss_0`/`ss_1`)*
2. `yellow` (`#ECDC6C`) — Butter Yellow *(`ss_0`, `ss_4`, `ss_10`, `ss_12`, `ss_16`)*
3. `sage` (`#86AB7C`) — Sage Plush Green *(`ss_0`, `ss_7`, `ss_10`)*
4. `sky` (`#6799D0`) — Sky Cornflower Blue *(`header.jpg`, `ss_6`, `ss_9`)*
5. `terracotta` (`#DB845E`) — Terracotta Peach *(`ss_0` rolling head, `ss_10`, `ss_15`)*
6. `chalk` (`#ECECF2`) — Chalk White *(`ss_4`, `ss_7` FP hands, casino dealers)*
7. `slate` (`#96A5B8`) — Slate Mist Grey *(`ss_13`, enforcers in `ss_5`)*
8. `orchid` (`#A06CD5`) — Orchid Purple *(`ss_6` background player)*
9. `coral` (`#F06464`) — Arcade Red
10. `mint` (`#5ECFA8`) — Mint Teal

### 5.2 Hats Catalog (`HatAnchor` at `(0, 0, 0.69)` local to `Head`)
All hats have origin `(0, 0, 0)` at the exact inside crown contact plane so they seat with **zero floating gap and zero eye clipping**:

| Hat ID | GLB Filename | Visual Design (Verified from Screenshots) | Price (Tickets) |
| :--- | :--- | :--- | :--- |
| `none` | *(none)* | Bare faceted head | Free |
| `top_hat` | `hat_top_hat.glb` | Tall slightly-flared dark brown/black cylinder + wide brim + red ribbon band (`ss_15`, `header.jpg`). *(Keep compatible with Phase 1)* | Free / 4 |
| `cap` | `hat_cap.glb` | Low-poly baseball cap dome + curved forward visor (`-Y` Blender) + top button. *(Keep compatible with Phase 1)* | Free / 2 |
| `beanie` | `hat_beanie.glb` | Faceted orange knit dome + ribbed cuff + cream pom-pom. *(Keep compatible with Phase 1)* | Free / 2 |
| `fez` | `hat_fez.glb` | Iconic crimson tapered cylindrical Fez + black hanging tassel on side (`ss_0`, `ss_4`, `ss_10`, `ss_13`, `ss_1`!). | 3 |
| `propeller_cap` | `hat_propeller.glb` | 4-color segmented rainbow beanie dome + top spinning propeller blades (`ss_14` at Body Shredder!). | 4 |
| `crown` | `hat_crown.glb` | Chunky 5-point gold King/Paper Crown with faceted gems (`ss_7` green character!). | 6 |
| `banana_peel` | `hat_banana.glb` | Yellow peeled banana stem with 4 splayed peel flaps draping over head (`ss_12` Secondhand Store!). | 5 |
| `cowboy_hat` | `hat_cowboy.glb` | Wide upturned-brim brown fedora/cowboy hat with band (`ss_11` Jeff Booth style!). | 5 |
| `bunny_hood` | `hat_bunny.glb` | White plush hood frame with two tall pink-lined bunny ears (`header.jpg`!). | 6 |

### 5.3 Outfits Catalog (`OutfitAnchor` at `(0, 0, 0.00)` local to `Torso`)
Every outfit is a **12-sided flat-shaded conical shell** offset `+0.016 m` outside `TorsoMesh`, spanning `z = 0.16 m` → `z = 0.94 m` so the **rounded body-colored bottom dome (`0.00 m` → `0.18 m`) ALWAYS peeks out underneath**, exactly like `ss_0`, `ss_4`, `ss_7`, `ss_10`, `ss_12`, `ss_13`, `ss_15`!

| Outfit ID | GLB Filename | Visual Design (Verified from Screenshots) | Price (Tickets) |
| :--- | :--- | :--- | :--- |
| `none` | *(none)* | Bare solid-colored bell tumbler (`ss_6` background players) | Free |
| `tux_vest` | `outfit_tux_vest.glb` | Charcoal formal vest + white V-shirt front + 2 chunky black buttons (`ss_0` yellow fez guy, `ss_15` top-hat guy). | Free / 3 |
| `star_tunic` | `outfit_star_tunic.glb` | Deep navy sleeveless tunic with yellow collar V-trim & gold star accents (`ss_7` green character!). | 3 |
| `suit_jacket` | `outfit_suit_jacket.glb` | Open charcoal-slate suit coat + crisp white shirt + bold blue necktie + buttons (`ss_12` banana guy!). | 4 |
| `pirate_coat` | `outfit_pirate_coat.glb` | Open crimson captain/gambler coat with gold trim buttons & purple neck scarf (`ss_13` right character!). | 5 |
| `cloak_cape` | `outfit_cloak.glb` | Vibrant mint-green flared poncho/cape with dark collar mantle (`ss_10` right character & `ss_8` basketball lobby!). | 4 |
| `dealer_suit` | `outfit_dealer.glb` | Casino dealer tan/charcoal vest + crisp tie *(used by table NPC dealers, matching `ss_4`!)* | NPC / 5 |

### 5.4 Face & Neck Accessories Catalog
- **`FaceAnchor`** (`loc = (0, -0.315, 0.42)` local to `Head`, centered right at eye-plane):
  - `none`: Bare face
  - `monocle` (`acc_monocle.glb`): Gold circular ring over right eye (`+0.122, -0.055, 0.0`) + faceted chain draping down cheek (`ss_0`, `ss_15`).
  - `handlebar_mustache` (`acc_mustache.glb`): Big dark curly handlebar mustache spanning `±0.17 m` curving under the eyes & around the coral-pink mouth (`ss_0`, `ss_16`, `header.jpg`).
  - `round_glasses` (`acc_round_glasses.glb`): Oversized thin black round spectacles framing both giant eyes (`ss_0` pink character).
  - `shades` (`acc_shades.glb`): Chunky dark cool sunglasses sitting across the giant eyes.
  - `spiky_party_glasses` (`acc_party_glasses.glb`): Wild oversized neon kaleidoscope spiky rave goggles (`ss_12`!).
- **`NeckAnchor`** (`loc = (0, -0.175, 0.90)` local to `Torso`):
  - `bowtie` (`acc_bowtie.glb`): Chunky 3D crimson/blue faceted bowtie seated right under the chin (`ss_0`, `ss_4`, `ss_13`, `ss_15`).
  - `gold_chain` (`acc_gold_chain.glb`): Chunky faceted gold necklace loop with dollar-sign medallion (`$`).

---

## 6. Concrete Defect Audit of Current Codebase (Must Fix All!)

Every single defect below was verified directly in the current files (`art/blender/m_puppet.py`, `art/blender/m_hands.py`, `game/characters/puppet.gd`, `game/player/viewmodel_hands.gd`):

### 6.1 Defects in `art/blender/m_puppet.py`
1. **WRONG BODY SILHOUETTE — Has 2 Stubby Legs (`Leg_L`, `Leg_R`, lines 24–29)**: Original *Gamble With Your Friends* characters have **ZERO legs**! They are legless bell/chess-pawn/tumbler bodies with a rounded dome bottom. Remove `Leg_L` and `Leg_R` completely and replace the floating pill `TorsoMesh` with the tapered 12-sided faceted bell/tumbler frustum (`z = 0.00` to `0.96`).
2. **WRONG PROPORTIONS — Head Too Small & Total Height Too Short (lines 18–33)**: Current head radius is only `0.265 m` (`top z = 1.58 m`) sitting over a `0.38 m` tiny pill. Increase head to `r = 0.335 m`, scale `(0.96, 0.94, 1.07)` (`~44%` of total `1.66 m` height) seated directly on the bell torso collar at `z = 0.94 m`.
3. **WRONG FACE — Separate Nose + Black Line Mouth (lines 55–63)**: Current script builds a coral `Nose` AND a black bar `Mouth` below it. In the original game (`ss_7`, `ss_0`, `ss_13`, `ss_16`), there is **NO separate nose and NO black bar** — the **single plump coral-pink pill (`#F2647D`)** tucked right beneath the giant eyes **IS the mouth**!
4. **EYES WAY TOO SMALL, TOO FAR APART & NOT PROTRUDING (lines 38–48)**: Current `EyeW` is `r = 0.072` (`0.124 m` wide) spaced `0.19 m` apart with tiny `r = 0.036` pupils. Original eyes are **ENORMOUS** (`~0.20 m` wide × `0.24 m` tall), almost touching at the bridge (`x = ±0.122`), bulging boldly outward, with huge pupils (`~56%` of eye size) and subtle white emission (`0.16`) so they pop in dark rooms!
5. **EYEBROWS TOO THIN & FLOATING TOO HIGH (lines 49–54)**: Current `Brow` is a thin `0.034 m` twig floating high above the eyes. Replace with massive chunky beveled rectangular pillow bars (`0.175 × 0.064 × 0.066 m`) resting directly on top of the giant eye rims.
6. **STATIC MERGED `FaceDetails` MESH BLOCKS ALL ANIMATION & SHREDDING (line 64)**: `join_objects(face_parts, "FaceDetails", parent=head)` fuses eyes, pupils, brows, nose, and mouth into one un-animatable mesh! Split into separate named nodes: `Eye_L` (`Sclera_L`, `Pupil_L`, `EyeX_L`), `Eye_R` (`Sclera_R`, `Pupil_R`), `Brow_L`, `Brow_R`, `Mouth` (`MouthLip`, `MouthInner`).
7. **MISSING SHREDDER STATES & COSMETIC ANCHORS**: Missing `EyeX_L` (shredded eye `X`), `MouthInner` (talking flap), `OutfitAnchor`, `FaceAnchor`, `HairAnchor`, `NeckAnchor`, and `ItemAnchor_R`.
8. **CRUDE 3P HAND GEOMETRY (lines 70–84)**: Current 3P hands use tiny `subdivisions=1` spheres + disconnected thin 6-sided capsules (`r = 0.024`). Replace with the shared unified sculpted 4-digit clay/plush paw generator!

### 6.2 Defects in `art/blender/m_hands.py`
1. **DISJOINTED PINCHED CAPSULE SEGMENTS (lines 25–48)**: Building each finger from two separate `faceted_capsule` primitives (`Seg1` + `Seg2`) creates ugly pinched waists, visible intersecting seams, and skinny stick-like fingers — completely unlike the plump, continuous marshmallow/clay muppet paw in the reference screenshot and `ss_4`/`ss_6`/`ss_7`/`ss_16`. **Fix**: Replace with the **single unified manifold box-extruded + 1x Catmull-Clark Subsurf + Flat-Shaded paw mesh** rigged to a lightweight 9-bone `Skeleton3D`!
2. **UGLY SEPARATE WRIST STUB (lines 16–19)**: `Wrist` (`faceted_capsule` at `z = -0.088`) sticks out the bottom like a handle. Original hands have **NO wrist stub** — just a soft rounded bottom heel continuous with the plump palm!
3. **PALM TOO FLAT/PANCAKE-LIKE (line 13)**: `scale=(1.14, 0.56, 0.94)` makes the palm thin like cardboard. Original paws are **thick and puffy** (`thickness ≈ 0.54–0.65` of palm width).
4. **WRONG MATERIAL NAME (`"PuppetPink"` instead of `"PuppetBody"`, line 54)**: Prevents automatic runtime recoloring when the player changes body color in the Wardrobe! Rename material to **`"PuppetBody"`** (keeping default `#EFA3B4` pastel pink).
5. **FINGERS TOO THIN & LONG RELATIVE TO PALM**: Make all 3 fingers + thumb significantly chunkier, shorter, slightly splayed (`±24°`), with rounded bulbous fingertips.

### 6.3 Defects in `game/characters/puppet.gd` & `game/player/viewmodel_hands.gd`
1. **`puppet.gd` — 180° BACKWARDS REMOTE PLAYER FACING (line 95)**: `puppet.glb` faces `+Z` while `player.gd` walks toward `-Z`. Apply `target_rot_y + PI` when lerping remote peer yaw!
2. **`puppet.gd` — BIPEDAL LEG STRIDE ANIMATION (lines 100–111)**: References removed `_leg_l`/`_leg_r`. Replace with the **tabletop pawn wobble-hop + bounce** on `Torso`/`Head`, plus **rolling head mode** when `body_parts.body == false`, eye blink, talking mouth flap, brow expressions, and `apply_body_parts(eye, mouth, body)` + `apply_cosmetics(color, hat, outfit, accessory)`!
3. **`viewmodel_hands.gd` — HARDCODED PINK HANDS (NEVER RECOLORED)**: Add `_recolor_hands(Color(GameState.local_color_hex))` on `_ready()` and connect to `GameState` appearance updates so 1st-person hands ALWAYS match the player's body color (just like `ss_4`, `ss_6`, `ss_7`, `ss_13`, `ss_16`).
4. **`viewmodel_hands.gd` — ONLY SUPPORTS `basketball` & `bat` + ONLY POKES WITH RIGHT HAND**: Expand `set_held_item()` to implement all 8 grip archetypes covering all 15 casino items + lobby props (Section 4.3), add mouse-turn sway inertia, and automatically switch button-poke animation to **`Hand_L`** whenever `Hand_R` is holding an item (matching `ss_6`!).
5. **`player.gd` — MISSING ROLLING-HEAD CAMERA HEIGHT & EYE BLINDSPOT HOOKS**: When `body_parts.body == false`, smoothly lower `_head.position.y` to `ROLL_EYE_Y = 0.42` and use `ROLL_SPEED = 4.5`; expose body-part state hooks so HUD renders the shredded-eye blindspot cleanly.

---

## 7. Verification Checklist for Character & Viewmodel Artist

Before marking the character overhaul complete, verify in `style_preview.tscn` and live Lobby/Casino screenshots:
- [ ] Bare puppet has **ZERO legs, ZERO arms**, clean 12-sided faceted bell/tumbler torso with rounded bottom dome, total height `~1.66 m`.
- [ ] Giant protruding white googly eyes almost touch at the bridge, pupils are ~56% of sclera size, massive chunky dark block brows sit directly on top of eye rims, and **ONE plump coral-pink pill mouth** sits tucked under the eyes (no separate nose, no black bar).
- [ ] All 3 Body Shredder states visibly toggle cleanly (`EyeX_L` bold `X` on white eye; missing `Mouth`; legless/torsoless rolling `Head` at `y = 0` with floating hands still hovering beside it).
- [ ] 1st-person `hands_fp.glb` matches the reference screenshot & `ss_4`/`ss_7`/`ss_16`: single unified plump flat-shaded 4-digit clay paw per side, zero wrist tube, zero capsule seams, dynamically recolored to match `GameState.local_color_hex`.
- [ ] Holding a Drink/Item in `Hand_R` causes `Hand_L` to lunge forward and poke buttons/keypads (`ss_6`).
- [ ] Remote players face the correct direction (`+PI` yaw fix) and hop/wobble cleanly like tabletop pawns at 60 FPS (`<= 1,500` tris base avatar).
