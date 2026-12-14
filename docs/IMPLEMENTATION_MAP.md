# Shark's Paradise — Codebase Audit & Wave 2 Implementation Map

> **Scope**: Read-only audit of `game/`, `art/`, and `legacy/js/` in `sharks-paradise` (Godot 4.8 GL Compatibility / WebGL2 remake of *Gamble With Your Friends*).  
> **Purpose**: Document the exact Phase 1 baseline, surface all Floor 1 fidelity gaps, lock performance budgets, inventory all remaining Phase 2 content from `legacy/js/`, and define a **zero-collision file ownership matrix & interface contract** for 5 Wave 2 workers.

---

## 1. Phase 1 Godot Codebase Inventory (`game/`)

### 1.1 Engine & Autoloads (`game/project.godot`)
- **Godot**: `4.8` (`GL Compatibility` / WebGL2, `window/size = 1280×720`, `stretch/mode = canvas_items`, `aspect = expand`, `physics_ticks_per_second = 60`, `vram_compression/import_etc2_astc = true`).
- **Main Scene**: `res://scenes/main_menu.tscn`.
- **Autoloads (6)**:
  1. `Config` (`game/autoload/config.gd`): Campaign constants (12 base quotas `$1,200` → `$14M`, Day 13 final debt `$14M`, 3 days/floor, 4 floors), difficulty multipliers (`0.85 / 1.00 / 1.25`), keypad limits (`max_digits=9`, `draft_timeout_sec=15.0`), 4 Phase-1 challenges, WebRTC/ntfy.sh tuning, STUN ICE servers. **Gap**: `FLOORS` only defines Floor 1 (`min_bet=50, max_bet=1000`); `get_floor_config()` always returns `FLOORS[0]`. No `ITEMS`, `BODY_PARTS`, `ITEM_TUNING`, `SHOP`, or `COSMETICS` tables yet.
  2. `I18n` (`game/autoload/i18n.gd`): Loads compiled `strings.en.translation` & `strings.zh_CN.translation` from `game/lang/strings.csv` (142 keys), persists locale in `user://settings.cfg`, emits `locale_changed`.
  3. `GameState` (`game/autoload/game_state.gd`): Host-authoritative shared state (`phase`, `day`, `floor_num`, `day_seed`, `bank`, `day_start_bank`, `quota`, `tickets`, `timer_remaining`, `timer_running`, `phone_answered`, `challenge`, `floor_layout`, `machines`, `player_stats`, `players`, `last_summary`, `rules`) separated cleanly from local-only fields (`local_peer_id`, `local_player_name`, `local_color_hex`, `local_hat`, `room_code`, `ui_modal_open`, `quality_preset`). Includes `assert_authority()`, `to_snapshot()`, `apply_snapshot()` (never overwrites local fields), 32-bit FNV-1a `compute_checksum()`, and `settle_day()`. **Gap**: `advance_next_day()` hardcodes `floor_num = 1` (line 249) and never transitions to Floors 2–4 or `day13`; no challenge progress tracking (`win_streak`, etc.); no `shop_stock`, `purchased_for_elevator`, `sketchy_collected`, `taser_machines`, `golden_chip_machine`, `inventory`, `body_parts`, or `cosmetics`.
  4. `Net` (`game/autoload/net.gd`, 897 lines): Full WebRTC mesh (`WebRTCMultiplayerPeer`) signaled over public `ntfy.sh` WebSocket + HTTP POST with 0.25s batched ICE candidates, 6-char room codes, up to 6 players, 15 Hz unreliable pose sync (`rpc_pose`), 2s heartbeat/ping, 10s guest timeout, 120s rejoin stats grace, 20s host-disconnect reconnect grace + `continue_solo_from_snapshot()`, 2s FNV-1a checksum desync check + 5s snapshot resync, group travel ready voting (majority triggers 10s countdown), and host-authoritative betting RPCs (`req_set_bet`, `req_set_choice`, `req_press_bet`, `req_round_action`, `req_lobby`, `req_ready`). **Gap**: Web-only (`OS.has_feature("web")`); `_auth_press_bet` and `_auth_round_action` hardcode only the 6 Floor 1 games; no RPCs for items, shop, body shredder, Sketchy Guy, challenge reroll, restart run, or Day 13 endings.
  5. `Audio` (`game/autoload/audio.gd`): 8-voice `AudioStreamPlayer` pool with 8 procedural WAVs (`key_click`, `btn_press`, `coin`, `win`, `lose`, `tick`, `door`, `phone_ring`) and persisted `master_volume`.
  6. `DebugBridge` (`game/autoload/debug_bridge.gd`): Exposes `window.spStats` (FPS, drawCalls, primitives, phase, day, bank, tickets, timer, checksum, roomCode, role, playerCount, machineCount) and `window.spDebug(cmd, json)` for automated Playwright/web verification.

### 1.2 Core, Player, Character, UI & Scenes
| Module | Status in Phase 1 | Key Gaps for Phase 2 |
| :--- | :--- | :--- |
| `game/core/seeded_rng.gd` | Complete deterministic Mulberry32 + `cyrb128` matching `legacy/js/rng.js` bit-for-bit (verified by 1,200-round fixture suite). | None. |
| `game/core/money_fmt.gd` | Complete compact/full/signed currency formatting. | None. |
| `game/core/layout.gd` | Deterministic back-to-back paired layout (`max(2, ceil(N/2))` copies, `>= max(12, 2N+4)` total) in a 3-column grid. | Hardcodes `FLOOR1_GAMES` & `floor = 1`; needs Floor 2/3/4 game pools & scaling (`Floor 3 = 4 F3 games + 2 random F1/F2`, `Floor 4 = random mix of all 16`). |
| `game/player/player.gd` + `player.tscn` | First-person `CharacterBody3D` (WASD, Sprint, Crouch, Double-Jump, `InteractRay` 3.2m, E/LMB interact, Q drop, basketball throw, 15 Hz pose broadcast). | No drag interaction (needed for Hi-Lo slider puck), no charged basketball throw, no bat swing collision/whack, no active item use (`LMB`/`F` or `1-5` hotbar), no missing-Body roll-mode camera/speed, no missing-Eye screen blackout. |
| `game/player/viewmodel_hands.gd` | Loads `hands_fp.glb`, bobbing + index poke animation, basic `basketball`/`bat` hold. | Needs full character-spec hand mesh/rig, bat swing animation, and grip poses/models for all 15 shop items. |
| `game/characters/puppet.gd` + `puppet.tscn` | Loads `puppet.glb`, body recolor (`PuppetBody`), 3 hats (`top_hat`, `cap`, `beanie`), 100ms buffered remote pose interpolation, leg/hand walk cycle. | Missing outfits, accessories (`shades`, `gold_chain`, `party_glasses`), missing-body-part visuals (eyepatch/socket, removed mouth, rolling head without torso/legs), and talking jaw/mouth animation. |
| `game/machines/keypad.gd` | Complete 4×3 numpad + 4×1 presets + CRT `Label3D` screen, 15s blinking draft timeout, auto-confirm on bet button press, live retranslation. | Missing Taser (`5× MAX`) and Golden Chip (`FREE ALL-IN`) visual indicators on CRT screen; no `Clear` (`0`) vs min-clamp feedback parity when typing. |
| `game/machines/bet_button.gd` | Complete physical green button (`Btn_Main`) with saved-bet display, press tween, disabled gray state. | Needs dynamic label swap for multi-step games (or dedicated in-round action buttons). |
| `game/machines/interact_proxy.gd` | `StaticBody3D` box trigger with `get_interact_label()` & `interact(player)`. | Needs optional `on_secondary` (RMB remove chip on Roulette) and `draggable` (`on_drag_start`/`on_drag`/`on_drag_end` + hit-point pass-through for Hi-Lo track click). |
| `game/scenes/main_menu.gd` | Orbiting 3D backdrop (Limo + 2 puppets) + Solo / Host / Join / Language toggle. | Missing difficulty/timer/endless rule options (optional nice-to-have). |
| `game/scenes/lobby.gd` | Sunlit yard, road, 3 houses, trees, `MultiMesh` fence, Shark Fountain, Phone Booth (ringing every 6s), Wardrobe modal, Basketball + Bat pickup/drop, Jeff's Limo (group ready). | **Item Trailer** & **Body Shredder** are `"Coming soon"` toasts; Basketball has no hoop score sensor/beacon/return button; Bat has no **Test Buddy ragdoll**; Limo doesn't require answering phone first; no Cardboard Box / Hot Tub / Obstacle Course / Plushies. |
| `game/scenes/elevator.gd` | Cabin + non-Z-fighting sliding `Door_L`/`Door_R` + `DoorButton` + Sketchy Guy puppet. | **Sketchy Guy** is a `"Coming soon"` toast (must deliver `purchasedForElevator` items); no floor indicator banner above doors. |
| `game/scenes/casino_floor.gd` | Procedural diamond carpet shader, 4 walls, ceiling, 6 non-shadow OmniLights + MultiMesh globes, green Exit Door, spawns `CasinoMachine` instances. | Hardcodes Floor 1 purple palette; needs per-floor themes (Floor 1 Neon Boardwalk, Floor 2 Frostbite Lounge, Floor 3 Imperial Vault, Floor 4 Apex Penthouse) and `ItemManager` aura integration. |
| `game/ui/hud.gd` | 4-corner HUD (FPS, Tickets, Challenges, Upgrades label, Day/Bank/Quota, Player P&L cards, Timer, Ready banner, Toast, Conn status, Gear), Crosshair+Hover, Modals (`pause`, `settings` 4-tab, `coop`, `phone`, `wardrobe`, `summary`, `host_left`), `Tab` Scoreboard, `F3` Debug overlay. | `Upgrades` label is static text (no active/passive item hotbar); `Phone` modal has no challenge reroll button; `Wardrobe` only has 6 colors + 3 free hats (no ticket-unlockable hats/outfits/accessories); `Punishment` reuses `summary` modal (no dramatic punishment sequence/restart RPC); no `Shredder` modal; no `Ending` modal (3 endings); clicking `Retry` on Punishment when guest doesn't notify host. |
| `game/tests/run_tests.gd` | Verifies RNG + 6 Floor 1 games (1,200 rounds vs JS fixtures), `GameState` authority/snapshot/checksum/settlement, `FloorLayout` N=1..6, and `strings.csv` completeness + **strict `zh_CN` purity regex `[A-Za-z]{2,}`** (no 2+ letter English words allowed in Chinese column!). | Needs Floor 2 & Floor 3 game logic fixtures + item/shop/shredder/day13 unit tests. |

---

## 2. Floor 1 Machine Fidelity Audit (Phase 1 vs Full Playable Fidelity)

Every Floor 1 game's pure math in `game/logic/*.gd` matches `legacy/js/` 100% on the 200-round fixtures, **EXCEPT** gameplay presentation, physical controls, and multi-step orchestration in `game/machines/machine_base.gd`, `game/autoload/net.gd`, and `art/blender/m_roulette.py` + `m_machines_f1.py` are heavily simplified:

| Machine | Logic (`game/logic/`) | Current Phase 1 Gaps (`machine_base.gd` / `net.gd` / Blender GLB) | Required Wave 2 Fidelity Fixes |
| :--- | :--- | :--- | :--- |
| **1. Roulette** (`roulette`) | `roulette.gd` supports full European 37-pocket wheel, straight `num:0..36` (36×), dozens/cols (3×), red/black/even/odd/low/high (2×), and multi-spot `bets` dict. | • **Single-spot only**: `net.gd:546` passes `{str(choice): wager}` instead of multi-spot selection.<br>• **Missing spots**: `m_roulette.py` only creates 7 pads (`red`, `black`, `even`, `odd`, `low`, `high`, `zero`) — missing `dozen1..3`, `col1..3`, and number grid (or representative straight bets), and pads have **no labels** and **no visual selection highlight or 3D chip stacks**.<br>• **Wheel mismatch**: `m_roulette.py:59` draws only **18** wedges instead of 37 pockets, so visual pocket index doesn't match `ROULETTE_WHEEL[37]`.<br>• **Animation**: Ball orbits at fixed radius (`BallPivot` rotation only), no rim-drop/bounce/settle, no winning dolly marker, no idle wheel spin. | Multi-spot toggle (`Array[String]` choice) with 3D chip stacks on selected spots, labeled felt pads (`Red/Black/Even/Odd/1-18/19-36/0` + `1st/2nd/3rd 12` + `Col 1-3` + number grid or quick straight spots), 37-wedge rotor matching `ROULETTE_WHEEL` colors, rim-to-pocket ball drop + bounce animation, winning number readout/dolly, and gentle idle wheel spin. |
| **2. Wheel of Fortune** (`wheel_of_fortune`) | `wheel_of_fortune.gd` has exact 24 segments (`8x, 4x, 2x, 1.5x, 0.5x, 0.1x, 0x`), direct multiplier payout without picking. Matches user spec! | • **Blank segments**: `m_machines_f1.py:44-51` builds 24 colored boxes with **no multiplier text** (`8x`, `0.5x`, `0.1x`, `0x`, etc.) so players cannot read what the wheel landed on!<br>• **Static clapper**: `Clapper` is joined into `WofBody` (cannot flick/tick on peg pass).<br>• **No spin-tick SFX** or win-glow/marquee result readout. | Add readable multiplier labels (either baked texture atlas or lightweight ring of decals/labels culled at 12m), separate `Clapper` pivot node that flicks per segment with `Audio.play_sfx("tick")`, decelerating spin (3.2s) landing accurately at `target_wheel_z_for_segment()`, and display landed multiplier on result banner. |
| **3. Duck Race** (`duck_race`) | `duck_race.gd` has 4 lanes, 3.6× payout, `RACE_DURATION = 4.2s`, wavy surge `evaluate_progress()`. | • **Cut-off animation**: `net.gd:553` sets `anim_dur = 1.55s` while `machine_base.gd:295` multiplies `_anim_t * 2.8` (making races finish in 1.5s at hyper-speed instead of dramatic ~4.2s) and never resets ducks to start line between rounds.<br>• **Unlabeled choice buttons & no selection glow**: `Choice_0..3` have no labels or highlight showing which duck is picked.<br>• **Missing race props**: No starting gate drop, no duck bob/waddle animation, no finish strobe/winner highlight. | Label `Choice_0..3` with lane colors/names + emissive selected indicator, add animated start gate + duck bobbing/waddling across realistic ~3.6–4.2s race, reset ducks cleanly on next start, highlight winning duck at finish line. |
| **4. Blackjack** (`blackjack`) | `blackjack.gd` has 6-deck shoe, soft-Ace evaluation, 2.5× Blackjack, 2.0× Win, 1.0× Push, dealer stands on 17. | • **Text-only cards**: `machine_base.gd:155-157` renders hands as raw `Label3D` strings (`A♠ K♥`) lying flat on the table — **no 3D card meshes** or deal/flip animations!<br>• **Action buttons always active/lit**: `Action_hit`, `Action_stand`, `Action_double` aren't dimmed when `IDLE` or after 2nd card (for Double), and their `Label3D`s never retranslate on `I18n.locale_changed`.<br>• **Instant dealer resolution**: When player Stands, `net.gd:609-626` settles immediately in 0ms with no hole-card reveal or dealer draw pacing.<br>• **No 3D chips** in bet circle, no hand total readout. | Spawn physical 3D beveled playing card meshes with rank/suit faces (pooled, shadows OFF, culled at 14m) sliding from `Shoe` with flip tween; display live player/dealer totals; enable/dim `HIT / STAND / DOUBLE` buttons by turn phase; pace dealer hole-card flip & draw (~0.45s per card) before final payout; retranslate button labels on locale change. |
| **5. Pharaoh Slots** (`slots`) | `slots.gd` has 4 Egyptian symbols (`eye 15×/2×`, `ankh 8×/1.5×`, `beetle 5×/1.2×`, `lotus 3×/1×`) on 8-stop reels with `has_suspense`. | • **Blank white cylinders**: `m_machines_f1.py:167` creates plain `SlotReel` cylinders with **no symbols at all**! Players cannot tell what symbols landed.<br>• **Static lever**: `LeverArm` + `LeverKnob` are joined into `SlotsCabinet` (cannot pull or trigger spin).<br>• **No suspense delay** on Reel 2 when Reels 0 & 1 match; no paytable plaque; no win-line flash. | Separate `LeverPivot` node (animated pull on spin + clickable interactable alias for Bet Button); paint/attach distinct high-contrast Egyptian symbol tiles (`Eye`, `Ankh`, `Beetle`, `Lotus`) oriented upright on all 8 faces of each octagonal reel matching `REEL_STOP_IDS`; add Reel 2 suspense spin + payline flash + paytable readout. |
| **6. Street Craps** (`street_craps`) | `street_craps.gd` supports `pass`, `dont_pass`, `field`, `seven` and full multi-roll `POINT` state machine. | • **CRITICAL GAMEPLAY BUG**: `net.gd:558-566` runs a `while rolls < 40:` loop on come-out, collapsing an entire multi-roll Point game into **1 instant roll** so the player never experiences Point rolls!<br>• **Blank white cubes**: `Die_0`/`Die_1` in `m_machines_f1.py:203-204` have **no pips**! Rotating them to `DIE_FACE_ROTATIONS` is visually meaningless.<br>• **No bounce/arc physics**: Dice spin in place (`machine_base.gd:314-317`).<br>• **No ON/OFF Point Puck** or point boxes (`4,5,6,8,9,10`).<br>• **Unlabeled choice pads** (`Choice_pass`, etc.) with no active selection highlight. | Add real pip faces on `Die_0`/`Die_1` matching `DIE_FACE_ROTATIONS`; add arc-to-backwall bounce animation; add ON/OFF Point Puck + point box markers; make `POINT` state interactive in `net.gd` (machine stays `PLAYING` awaiting `ROLL` action button press until Point or 7 hits); label & highlight the 4 choice pads + show rolled dice sum. |

---

## 3. Performance Budget & Guardrails (`drawCalls <= 350`, `primitives <= 400,000`)

Phase 1 achieves 60 fps on WebGL2 (`GL Compatibility`) through strict rules that **ALL Wave 2 assets and controllers MUST preserve**:

1. **Blender Geometry Joining (`art/blender/lib.py`)**:
   - Always call `join_objects()` on static cabinet/table parts so each machine is **1 static mesh** + only the minimal independent moving parts (e.g. `Rotor`, `Reel_0..2`, `Die_0..1`).
   - Low-poly budgets: `bevel segments <= 2`, `icosphere subdivisions <= 2` (`1` for small details), `cylinder vertices <= 20` (`8–14` for posts/wheels/pegs). Target **< 3,500 tris per machine GLB**, **< 1,500 tris per item GLB**, **< 2,500 tris per puppet**.
   - Share materials inside each `.py` script (never create duplicate identical materials per sub-part).
2. **Shadows**:
   - **ONLY** the single scene `DirectionalLight3D` (`Sun`) casts shadows, with `directional_shadow_max_distance = 16.0` on Casino Floor (and disabled completely on `quality_preset == "low"`).
   - **ALL** machine meshes, keypad keys, bet buttons, puppets, viewmodel hands, cards, chips, pegs, and items MUST set `cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF`.
   - **ALL** `OmniLight3D` ceiling lights MUST have `shadow_enabled = false` and stay **<= 6 lights** per casino hall.
3. **Aggressive Visibility Range Culling (`GeometryInstance3D.visibility_range_end`)**:
   - Machine bodies: `20.0 m`
   - Keypads / BetButtons / Marquee signs: `16.0–19.0 m`
   - Small machine parts (`Choice_*`, `Action_*`, `Die_*`, `Ball`, `Card_*`, `Chip_*`, `Tile_*`): `12.0 m`
   - Keypad CRT `Label3D`s: `8.0–11.0 m`; individual keypad keycaps: `7.0 m`; keycap `Label3D`s: `5.5 m`
   - Puppets: `22.0 m`
4. **`Label3D` Hygiene**:
   - Set `double_sided = false`, `outline_size = 0` on small/dense labels (keys, grid tiles, paytable rows) to halve draw overhead.
   - Never create 25+ separate `Label3D` nodes per machine without tight culling (`<= 9.0 m`) — prefer baked textures, colored meshes, or shared `SubViewport`/canvas textures for grids like Keno (20 tiles) and Mine Sweeper (25 tiles).
5. **Instancing & Idle Throttling**:
   - Use `MultiMeshInstance3D` for repeated scenery (fence posts, ceiling globes, Plinko pegs if instanced, casino floor trim).
   - In every machine `_process(delta)`, early-return when `round_state == "IDLE"` and camera distance `> 18.0 m`.
   - Quality presets (`hud.gd:79-92`): `low = 0.67`, `medium = 0.85`, `high = 1.0` `viewport.scaling_3d_scale`.

---

## 4. Art & Tooling Pipeline Audit (`art/blender/`, `art/tools/`, `game/tools/`)

### 4.1 Existing Blender Scripts (`art/blender/`) & Generated GLBs (`game/assets/models/`)
Total existing GLBs: **25** (built via `blender -b --factory-startup -P art/blender/build_all.py -- --out game/assets/models`).

| Script | Exported GLB(s) & Size | Key Exported Nodes / Anchors |
| :--- | :--- | :--- |
| `lib.py` | *(shared helpers)* | `reset_scene`, `hex_to_rgba` (sRGB→linear), `mat`, `create_empty`, `rounded_box`, `pillow_key`, `faceted_sphere`, `faceted_capsule`, `cylinder`, `join_objects`, `export_glb` (`export_yup=True, export_apply=True`). Note: Blender `-Y` maps to Godot `+Z` (front); Blender `+Z` maps to Godot `+Y` (up). |
| `build_all.py` | *(orchestrator)* | Sequentially invokes `build(out_dir)` on all 7 `m_*.py` modules. |
| `m_hands.py` | `hands_fp.glb` (109 KB) | `Hand_L`, `Hand_R`, `Palm`, `Wrist`, `Finger1_1/2`, `Finger2_1/2`, `Finger3_1/2`, `Thumb_1/2`. Material: `PuppetPink`. |
| `m_puppet.py` | `puppet.glb` (92 KB), `hat_top_hat.glb` (18 KB), `hat_cap.glb` (17 KB), `hat_beanie.glb` (18 KB) | `PuppetRoot`, `Torso`, `Leg_L`, `Leg_R`, `Head`, `FaceDetails`, `HatAnchor`, `Hand_L`, `Hand_R`. Material `PuppetBody` is recolored at runtime. |
| `m_keypad.py` | `keypad.glb` (121 KB), `bet_button.glb` (27 KB) | `KeypadRoot/Head` (`ScreenAnchor`, `Key_1..9,C,0,000`, `Preset_MIN,QTR,HALF,ALL`); `BetButtonRoot/Head/Btn_Main`. |
| `m_roulette.py` | `roulette.glb` (161 KB) | `RouletteRoot`, `TableBody`, `Rotor`, `BallPivot/Ball`, `Choice_red/black/even/odd/low/high/zero`, `KeypadAnchor`, `BetButtonAnchor`, `DealerAnchor`, `SignAnchor`. |
| `m_machines_f1.py` | `wheel_of_fortune.glb` (117 KB), `duck_race.glb` (95 KB), `blackjack.glb` (54 KB), `slots.glb` (43 KB), `street_craps.glb` (84 KB) | All include `KeypadAnchor`, `BetButtonAnchor`, `SignAnchor`; moving nodes: `WheelRotor`; `Duck_0..3` + `Choice_0..3`; `Action_hit/stand/double` + `DealerCardAnchor`/`PlayerCardAnchor`/`DealerAnchor`; `Reel_0..2`; `Die_0..1` + `Choice_pass/dont_pass/field/seven`. |
| `m_limo.py` | `limo.glb` (96 KB) | `LimoRoot`, `LimoMesh`, `SignAnchor`. |
| `m_lobby_props.py` | `shark_fountain.glb` (34 KB), `phone_booth.glb` (25 KB), `item_trailer.glb` (21 KB), `body_shredder.glb` (26 KB), `wardrobe.glb` (14 KB), `house.glb` (14 KB), `tree.glb` (8 KB), `hoop.glb` (13 KB), `basketball.glb` (7 KB), `bat.glb` (9 KB), `elevator.glb` (65 KB) | `elevator.glb` exposes `Door_L`, `Door_R`, `DoorButton` (offset 0.04m from frame for zero Z-fighting). Note: `item_trailer.glb` currently has no separate shelf/checkout/BUY/REROLL anchors! |

### 4.2 Tooling Scripts
- **`game/tools/post_import.gd`** (`@tool EditorScenePostImport`): Walks imported GLBs, forces `metallic_specular = 0.30` on all `StandardMaterial3D`s, and enables `emission_enabled = true` on any material whose name ends with `_Emit`.
- **`art/tools/gen_fixtures.mjs`**: Runs in Node.js, imports `legacy/js/rng.js` + Floor 1 `logic.js` modules, generates 200 deterministic rounds per game into `game/tests/fixtures/rng_and_games.json` for `run_tests.gd` bit-exact verification. **Phase 2**: Extend to emit 200-round fixtures for all 10 Floor 2 & 3 games!
- **`art/tools/subset_fonts.py`**: Downloads `LilitaOne-Regular.ttf` + `NotoSansSC[wght].ttf`, instances Noto Sans SC at `wght=900` (Black), subsets to ASCII + symbols/suits + all characters in `game/lang/strings.csv` + GB2312 Level-1 Hanzi, and writes `game/assets/fonts/NotoSansSC-Black-Subset.ttf`. **Must re-run after adding new Chinese strings to `strings.csv`!**
- **`art/tools/make_sfx.py`**: Pure-stdlib Python synthesizer outputting 22.05 kHz mono 16-bit WAVs to `game/assets/audio/`. Can be extended for Phase 2 SFX (`bounce`, `swish`, `whack`, `shredder`, `taser`, `crash_boom`, `card_flip`, `plinko_peg`, `punishment`, `fanfare`).

---

## 5. Complete Phase 2 Content Inventory (`legacy/js/`)

### 5.1 Remaining 10 Gambling Machines + Floor 4 Mix

#### Floor 2 — Frostbite Lounge (`min_bet: 250`, `max_bet: 10,000`, Days 4–6, Quotas `$4.1K / $7.8K / $16K`)
| Game ID | Mode | Pre-Round Choice | In-Round Actions | Core Rules & Payouts (`legacy/js/machines/*/logic.js`) | 3D Model / Moving Parts |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`penguin_cross`** | Multi-step | None | `HOP`, `CASH_OUT` | Pre-rolls `maxSafeSteps` (`0..6`) with per-step survive probs `[0.78, 0.74, 0.70, 0.65, 0.60, 0.52]` and multipliers `[1.3×, 1.8×, 2.6×, 4.0×, 6.5×, 12.0×]`. Stepping past `maxSafeSteps` cracks floe (0×). Goal at step 6 auto-pays 12×. | Ice pond cabinet, 6 floating ice floes (`Floe_0..5`), hopping `Penguin` puppet, goal igloo/flag, physical `Action_hop` & `Action_cash_out` buttons. |
| **`crash`** | Multi-step (real-time) | None | `EJECT` (`CASH_OUT`) | Inverse-CDF `rollCrashPoint()` (`3%` instant 1.00×, else `min(50.0, floor(0.97/(1-u)*100)/100)`). Live `mult(t) = exp(0.28 * t)` up to `crashPoint`. Ejecting before `crashPoint` pays `round(wager * liveMult)`; else explosion (0×). | Launchpad cabinet, rising `Rocket` along vertical gantry rail, giant live multiplier `Label3D` screen, red `Action_eject` button, explosion flash/shake. |
| **`hilo`** | Single-shot (continuous slider) | `dial` (`5..95`, default `50`) + `side` (`low` / `high`) | None | `lowChance = dial`, `highChance = 100 - dial`, `lowMult = round2(0.97 / (dial/100))`, `highMult = round2(0.97 / ((100-dial)/100))`. Rolls `0.00..99.99`; `high` wins if `roll > dial`, `low` wins if `roll < dial`. | Horizontal straight-line number bar (`0..100`) with split blue/red fill, **draggable 3D `SliderDisc` puck** + clickable track bar + `-5%`/`+5%` nudge caps + physical `Choice_low` / `Choice_high` buttons + animated result pointer needle. |
| **`keno`** | Single-shot (multi-pick) | `picks`: 1–5 unique numbers in `1..20` | None | Shuffles `1..20`, draws 5 balls sequentially. Paytable `[pickCount][hits]`: 1→`[0, 3.2]`, 2→`[0, 0.8, 7.5]`, 3→`[0, 0.5, 2.5, 16]`, 4→`[0, 0.4, 1.8, 7, 32]`, 5→`[0, 0.5, 1.5, 4.5, 14, 45]`. | Keno cabinet with 5×4 tilted grid of 20 clickable numbered tiles (`Tile_1..20`), ball blower dome + 5 drawn-ball display tube slots. |
| **`plinko`** | Single-shot | `risk`: `LOW` / `MED` / `HIGH` | None | 8 binary peg rows (`-1` left / `+1` right, 50/50); `binIndex = count(+1)` (`0..8`). Mults: LOW `[4, 2, 1.3, 1, 0.7, 1, 1.3, 2, 4]`, MED `[10, 4, 2, 1, 0.4, 1, 2, 4, 10]`, HIGH `[25, 8, 2.5, 0.5, 0.2, 0.5, 2.5, 8, 25]`. | Tall vertical glass-front Plinko board, triangular peg array (batched static mesh), 9 color-coded multiplier bins (`Bin_0..8`), bouncing `PlinkoBall` following exact `path[]`, 3 risk selector pads (`Choice_LOW/MED/HIGH`). |
| **`money_wheel`** | Single-shot | `color`: `green` (2×) / `blue` (3×) / `purple` (5×) / `gold` (12×) | None | 24-segment wheel (11 green, 7 blue, 4 purple, 2 gold). Wins only if landed segment matches picked color. | Upright carnival Money Wheel (`WheelRotor`, 24 colored wedges + `Clapper` pivot) + 4 color bet pads (`Choice_green/blue/purple/gold`) on console rail. |

#### Floor 3 — Imperial Vault (`min_bet: 2,500`, `max_bet: 150,000`, Days 7–9, Quotas `$37K / $96K / $290K`)
Floor 3 layout includes all 4 Floor 3 games + 2 randomly selected Floor 1/2 games.

| Game ID | Mode | Pre-Round Choice | In-Round Actions | Core Rules & Payouts (`legacy/js/machines/*/logic.js`) | 3D Model / Moving Parts |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`dragon_tower`** | Multi-step | `difficulty`: `easy` (4 cols, 1 bomb, `[1.28..5.20]`) / `medium` (3 cols, 1 bomb, `[1.44..10.30]`) / `hard` (3 cols, 2 bombs, `[2.85..540.0]`) | `PICK` (`col`), `CASH_OUT` | 6 vertical rows; each row shuffles bombs vs dragon eggs. Player climbs row 0→5 picking a tile on the active row; egg advances multiplier (auto-win at row 5), bomb busts (0×). | Pagoda/imperial dragon tower cabinet with 6×4 tile grid (cols hide/show by difficulty), golden dragon finial, `Choice_easy/medium/hard` pads, `Action_cash_out` button, tile flip/reveal (`egg` gold vs `bomb` red). |
| **`poker_1p`** | Multi-step (2-phase) | None | `HOLD` (`idx 0..4`), `DRAW` | 52-card deck; deals 5 initial cards + 5 replacements. Player toggles Hold on any of the 5 cards, then presses Draw. Evaluates standard 5-card video poker: Royal Flush `250×`, Straight Flush `50×`, 4-of-a-Kind `25×`, Full House `9×`, Flush `6×`, Straight `4×`, 3-of-a-Kind `3×`, Two Pair `2×`, Jacks or Better `1×`. | Video poker cabinet/table with 5 physical card slots (`Card_0..4`) + 5 `Hold_0..4` toggle buttons + `Action_draw` button + illuminated paytable backboard. |
| **`mine_sweeper`** | Multi-step | `mineCount`: `3`, `5`, or `10` | `PICK` (`idx 0..24`), `CASH_OUT` | 5×5 (25 tiles) grid with `mineCount` hidden mines. Revealing a gem multiplies payout by `max(1.01, round2(0.97 / prod((25-m-i)/(25-i))))`. Hitting a mine busts (0×) and reveals all mines. | Slanted tactical minesweeper console with 25 clickable tile caps (`Tile_0..24`), 3 mine-count pads (`Choice_3/5/10`), `Action_cash_out` button, gem/mine reveal visuals. |
| **`baccarat`** | Single-shot | `spot`: `player` (2×) / `tie` (9×) / `banker` (1.95×) | None | Official 8-deck Punto Banco rules including natural 8/9 stand & complete 3rd-card tableau. Tie pushes Player/Banker bets (1.0×). | Velvet Punto Banco table with puppet dealer (`DealerAnchor`), 3 bet pads (`Choice_player/tie/banker`), animated 3D Player & Banker card slots (`PlayerCardAnchor`/`BankerCardAnchor`), total readouts. |

#### Floor 4 — Apex Penthouse (`min_bet: 25,000`, `max_bet: 5,000,000`, Days 10–12, Quotas `$960K / $3.5M / $14M`)
- Reuses a seeded mix of **all 16 games** (`neededGames = max(6, ceil(minTotal / copiesPerGame))`) with high-roller Onyx & Gold theme (`bg=#090A0D`, `floor=#14151A`, `accent=#E5B454`).

---

### 5.2 All 15 Items (`legacy/js/items.js` & `legacy/js/config.js`)

| # | ID | Name | Price (Tix) | Type | Host-Authoritative / Local Effect |
| :--- | :--- | :--- | :---: | :---: | :--- |
| 1 | `angels_reel` | Angel's Reel | 3 | Active | `60% * power` (cap 95%) chance to refund `lastLoss` to shared bank. Requires `lastLoss > 0`. |
| 2 | `devils_reel` | Devil's Reel | 3 | Active | `55% * power` (cap 90%) chance to add `lastWin * 2 * power` (triple total profit); else deducts `lastWin`. Requires `lastWin > 0`. |
| 3 | `taser` | Taser | 4 | Active | Use near/aimed at a casino machine keypad to boost its `max_bet` by `5× * power` for the rest of the day. Synced via `taser_machines`. |
| 4 | `mystery_box` | Mystery Box | 4 | Active | Opens immediately into 1 random item (excluding `mystery_box`) into player's inventory. |
| 5 | `golden_chip` | Golden Chip | 4 | Active | Arms 1 free bet on targeted/nearest machine (no deduction on bet, and protects loss). Synced via `golden_chip_machine`. |
| 6 | `quota_gun` | Quota Gun | 5 | Active | Shoots off 1 owned body part (`eye` → `mouth` → `body`) and immediately adds `round(quota * 0.33 * power)` to shared bank. |
| 7 | `drink` | Drink | 5 | Active | Doubles win profit (`+(2.0 - 1.0) * power`) for `30s * power` + drunk camera roll wobble & slight screen blur/saturation shader. |
| 8 | `time_machine` | Time Machine | 6 | Active | Rewinds shared `bank`, `timer_remaining`, and `player_stats` back to oldest snapshot within 60s rolling buffer (recorded every 2s in casino). |
| 9 | `camera` | Camera | 6 | Active | Snap within `20s` of a winning bet (`lastWin > 0`) to earn bonus `round(lastWin * 0.35 * power)` into shared bank. |
| 10 | `microphone` | Microphone | 6 | Active | Requires owned `mouth`. Activates `6.5m` pink aura ring for `25s * power`; holding `V` (or mic level) boosts nearby win profit up to `+60% * power`. |
| 11 | `holy_statue` | Holy Statue | 7 | Active | Deploys a 3D statue + `7.5m * sqrt(power)` golden aura ring on casino floor with `round(3 * power)` charges; blocks loss deductions inside radius. |
| 12 | `stake_holder` | Stake Holder | 6 | Passive | Boosts all item power by `+20%` per stack (`power = 1 + 0.20 * stacks`). |
| 13 | `insurance` | Insurance | 7 | Passive | Reduces every bet loss by `25% * stacks * power` (capped at `75%`). |
| 14 | `gamblers_confidence` | Gambler's Confidence | 7 | Passive | Increases every winning bet's profit by `+50% * stacks * power`. |
| 15 | `bonus_draw` | Bonus Draw | 8 | Passive | Profitable bets have `min(95%, (15% + 10%*(stacks-1)) * power)` chance to drop `+1 Ticket`. |

**Bet Modifier Resolution Order** (`legacy/js/items.js:139-220`, executed authoritatively on Host when settling any round):
1. On loss (`payout < wager`): `Golden Chip` → `Holy Statue` (if player inside deployed aura radius) → `Insurance` reduction → record remaining `netLoss` as `lastLoss`.
2. On profit (`payout > wager`): multiply `profit = payout - wager` by `1 + Confidence + Drink + Microphone` → record `boostedProfit` as `lastWin` + timestamp → roll `Bonus Draw` ticket chance.

---

### 5.3 Lobby Props, Elevator Sketchy Guy, Punishment & Day 13 Penthouse
1. **Item Trailer (Physical Shop Flow)**:
   - 4 random items rolled per day (`shop_stock`, rerollable for `2 Tickets`).
   - Physical 3D item models sit on 4 counter display pads; pressing `E` picks up a `shop_item` into viewmodel hands.
   - Pressing `E` on the **Checkout Box** (or tossing near it with LMB) moves the item into the crate; pressing `Q` returns it to the shelf.
   - Pressing the physical green **BUY** button deducts total ticket cost and queues items in `purchased_for_elevator` (cleared from shelf).
   - Pressing the physical blue **REROLL** button spends 2 Tickets and rolls 4 fresh items.
2. **Body Shredder**:
   - Opens Shredder modal (synced ticket changes via host):
     * **Eye**: Sell `+3 Tix` / Buyback `-4 Tix` — blacks out right half of viewport (`ColorRect` HUD overlay).
     * **Mouth**: Sell `+3 Tix` / Buyback `-4 Tix` — disables Microphone item & emote/voice indicator.
     * **Body**: Sell `+5 Tix` / Buyback `-6 Tix` — drops player camera to roll height (`0.48m`), slows movement (`4.0 m/s`), disables jump, renders avatar as rolling head.
   - Missing body parts persist across days until bought back!
3. **Basketball Court**:
   - Charge-throw basketball (hold LMB up to `1.1s` → launch `7.5..19.5 m/s`), hoop rim trigger sensor (`hoops_scored` counter + swish SFX + sparkle toast), floating orange finder beacon above loose ball, and physical **Ball Return Button** on hoop pole.
4. **Baseball Bat & Test Buddy**:
   - Swing equipped bat on LMB (`0.45s` cooldown) to whack a physical multi-part **Test Buddy** dummy (impulse knockback + tumbling reset) or launch the basketball.
5. **Wardrobe & Cosmetics**:
   - Buy & equip Hats (`none`, `cap_red` 2t, `top_hat` 4t, `shark_fin` 5t, `crown` 6t + existing `beanie`), Outfits/Body Colors (free base palette + ticket outfits), and Accessories (`none`, `shades` 2t, `gold_chain` 3t, `party_glasses` 4t).
6. **Loan Shark Phone & Daily Challenges**:
   - 8 floor-gated challenges (`big_bet`, `win_streak`, `duck_winner`, `all_in_win`, `item_user`, `plinko_edge`, `crash_2x`, `dragon_3`), rerollable for `1 Ticket`, tracked live in `GameState` on bet/item outcomes to award bonus Tickets immediately.
7. **Elevator Sketchy Guy**:
   - Interacting with Sketchy Guy inside `elevator.tscn` sends `collect_sketchy` request: delivers all `purchased_for_elevator` items into player inventory (active items appear on hotbar, passive items activate automatically).
8. **Punishment Sequence**:
   - Triggered when `bank < quota` or `bank == 0` (bankrupt) at day end. Displays dramatic red pulsing Shark Execution overlay with red vignette/camera shake, punishment SFX, per-player stats table, and Host-authoritative **Restart Run** button.
9. **Day 13 Apex Penthouse (`game/scenes/day13_penthouse.tscn`)**:
   - Reached automatically after clearing Day 12 (when `endless_mode == false`). No casino tables!
   - Marble hall with red velvet carpet runner, golden banner (`DAY 13 — THE FINAL CHOICE`), **Giant Emerald & Gold Pay Off Debt ATM** (`$14,000,000` → Ending 1: *Debt Paid!*), and **Double-or-Nothing Coin Flip Pedestal** (50/50 seeded flip → Ending 2: *You Own Paradise!* / Ending 3: *Shark Bait Forever!*).

---

## 6. Collision-Free Wave 2 File Ownership Matrix & Architecture Contracts

### 6.1 Architectural Decoupling Strategy (Why Zero Collisions Are Guaranteed)
In Phase 1, `machine_base.gd` and `net.gd` had monolithic `match game_type:` blocks. In Wave 2:
- **Each machine gets its own dedicated logic file** (`game/logic/<game_id>.gd`) and **controller subclass** (`game/machines/controllers/<game_id>_controller.gd` extending `CasinoMachine`).
- **Workers 1, 2, 3, and 4 execute in parallel** and NEVER touch shared hub files (`config.gd`, `game_state.gd`, `net.gd`, `machine_base.gd`, `hud.gd`, `strings.csv`, `build_all.py`, `lobby.gd`, `elevator.gd`, `casino_floor.gd`).
- Each parallel worker writes its new localization keys into its own CSV fragment (`docs/strings_*.csv`) and its own standalone unit test script (`game/tests/test_*.gd`).
- **Worker 5 (Integration)** exclusively owns all shared hub files, merges CSV fragments, wires the controller/logic registries, connects UI modals, runs `build_all.py` + `subset_fonts.py` + `gen_fixtures.mjs`, and runs full Godot headless tests + Web export.

### 6.2 Strict File Ownership Table

| Worker | Exclusive Files Owned (READ-WRITE) | Must NOT Touch |
| :--- | :--- | :--- |
| **Worker 1: Character & Viewmodel Artist** | • `art/blender/m_puppet.py`<br>• `art/blender/m_hands.py`<br>• `art/blender/m_cosmetics.py` *(new: `hat_shark_fin.glb`, `hat_crown.glb`, `acc_shades.glb`, `acc_gold_chain.glb`, `acc_party_glasses.glb`, `eyepatch.glb`)*<br>• `game/characters/puppet.gd`<br>• `game/player/viewmodel_hands.gd`<br>• Output GLBs: `puppet.glb`, `hands_fp.glb`, `hat_*.glb`, `acc_*.glb`, `eyepatch.glb` | `build_all.py`, `player.gd`, `hud.gd`, `game_state.gd`, `net.gd`, `strings.csv`, any machine files |
| **Worker 2: Floor 1 Fidelity + Floor 2 Machines** | • `art/blender/m_roulette.py`<br>• `art/blender/m_machines_f1.py`<br>• `art/blender/m_machines_f2.py` *(new: `penguin_cross.glb`, `crash.glb`, `hilo.glb`, `keno.glb`, `plinko.glb`, `money_wheel.glb`, plus `playing_card.glb`, `chip_stack.glb`)*<br>• `game/logic/{roulette,wheel_of_fortune,duck_race,blackjack,slots,street_craps}.gd`<br>• `game/logic/{penguin_cross,crash,hilo,keno,plinko,money_wheel}.gd` *(new)*<br>• `game/machines/controllers/{roulette,wheel_of_fortune,duck_race,blackjack,slots,street_craps}_controller.gd` *(new)*<br>• `game/machines/controllers/{penguin_cross,crash,hilo,keno,plinko,money_wheel}_controller.gd` *(new)*<br>• `docs/strings_f1_f2.csv` *(new fragment)*<br>• `game/tests/test_f2_logic.gd` *(new)* | `build_all.py`, `machine_base.gd`, `net.gd`, `config.gd`, `casino_floor.gd`, `strings.csv`, any Floor 3/4 or Lobby/Item files |
| **Worker 3: Floor 3 & Floor 4 Machines** | • `art/blender/m_machines_f3.py` *(new: `dragon_tower.glb`, `poker_1p.glb`, `mine_sweeper.glb`, `baccarat.glb`)*<br>• `game/logic/{dragon_tower,poker_1p,mine_sweeper,baccarat}.gd` *(new)*<br>• `game/machines/controllers/{dragon_tower,poker_1p,mine_sweeper,baccarat}_controller.gd` *(new)*<br>• `game/core/floor_themes.gd` *(new: Floors 1–4 carpet shaders, wall/ambient/fog/light palettes, Floor 1–4 table pools)*<br>• `docs/strings_f3_f4.csv` *(new fragment)*<br>• `game/tests/test_f3_logic.gd` *(new)* | `build_all.py`, `machine_base.gd`, `net.gd`, `config.gd`, `layout.gd`, `casino_floor.gd`, `strings.csv`, any Floor 1/2 or Lobby/Item files |
| **Worker 4: Items, Lobby Flows, Elevator Sketchy Guy, Punishment & Day 13 Penthouse** | • `art/blender/m_items.py` *(new: all 15 `item_*.glb` models)*<br>• `art/blender/m_lobby_props.py` *(upgraded `item_trailer.glb` with shelf/crate/BUY/REROLL anchors, `test_buddy.glb`, `cardboard_box.glb`, `hot_tub.glb`, `plushie.glb`)*<br>• `art/blender/m_day13.py` *(new: `day13_atm.glb`, `day13_coin_pedestal.glb`)*<br>• `game/systems/item_registry.gd` *(new: 15 items + tuning + body part defs)*<br>• `game/systems/item_manager.gd` *(new: all 15 item effects, bet modifiers, 3D Holy Statue/Mic auras, Drink wobble, Time Machine snapshots)*<br>• `game/systems/body_part_effects.gd` *(new: Eye blackout, Mouth mute, Body roll helper)*<br>• `game/scenes/lobby_props_controller.gd` *(new: Item Trailer physical shelf/box/BUY/REROLL, Basketball hoop sensor/beacon/return, Bat/Test Buddy ragdoll)*<br>• `game/scenes/day13_penthouse.gd` + `day13_penthouse.tscn` *(new)*<br>• `game/scenes/punishment_overlay.gd` *(new)*<br>• `docs/strings_items_lobby.csv` *(new fragment)*<br>• `game/tests/test_items_and_flows.gd` *(new)* | `build_all.py`, `config.gd`, `game_state.gd`, `net.gd`, `lobby.gd`, `elevator.gd`, `casino_floor.gd`, `hud.gd`, `player.gd`, `strings.csv`, any machine files |
| **Worker 5: Integration & Shared Wiring** *(runs after Workers 1–4)* | • `art/blender/build_all.py`<br>• `art/tools/make_sfx.py`, `art/tools/gen_fixtures.mjs`, `art/tools/subset_fonts.py`<br>• `game/autoload/{config,game_state,net,audio,debug_bridge}.gd`<br>• `game/core/layout.gd`<br>• `game/machines/{machine_base,keypad,bet_button,interact_proxy}.gd`<br>• `game/player/player.gd`<br>• `game/scenes/{lobby,elevator,casino_floor,main_menu}.gd`<br>• `game/ui/hud.gd`<br>• `game/lang/strings.csv`<br>• `game/tests/run_tests.gd` | Does not rewrite machine internals or Blender art unless fixing integration interface bugs |

---

### 6.3 Shared Interface Contracts (For Parallel Workers 1–4)

All parallel workers MUST adhere to these exact conventions so Worker 5 wires them with zero friction:

#### A. Blender Model Anchor Naming Contract
Every machine `.glb` MUST export these empties at root (Blender `-Y` = front facing player, `+Z` = up):
- `KeypadAnchor` (floor `z=0`, right side of machine)
- `BetButtonAnchor` (floor `z=0`, front-right of machine)
- `SignAnchor` (marquee front face center)
- Optional `DealerAnchor` (floor `z=0`, rear center for Roulette, Blackjack, Baccarat)
- Moving parts & interactables use exact PascalCase names (`WheelRotor`, `Clapper`, `Reel_0..2`, `LeverPivot`, `Die_0..1`, `PointPuck`, `Choice_*`, `Action_*`, `Tile_*`, `Card_*`, `Hold_*`, `SliderDisc`, `SliderTrack`, `NudgeDown`, `NudgeUp`, `PlinkoBall`, `Rocket`, `Penguin`, `Floe_0..5`).
- Emissive materials end with `_Emit` so `post_import.gd` enables emission automatically.

#### B. Machine Controller Subclass Contract (`game/machines/controllers/<game>_controller.gd`)
Each controller extends `CasinoMachine` and overrides ONLY these virtual hooks (Worker 5 adds them to `machine_base.gd`):
```gdscript
# Virtual hooks implemented by each <game>_controller.gd:
func _get_model_path() -> String
func _get_action_key() -> String          # e.g. "btn.spin", "btn.launch", "btn.drop"
func _requires_choice() -> bool           # true for roulette, duck_race, street_craps, keno, money_wheel, baccarat; false for wof, blackjack, slots, penguin_cross, crash, hilo(defaults 50/high), plinko(defaults MED), dragon_tower(defaults medium), poker_1p, mine_sweeper(defaults 5)
func _wire_controls() -> void             # attach InteractProxy + labels + initial highlights
func _on_choice_updated(new_choice: Variant) -> void
func _on_round_started(outcome: Dictionary) -> void
func _on_round_stepped(step_data: Dictionary) -> void
func _on_round_ended(outcome: Dictionary) -> void
func _update_animation(delta: float) -> void
func _on_retranslate() -> void
```
- **Performance rule**: Controllers MUST apply `cast_shadow = SHADOW_CASTING_SETTING_OFF` and `visibility_range_end <= 12.0` on any dynamically spawned meshes (cards, chips, balls, tiles).

#### C. Pure Logic Contract (`game/logic/<game>.gd`)
- Pure `RefCounted` class (`class_name <Game>Logic`), deterministic via `SeededRNG` ONLY (never call `randi()`/`randf()`).
- Single-shot games expose `static func resolve(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary` returning at least `{"payout": int, "mult": float, "won": bool, ...visual_fields}`.
- Multi-step games expose:
  * `static func start_round(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary` (returns `{ "state": Dictionary, "public_init": Dictionary, "auto_settle": bool, "outcome": Dictionary }`)
  * `static func step_round(state: Dictionary, action: String, payload: Dictionary, rng: SeededRNG) -> Dictionary` (returns `{ "state": Dictionary, "step_data": Dictionary, "finished": bool, "outcome": Dictionary, "extra_wager": int }`)
- This allows `net.gd` to drive ALL 16 games cleanly with zero per-game boilerplate!

#### D. Character & Viewmodel Contract (Worker 1 → Worker 4 & 5)
- `PuppetAvatar` exposes:
  * `apply_cosmetics(body_color: Color, hat_id: String, outfit_id: String, accessory_id: String) -> void`
  * `set_body_parts(has_eye: bool, has_mouth: bool, has_body: bool) -> void`
  * `set_talking(level: float) -> void`
- `ViewmodelHands` exposes:
  * `set_held_item(item_id: String, visual_scene_path: String = "") -> void` (supports `"basketball"`, `"bat"`, and all 15 `"item_*"` IDs)
  * `trigger_poke() -> void`
  * `trigger_swing() -> void` (bat swing)
  * `trigger_use_item() -> void`
  * `set_skin_color(col: Color) -> void` (syncs first-person hand color with Wardrobe puppet color!)

#### E. Localization Fragment Contract (`docs/strings_*.csv`)
- Columns: `key,en,zh_CN` (no header needed when merging, or standard `key,en,zh_CN` header).
- **MANDATORY**: `zh_CN` MUST NOT contain ANY 2+ consecutive ASCII letters (`[A-Za-z]{2,}`), or `run_tests.gd` will fail! (e.g., use `二十一点`, `扑克`, `宾果`, `推币机`, `高/低`, `火箭` — never `Blackjack`, `HiLo`, `Plinko`, `Keno`, `Crash`, `VIP`, `ATM`, `ALL IN` in `zh_CN`!).
