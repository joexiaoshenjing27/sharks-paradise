# Shark's Paradise / 鲨鱼天堂 (Godot 4.8 Remake)

A 1–6 player first-person co-op 3D casino game rebuilt in **Godot 4.8 (GL Compatibility / WebGL2)** with stylized low-poly faceted cartoon models inspired by *Gamble With Your Friends*, room-code WebRTC multiplayer (no accounts or login), and full real-time English / Simplified Chinese (`en` / `zh_CN`) support.

一款基于 **Godot 4.8（Compatibility / WebGL2）** 重制的 1–6 人第一人称 3D 联机合作赌场游戏：还原《Gamble With Your Friends》风格的低多边形倒角卡通美学、粉色布偶手与豆子布偶角色、房间码主机权威 WebRTC 联机（免账号免登录）、以及实时中英双语切换。

---

## Play Online / 在线游玩

- **Godot 4.8 Web Version (Latest / 最新版)**: https://joexiaoshenjing27.github.io/sharks-paradise/
- **Legacy Three.js Version (旧版归档)**: https://joexiaoshenjing27.github.io/sharks-paradise/legacy/

---

## Phase 1 Playable Slice / 第一阶段可玩内容

- **Stylized Cartoon Art & UI**: Faceted pink puppet first-person hands, customizable bean-puppet avatars with hats (Top Hat, Cap, Beanie), clean four-corner HUD, Esc pause menu (strictly blocks gameplay inputs), Tab scoreboard, F3 network & performance overlay, and unified 4×3 + 4×1 betting keypad terminals.
- **Core Loop**: 3D Orbiting Main Menu → Neighborhood Lobby (Loan Shark Phone, Wardrobe, Basketball & Bat, Shark Fountain, Jeff's Stretch Limo, plus Item Trailer & Body Shredder placeholders) → Elevator (Sketchy Guy + animated doors) → **Floor 1 Casino (Neon Boardwalk)** with back-to-back paired machines scaled by player count (`≥ max(12, 2N + 4)`).
- **6 Playable Floor 1 Machines**: Roulette (`roulette`), Wheel of Fortune (`wheel_of_fortune`, direct multiplier incl. 0.1×/0.5×), Duck Race (`duck_race`), Blackjack (`blackjack`, with physical Hit/Stand/Double buttons), Pharaoh Slots (`slots`), and Street Craps (`street_craps`).
- **Host-Authoritative WebRTC Multiplayer**: 6-character room codes, `WebRTCMultiplayerPeer` + `ntfy.sh` public signaling with batched ICE candidates, shared bank & per-player daily/run P&L tracking, group travel ready system, 2s FNV-1a checksum desync detection, and 5s snapshot resync.

---

## Optional TURN Relay Configuration / 可选 TURN 中继配置

Default STUN servers work on most home networks. For strict corporate/symmetric NAT networks, add free TURN credentials (e.g. from [Metered.ca](https://www.metered.ca/tools/openrelay/) or [Cloudflare Realtime TURN](https://developers.cloudflare.com/realtime/turn/)) into `ICE_SERVERS` in `game/autoload/config.gd`:

默认 STUN 服务器适用于绝大多数家庭网络；如果遇到跨运营商/严格 NAT 无法直连，可在 `game/autoload/config.gd` 的 `ICE_SERVERS` 数组中取消注释并填入免费 TURN 凭证（如 Metered.ca 或 Cloudflare Realtime TURN）：

```gdscript
const ICE_SERVERS := [
	{"urls": ["stun:stun.l.google.com:19302"]},
	{"urls": ["stun:stun1.l.google.com:19302"]},
	{
		"urls": ["turn:YOUR_TURN_HOST:3478"],
		"username": "YOUR_TURN_USERNAME",
		"credential": "YOUR_TURN_PASSWORD",
	},
]
```

---

## Local Development & Build / 本地开发与构建

### Prerequisites / 环境要求
- **Godot 4.8-stable** (with `web_nothreads` export templates)
- **Blender 4.5 LTS** (for regenerating `.glb` assets)
- **Python 3.10+** (`fonttools`, `brotli` for font subsetting; stdlib only for SFX)

### Commands / 常用命令

```powershell
# 1. Regenerate all 25 low-poly cartoon GLB models
blender -b --factory-startup -P art/blender/build_all.py -- --out game/assets/models

# 2. Regenerate procedural WAV SFX & subset fonts (optional)
python art/tools/make_sfx.py
python art/tools/subset_fonts.py

# 3. Import assets & run headless Godot unit + i18n tests
godot --headless --path game --import
godot --headless --path game --script res://tests/run_tests.gd

# 4. Export Web build & serve locally (WebRTC requires HTTP, not file://)
godot --headless --path game --export-release "Web" ../build/web/index.html
python -m http.server 8080 -d build/web
```
