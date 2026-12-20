# Shark's Paradise — Project Rules & Complete Engineering Handoff

This repository contains **Shark's Paradise (鲨鱼天堂)** — a 1–6 player first-person 3D co-op casino game (room-code WebRTC multiplayer, no accounts or email login), hosted on GitHub Pages and engineered to work across desktop browsers, Chromebooks, and AP-isolated networks.

---

## 1. Non-Negotiable Engineering & Workflow Constraints

1. **Workspace & Hosting Policy**:
   - Repo root: `C:\Users\xiaos\Documents\※Game\sharks-paradise` (GitHub remote `https://github.com/joexiaoshenjing27/sharks-paradise`, branch `main`).
   - Live URL: `https://joexiaoshenjing27.github.io/sharks-paradise/` (auto-deployed on push to `main` via `.github/workflows/pages.yml`).
   - **GitHub Pages ONLY for frontend**: Chromebook/school networks block Netlify/Vercel/Cloudflare Pages game domains, while GitHub Pages works. Never migrate the frontend off GitHub Pages (keep only the standalone Cloudflare Realtime TURN relay Worker endpoint).
   - Keep `legacy/` untouched as an archive.
2. **NO `/swarm`**: Never start or use `/swarm`. Perform all edits directly.
3. **Mandatory Self-Playtest After Every Change**:
   - After every code/asset edit, MUST run:
     1. Godot unit test suite (`res://tests/run_tests.gd`)
     2. 16-machine raycast + bet + settlement audit (`res://tests/audit_all_machines.gd`)
     3. Local Web export (`build/web/index.html`)
     4. Real headless Chrome WebGL2 playtest (via Node.js CDP + `window.spDebug`) verifying the new/fixed behavior AND `0` console errors.
   - Only commit, push to `main`, and verify GitHub Pages deployment after all tests pass.
4. **Use `geminidock` When Helpful**: Offload pure design/research/architecture reasoning to `geminidock` (when enabled) to conserve primary quota; execute all local file edits, Godot/Chrome tests, and git operations directly.
5. **Visual Style Lock**: Strictly preserve the original **low-poly beveled flat-shaded cartoon** aesthetic (stylized legless bean puppets, beveled chunky cabinets, vibrant colors). Never switch to realistic PBR and never use crude plain boxes.
6. **Communication**: Reply concisely in **Simplified Chinese** with clickable `file://` links.

---

## 2. Locked Tech Stack & Local Tooling Paths

- **Game Engine**: **Godot `4.8-stable`** (WebGL2 Compatibility renderer, `web_nothreads` export preset for GitHub Pages)
  - Local binary: `C:\Users\xiaos\Tools\godot\Godot_v4.8-stable_win64_console.exe`
  - Version file: `game/GODOT_VERSION`
- **3D Modeling Pipeline**: **Blender `4.5.9 LTS`** procedural Python scripts in `art/blender/` (master builder: `art/blender/build_all.py`) exporting `.glb` files to `game/assets/models/`
- **Headless Browser Verification**: `C:\Program Files\Google\Chrome\Application\chrome.exe` (`--headless=new --use-gl=angle --use-angle=swiftshader`)
- **Chinese Font Subsetter**: `python art/tools/subset_fonts.py` -> rebuilds `game/assets/fonts/NotoSansSC-Black-Subset.ttf`

---

## 3. Repository & Module Map

```text
sharks-paradise/
├── AGENTS.md                            # This file (auto-loaded project rules & handoff)
├── .github/workflows/pages.yml          # Auto-builds Godot Web & deploys to GitHub Pages
├── art/
│   ├── blender/                         # Procedural Blender builders -> game/assets/models/*.glb
│   │   ├── build_all.py                 # Rebuild all .glb assets
│   │   ├── lib.py                       # Materials, bevels, anchor helpers
│   │   ├── m_puppet.py                  # Original legless rounded bean puppet avatar
│   │   ├── m_hands.py                   # Compact high-segment smooth rounded first-person hands
│   │   ├── m_keypad.py                  # Unified physical 3D BetKeypad & BetButton
│   │   ├── m_roulette.py                # Separated wheel + player-tilted betting board + visible ball-in-pocket
│   │   ├── m_machines_f1.py / f2.py / f3.py  # All 16 machines (ergonomic lowered table heights)
│   │   ├── m_items.py                   # Individual 3D models for all 15 items
│   │   ├── m_cosmetics.py               # Hats, outfits, face/neck accessories
│   │   ├── m_lobby_props.py             # Item Trailer, CheckoutBox, Phone, Shredder, Wardrobe, Basketball Court, Bat, Test Dummy
│   │   ├── m_limo.py                    # Limo with animated door & 6 interior seats
│   │   └── m_day13.py                   # Day 13 Debt Payoff ATM & Coin
│   └── tools/
│       ├── subset_fonts.py              # Rebuilds NotoSansSC-Black-Subset.ttf from CSV + scripts
│       ├── make_sfx.py                  # Procedural WAV SFX generator
│       └── gen_fixtures.mjs             # Deterministic RNG fixtures
├── build/web/                           # Local Web export for Chrome testing
├── legacy/                              # Archived Three.js build (do not remove)
└── game/                                # Godot 4.8 project root
    ├── project.godot / export_presets.cfg
    ├── lang/strings.csv                 # Bilingual en / zh_CN table (443 keys)
    ├── autoload/
    │   ├── config.gd                    # Version 3.1.0, rules, difficulties, challenges, cosmetics, NET/MQTT/TURN/STUN
    │   ├── game_state.gd                # Host-authoritative state, dynamic quota, dynamic min/max limits, save/load, player name
    │   ├── net.gd                       # Host-authoritative protocol (MQTT-WSS + WebRTC + Cloudflare TURN 443, cutscenes, elevator, pit)
    │   ├── i18n.gd                      # Real-time en / zh_CN switching
    │   ├── audio.gd                     # SFX player
    │   └── debug_bridge.gd              # Exposes window.spDebug(cmd, json) for automated Chrome playtesting
    ├── core/
    │   ├── seeded_rng.gd                # Deterministic SeededRNG
    │   ├── money_fmt.gd                 # Compact & full currency formatting
    │   ├── floor_themes.gd              # 4 floor themes, carpet shader, bright even lighting parameters
    │   ├── layout.gd                    # Seeded back-to-back hall layout scaled by player count
    │   ├── collider_util.gd             # Layer-separated colliders (Layer 1/2/3/4)
    │   ├── limo_vehicle.gd              # Door animation, 6 seats, fade overlay (_fade_layer.layer = 5)
    │   └── save_manager.gd              # Multi-slot + auto-save (Web localStorage + user://) & persistent player name
    ├── player/
    │   ├── player.gd / player.tscn      # First-person controller (calibrated eye height, body collider, E interact, Q shop drop / ball charge-throw, bat hit)
    │   └── viewmodel_hands.gd           # First-person hands with per-item grips
    ├── characters/
    │   └── puppet.gd / puppet.tscn      # Legless bean puppet (unique color, cosmetics, missing parts, collider, knockdown)
    ├── machines/
    │   ├── interact_proxy.gd            # Layer 3 physical interaction proxy
    │   ├── keypad.gd                    # Unified 3D BetKeypad (direct red-digit editing, C, 000, MIN/1/4/1/2/ALL-IN)
    │   ├── bet_button.gd                # Physical start/spin/deal/drop button
    │   ├── machine_base.gd              # Shared machine base (dynamic min/max sync, Taser, Golden Chip, floating PnL)
    │   └── controllers/<16>_controller.gd
    ├── logic/<16>.gd                    # Pure deterministic logic for all 16 games
    ├── systems/
    │   ├── item_registry.gd             # 15 active/passive item definitions
    │   ├── item_manager.gd              # Item effects (Taser ~5x max bet, Golden Chip, Reels, Time Machine, Quota Gun, etc.)
    │   ├── body_part_effects.gd         # Body Shredder effects (eye blackout, mouth mute, bodyless roll)
    │   └── lobby_props_controller.gd    # Shop (E pick -> Q drop in CheckoutBox -> Buy), Basketball, Bat, Dummy, Sketchy Guy
    ├── scenes/
    │   ├── main_menu.tscn / .gd         # Solo, Host, Join, Load Save, Name input
    │   ├── lobby.tscn / .gd             # Airtight perimeter + void failsafe, Phone, Trailer, Shredder, Wardrobe, Court, Limo
    │   ├── casino_entrance.tscn / .gd   # Limo arrival -> front doors -> elevator; return_early / return_timeout -> board limo
    │   ├── elevator.tscn / .gd          # Modes: "up" (Sketchy Guy + floor pick), "switch" (quota unmet: floor switch only), "down" (quota met: early exit)
    │   ├── casino_floor.tscn / .gd      # Bright 3x3 OmniLights + FillLight + neon trim, back-to-back machines, dynamic exit door
    │   ├── burial_pit.tscn / .gd        # Quota-failed pit (all players must jump in to reset to Day 1; _end_overlay.layer = 8)
    │   └── day13_penthouse.tscn / .gd   # Day 13 ($14M Pay Off Debt ATM or 50/50 Double-or-Nothing Coin Flip)
    ├── ui/
    │   ├── hud.tscn / .gd               # GameHUD (layer = 10: timer, bank/quota, tickets, hotbar, throw-charge bar, F3 debug, Tab scoreboard, modals)
    │   └── fonts.gd / theme_builder.gd / punishment_overlay.gd
    └── tests/
        ├── run_tests.gd                 # Full unit test suite
        └── audit_all_machines.gd        # 16-machine raycast + bet + settlement audit
```

---

## 4. Gameplay Systems, User Rules & Recent Changes

### 4.1 Complete Cutscenes & Day Loop
1. **Lobby (`lobby`)**:
   - Answer Loan Shark Phone -> Limo door opens.
   - **Item Trailer Shop**: Press **`E`** to pick item off shelf -> move near/aim at Checkout Box and press **`Q`** to place it inside -> click **Buy** button to deduct Tickets and queue for Sketchy Guy in the Elevator.
   - **Basketball**: Press **`E`** to pick up -> **hold `Q` to charge** (HUD charge bar below crosshair over `1.15s`) -> **release `Q` to throw** (~`7 m/s` tap to ~`19.4 m/s` full charge).
   - **Baseball Bat**: Swing to knock down other players (and Test Dummy).
   - **Limo**: All players must sit inside the limo seats before departing to `casino_entrance`.
2. **Casino Entrance (`casino_entrance`)**: Exit limo -> enter front doors -> `elevator`.
3. **Elevator (`elevator`)**:
   - `"up"` mode: Collect lobby purchases from Sketchy Guy, select Floor 1–4 on wall panel, press door button -> `casino`.
   - **`"switch"` mode (Quota-Unmet Rule)**: If `bank < quota`, the casino floor exit door glows cyan (`Elevator (Switch Floor)`) and enters the elevator in `"switch"` mode. Players **cannot leave early** (dimmed red locked button explains rule; host authority blocks `elevator_to_entrance`) and can **only switch between Floors 1–4**. Returning to casino calls `GameState.enter_casino(true)` which **preserves `timer_remaining`, `day_start_bank`, daily stats, and active day effects**.
   - `"down"` mode: Once `bank >= quota`, the casino exit door glows green (`Cash Out Early`), allowing players to take the elevator down to `casino_entrance` and board the return limo.
4. **Casino Floor (`casino`)**:
   - **Dynamic Daily Quota**: `GameState._compute_quota_for_day(day, prev_bank)` computes each day's quota from the previous day's ending balance + daily growth rate + difficulty multiplier (never fixed).
   - **Dynamic Bet Limits**: `GameState.compute_bet_limits_for_quota(quota, floor_num)` derives `min_bet` (~4% of quota) and `max_bet` (~80% of quota) with clean rounding and floor multipliers (`1.0x / 1.25x / 1.5x / 2.0x`), preserving Taser (~5x max bet). Synced across keypads, bet validation, machine resets, and elevator floor signs.
   - **Bright Even Lighting**: Lifted ambient/surface colors, low fog (`0.0022–0.0025`), primary `Sun` + opposite non-shadow `FillLight`, full-hall `3x3` non-shadow ceiling `OmniLight3D` grid, and emissive upper-wall neon strips across all 4 floors.
   - **Timeout**: When the 5-minute countdown expires, teleport to `casino_entrance` (`return_timeout`) to board the limo.
5. **Settlement / Burial Pit**:
   - Boarding return limo with `bank >= quota` -> `summary` modal (`LimoVehicle.clear_fade()` + `layer = 5` prevents black screen over `GameHUD` `layer = 10`).
   - Boarding return limo with `bank < quota` -> `burial_pit`; **all players must jump into the pit** before resetting to Day 1.
6. **Day 13 (`day13`)**: `$14,000,000` Debt Payoff ATM or 50/50 Double-or-Nothing Coin Flip.

### 4.2 16 Machines & Unified 3D Keypad
- **Floor 1**: `roulette` (separated wheel + player-tilted bet board + visible ball-in-pocket), `wheel_of_fortune` (direct landed multiplier incl. 0.1x/0.5x), `duck_race`, `blackjack`, `slots` (upright icons), `street_craps`
- **Floor 2**: `penguin_cross`, `crash`, `hilo` (linear slider with ratio-linked odds), `keno`, `plinko`, `money_wheel`
- **Floor 3**: `dragon_tower`, `poker_1p`, `mine_sweeper`, `baccarat` (+ seeded extras from F1–F2)
- **Floor 4**: Seeded mix from all 16 games
- **Layout**: Identical machines placed **back-to-back**; scaled by player count $N$ ($\ge \max(2, \lceil N/2 \rceil)$ per game, total $\ge \max(12, 2N+4)$).
- **Unified Keypad (`keypad.gd`)**: No player reservation/lock; typing digits directly updates the red bet readout; includes `C`, `000`, and `MIN` / `1/4` / `1/2` / `ALL-IN`; hovering keypad never blocks WASD movement or camera look; ESC menu disables world interaction keys.

### 4.3 Multiplayer, Saves & Identity
- **Host-Authoritative**: Only `GameState.is_authority() == true` mutates shared state (`assert_authority()` guard).
- **AP-Isolation Ready Networking**:
  - Bidirectional MQTT-over-WSS signaling (`wss://broker.hivemq.com:8884/mqtt` + `wss://broker.emqx.io:8084/mqtt` failover)
  - Cloudflare Realtime TURN 443 relay: `https://sp-turn-relay.joexiaoshenjing.workers.dev/api/turn` (fallback to public STUN)
  - Unique per-player colors, player collision capsules, calibrated eye height, 15 Hz interpolated poses (`100ms` buffer), 2s heartbeat, 2s checksum desync detector, 5s resync snapshot, `F3` debug overlay, `Tab` per-player PnL scoreboard.
- **Saves & Names**: Multi-slot + auto-save (`localStorage` on Web, `user://` native); random-serial default player name persisted once customized.

---

## 5. Critical Engineering Gotchas

1. **Collision Layer Separation (`collider_util.gd`)**:
   - Layer 1 (`1`): Terrain, walls, perimeter fences
   - Layer 2 (`2`): Player capsules
   - Layer 3 (`4`): `InteractProxy` areas (player raycast uses `mask = 1 | 4`)
   - Layer 4 (`8`): Machine cabinets & props (**NEVER place on Layer 1** or they occlude `InteractRay`!)
2. **CanvasLayer Ordering**:
   - `GameHUD` = `layer 10`; `LimoVehicle._fade_layer` = `layer 5`; `BurialPit._end_overlay` = `layer 8`. Never place a fullscreen fade above `layer 10`.
3. **Locating `InteractProxy`**: Detect via `child is InteractProxy` (node name is not guaranteed to be `"InteractProxy"`).
4. **GDScript Strict Typing**: Cast `get_tree().current_scene as Node3D` before `.get_world_3d()`; type `var hit: Dictionary = space.intersect_ray(q)`.
5. **i18n CSV & Font Subsetting**:
   - `zh_CN` must remain **100% pure Simplified Chinese** (no `[A-Za-z]{2,}`; enforced by `run_tests.gd`).
   - Quote English CSV fields containing commas `"..."`.
   - Always run `python art/tools/subset_fonts.py` + `godot --headless --path game --import` after adding Chinese text to `strings.csv`.

---

## 6. Standard Dev, Test & Deploy Commands (Windows PowerShell)

```powershell
Set-Location "C:\Users\xiaos\Documents\※Game\sharks-paradise"

# 1. After editing strings.csv (Chinese) or Blender .glb assets:
python art/tools/subset_fonts.py
C:\Users\xiaos\Tools\godot\Godot_v4.8-stable_win64_console.exe --headless --path game --import

# 2. Optional: rebuild Blender models if art/blender/*.py changed:
# blender --background --python art/blender/build_all.py

# 3. Required Godot tests + 16-machine audit:
C:\Users\xiaos\Tools\godot\Godot_v4.8-stable_win64_console.exe --headless --path game --script res://tests/run_tests.gd
C:\Users\xiaos\Tools\godot\Godot_v4.8-stable_win64_console.exe --headless --path game --script res://tests/audit_all_machines.gd

# 4. Export Web build & playtest in real headless Chrome (0 console errors):
C:\Users\xiaos\Tools\godot\Godot_v4.8-stable_win64_console.exe --headless --path game --export-release "Web" "C:\Users\xiaos\Documents\※Game\sharks-paradise\build\web\index.html"

# 5. Commit, push to main, and watch GitHub Pages deployment:
git add <files>
git commit -m "feat/fix: ..."
git push origin main
gh run watch (gh run list --workflow pages.yml --limit 1 --json databaseId --jq '.[0].databaseId') --exit-status
```
