# Shark's Paradise — 3D Co-op Casino

Pure front-end 3D first-person casino game built with Three.js, cannon-es, and PeerJS (1–6 players, room-code co-op, no accounts or email login required).

---

## Cross-Network Multiplayer Setup (Free TURN Credentials)

PeerJS uses WebRTC. Players on the same Wi-Fi/LAN or friendly NATs connect directly via Google's public STUN servers. If two players are on strict NATs (mobile hotspots, university/corporate networks, or different ISPs), you should add a **TURN relay server** in `js/config.js`.

### English: How to Get Free TURN Credentials & Where to Paste Them
1. Create a free account at **Metered.ca** (`https://www.metered.ca/tools/openrelay/`) or **Twilio / Cloudflare Calls**. (Metered Open Relay offers a free 50 GB/month TURN tier with no credit card required.)
2. In your Metered dashboard, open **TURN Server → Credentials / API** and copy one `turn:...` entry containing:
   - `urls` (for example `turn:global.relay.metered.ca:80` or `turns:global.relay.metered.ca:443?transport=tcp`)
   - `username`
   - `credential`
3. Open `js/config.js` and find `CONFIG.NET.ICE_SERVERS` (around line 405).
4. Uncomment the TURN block and paste your values:
```js
ICE_SERVERS: [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  {
    urls: 'turn:global.relay.metered.ca:80',
    username: 'YOUR_TURN_USERNAME',
    credential: 'YOUR_TURN_PASSWORD',
  },
],
```
5. Save `js/config.js` (or re-bundle if using the standalone HTML).

### 中文：如何获取免费 TURN 中继凭证及填写位置
1. 前往 **Metered.ca**（`https://www.metered.ca/tools/openrelay/`）注册一个免费账号（免费版每月提供 50 GB 流量，无需信用卡）。
2. 登录后进入控制台的 **TURN Server → Credentials** 页面，复制以下三个字段：
   - `urls`（例如 `turn:global.relay.metered.ca:80` 或 `turns:global.relay.metered.ca:443?transport=tcp`）
   - `username`（用户名）
   - `credential`（密码/凭证）
3. 用文本编辑器打开 `js/config.js`，找到 `CONFIG.NET.ICE_SERVERS`（约第 405 行）。
4. 取消注释 TURN 示例块，并将你的 `urls`、`username` 和 `credential` 粘贴进去：
```js
ICE_SERVERS: [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  {
    urls: 'turn:global.relay.metered.ca:80',
    username: '你的_TURN_用户名',
    credential: '你的_TURN_密码',
  },
],
```
5. 保存 `js/config.js`（若使用单文件 HTML，则重新打包即可）。

---

## 2-Window Browser Test Guide (Verify All 7 Scenarios)

Open `index.html` (or `http://localhost:<port>/dev.html`) in **two browser windows** (Window A = Host, Window B = Guest) and press **`F3`** in both windows to open the Network Debug Overlay.

1. **Join & Sync:** Window A clicks **Co-op (M) → Create Room** (copies 6-char code). Window B enters the code and clicks **Join Room**. Verify both `F3` overlays show identical `Phase`, `Day`, `Seed`, `Bank`, `Tickets`, and `Checksum`.
2. **Group Travel (Limo & Elevator):** In Lobby, answer Shark Phone. Window B boards the Limo → verify `"Waiting for players 1/2"` appears on the 3D Limo sign and top HUD banner. Window A boards → both transition together into the Elevator, then into the Casino Floor.
3. **Scaled Hall & Walkways:** Verify the Casino Floor has **≥ 12 machines** (`≥ 2` copies per game) arranged in clear rows with **≥ 2.5 m** walkways.
4. **4×3 Physical BetKeypad:** Walk up to any machine (e.g. `Roulette #1`), press digits `1`, `0`, `0` on the 3D keypad → verify `"Now betting: <Name>"` syncs to both windows. Press `CONFIRM` → verify both windows deduct `$100` from the shared bank and play the exact same spin/roll outcome.
5. **Multi-Step & Mid-Game Actions:** Play `Blackjack` (Hit / Stand / Double) or `Dragon Tower` (Pick / Cash Out) as Guest → verify Host deducts Double wagers and both windows animate identical cards/tiles and payouts.
6. **Host-Only Timer & Items:** Verify Guest's `F3` timer tracks Host's `timerEndsAt` via `PING`/`PONG` offset. Use `Quota Gun` or `Time Machine` as Guest → verify Host applies and broadcasts the shared balance/rewind.
7. **Host Leave & Solo Resume:** Close Window A (Host) → verify Window B displays **"Host left the room"** with **"Continue Solo from Snapshot"**.
