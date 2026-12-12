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

## 2-Window Browser Test Guide (Normal + Incognito — 7 Scenarios)

Open `index.html` (or `http://localhost:<port>/dev.html`) in **two browser windows on one computer**: Window A (Normal = **Host**) and Window B (Incognito = **Guest**). Press **`F3`** in both windows to open the Network Debug Overlay (`Role`, `Phase`, `Day`, `Seed`, `Bank`, `Tickets`, `Timer`, `Last Snap Age`, `Ping`, `Desyncs`, `Checksum`, `Machines`).

1. **Guest joins in the lobby:**
   - Window A clicks **Co-op (M) → Create Room** and copies the 6-character code. Window B sets a name, pastes the code, and clicks **Join Room**.
   - **Expected:** Both windows see each other's 3D plush avatar, identical `Bank`, identical `Tickets`, identical Item Trailer `shopStock`, identical `Challenge`, and matching `Checksum` in `F3`.
2. **Guest enters the limo first (group travel):**
   - Answer the Loan Shark Phone. Window B boards the Limo first.
   - **Expected:** Window B waits and does **not** travel alone; `"Waiting for players 1/2"` appears on the 3D Limo sign and top HUD banner. When Window A boards, both transition together into the Elevator, and pressing the Elevator button moves both together onto the Casino Floor.
3. **Same casino floor, layout, and timer:**
   - **Expected:** Both arrive at the elevator exit of the same 46×48 Casino Floor with **≥ 12 machines** (`≥ 2` copies per game), identical machine placement (`daySeed` + `floorLayout`), and matching `Timer` (within 1 second via `PING`/`PONG` clock offset).
4. **Guest wins on a machine:**
   - Window B selects a choice on any machine (e.g. `Roulette #1` or `Baccarat #1`), types an amount on the 4×3 physical `BetKeypad`, and presses `CONFIRM`.
   - **Expected:** Both Host and Guest play the exact same physical animation/cards/spin and immediately show the same updated `Bank` and win banner (with matching `Checksum`).
5. **Both bet on the same machine:**
   - Window B types a digit on a machine's 4×3 keypad (`"Now betting: <Guest>"` appears on both windows). Window A tries to press a key or choice on the same machine.
   - **Expected:** Window A is rejected and sees `"In use by <Guest>"` in red on the keypad display. Walking > 4 m away or waiting 20 s without input releases the reservation.
6. **Timer ends (host-authoritative settlement):**
   - Let the timer expire (or click **Set Timer 10s** in Host's `F2` Debug modal).
   - **Expected:** Both Host and Guest open the exact same End-of-Day Summary (or Punishment) modal at the same time; when Host clicks **Next Day**, both return to the Lobby together.
7. **Guest closes tab and reopens (rejoin) / Host leaves:**
   - Close Window B, reopen it within 2 minutes, use the same display name and room code, and join again.
   - **Expected:** Guest rejoins the exact active room, scene, floor machines, and timer with their spot restored. Closing Window A (Host) shows **"Host left the room"** on Window B with **"Continue Solo from Snapshot"**.
