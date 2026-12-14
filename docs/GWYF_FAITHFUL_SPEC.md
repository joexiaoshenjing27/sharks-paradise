# Shark's Paradise — Faithful *Gamble With Your Friends* Systems & Machines Specification

> **Purpose:** Single source of truth for Wave 2+ implementation in **Godot 4.8 + Blender** (Web & Desktop). Cross-references the original Steam game ***Gamble With Your Friends*** (Team GWYF / SkyBrave, published by TENSTACK), our Three.js `legacy/` prototype, and the current Godot Phase 1 baseline.
>
> **Art Direction:** Low-poly beveled flat-shaded cartoon diorama style (matching *Gamble With Your Friends*). Chunky chamfered silhouettes (`bevel_ratio 0.06–0.20`), warm/vibrant matte-cartoon palette with restrained gold/chrome accents and emissive neon strips, zero photorealistic PBR noise, strict performance budget (`drawCalls <= 350`, `primitives <= 400,000` at 60 fps on WebGL2/Compatibility).

---

## 1. Core Gameplay Pillar & Universal Machine Interaction Grammar

### 1.1 The Core Loop ("Casino Crawler")
- **1–6 Player Co-op, One Shared Bank Account:** All players draw from and deposit into a single collective cash pool (`bank`) and Ticket wallet (`tickets`). Individual bets still track per-player daily & run P&L (`player_stats`) for the scoreboard and settlement highlights.
- **12-Day Escalating Debt Campaign + Day 13 Climax:** Players climb **4 Casino Floors** (3 days per floor, Days 1–12) inside **Jeff Booth's Paradise**, meeting a strict **5-minute (300s) host-authoritative quota** each day.
  - **Quota Met (`bank >= quota && bank > 0`):** Enter **Settlement Summary**, earn base + excess Tickets, carry `50%` of excess cash into the next day's quota calculation, and return to the Neighborhood Lobby for the next day.
  - **Quota Missed (`bank < quota` or `bank == 0` when timer hits 0 or early exit):** Enter **Punishment Sequence** (execution / shark bait) → run reset.
  - **Day 13 (`day == 13`, non-Endless):** Skip gambling tables and enter the **Apex Penthouse** for the final choice: pay `$14,000,000` at the Debt ATM (Safe Ending) or risk everything on the 50/50 **Double-or-Nothing Coin Flip**.

### 1.2 Universal Diegetic Machine Controls (Zero Modal Menus for Gambling)
Every gambling machine is played 100% physically in 3D with zero 2D pop-up betting windows and **no machine reservation lock**:
1. **Unified Physical Bet Keypad (`KeypadAnchor`, right side of machine, ~1.02 m high, tilted `-25°` toward player):**
   - **Left 4×3 Cushion Numpad:** `1–9`, red `C` (clear to `$0`), `0`, `000` (`×1,000`).
   - **Center Recessed CRT Screen:** Displays machine name `#copy`, `MIN` / `MAX` (turns cyan `MAX⚡` when Tased), giant glowing red `$AMOUNT` (turns gold when `Golden Chip` is armed), active choice hint, and 2.4 s status/error strip.
   - **Right 4×1 Amber Preset Keys:** `MIN`, `1/4` (25% of bank), `1/2` (50% of bank), `ALL IN` (100% of bank clamped to table max).
   - **Live Persistent `saved_bet`:** Each machine owns one host-authoritative `saved_bet` (defaults to floor `min_bet` at start of each day). Typing updates a draft (15 s timeout or auto-confirmed on pressing Start/Bet) or commits immediately via host RPC, clamping to `[min_bet, effective_max_bet]` on commit.
   - **Item Target:** Aiming a held **Taser** or **Golden Chip** at the keypad screen applies that item directly to this machine.
2. **On-Machine Choice Controls (`Choice_*`):**
   - Machines that require a pre-round pick (Roulette felt spots, Duck Race lane buttons, Street Craps zones, HiLo slider puck + Low/High buttons, Keno 1–20 tiles, Plinko risk buttons, Money Wheel color buttons, Dragon Tower difficulty buttons, Mine Sweeper mine-count buttons, Baccarat Player/Tie/Banker zones) store their `choice` persistently on the machine and sync via `req_set_choice`.
   - Pressing Start without a valid choice rejects with keypad error `"Pick a choice on the machine first"`.
   - Machines with no pre-round choice (`wheel_of_fortune`, `blackjack`, `slots`, `penguin_cross`, `crash`, `poker_1p`) allow pressing Start immediately.
3. **Dedicated Physical Start/Bet Button (`BetButtonAnchor`, front-right pedestal, ~0.93 m high, tilted `-28°`):**
   - Displays localized verb (`SPIN` / `DEAL` / `START` / `DROP` / `ROLL`) + current `$saved_bet`.
   - Pressing deducts `saved_bet` once (or `$0` if `Golden Chip` is armed), locks the button (dimmed & silent while `PLAYING` / `RESOLVING`), and credits the resulting round P&L to the player who pressed it.
   - Machines with tactile handles (`wheel_of_fortune`, `money_wheel`, `slots`) also allow clicking/dragging the handle as an equivalent Start trigger.
4. **In-Round Action Controls (`Action_*`):**
   - Interactive multi-step machines expose physical 3D buttons/tiles usable by **any nearby teammate** (co-op chaos!): Blackjack (`HIT` / `STAND` / `DOUBLE`), Street Craps (`ROLL` during Point phase), Penguin Cross (`HOP` / `CASH OUT`), Crash (`EJECT / CASH OUT`), Dragon Tower (row stone tiles + `CASH OUT`), 1P Poker (5 `HOLD` buttons/cards + `DRAW`), Mine Sweeper (25 tile plates + `CASH OUT`).
   - Round P&L always credits the original bettor (`credited_player_id`), except Blackjack `DOUBLE` which deducts a second `wager` from the shared bank and adds it to `credited_player_id`'s wager stats.
5. **Floating 3D Payout Popup:** On round end, spawn a rising billboarded `Label3D` above the machine (`"<PlayerName> +$1,200"` in green `#3EE06B` or `"<PlayerName> -$500"` in red `#FF4D4D`) lasting `1.8 s`.

### 1.3 Blender → Godot Machine Contract
- Coordinate conversion: Blender Z-up (`-Y` front) exports to Godot Y-up (`+Z` front).
- Required Empties on every machine `.glb`: `KeypadAnchor`, `BetButtonAnchor`, `SignAnchor` (and `DealerAnchor` for dealer tables).
- Performance rules for `machine_base.gd`: static meshes joined into 1–3 draw-call batches, `cast_shadow = OFF` on machine sub-parts, `visibility_range_end = 20.0` (12.0 m on small buttons/dice/balls, 5.5–11.0 m on keypad `Label3D`s).

---

## 2. All 16 Gambling Machines (Floors 1–4)

> **Summary Table of Floor Assignments & Mechanics**
>
> | Floor | # | Machine ID | Verb | Pre-Round Choice | In-Round Actions | Theoretical RTP |
> | :---: | :-: | :--- | :--- | :--- | :--- | :---: |
> | 1 | 1 | `roulette` | `SPIN` | Felt spot(s): 0–36, Red/Black, Odd/Even, Low/High, Dozens, Columns | None | `97.30%` |
> | 1 | 2 | `wheel_of_fortune` | `SPIN` | **None** (direct landed multiplier!) | None (or pull handle) | `96.67%` |
> | 1 | 3 | `duck_race` | `START` | Pick 1 of 4 Duck Lanes | None | `90.0%` (`3.6×`) / `96.25%` (`3.85×`) |
> | 1 | 4 | `blackjack` | `DEAL` | None | `HIT`, `STAND`, `DOUBLE` | `~99.4%` (basic strategy) |
> | 1 | 5 | `slots` | `SPIN` | None (or pull side lever) | None | See §2.5 reconciliation |
> | 1 | 6 | `street_craps` | `ROLL` | `PASS`, `DON'T PASS`, `FIELD`, `ANY 7` | `ROLL` (during Point phase) | `98.6%` (Pass) / `83.3%` (Any 7) |
> | 2 | 7 | `penguin_cross` | `START` | None | `HOP`, `CASH OUT` | `~96.5%` |
> | 2 | 8 | `crash` | `START` | None | `EJECT / CASH OUT` | `97.0%` |
> | 2 | 9 | `hilo` | `START` | Draggable Slider Disc (`5–95`, default `50:50`) + `LOW` / `HIGH` | None | `97.0%` |
> | 2 | 10 | `keno` | `DRAW` | Pick `1–5` numbers on `4×5` (`1–20`) grid | None | `~92–96%` |
> | 2 | 11 | `plinko` | `DROP` | Risk Mode (`LOW`, `MED`, `HIGH`) | None | `~96–98%` |
> | 2 | 12 | `money_wheel` | `SPIN` | Pick Color (`GREEN`, `BLUE`, `PURPLE`, `GOLD`) | None (or pull handle) | `~91.7–100%` |
> | 3 | 13 | `dragon_tower` | `START` | Difficulty (`EASY`, `MED`, `HARD`) | Pick tile in active row / `CASH OUT` | `~95–97%` |
> | 3 | 14 | `poker_1p` | `DEAL` | None | Toggle `HOLD` on cards + `DRAW` | `~95–99%` |
> | 3 | 15 | `mine_sweeper` | `START` | Mine Count (`3`, `5`, `10`) | Click tile (`0–24`) / `CASH OUT` | `97.0%` |
> | 3 | 16 | `baccarat` | `DEAL` | Pick `PLAYER`, `TIE`, or `BANKER` | None | `98.94%` (Banker) / `98.76%` (Player) / `85.6%` (Tie) |
> | 4 | — | **Floor 4 Mix** | — | Reuses all 16 games at Floor 4 limits (`$25,000 – $5,000,000`) | Same per game | Same per game |

---

### FLOOR 1 — Neon Boardwalk (`minBet: $50`, `maxBet: $1,000`)

#### 2.1 `roulette` — Roulette
- **Original GWYF & Faithful Rules:**
  - Single-zero European wheel (`37` pockets in authentic wheel sequence: `[0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]`).
  - Red numbers: `{1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36}`; `0` is Green; all others Black.
  - **Bet Types & Multipliers (inclusive of stake):**
    - Straight Up (`num:0` .. `num:36`): **`36×`**
    - Dozens (`dozen1` 1–12, `dozen2` 13–24, `dozen3` 25–36) & Columns (`col1`, `col2`, `col3`): **`3×`**
    - Even-Money (`red`, `black`, `even`, `odd`, `low` 1–18, `high` 19–36): **`2×`** (0 loses all outside bets).
  - **Controls:** Click felt spot(s) on the table to toggle/place chip markers (supports single-spot or multi-spot equal split of `saved_bet`), then press `SPIN`.
  - **Animations:**
    1. Dealer waves hand ("No more bets") & flicks ivory ball (`0.35 s`).
    2. Rotor spins counter-clockwise (`3–5` turns) while ball orbits clockwise (`7–9` turns) along upper track, drops onto diamond deflectors, hops across frets, and locks cleanly into the exact RNG pocket (`target_ball_angle_for_pocket(idx, wheel_rot_y) = (idx/37)*TAU - wheel_rot_y`, `~3.2 s`).
    3. Clear glass dolly moves onto winning number spot; dealer sweeps losing chips and slides winning chips toward player (`~1.0 s`).
- **3D Physical Model Spec (Low-Poly Beveled Cartoon):**
  - **Dimensions:** `2.4 m × 1.3 m × 0.90 m` oval mahogany table (`#5C3322`) with chunky dark pedestal legs (`#3B2016`), stitched padded rim, emerald felt (`#19874B`), gold marquee arch (`#F2BE38`) with dark purple sign header (`#1E162B`) + emissive gold neon strips (`#FFD23F`).
  - **Wheel Bowl (`-0.58 m` left):** `0.88 m` diameter mahogany bowl, gold rim, 8 small chrome diamond deflectors, separate `Rotor` node with **37 colored pocket wedges** (not 18!) + 4-arm gold turret + radial number ring texture (`0–36`), separate `BallPivot` with ivory faceted sphere (`#FFFDF7`).
  - **Felt Grid (`+0.15 m .. +1.05 m`):** Full readable grid (`0`, `1–36` in 12×3 cells or clean grouped outside pads + number pads — Phase 2 upgrade adds `dozen1–3`, `col1–3`, and `num:1–36` with crisp felt markings + 3D placed chip stacks), plus glass dolly & `DealerAnchor` puppet croupier.

#### 2.2 `wheel_of_fortune` — Wheel of Fortune
- **Original GWYF & Faithful Rules (CRITICAL USER REQUIREMENT):**
  - **Direct Multiplier Spin — NO multiplier selection before spinning!** Whatever wedge stops beneath the top 12-o'clock red clapper is your exact payout multiplier.
  - **24-Segment Wheel Distribution (Exact RTP = `23.2 / 24 = 96.67%`):**
    - `8×` (Gold `#EAB308`, dark text): **1 wedge** (index 0)
    - `4×` (Purple `#9333EA`, white text): **1 wedge** (index 12)
    - `2×` (Amber `#D97706`, white text): **2 wedges** (indices 7, 19)
    - `1.5×` (Emerald `#16A34A`, white text): **2 wedges** (indices 4, 16)
    - `0.5×` (Sky Blue `#0284C7`, white text, partial return): **7 wedges** (indices 2, 6, 10, 14, 17, 20, 22)
    - `0.1×` (Slate `#475569`, light text, partial return): **7 wedges** (indices 1, 5, 8, 11, 13, 18, 23)
    - `0×` (Dark Charcoal `#1E293B`, muted text, bust): **4 wedges** (indices 3, 9, 15, 21)
  - **Exact Wheel Order (indices `0..23`):**
    `[8x, 0.1x, 0.5x, 0x, 1.5x, 0.1x, 0.5x, 2x, 0.1x, 0x, 0.5x, 0.1x, 4x, 0.1x, 0.5x, 0x, 1.5x, 0.5x, 0.1x, 2x, 0.5x, 0x, 0.5x, 0.1x]`
  - **Controls:** Set bet on keypad → press `SPIN` button OR click/drag the physical red-and-gold **right-rim pull handle** downward (pull depth scales cosmetic extra revolutions `4–8`).
  - **Exact Landing Math & Animations:**
    - `target_wheel_z_for_segment(i) = PI/2 + (i + 0.5) * (TAU / 24)`.
    - Cubic-quartic deceleration (`1 - (1-u)^3.4`) over `4.1–5.5 s` with slight overshoot + `0.65 s` damped rock-back settle onto exact wedge.
    - **Spring-Physics Clapper:** Every time a rim peg passes 12 o'clock, deflect top clapper `-0.58 rad`, spring back (`k=220, c=18`), play crisp peg-tick tone.
    - **Result Flash:** 12-o'clock spotlight wedge & 24 outer chasing bulbs flash Gold (`#FACC15`) for profit (`>= 1.5×`), Cyan (`#38BDF8`) for partial return (`0.1×` / `0.5×`), Crimson (`#EF4444`) for `0×`.
- **3D Physical Model Spec:**
  - **Dimensions:** `1.85 m` wide × `2.60 m` tall × `1.05 m` deep upright carnival wheel stand.
  - **Cabinet:** Mahogany pedestal base (`#59301F`), gold trim (`#F5BE32`), twin walnut stanchions, front illuminated legend plaque showing the 7 multiplier pills (`0×` to `8×`).
  - **Wheel Rotor (`WheelRotor`, radius `0.80 m`):** Beveled gold outer bezel with **24 emissive chasing bulbs**, **high-contrast painted wheel face texture** with all 24 colored wedges AND bold multiplier text (`8×`, `4×`, `2×`, `1.5×`, `0.5×`, `0.1×`, `0×`) baked/mapped onto the face, **24 chrome rim pegs**, ornate faceted gold center hub.
  - **Moving Parts:** `WheelRotor` (spins around Godot Z), `ClapperPivot` (hinged red pointer at 12 o'clock), `PullHandle` (right rim red cylinder + gold ball, interactive & spring-returns).

#### 2.3 `duck_race` — Duck Race
- **Original GWYF & Faithful Rules:**
  - 4 rubber/cartoon ducks race across 4 parallel water lanes.
  - **Original GWYF Duck Names (Easter Egg Option):** *Faruk, Erlaf, Yarl, Jabin* (localized in `legacy/` as *Gold Duck / Crimson Duck / Cobalt Duck / Emerald Duck* — we can show color + name, e.g., `#1 Faruk (Gold)`, `#2 Erlaf (Crimson)`, `#3 Yarl (Cobalt)`, `#4 Jabin (Emerald)`).
  - **Payout:** Equal 25% win chance per duck. Legacy physical logic uses **`3.6×`** (90% RTP; `config.js` had `3.85×` = 96.25% RTP — **recommend `3.6×` to match Godot Phase 1 fixtures** or `3.85×` if buffing RTP; keep `3.6×` unless fixture updated).
  - **Controls:** Press one of 4 colored physical lane buttons (`Choice_0..3`) along the front rail → press `START`.
  - **Animations:**
    1. Hinged checkered **Starting Gate** flips up `90°` + quack chorus (`0.3 s`).
    2. **4.2 s Water Race:** Deterministic sinusoidal surge profiles (`evaluate_progress(profile, t)`) guarantee the RNG `winner_index` finishes at `t = 4.20 s` while other 3 ducks cross at `4.42–5.15 s`. Ducks bob vertically, flap wings, and trail expanding wake rings.
    3. **Photo-Finish Gantry Strobe:** Flash white strobe when winner breaks tape; winning duck hops in celebration, then all 4 glide back behind closed starting gate.
- **3D Physical Model Spec:**
  - **Dimensions:** `2.8 m × 1.35 m × 1.05 m` carnival water trough cabinet (navy `#2B3A67`, bright turquoise water `#2AA9E0`, clear low-opacity splash guards, gold lane buoy dividers).
  - **Moving Parts:** `StartGate` (hinged bar at `-0.95 m`), `Duck_0..3` (elongated low-poly duck body + head + orange bill `#F97316` + two flapping wing meshes + number saddle), `FinishGantry` (checkered overhead arch at `+0.92 m` with emissive strobe bar), 4 chunky colored `Choice_0..3` pillow buttons along front rail.

#### 2.4 `blackjack` — Blackjack
- **Original GWYF & Faithful Rules:**
  - 6-deck shuffled shoe (`312` cards). Player & Dealer each receive 2 cards (Dealer's 2nd card is face-down hole card).
  - **Payouts:** Natural 21 Blackjack = **`2.5×`** (3:2); Win / Dealer Bust = **`2.0×`**; Push = **`1.0×`**; Bust / Lose = **`0×`**.
  - **Dealer Rule:** Dealer reveals hole card after player finishes and draws until total `>= 17` (**stands on soft 17**).
  - **Controls:** Press `DEAL` (no pre-round choice). During `PLAYER_TURN`, physical front-rim buttons light up:
    - `HIT` (`Action_hit`, green `#2ECC71`): draw 1 card (auto-finishes on `>= 21`).
    - `STAND` (`Action_stand`, amber `#F59E0B`): end player turn, trigger dealer draw.
    - `DOUBLE` (`Action_double`, blue `#3B82F6`, only on 2-card hand with sufficient shared bank): deduct extra `wager`, draw exactly 1 card, auto-stand.
    - *(Original GWYF note: splitting Aces/8s is mentioned in player tips; optional Phase 3 enhancement if desired, not required for Phase 2 parity).*
  - **Animations:** Physical 3D low-poly cards slide out of the wooden shoe along arcs onto Dealer/Player felt zones (`0.22 s` per card), hole card flips `180°` face-up on dealer turn, floating/plaque hand totals update live (`18`, `SOFT 17`, `BUST`, `BJ!`).
- **3D Physical Model Spec:**
  - **Dimensions:** `2.35 m × 1.75 m × 0.92 m` classic semi-circular / D-shaped mahogany pedestal blackjack table (`#542E1E`) with emerald felt (`#167A45`), gold betting circle inlay, card shoe (right rear), discard tray (left rear), marquee sign arch (`SignAnchor`), `DealerAnchor` puppet croupier behind table.
  - **Interactive Parts:** 3 beveled emissive pillow buttons along front rim (`Action_hit`, `Action_stand`, `Action_double`) with crisp localized labels, `DealerCardAnchor` & `PlayerCardAnchor` spawning 3D beveled card meshes (white face + red/black rank/suit `Label3D` or atlas, crimson patterned back), plus two angled felt score plaques.

#### 2.5 `slots` — Egyptian Slots
- **Original GWYF & Faithful Rules:**
  - Classic 3-reel single-center-payline Egyptian-themed slot machine.
  - **4 Iconic Egyptian Symbols (8 evenly spaced stops per 3D cylinder reel: `[eye, ankh, beetle, lotus, eye, ankh, beetle, lotus]`):**
    - `eye` — **Eye of Horus** (`👁`, Gold `#FACC15` on `#1E1B4B`)
    - `ankh` — **Ankh** (`☥`, Amber `#F59E0B` on `#3B0764`)
    - `beetle` — **Scarab Beetle** (`🪲`, Emerald `#4ADE80` on `#064E3B`)
    - `lotus` — **Blue Lotus** (`🪷`, Sky `#38BDF8` on `#0C4A6E`)
  - **Paytable Reconciliation (IMPORTANT):**
    - Current Godot Phase 1 `game/logic/slots.gd` & `legacy/js/machines/slots/logic.js` use uniform 8-stop reels (`P(each) = 1/4`) with `pay3 = [15, 8, 5, 3]` and `pay2 = [2.0, 1.5, 1.2, 1.0]`.
    - **Math Check!** With uniform `1/4` per symbol and ANY pair paying (reel 0=1, 1=2, or 0=2):
      - `P(3 of a kind) = 1/64` per symbol → `E_3 = (15+8+5+3)/64 = 31/64 = 0.4844`
      - `P(exact pair of symbol s) = 3 * (1/4)^2 * (3/4) = 9/64` → `E_2 = 9*(2.0+1.5+1.2+1.0)/64 = 51.3/64 = 0.8016`
      - **Total RTP = `128.6%`!** (That's actually generous / player-favorable, which explains why GWYF players note Slots feels high-RTP, though `legacy/js/config.js` originally tuned weighted stops `30/26/23/21` with `twoMult 0.65/1.25/1.70/2.20` and `threeMult 2/3/4.5/10` for ~97% RTP).
      - **Spec Decision:** Keep `game/logic/slots.gd` exact table (`15/8/5/3` & `2.0/1.5/1.2/1.0`) for **fixture compatibility** unless balanced intentionally — or clearly flag to coordinator if we want to keep the 128% "generous carnival slot" vs rebalance `pay2` to `[1.2, 0.9, 0.7, 0.5]` (`RTP = 95.3%`). *Default: preserve `slots.gd` exact fixture values unless coordinator approves rebalance.*
  - **Controls:** Press `SPIN` OR click/drag the physical **right-side lever (`LeverPivot`)** downward past `0.65 rad`.
  - **Reel Symbol Orientation Spec (CRITICAL):**
    - Each reel is a horizontal cylinder (`axis = X`, radius `0.22 m`, width `0.24 m`, 8 octagonal flat facets or smooth 16-seg cylinder) rotating around **local X**.
    - **Symbol Orientation:** Each of the 8 faces (`k = 0..7`) MUST display its Egyptian emblem **upright** when facing the player (`+Z` in Godot, `-Y` in Blender)! When building the 8-facet cylinder in Blender, either:
      1. Build 8 flat rectangular face quads/plaques around the drum (recommended for crisp flat-shaded low-poly look + zero UV stretching, using a clean 4-symbol texture atlas or embossed low-poly 3D icons directly on each facet!), oriented so that at `reel.rotation.x = (k + 0.5) * (TAU / 8)` stop `k` faces straight at the player upright!
      2. Verify `stop_index_from_reel_x(target_reel_x_for_stop(k)) == k` visually in-engine so symbols are NEVER sideways or upside-down!
  - **Animations:**
    - Lever pulls down & springs back (`0.25 s`).
    - Reels spin sequentially stopping at `1.55 s`, `1.98 s`, and `2.42 s` — **or `3.25 s` with rising suspense beep** if Reels 1 & 2 match!
    - Overshoot bounce (`0.24 s`) on each reel stop; golden payline pointers pulse on win; **3D gold coins pour** into the lower metal coin tray with metallic clinks.
- **3D Physical Model Spec:**
  - **Dimensions:** `1.36 m × 0.96 m × 2.15 m` sandstone & lapis Egyptian temple slot cabinet (`#C89D54` sandstone, `#1E3A8A` lapis lower cab, `#EAB308` gold lotus side pillars & winged sun-disc temple roof topper).
  - **Parts:** Recessed dark reel bay, 3 independent `Reel_0..2` nodes with visible Egyptian symbols on all 8 faces, twin glowing golden payline pointer triangles on left/right edges of window, separate `LeverPivot` (chrome rod + glossy crimson ball `#E03A3E`), bottom brushed-steel coin tray + 3D coin burst.

#### 2.6 `street_craps` — Street Craps
- **Original GWYF & Faithful Rules:**
  - Classic two-dice Street Craps tub table. (Note: in original GWYF, Street Craps is famous as a high-skill/probability grind table where players roll dice and track point vs 7-out; in `legacy/` and Godot Phase 1 it sits on Floor 1.)
  - **4 Clickable Felt Bet Zones:**
    - `PASS LINE` (`pass`, green `#16A34A`): Come-out `7, 11` = Win `2×`; `2, 3, 12` = Lose; `4,5,6,8,9,10` establishes **Point**. On Point phase, hitting Point = Win `2×`, rolling `7` = Seven Out (Lose), anything else = roll again.
    - `DON'T PASS` (`dont_pass`, crimson `#991B1B`): Come-out `2, 3` = Win `2×`; `12` = Push `1×`; `7, 11` = Lose; `4,5,6,8,9,10` establishes **Point**. On Point phase, rolling `7` = Win `2×`, hitting Point = Lose.
    - `FIELD` (`field`, blue `#2563EB`): Single roll — `2` or `12` = Win **`3×`**; `3, 4, 9, 10, 11` = Win **`2×`**; `5, 6, 7, 8` = Lose.
    - `ANY 7` (`seven`, amber `#D97706`): Single roll — `7` = Win **`5×`**; else Lose.
  - **Controls:**
    - Click one of the 4 felt zones (`Choice_pass`, `Choice_dont_pass`, `Choice_field`, `Choice_seven`) → press `ROLL` (`BetButton`).
    - **Multi-Roll Point Phase (Gap in Godot Phase 1!):** When a `PASS` or `DON'T PASS` come-out establishes a Point (`4, 5, 6, 8, 9, 10`), the physical **ON/OFF Puck** flips to white `ON` and slides onto that Point number box, and a dedicated physical **`ROLL AGAIN` (`Action_roll`)** button lights up so players manually trigger each follow-up throw until Point or Seven-Out! *(Godot Phase 1 currently loops `while rolls < 40` invisibly on the host in a single throw!)*
  - **Exact Dice Pip Orientation:**
    - Two beveled crimson casino dice (`#DC2626`) with crisp recessed white pips (`1–6`, opposite faces sum to 7: `+Y=1, -Y=6, +Z=2, -Z=5, +X=3, -X=4`).
    - `DIE_FACE_ROTATIONS`: `1:(0,0)`, `2:(-PI/2,0)`, `3:(0,PI/2)`, `4:(0,-PI/2)`, `5:(PI/2,0)`, `6:(PI,0)` in `YXZ` Euler order so the exact RNG pip ALWAYS lands flat face-up.
  - **Animations:** Dice arc forward toward the pyramid-studded rubber back bumper wall, rebound with 3 diminishing felt bounces (`0.95 s`), and lock cleanly onto their RNG pip faces; ON/OFF puck slides & flips smoothly.
- **3D Physical Model Spec:**
  - **Dimensions:** `2.30 m × 1.30 m × 0.90 m` walled wooden craps tub (`#4D2B1D`), emerald felt (`#15803D`), pyramid-studded crimson rubber bumper wall on far back wall, 6 painted Point boxes (`4, 5, 6, 8, 9, 10`), flipping `Puck` disk (white `ON` / black `OFF`), 4 color-coded felt choice pads with labels, 2 pipped `Die_0` / `Die_1` cubes, plus `Action_roll` sidecar button.

---

### FLOOR 2 — Frostbite Lounge (`minBet: $250`, `maxBet: $10,000`)

#### 2.7 `penguin_cross` — Penguin Cross
- **Original GWYF & Faithful Rules:**
  - Risk-reward ice-crossing arcade game! Guide a cartoon penguin step-by-step across **6 stepping-stone ice floes** over shark-infested Arctic water toward a Golden Fish Trophy.
  - **Step Table (Exact `legacy/js/machines/penguin_cross/logic.js`):**
    | Step | Survive Prob | Cumulative Multiplier |
    | :---: | :---: | :---: |
    | 1 | `78%` | **`1.30×`** |
    | 2 | `74%` | **`1.80×`** |
    | 3 | `70%` | **`2.60×`** |
    | 4 | `65%` | **`4.00×`** |
    | 5 | `60%` | **`6.50×`** |
    | 6 (Goal!) | `52%` | **`12.00×`** (auto cash-out) |
  - **Seeded Pre-Roll:** At round start, host pre-rolls `max_safe_steps (0..6)` by sequentially testing each step's `surviveProb`.
  - **Controls:** Press `START` (auto-hops onto Step 1!). After each safe landing, choose on the front rail:
    - `HOP` (`Action_hop`, cyan `#0284C7`): attempt next ice floe.
    - `CASH OUT` (`Action_cashout`, green `#16A34A`): bank `round(wager * current_mult)` immediately.
  - **Animations:** Penguin hops in parabolic arcs flapping flippers; safe floes bob slightly with icy chime; unsafe floe cracks, tilts, and sinks into water with splash while circling 3D shark fin darts in; reaching Step 6 triggers golden fish celebration!
- **3D Physical Model Spec:**
  - **Dimensions:** `2.65 m × 1.35 m × 1.05 m` frosted glacier-blue cabinet (`#0369A1` / `#BAE6FD` trim), translucent Arctic water trough (`#38BDF8`), clear acrylic side splash guards, starting snowbank (`-0.98 m`), **6 independent sinkable numbered ice-floe meshes (`Floe_0..5`)** with multiplier labels (`1.3×` .. `12×`), far snowbank with spinning **Golden Fish Trophy**, orbiting `SharkFin` in the water, multi-part cartoon `Penguin` (tuxedo black/white body, orange beak/feet, red scarf, flapping flippers), front action rail (`Action_hop`, `Action_cashout`).

#### 2.8 `crash` — Crash
- **Original GWYF & Faithful Rules:**
  - Live escalating rocket multiplier starting at `1.00×` and rising exponentially: `mult(t) = min(50.0, floor(exp(0.28 * t) * 100) / 100)`.
  - **Seeded Crash Point:** `3%` instant crash at `1.00×`; otherwise `min(50.0, max(1.01, floor((0.97 / max(0.001, 1 - u)) * 100) / 100))` (`~97%` RTP).
  - **Controls:** Press `START` to launch rocket. At any moment before crash, any player can slam the giant red/amber **`EJECT / CASH OUT` (`Action_eject`)** button on the front deck to lock in `live_mult` and win `round(wager * live_mult)`. If the rocket hits `crash_point` first, it explodes and wager is lost.
  - **Animations:** Rocket ignites glowing orange thruster cone, climbs physically up a vertical steel launch rail with a live glowing multiplier curve/readout behind it; on Eject, parachute/green flash + rocket coasts safely; on Crash, rocket bursts into low-poly tumbling orange/charcoal debris shards + screen flash.
- **3D Physical Model Spec:**
  - **Dimensions:** `1.85 m × 1.18 m × 2.35 m` dark aerospace console (`#1E293B`) with hazard-orange accents (`#F97316`), tall rear telemetry graph/multiplier display (`LiveMultLabel`), vertical twin-rail launch gantry (`y = 0.95..2.15 m`), low-poly chunky cartoon `Rocket` (white hull, red nosecone & fins, emissive orange thruster flame), debris shard nodes, and oversized front deck `Action_eject` mushroom button.

#### 2.9 `hilo` — HiLo (Draggable Ratio Slider)
- **Original GWYF & Faithful Rules (CRITICAL USER REQUIREMENT):**
  - Straight horizontal **0–100 number-line slider** with a **draggable 3D circular disc puck** (`dial`, integer `5..95`, **default `50`** = `50% : 50%` split).
  - **Dynamic Odds Formula (3% house edge → `97.0%` RTP):**
    - `low_chance = dial`%, `high_chance = 100 - dial`%
    - `low_mult = round_2dp(0.97 / (low_chance / 100))` (at `dial=50` → **`1.94×`**; at `dial=25` → **`3.88×`**; at `dial=5` → **`19.40×`**)
    - `high_mult = round_2dp(0.97 / (high_chance / 100))` (at `dial=50` → **`1.94×`**; at `dial=75` → **`3.88×`**; at `dial=95` → **`19.40×`**)
  - **Resolution:** Roll `val` uniformly in `[0.00, 99.99]`. Betting `LOW` wins if `val < dial`; betting `HIGH` wins if `val > dial`.
  - **Controls:**
    1. **Draggable 3D Disc (`SliderDisc`):** Hold & drag horizontally along the straight track to adjust the `Low% : High%` split continuously (`5..95`); single-click resets to `50:50`.
    2. **Click-to-Jump Track (`TrackHit`):** Clicking anywhere along the bar snaps the disc to that value (`5..95`).
    3. **Fine Nudge End-Caps (`NudgeDown` `−5%` / `NudgeUp` `+5%`):** Circular buttons flanking the track ends for effortless controller/mouse precision.
    4. **Side Selector Deck (`Choice_low` `▼ LOW` / `Choice_high` `▲ HIGH`):** Toggles winning side; immediately swaps the **Green (winning)** and **Red (losing)** split bars on the straight line and highlights the active multiplier card on the top telemetry screen.
    5. Press `START` to roll!
  - **Animations:** Glowing diamond pointer + floating numeric badge (`ResultMarker`) sweeps across the straight bar with damped sinusoidal oscillation (`1.48 s`) and pitch-shifting ticks before locking onto `outcome.roll`, flashing green on win or red on miss (`0.35 s` hold).
- **3D Physical Model Spec:**
  - **Dimensions:** `1.78 m × 1.22 m × 2.05 m` royal-indigo & gold arcade cabinet (`#1E1B4B` / `#312E81` / `#F5BE32` trim).
  - **Upper Telemetry Screen (`1.30 m × 0.45 m`):** Live split header (`50% : 50%`) + two side-by-side cards (`▼ LOW < 50 · 50% · 1.94×` and `▲ HIGH > 50 · 50% · 1.94×`) with green border on active choice.
  - **Center Tilted Straight-Line Slider Stage (`track_width = 1.08 m`):** Gold frame, recessed dark track, scale ticks (`0 · 25 · 50 · 75 · 100`), dynamically scaled `LowBar` & `HighBar` (green = winning zone, red = losing zone), chrome guide rod, draggable gold-rimmed `SliderDisc` showing current `dial` number, `−` and `+` end-cap buttons, overhead `ResultMarker` cone + numeric badge.
  - **Front Action Rail:** Chunky physical `Choice_low` (blue `#0284C7`) and `Choice_high` (amber `#D97706`) buttons.

#### 2.10 `keno` — Keno
- **Original GWYF & Faithful Rules:**
  - Lottery-style tile-picking game.
  - **Grid & Draw (`legacy/js/machines/keno/logic.js`):** **4×5 backlit grid (`1..20`)**, player picks **`1–5` numbers**, machine draws **`5` unique numbered balls**.
  - **Paytable `[pickCount][hits]`:**
    - **1 Pick:** `[0, 3.2×]`
    - **2 Picks:** `[0, 0.8×, 7.5×]`
    - **3 Picks:** `[0, 0.5×, 2.5×, 16.0×]`
    - **4 Picks:** `[0, 0.4×, 1.8×, 7.0×, 32.0×]`
    - **5 Picks:** `[0, 0.5×, 1.5×, 4.5×, 14.0×, 45.0×]`
    *(Note: `config.js` originally had 5×5=25 tiles / 8 drawn / 6 picks; the 4×5=20-tile physical board has larger, much cleaner 3D buttons in FPS view — use the 4×5=20-tile spec!)*
  - **Controls:** Click any of the 20 physical backlit tile buttons (`Choice_1..20`) to toggle selection (up to 5 active, highlighted cyan/gold) → press `DRAW`.
  - **Animations:** 20 mini 3D balls tumble inside the transparent glass blower dome; during draw, 5 numbered balls eject sequentially (`0.58 s` apart) down the curved extraction tube into a 5-slot display rack; matching tiles on the 4×5 board light bright emerald/gold with rising chime, non-matching drawn tiles tint amber.
- **3D Physical Model Spec:**
  - **Dimensions:** `1.95 m × 1.22 m × 2.25 m` teal-and-gold lounge cabinet (`#0F766E`, `#5EEAD4` neon trim).
  - **Upper Right:** Transparent faceted glass blower sphere containing swirling low-poly numbered balls (`MultiMesh` or 12–20 pooled spheres).
  - **Upper Left:** Live paytable & draw status screen.
  - **Middle Front:** Curved transparent extraction chute + 5-ball showcase rack (`DrawnBall_0..4`).
  - **Lower Angled Deck:** 4×5 array of 20 chunky backlit pillow keys (`Choice_1..20`).

#### 2.11 `plinko` — Plinko
- **Original GWYF & Faithful Rules:**
  - Vertical pegged pyramid board (**8 rows of pegs** → **9 bottom multiplier bins**, indices `0..8`).
  - **3 Risk Modes (`Choice_LOW`, `Choice_MED`, `Choice_HIGH`, default `MED`):**
    - **`LOW`** (Green `#16A34A`): `[4.0, 2.0, 1.3, 1.0, 0.7, 1.0, 1.3, 2.0, 4.0]`
    - **`MED`** (Amber `#D97706`): `[10.0, 4.0, 2.0, 1.0, 0.4, 1.0, 2.0, 4.0, 10.0]`
    - **`HIGH`** (Red `#DC2626`): `[25.0, 8.0, 2.5, 0.5, 0.2, 0.5, 2.5, 8.0, 25.0]`
  - **Resolution:** Seeded 8-step binary path (`-1` left / `+1` right, `50/50` each row); final bin index equals count of `+1` steps (`0..8`, exact binomial distribution).
  - *(Original GWYF Easter Egg Note: Players love joking about physically nudging Plinko with bats; keep gameplay outcome strictly host-seeded for zero desync in co-op!)*
  - **Controls:** Press `LOW` / `MED` / `HIGH` on the front rail (updates the 9 illuminated bin labels live) → press `DROP`.
  - **Animations:** Top dropper carriage slides to center, releases glowing golden ball; ball bounces row-by-row (`0.22 s/row`, `~1.9 s` total) along exact seeded left/right pegs; each struck peg flashes bright white/gold with wooden/metallic plink; ball drops into final bin which pulses brightly.
- **3D Physical Model Spec:**
  - **Dimensions:** `1.85 m × 1.15 m × 2.40 m` tall upright magenta-and-walnut neon cabinet (`#BE185D` accents, `#FDE047` bulbs, translucent front acrylic window).
  - **Peg Field:** 8 pyramid rows (`3` pegs in row 0 up to `10` pegs in row 7 = `52` chrome pegs, batched or flashable), `DropperCarriage` at top, glowing golden `PlinkoBall`, **9 color-coded illuminated bottom bins (`Bin_0..8`)** with `Label3D` multipliers that update when Risk Mode changes, front rail with `Choice_LOW`, `Choice_MED`, `Choice_HIGH`.

#### 2.12 `money_wheel` — Money Wheel
- **Original GWYF & Faithful Rules:**
  - Unlike `wheel_of_fortune` (direct multiplier), **Money Wheel** is a **color-betting** carnival wheel where you pick which color will land under the top clapper!
  - **4 Bettable Colors (`24` total segments):**
    - **`GREEN`** (`#16A34A`): **11 segments** → **`2.0×`** (`91.67%` RTP)
    - **`BLUE`** (`#2563EB`): **7 segments** → **`3.0×`** (`87.50%` RTP)
    - **`PURPLE`** (`#9333EA`): **4 segments** → **`5.0×`** (`83.33%` RTP)
    - **`GOLD`** (`#EAB308`): **2 segments** → **`12.0×`** (`100.00%` RTP)
  - **Exact 24-Segment Wheel Order:**
    `[gold, green, blue, green, purple, green, blue, green, blue, green, purple, green, gold, green, blue, green, purple, green, blue, green, blue, green, purple, blue]`
  - **Controls:** Press one of the 4 physical color buttons on the angled front board (`Choice_green`, `Choice_blue`, `Choice_purple`, `Choice_gold`) → press `SPIN` OR pull right-rim handle.
  - **Animations:** Same satisfying spring-clapper peg ticking, 24 chasing outer bulbs, smooth deceleration + rock-back onto exact RNG wedge as Wheel of Fortune, with emerald/gold chassis distinction so players immediately tell the two wheels apart across the casino!
- **3D Physical Model Spec:**
  - **Dimensions:** `1.90 m × 1.20 m × 2.35 m` emerald-and-gold luxury wheel cabinet (`#15803D` emerald trim + `#FACC15` gold bezel to contrast Wheel of Fortune's mahogany/purple look).
  - **Parts:** `WheelRotor` (24-wedge color wheel with bold `2× / 3× / 5× / 12×` labels + 24 chrome pegs), `ClapperPivot`, `PullHandle`, 24 outer chasing bulbs, and an angled front **4-color button deck** (`Choice_green`, `Choice_blue`, `Choice_purple`, `Choice_gold`).

---

### FLOOR 3 — Imperial Vault (`minBet: $2,500`, `maxBet: $150,000`)

#### 2.13 `dragon_tower` — Dragon Tower
- **Original GWYF & Faithful Rules:**
  - Vertical 6-level risk-reward climbing tower! Each row hides Golden Dragon Eggs (safe) and Dragon Bombs/Fire Traps (instant loss). Climb row-by-row from bottom (Row 0) to top (Row 5), cashing out after any safe row!
  - **3 Difficulty Modes (`Choice_easy`, `Choice_medium`, `Choice_hard`, default `medium`):**
    | Difficulty | Columns | Bombs/Row | Row 1 → Row 6 Multipliers |
    | :--- | :---: | :---: | :--- |
    | `EASY` | 4 | 1 | `1.28×`, `1.68×`, `2.22×`, `2.95×`, `3.92×`, `5.20×` |
    | `MED` | 3 | 1 | `1.44×`, `2.12×`, `3.15×`, `4.68×`, `6.95×`, `10.30×` |
    | `HARD` | 3 | 2 | `2.85×`, `8.20×`, `23.50×`, `67.00×`, `190.00×`, `540.00×` |
  - **Controls:** Select Difficulty (`EASY` / `MED` / `HARD`) before round → press `START`. Active row's stone tiles glow gold; click any tile in the active row to slide open its stone door:
    - **Dragon Egg:** Advances to next row, multiplier climbs; clearing Row 5 auto-cashes out!
    - **Dragon Bomb/Fire:** Reveals all remaining bombs/eggs across the tower; bet lost.
    - **`CASH OUT` (`Action_cashout`):** Available after clearing `>= 1` row; banks `round(wager * current_mult)`.
  - **Animations:** Stone door covers slide open smoothly (`0.28 s`), revealing golden embossed dragon eggs (gentle bob/glow) or spiky crimson fire-bombs (smoke/flash); active row highlights in emissive gold; left-side vertical Multiplier Ladder lights up row-by-row.
- **3D Physical Model Spec:**
  - **Dimensions:** `2.20 m × 1.50 m × 2.40 m` imperial crimson-and-gold pagoda tower (`#7F1D1D` lacquer, `#F59E0B` gold columns & upturned pagoda roof eaves).
  - **Tower Face (tilted slightly back for clear eye-height sightlines):** 6 rows × 4 columns (`24` recessed alcoves; column 4 hides cleanly in `MED`/`HARD` 3-col modes), each with a sliding stone cover (`Tile_r_c`), hidden golden egg mesh, and spiky red dragon-bomb mesh.
  - **Side/Front Controls:** Left-side vertical Multiplier Ladder display, front ledge with `Choice_easy` / `Choice_medium` / `Choice_hard` + glowing green `Action_cashout` button.

#### 2.14 `poker_1p` — 1P Poker (Single-Player Draw Poker)
- **Original GWYF vs `legacy/` Reconciliation:**
  - **Original Steam GWYF:** Guides note players are dealt **4 cards** initially, optionally hold/lock cards, and perform a **second draw** to form poker hands (achieving *Poker Face* by winning Two-of-a-Kind+ with zero holds).
  - **`legacy/` 3D Machine (`machines/poker_1p/logic.js`):** Upgraded to full **5-Card Jacks-or-Better Video Draw Poker** (52-card deck, 5 cards dealt, toggle `HOLD` on any subset of the 5 cards, press `DRAW` once to replace unheld cards):
    - **Paytable:** Royal Flush **`250×`**, Straight Flush **`50×`**, Four of a Kind **`25×`**, Full House **`9×`**, Flush **`6×`**, Straight **`4×`**, Three of a Kind **`3×`**, Two Pair **`2×`**, Jacks or Better Pair **`1×`** (push/return stake), else `0×`.
  - **Spec Decision:** Use the **5-card Jacks-or-Better physical table** from `legacy/js/machines/poker_1p/` because it has a complete, self-tested, universally understood poker hierarchy (`Royal Flush` through `Jacks or Better`), complete 3D table layout with 5 `HOLD` buttons + amber lamps + `DRAW` button + mounted paytable board, and supports the exact same hold-and-draw thrill. *(Document 4-card variant as an optional rule note only.)*
  - **Controls:** Press `DEAL` → 5 physical 3D cards fly face-up onto sapphire felt. Toggle `HOLD` by clicking either the physical **`HOLD_0..4` buttons** below each card OR clicking the card itself (held card hovers slightly upward & its amber lamp above lights up). Press physical **`DRAW` (`Action_draw`)** button (or re-press main BetButton) to discard unheld cards and deal replacements!
  - **Animations:** Cards slide smoothly from acrylic left shoe onto 5 felt slots (`0.15 s` stagger); held cards float `+0.03 m`; unheld cards swoop to right discard tray while replacements fly in; winning hand row flashes on the upper paytable board.
- **3D Physical Model Spec:**
  - **Dimensions:** `2.55 m × 1.56 m × 1.85 m` royal-sapphire felt poker table (`#1E3A8A`), 4 turned mahogany legs, stitched leather rail, left card shoe, right discard tray, 5 card slot zones, 5 front `HOLD` buttons (`Action_hold_0..4`) + 5 overhead amber lamps, centered front `Action_draw` button, and tall rear illuminated **Paytable Backboard**.

#### 2.15 `mine_sweeper` — Mine Sweeper
- **Original GWYF & Faithful Rules:**
  - **5×5 (`25`-tile)** risk-escalation grid where hidden Mines lurk under pressure-plate tiles and safe tiles reveal sparkling Gems.
  - **Mine Count Options (`Choice_mines_3`, `Choice_mines_5`, `Choice_mines_10`, default `5`):**
  - **Exact Progressive Multiplier (`97%` RTP):**
    - After `k` safe gems revealed with `M` mines: `P = prod_{i=0..k-1} ((25 - M - i) / (25 - i))`, `mult = max(1.01, round((0.97 / P) * 100) / 100)`.
    - Example (5 Mines): 1 gem = `1.21×`, 2 gems = `1.53×`, 3 gems = `1.95×`, 5 gems = `3.29×`, 10 gems = `13.64×`.
  - **Controls:** Select Mine Count (`3` / `5` / `10`) before round → press `START`. Click any unrevealed tile plate (`Tile_0..24`):
    - **Gem:** Tile depresses/opens to reveal glowing cyan/emerald faceted gem; multiplier climbs. Clearing all `25 - M` safe tiles auto-cashes out!
    - **Mine:** Tile blows open revealing spiky red naval mine + blast flash; all remaining mines reveal; bet lost.
    - **`CASH OUT` (`Action_cashout`):** Available after `>= 1` gem revealed; banks `round(wager * mult)`.
- **3D Physical Model Spec:**
  - **Dimensions:** `2.30 m × 1.52 m × 2.15 m` tactical charcoal-steel console (`#3F3F46`) with crimson warning stripes (`#EF4444`).
  - **Slanted 5×5 Deck (`0.95–1.35 m` height):** 25 chunky beveled pressure-plate tiles (`Tile_0..24`), each hiding a faceted gem or spiky red mine underneath.
  - **Controls & Display:** Front control bar with `3 MINES`, `5 MINES`, `10 MINES` buttons + glowing green `CASH OUT` button; upper tactical HUD screen showing Mines / Gems / Next Mult / Current Payout.

#### 2.16 `baccarat` — Baccarat
- **Original GWYF & Faithful Rules:**
  - Standard 8-deck **Punto Banco** Baccarat (`A=1`, `2–9=face`, `10/J/Q/K=0`, hand total = `sum % 10`, closest to `9` wins).
  - **Official Third-Card Rules:**
    - Natural `8` or `9` on either hand stands immediately.
    - Player draws 3rd card if initial total `<= 5`.
    - If Player stands, Banker draws on `<= 5`.
    - If Player drew `p3`: Banker draws if `b<=2`, or `(b==3 && p3!=8)`, or `(b==4 && 2<=p3<=7)`, or `(b==5 && 4<=p3<=7)`, or `(b==6 && (p3==6||p3==7))`.
  - **3 Bettable Felt Zones & Payouts:**
    - `PLAYER` (`Choice_player`, blue `#2563EB`): **`2.0×`** (Tie pushes `1.0×`).
    - `TIE` (`Choice_tie`, green `#16A34A`): **`9.0×`** (losses if non-tie).
    - `BANKER` (`Choice_banker`, crimson `#DC2626`): **`1.95×`** (5% commission; Tie pushes `1.0×`).
  - **Controls:** Click one of the 3 felt betting zones → press `DEAL`.
  - **Animations:** 4–6 physical 3D cards deal sequentially (`0.44 s` apart) from clear acrylic shoe onto Player and Banker felt boxes; 3D score plaques update live (`PLAYER: 8` / `BANKER: 6`); standing **Bead Road** history board adds a Blue (P), Red (B), or Green (T) dot for each completed round!
- **3D Physical Model Spec:**
  - **Dimensions:** `2.44 m × 1.55 m × 1.85 m` royal-purple oval mahogany table (`#581C87` felt, `#FACC15` gold trim), stitched leather rail, acrylic shoe & discard tray, Player/Banker score plaques, upright Bead Road history board, 3 color-coded clickable felt zones (`Choice_player`, `Choice_tie`, `Choice_banker`), `DealerAnchor` tuxedo puppet croupier.

---

### FLOOR 4 — Apex Penthouse Floor (`minBet: $25,000`, `maxBet: $5,000,000`)
- **Days 10–12:** High-roller penthouse casino floor (obsidian/gold marble aesthetic `#090A0D` / `#14151A`, gold `#E5B454` neon & trim).
- **Machine Mix:** Seeded selection drawn from **all 16 games** (`neededGames = max(6, ceil(minTotal / copiesPerGame))`), scaled to Floor 4 betting limits (`$25,000 – $5,000,000`) to tackle the `$960k / $3.5M / $14M` quotas.

---

## 3. Complete Game Flows & Systems

### 3.1 Main Menu & Co-op Room Code Lobby (1–6 Players, No Accounts)
- **No Accounts / Zero Login:** Player enters a display name (max 14 chars, defaults `"Player"`), picks Solo Play, Host Private Room (generates 6-char room code from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), or Join Room by 6-char code.
- **Campaign Rule Creation (Locked per Run):**
  - Difficulty: `Easy` (`0.85×` quota), `Normal` (`1.00×`), `Hard` (`1.25×`).
  - Timer: On/Off, Length `2m / 5m (default) / 8m`.
  - Starting Money: `$500 / $1,000 (default) / $2,500 / $10,000`.
  - Starting Tickets: `0 / 6 (default) / 15`.
  - Endless Mode toggle (skips Day 13 ending and scales quota `×2.2` per day past Day 12).
- **Transport & Authority:** Host-authoritative WebRTC via `ntfy.sh` signaling (already implemented in `game/autoload/net.gd`), 15 Hz pose sync with 100 ms interpolation buffer, 2 s FNV-1a checksum drift detection, 5 s periodic resync, 120 s rejoin grace preserving disconnected player stats, and **Host-Left Recovery Modal** ("Continue Solo from Snapshot" vs "Main Menu").

### 3.2 Neighborhood Lobby (Pre-Casino Hub)
A sunlit stylized cartoon suburban cul-de-sac surrounded by pastel low-poly houses, faceted oak trees, picket fence, asphalt road, and interactive stations:

1. **Cardboard Box Spawn (Original GWYF Signature):**
   - On Day 1 run start, players spawn inside open cardboard boxes on the front lawn (press `[E]` or click to hop out; can hop back in for fun).
2. **Shark Fountain Statue & Loan Shark Phone:**
   - Centerpiece breaching cartoon shark statue in a circular basin with a red payphone booth / mounted crimson payphone and blinking yellow beacon.
   - **Ringing:** Rings periodically (`every 6 s`) with blinking beacon until someone answers it (`phone_answered = true`).
   - **Phone Modal:** Displays Loan Shark's daily voice line, today's **Quota**, **Day Seed**, and today's **Daily Challenge** (`+2` to `+5` bonus Tickets, e.g., *High Roller*, *Hot Hands 3-win streak*, *Quack Attack*, *Nerves of Steel All-In Win*, *Gadget Freak*, *Edge Lord Plinko 2×+*, *Rocket Rider Crash 2×+*, *Dragon Slayer 3+ levels*).
   - **Challenge Reroll:** Spend **`1 Ticket`** to roll a new challenge for the current floor.
   - **Gate:** Limo departure requires `phone_answered == true` (so players always know today's quota & challenge).
3. **Item Trailer (Physical Shop Loop — CRITICAL):**
   - Streamlined cartoon Airstream/bistro trailer with striped awning, counter, shopkeeper NPC behind the counter, **4 display pads**, hollow open-top **Checkout Box**, green **`BUY`** button, and blue **`REROLL`** button.
   - **Physical Shopping Flow (Faithful to GWYF):**
     1. Each day rolls **4 random items** from the 15-item pool onto the 4 counter pads as actual **3D item models** (`ItemSlot_0..3`).
     2. Aim at an item & press **`E`** to pick it up into your first-person puppet hands (`held_item = { kind: "shop_item", slot_index, id }`). Hover tooltip shows item name, Ticket cost, and effect.
     3. Carry it to the **Checkout Box** and press **`E`** (or **LMB toss** toward the box!) to drop it inside (`in_box = true`, scaled `0.72×` inside crate).
     4. Press **`Q`** while holding to put it down / return it to its shelf pad.
     5. Press the physical green **`BUY`** button on the counter: host deducts total Ticket cost of all items in the box, marks them purchased, and queues them in `purchased_for_elevator` for **Sketchy Guy** to deliver inside the Elevator!
     6. Press the physical blue **`REROLL`** button (`2 Tickets`) to refresh all 4 counter slots with new random items.
4. **Body Shredder (Emergency Tickets + Persistent Handicaps):**
   - Yellow-and-black hazard-striped industrial shredder with steel hopper, twin spinning rollers, chute, and red emergency stop dome.
   - Interact (`[E]`) to open the **Body Shredder Modal** — each player can sell or buy back their own body parts (Tickets go to/from the shared team wallet; missing parts persist across days until bought back AND are visible to teammates in co-op!):
     | Body Part | Sell Reward | Buyback Cost | Visual & Gameplay Handicap |
     | :--- | :---: | :---: | :--- |
     | **Eye** | `+3 Tickets` | `-4 Tickets` | **Vision Blackout:** Full-height black vignette/occluder covers the left half (`50%`) of the player's screen; puppet avatar wears eyepatch / missing eye socket. |
     | **Mouth** | `+3 Tickets` | `-4 Tickets` | **Muted:** Disables proximity voice chat (and prevents using the **Microphone** item); player can only use emotes; puppet avatar's mouth disappears / taped red X. |
     | **Body** | `+5 Tickets` | `-6 Tickets` | **Rolling Head Mode:** Player loses torso/arms/legs! Camera drops to **`0.45 m`** roll height, movement speed drops to **`4.5 m/s`** rolling along ground (reduced jump), puppet avatar renders as a rolling disembodied head! |
5. **Wardrobe / Second-Hand Boutique:**
   - Teal-and-gold boutique cabinet with full-length mirror; opens Wardrobe Modal with **Live Character Preview**.
   - **Body Colors (Free):** 6+ vibrant pastel/cartoon puppet colors (`#EFA3B4` Orchid Pink, `#4CC9F0` Sky Cyan, `#FFD23F` Sunny Gold, `#3EE06B` Mint Green, `#FF6B6B` Coral Red, `#A855F7` Violet, etc.).
   - **Hats (Ticket-unlockable):** `None` (0), `Red Cap` (2), `Lucky Top Hat` (4), `Shark Fin Cap` (5), `Paper Crown` (6), `Beanie` (2), `Cardboard Box Hat` (3).
   - **Outfits (Ticket-unlockable):** `Orchid Plush` (0), `Hot Pink Suit` (3), `Gold Tracksuit` (4), `Midnight Tux` (5).
   - **Accessories (Ticket-unlockable):** `None` (0), `Cool Shades` (2), `Gold Chain` (3), `Neon Visor` (4).
   - Synced live to all peers via `req_appearance`.
6. **Basketball Court:**
   - Half-court painted surface, pole, acrylic backboard with red shooter's square, orange rim + net, **Hoop Score Sensor**, orange **Ball Return Button** on pole, and physics **Basketball** (`RigidBody3D`) with floating finder beacon.
   - Press `E` to grab ball; **hold LMB** to charge throw bar (`0..1.1 s`, speed `7.5..19.5 m/s`) and release to shoot! Swishing through the hoop triggers confetti sparkles, swish SFX, and increments `hoops_scored`. Press `Q` to drop.
7. **Baseball Bat & Test Buddy Ragdoll:**
   - Free wooden **Baseball Bat** leaning near the yard + articulated **Test Buddy** ragdoll puppet standing nearby (`-4.2, 0, 8.5`).
   - Press `E` to equip Bat; **LMB** swings (`0.45 s` cooldown), applying strong physics launch impulse (`BAT_IMPULSE`) to Test Buddy (ragdoll launch + `"HOMERUN!"` toast) or the Basketball (and playful bonk to teammates in lobby!). Press `Q` to drop.
8. **Optional Social Lobby Toys (Faithful to Original GWYF & `legacy/`):**
   - **Hot Tub:** Cedar-framed bubbling water tub with rising steam puffs; double-jump in for splash SFX & particles.
   - **Park Checkers Table:** Interactive 8×8 tabletop checkers minigame while waiting for friends.
   - **Obstacle Course:** Stepping platforms + moving kinematic platform + balance beam + golden Finish Bell (`[E]` rings bell).
   - **5 Hidden Collectible Plushies:** Squeezable plushies hidden around the yard (`Sharky`, `Ducky`, `Penguin`, `Froggy`, `Kitty`) with squish animation & unique squeak SFX.
9. **Jeff Booth's Limo (Group Travel Ready System):**
   - Black stretch Rolls-Royce-style limousine parked on the street with gold trim, chrome grille, and overhead floating sign (`"JEFF BOOTH'S LIMO — DEPART TO CASINO"`).
   - Interact (`[E]`):
     - Solo: departs immediately to **Elevator** (provided `phone_answered == true`).
     - Multiplayer: marks player ready for zone `"lobby_limo"`. Sign & HUD show `"Waiting for players X/N"`. Once `> 50%` of players are ready, a **10-second countdown** begins (or launches immediately when `X == N`).

### 3.3 Elevator (Pre-Floor Transition)
- **Setting:** Intimate mahogany-and-gold elevator cabin (`4.6 m × 4.6 m × 3.3 m`) with warm overhead chandelier/cove light, brass handrails, floor banner (`"FLOOR X — <Theme Name>"`), and non-Z-fighting double sliding doors (`Door_L`, `Door_R`).
- **Sketchy Guy NPC (`-1.35, 0, -1.15`):**
  - Shady purple/dark-hoodie puppet wearing a beanie/shades.
  - Interact (`[E]`): delivers all items queued in `purchased_for_elevator` into the player's inventory (active items go to Hotbar slots `1–9`; passive items activate immediately for the team!) and marks `sketchy_collected = true`.
- **Green Elevator Door Button (`DoorButton`):**
  - Interact (`[E]`): slides `Door_L` and `Door_R` apart, plays elevator ding, and triggers group travel (`"elevator_exit"`) onto the **Casino Floor** — **which starts the 5-minute countdown timer!**

### 3.4 Casino Floors 1–4 — Themes, Scaling, Layout & Timer
- **Per-Floor Themes & Bet Scaling:**
  | Floor | Days | Theme Name | Room Palette (BG / Carpet / Wall / Accent / Light) | Min Bet | Max Bet |
  | :---: | :---: | :--- | :--- | :---: | :---: |
  | **1** | 1–3 | **Neon Boardwalk** | `#120D1F` / Royal Purple Diamond / `#241938` / Gold `#D4A853` / Warm `#FFE2B8` | `$50` | `$1,000` |
  | **2** | 4–6 | **Frostbite Lounge** | `#081320` / Deep Ice Navy / `#101E2E` / Glacier `#7DD3FC` / Cool `#D2ECFF` | `$250` | `$10,000` |
  | **3** | 7–9 | **Imperial Vault** | `#16090B` / Crimson Velvet / `#221013` / Imperial Gold `#D9A226` / Amber `#FFD59E` | `$2,500` | `$150,000` |
  | **4** | 10–12 | **Apex Penthouse** | `#090A0D` / Obsidian Gold Marble / `#181920` / Champagne `#E5B454` / Warm `#FFE3B3` | `$25,000` | `$5,000,000` |
- **12-Day Base Quota Curve:**
  - Floor 1: Day 1 **`$1,200`**, Day 2 **`$1,600`**, Day 3 **`$2,400`**
  - Floor 2: Day 4 **`$4,100`**, Day 5 **`$7,800`**, Day 6 **`$16,000`**
  - Floor 3: Day 7 **`$37,000`**, Day 8 **`$96,000`**, Day 9 **`$290,000`**
  - Floor 4: Day 10 **`$960,000`**, Day 11 **`$3,500,000`**, Day 12 **`$14,000,000`**
  - Formula: `quota(day) = round((base[day-1] + prev_excess * 0.50) * difficulty_mult)`.
- **Back-to-Back Paired Floor Layout (`FloorLayout.generate(day_seed, floor, player_count)`):**
  - `copies_per_game = max(2, ceil(N / 2))`
  - `min_total_machines = max(12, 2 * N + 4)`
  - Floor 1 uses its 6 games; Floor 2 uses its 6 games; Floor 3 uses its 4 games + 2 seeded extras from Floors 1–2; Floor 4 draws from all 16 games.
  - Identical copies are placed in **back-to-back pairs** (front facing `+Z`, back facing `-Z`, `back_offset_z = 2.05 m`) across a spacious hall with **`>= 3.5 m` wide walkways** between pods.
- **Host-Authoritative 5-Minute Timer & Early Exit Door:**
  - Timer ticks only on Host (`300 s` default), broadcasts via snapshots, pulses red with urgent heartbeat SFX at `<= 30 s`.
  - **Early Exit Door** on the `+Z` entrance wall: Host (or solo player) can press `[E]` to end the day early and trigger settlement (warns if `bank < quota`).

### 3.5 All 15 Sketchy Items (11 Active + 4 Passive)
- **Inventory & Controls:**
  - **Passive items (4):** Activate automatically for the team as soon as collected from Sketchy Guy; stackable; shown as buff badges on HUD.
  - **Active items (11):** Appear in the player's **Hotbar (`1–9` keys or scroll wheel)**; selecting equips the 3D item model in first-person puppet hands (`viewmodel_hands`); **Left Click (LMB)** uses it (routed through Host Authority RPC `req_use_item`); **`Q`** stows/puts away.
  - **Power Scaling (`Stake Holder`):** Each `Stake Holder` stack multiplies other items' power by `power = 1.0 + 0.20 * stacks` (chances capped at `95%`, Insurance capped at `75%`).
  - **Bet Modifier Order on Round Settlement:**
    1. **Loss Protection (if `payout < bet`):** `Golden Chip` (0 loss) → `Holy Statue` aura (0 loss, `-1` charge) → `Insurance` (`25% * stacks * power` of loss refunded, max `75%`). Remaining net loss updates `last_loss`.
    2. **Profit Amplification (if `payout > bet`):** Base `profit = payout - bet`, multiplied by `1.0 + Confidence (+50% * stacks * power) + Drink (+100% * power) + Microphone (+up to 60% * voice_level * power)`. Updates `last_win` & `last_win_at`.
    3. **Bonus Ticket Roll (if `payout > bet`):** `Bonus Draw` rolls `(15% + 10% * (stacks - 1)) * power` (cap `95%`) for `+1 Ticket`.

| # | Item ID | Name | Cost | Kind | Grip | Exact 3D Model Design (Low-Poly Cartoon) | Multiplayer-Safe Host-Authoritative Effect |
| :-: | :--- | :--- | :-: | :-: | :-: | :--- | :--- |
| 1 | `angels_reel` | **Angel's Reel** | `3` | Active | `cradle` | Pearly-white & gold mini slot drum with sculpted white angel wings flanking it and a floating emissive yellow halo overhead (drum spins gently). | Requires `last_loss > 0`. Rolls `min(95%, 60% * power)` chance to **fully refund `last_loss`** back into shared bank! Broadcasts result to all players. |
| 2 | `devils_reel` | **Devil's Reel** | `3` | Active | `cradle` | Hexagonal dark-iron & crimson mini drum with curved black/red devil horns, jagged bat-wing fins, and glowing ruby jewel on top (reverse spin). | Requires `last_win > 0`. Rolls `min(90%, 55% * power)`: Win → adds `+2× last_win * power` (tripling win); Lose → deducts `last_win` from shared bank! |
| 3 | `taser` | **Taser** | `4` | Active | `pistol` | Chunky tactical yellow & gunmetal stun-gun with angled grip, red trigger, cyan charge LED strips, twin steel prongs & flickering cyan electric arc. | Use while aiming at or standing within `7.5 m` of a casino machine keypad: raises that machine's **`max_bet` by `5× * power`** for the rest of the day (`MAX⚡` cyan display, synced to all clients). |
| 4 | `mystery_box` | **Mystery Box** | `4` | Active | `cradle` | Beveled purple gift box with overhanging lid, crossed gold ribbons, 4-loop gold bow on top, and glowing `?` medallions on front/back. | Opens immediately into **1 random item** from the other 14 items (added directly to player's inventory / team passives). |
| 5 | `golden_chip` | **Golden Chip** | `4` | Active | `cradle` | Oversized gleaming gold casino chip with 8 crimson edge stripes and embossed `$` medallion standing in a mini navy velvet cradle. | Use at/near a casino machine keypad: arms **1 free bet** on that machine (`★ GOLDEN CHIP: FREE ★` gold keypad readout; `$0` deducted on bet start, full payout kept on win). |
| 6 | `quota_gun` | **Quota Gun** | `5` | Active | `pistol` | Retro sci-fi bright-orange & gunmetal raygun pistol with brass cooling rings, flared muzzle, and glowing emerald cash-energy core tube on top. | Requires at least 1 attached body part (`eye`, `mouth`, `body`). **Shoots off 1 body part** (applying its Body Shredder handicap!) and instantly deposits **`round(quota * 0.33 * power)`** cash into shared bank! *(Note: in original GWYF, teammates can even shoot each other's parts off for chaos; self-target default + optional raycast teammate target if within 5 m!)* |
| 7 | `drink` | **Drink** | `5` | Active | `handle` | Heavy gold-rimmed clear beer stein filled with glowing emerald brew, chunky handle, bubbling white foam crown, and `2×` vintage front label. | Grants **Drunk Profit Boost** (`2×` profit = `+100% * power`) for **`30 s * power`** with sinusoidal camera roll wobble (`±0.14 rad`) and gentle blur/saturation shader. |
| 8 | `time_machine` | **Time Machine** | `6` | Active | `cradle` | Brass & cobalt pocket chronometer on cradle with glowing cyan clock dial (`↺ 60s`), counterclockwise spinning hands, stopwatch crown, and twin copper temporal coils. | Host keeps rolling 2 s snapshots up to `60 s`. Activating **rewinds shared `bank`, `timer_remaining`, `player_stats`, and `last_win/last_loss`** back `~60 s` and broadcasts forced `STATE_SNAPSHOT` to all peers! |
| 9 | `camera` | **Camera** | `6` | Active | `cradle` | Chunky retro silver-and-black-leather SLR camera with protruding telescoping blue-glass lens, glowing yellow flash window, and red shutter button. | Requires a team win within the last **`20 s`**. Snaps a flash photo to earn **`round(last_win * 0.35 * power)`** bonus cash immediately! |
| 10 | `stake_holder` | **Stake Holder** | `6` | **Passive** | `cradle` | Purple-and-gold executive trophy pedestal with 4 rising 3D violet/gold stock bars and a glowing emerald diagonal upward arrow. | **Passive:** Boosts power of all other active & passive team items by **`+20%` per stack**. |
| 11 | `microphone` | **Microphone** | `6` | Active | `handle` | Vintage lounge-singer chrome mesh ball microphone with glossy hot-pink tapered handle, glowing pink collar ring, and weighted desktop base. | Requires player's **Mouth** attached! Activates **`25 s * power`** pink `6.5 m` floor aura around player; singing/speaking (or holding `V` hum boost fallback) scales nearby win profits by up to **`+60% * power`**. |
| 12 | `insurance` | **Insurance** | `7` | **Passive** | `cradle` | Beveled steel-rimmed heraldic heater shield with teal enamel face and embossed golden guardian cross on mini display plinth. | **Passive:** Reduces every losing bet's loss by **`25% * stacks * power`** (capped at `75%` reduction). |
| 13 | `gamblers_confidence` | **Gambler's Confidence** | `7` | **Passive** | `cradle` | Dark-steel & gold chalice base with layered emissive orange/yellow sculpted flame tongues and a tilted white lucky die nestled in front. | **Passive:** Increases every winning bet's profit by **`+50% * stacks * power`** all day. |
| 14 | `holy_statue` | **Holy Statue** | `7` | Active | `cradle` | Sacred marble-and-gold serene moai/idol statuette on stepped plinth with folded prayer arms, glowing yellow eyes, and floating overhead halo. | Deploy on Casino Floor (`3.6×` world scale) creating a **`7.5 m * sqrt(power)`** glowing gold floor ring with **`round(3 * power)` charges**. Any losing bet made inside the aura is **100% refunded** (`-1` charge; statue despawns at 0 charges). |
| 15 | `bonus_draw` | **Bonus Draw** | `8` | **Passive** | `cradle` | Fan of 3 chunky emerald-and-gold VIP raffle tickets (`★ +1 ★` / `777`) clipped together in a golden clasp on dark-green stand. | **Passive:** Every profitable bet has a **`min(95%, (15% + 10%*(stacks-1)) * power)`** chance to drop **`+1 Bonus Ticket`**. |

### 3.6 Settlement Summary, Punishment Sequence & Day 13 Apex Penthouse
1. **Settlement Summary (Quota Met):**
   - Displays Day & Floor cleared, Starting Bank → Ending Bank (`±$Delta`), Quota target & excess percentage (`ratio * 100%`).
   - **Ticket Rewards:**
     - Base clear reward: **`+3 Tickets`**
     - Excess quota bonus (highest reached tier): `>= 110%` → `+1`, `>= 150%` → `+2`, `>= 200%` → `+4`, `>= 300%` → `+6` Tickets.
     - Plus Daily Challenge completion status (`+2` to `+5` Tickets).
   - **Per-Player Leaderboard:** Every player's `day_bets`, `day_wagered`, `day_won`, `day_net`, and cumulative `run_net`, highlighting **★ Biggest Winner** and **▼ Biggest Loser**.
   - **Excess Carryover:** `50%` of `max(0, bank - quota)` adds onto next day's base quota.
   - Host clicks **"Next Day"** → transitions to Day `day + 1` Lobby (or **Day 13 Apex Penthouse** after Day 12!).
2. **Punishment Sequence (Quota Missed):**
   - Triggered when `bank < quota` or `bank <= 0` at day end.
   - **Original GWYF Flavor:** Dark-humor execution sequence (Loan Shark's henchmen / dumped in a cornfield or dropped into the Shark Tank) with dramatic red lighting, punishment SFX, final run stats summary, and Host **"Start New Run"** button resetting to Day 1 Lobby.
3. **Day 13 — Apex Penthouse (`phase == "day13"`):**
   - **No gambling tables!** A grand obsidian-and-gold marble penthouse hall (`34 m × 34 m`) with a velvet red carpet runner (`4.5 m` wide) trimmed in gold leading to an overhead banner: **`DAY 13 — THE FINAL CHOICE`**.
   - **Center (`0, 0, -6.5`): Giant Emerald & Gold Pay Off Debt ATM:**
     - Requires `bank >= $14,000,000` (`FINAL_DEBT`).
     - Interact (`[E]`) → wires the full `$14M` debt → **Ending 1 / 3: DEBT PAID! (Safe Ending)** — Loan Shark cancels your contract and you walk free.
   - **Left (`-7.5, 0, -2.5`): Double-or-Nothing Giant Spinning Gold Coin Pedestal:**
     - Accessible regardless of balance (last-ditch hope if `< $14M`, or ultimate greed if `>= $14M`!).
     - Interact (`[E]`) → seeded 50/50 flip (`flip_final_coin()`), giant coin launches, spins dramatically, and lands:
       - **HEADS (50%) → Ending 2 / 3: DOUBLE OR NOTHING WON!** — You double your fortune and become the new owner of Jeff Booth's Paradise!
       - **TAILS (50%) → Ending 3 / 3: DOUBLE OR NOTHING LOST!** — Bank drops to `$0`, penthouse trapdoor opens straight into the shark tank!

---

## 4. Gap Matrix: Original Steam GWYF vs `legacy/` vs Current Godot 4.8 Phase 1

| Area | Original Steam GWYF | `legacy/` (Three.js) | Current Godot 4.8 Phase 1 | Wave 2 Action Needed |
| :--- | :--- | :--- | :--- | :--- |
| **Floors 1–4 & Scaling** | 4 themed floors, escalating stakes & quotas | All 4 floors implemented with distinct palettes, lights & bet limits | **Floor 1 ONLY** (`config.gd` has 1 floor; `game_state.gd:249` hardcodes `floor_num = 1`) | Add Floors 2–4 configs, per-floor carpet/wall/light themes, and floor-aware `FloorLayout.generate()`. |
| **10 Floor 2 & 3 Machines** | All 16 machines playable | All 16 machines playable with custom 3D models & self-tests | **0 of 10 implemented** (only Floor 1's 6 exist) | Build Blender `.glb` + GDScript logic & 3D controllers for `penguin_cross`, `crash`, `hilo`, `keno`, `plinko`, `money_wheel`, `dragon_tower`, `poker_1p`, `mine_sweeper`, `baccarat`. |
| **Slots (`slots.glb`)** | Egyptian reels with clear symbols + pull lever + coin pour | 8-stop textured Egyptian reels, draggable lever, suspense, coin pour | **Blank cream cylinders** (no symbols!), static joined lever, no coin pour | Add 8-face upright Egyptian symbols (`Eye/Ankh/Scarab/Lotus`), animated `LeverPivot`, suspense timing, coin pour VFX. |
| **Wheel of Fortune** | Direct multiplier wheel with text on wedges + pegs + clapper | 24-wedge labeled texture, 24 pegs, spring clapper, pull handle, chase bulbs | **Unlabeled colored strips**, no pegs, static clapper, no pull handle | Bake/label all 24 multiplier wedges (`0×..8×`), add 24 rim pegs, hinged `ClapperPivot`, `PullHandle`, chase bulbs. |
| **Street Craps** | Multi-roll Point phase with pipped dice & ON/OFF puck | Pipped dice, pyramid rubber back wall, ON/OFF puck, manual Point `ROLL` | **Blank white cubes** (no pips!), no puck/point boxes, **auto-loops 40 rolls in 1 throw** | Add pipped crimson dice, point boxes + flipping ON/OFF puck, pyramid bumper wall, and interactive host-synced Point `ROLL` action! |
| **Roulette** | Full 37-pocket wheel + full felt grid + dolly + chip stacks | 37 pockets + 0–36 & outside felt grid + glass dolly + 3D chip stacks | Only **18** visual rotor wedges and **7** felt spots (`red/black/even/odd/low/high/0`) | Upgrade rotor to 37 numbered pockets + add dozens/columns/straight numbers (or labeled felt pads) + placed 3D chip stacks + glass dolly. |
| **Blackjack & Duck Race** | 3D cards dealing / animated racing ducks with gate & finish | 3D flying cards + score plaques; starting gate + flapping ducks + strobe | Blackjack uses flat text `Label3D` cards; Duck Race has no gate/strobe/flapping | Upgrade Blackjack to 3D dealt cards + score plaques; add Duck Race starting gate, wing flap, bobbing, finish strobe. |
| **15 Sketchy Items** | 15 items bought at Trailer, delivered by Sketchy Guy, used in Casino | All 15 items modeled (`item_models.js`) & working host-authoritatively | **0 of 15 implemented** (no inventory, no hotbar, no item models, no effects) | Build 15 low-poly Blender item `.glb`s, `ItemSystem` autoload/manager, hotbar `1–9` + LMB use + `Q` stow, and host-authoritative bet/aura/rewind hooks. |
| **Item Trailer & Sketchy Guy** | Physical pickup → Checkout Box → BUY / REROLL → Elevator pickup | Fully implemented physical shelf, crate, BUY/REROLL, Sketchy Guy delivery | Both show **"Coming soon"** toast! | Implement 4 physical shelf items, E pickup, Checkout Box drop/toss, BUY & REROLL buttons, and Sketchy Guy delivery in `elevator.gd`. |
| **Body Shredder** | Sell Eye/Mouth/Body for Tickets + handicaps + buyback | Fully implemented with 50% eye blackout, mute, 0.45m rolling head | Shows **"Coming soon"** toast! | Implement Shredder modal + host Ticket RPC + Eye blackout overlay, Mouth mute/mic lock, Body rolling-head camera & puppet state. |
| **Lobby Props** | Cardboard box, Basketball hoop score, Bat + Test Buddy ragdoll, Wardrobe (hats/outfits/acc), Hot Tub, Plushies | All implemented in `lobby.js` | Hoop has no scoring/charge-throw; Bat has no swing/Test Buddy; Wardrobe lacks outfits/accessories; no Cardboard Box/Hot Tub/Plushies | Wire Basketball charge-throw & hoop score sensor, Bat swing + Test Buddy ragdoll, Wardrobe outfits/accessories/Ticket unlock, Phone 1-Ticket challenge reroll, plus Cardboard Box & Hot Tub. |
| **Punishment & Day 13 Penthouse** | Grim punishment cutscene + Day 13 `$14M` ATM vs 50/50 Coin Flip | Punishment modal + full 3D `Day13Scene` (ATM + giant spinning Coin + 3 Endings) | Punishment shares Summary modal; **Day 13 Penthouse completely absent** | Add atmospheric Punishment sequence and full 3D `day13_penthouse.tscn` scene with `$14M` Pay Off Debt ATM, giant spinning Double-or-Nothing Coin, and all 3 Endings. |
