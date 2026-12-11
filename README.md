# Shark's Paradise — 3D Co-op Casino

Pure front-end 3D first-person casino game built with Three.js, cannon-es, and PeerJS (1–6 players, room-code co-op, no accounts or email login required).

Supports **3 deployment / run modes** out of the box:
- **Cloudflare Workers (Recommended)**: Single-project Static Assets hosting + same-origin `/api/turn-credentials` API for automatic ephemeral TURN relay credentials (free 1 TB/month TURN tier, zero CORS issues).
- **GitHub Pages / Any Static Host**: Automatically falls back to STUN (or optional static TURN in `js/config.js`).
- **Local `file://` Double-Click**: Open `index.html` directly with zero build step and zero CORS errors.

---

## Cloudflare Workers Deployment & Free TURN Relay (Recommended)

### English: Deploy to Cloudflare Workers + Enable Free Realtime TURN

#### 1. Deploy the Worker (Static Assets + API)
This repository already includes `wrangler.jsonc`, `.assetsignore`, and `worker/index.js`.

- **Option A — GitHub Auto-Deploy (Cloudflare Dashboard):**
  1. Open **Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git**.
  2. Select this GitHub repository (`sharks-paradise`).
  3. Keep **Build command** empty, set **Deploy command** to `npx wrangler deploy` (Wrangler automatically reads `wrangler.jsonc`), and click **Save and Deploy**.
- **Option B — CLI Deploy (Wrangler):**
  ```bash
  npx wrangler login
  npx wrangler deploy
  ```
- **Local Preview (Static Assets + `/api/turn-credentials`):**
  ```bash
  npx wrangler dev
  ```

> **Safe Degradation:** Even before TURN Secrets are configured, `/api/turn-credentials` safely returns `200 { "iceServers": [], "mode": "stun-only" }` and the game works immediately over STUN.

#### 2. Create a Free Cloudflare Realtime TURN Key & Set Secrets
Cloudflare Realtime TURN provides a generous free tier (**1 TB/month** egress) with short-lived dynamic credentials generated server-side so your API token is never exposed to browsers.

1. Open **Cloudflare Dashboard → Calls / Realtime → TURN → Create**.
2. Name the key (e.g. `sharks-paradise-turn`) and create it.
3. Copy the **TURN Token ID** (`CF_TURN_TOKEN_ID`) and **API Token** (`CF_TURN_API_TOKEN`).
4. Upload both values as Worker Secrets via CLI:
   ```bash
   npx wrangler secret put CF_TURN_TOKEN_ID
   npx wrangler secret put CF_TURN_API_TOKEN
   ```
   *(Alternatively, add them in **Cloudflare Dashboard → Workers & Pages → `sharks-paradise` → Settings → Variables and Secrets** as **Secret** variables.)*
5. Done! Every room creation or join automatically fetches fresh 1-hour TURN credentials from same-origin `/api/turn-credentials` (cached in memory for `< 80%` of TTL).

---

### 中文：部署到 Cloudflare Workers 并配置免费 Realtime TURN 中继

#### 1. 部署 Worker（静态资源托管 + 同源接口）
仓库已内置 `wrangler.jsonc`、`.assetsignore` 与 `worker/index.js`，单项目同时托管全部静态前端与 `/api/turn-credentials` 接口。

- **方式 A — 关联 GitHub 自动部署（推荐）：**
  1. 登录 **Cloudflare 控制台 → Workers 和 Pages → 创建 → Worker → 连接到 Git**。
  2. 选择本 GitHub 仓库（`sharks-paradise`）。
  3. **构建命令**留空，**部署命令**保持 `npx wrangler deploy`（自动读取 `wrangler.jsonc`），点击 **保存并部署**。
- **方式 B — 命令行直接部署（Wrangler）：**
  ```bash
  npx wrangler login
  npx wrangler deploy
  ```
- **本地开发预览（同时测试静态页面与 `/api/turn-credentials`）：**
  ```bash
  npx wrangler dev
  ```

> **安全降级说明：** 即使暂未配置 TURN Secrets，`/api/turn-credentials` 也会安全返回 `200 { "iceServers": [], "mode": "stun-only" }`，前端自动使用默认 STUN 正常联机，不会报错。

#### 2. 免费创建 Cloudflare Realtime TURN 密钥并配置 Secrets
Cloudflare Realtime TURN 提供免费额度（每月 **1 TB** 流量），且通过 Worker 服务端实时签发 1 小时短期凭证，浏览器端不会暴露任何永久密钥：

1. 登录 **Cloudflare 控制台 → Realtime（或 Calls）→ TURN → 创建（Create）**。
2. 填写名称（例如 `sharks-paradise-turn`）并创建。
3. 复制页面生成的 **TURN Token ID**（对应 `CF_TURN_TOKEN_ID`）与 **API Token**（对应 `CF_TURN_API_TOKEN`）。
4. 在项目根目录执行以下命令写入 Worker Secrets：
   ```bash
   npx wrangler secret put CF_TURN_TOKEN_ID
   npx wrangler secret put CF_TURN_API_TOKEN
   ```
   *（也可以在 **Cloudflare 控制台 → Workers 和 Pages → `sharks-paradise` → 设置 → 变量和机密** 中手动添加这两项加密机密。）*
5. 配置完成后立即生效：建房与进房会自动从同源 `/api/turn-credentials` 获取动态 TURN 凭证并在内存中缓存（有效期 `< TTL × 0.8`），大幅提升跨运营商/严格 NAT 下的联机成功率。

---

## Alternative: Static-Only TURN Fallback (`js/config.js`)

If you host purely on **GitHub Pages** or open `index.html` locally via `file://` (where `/api/turn-credentials` is unavailable), the game automatically falls back to `CONFIG.NET.ICE_SERVERS` in `js/config.js`.

### English: Manual TURN Credentials (Static Hosting Only)
1. Create a free account at **Metered.ca** (`https://www.metered.ca/tools/openrelay/`) (free 50 GB/month tier).
2. In your dashboard, open **TURN Server → Credentials** and copy `urls`, `username`, and `credential`.
3. Open `js/config.js`, locate `CONFIG.NET.ICE_SERVERS`, uncomment the TURN block, and paste your values:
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
4. Save `js/config.js` (and re-bundle `index.html` if using the single-file build).

### 中文：纯静态托管下的手动 TURN 配置（仅 GitHub Pages / 本地文件需要）
1. 前往 **Metered.ca**（`https://www.metered.ca/tools/openrelay/`）注册免费账号（每月 50 GB 流量）。
2. 在控制台 **TURN Server → Credentials** 复制 `urls`、`username` 和 `credential`。
3. 打开 `js/config.js`，找到 `CONFIG.NET.ICE_SERVERS`，取消注释 TURN 示例块并粘贴：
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
4. 保存 `js/config.js`（若使用单文件 `index.html`，重新打包即可）。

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
   - Window B selects a choice on any machine (e.g. `Roulette #1` or `Baccarat #1`), sets a bet on the Betting Terminal keypad, and presses the machine's physical Bet Button (`SPIN`/`DEAL`/`START`).
   - **Expected:** Both Host and Guest play the exact same physical animation/cards/spin and immediately show the same updated `Bank`, floating P&L text, and matching `Checksum`.
5. **Shared machine bet amount & multi-player play:**
   - Window A sets `Roulette #1` bet to `$300`; Window B sees `$300` immediately on the same keypad and presses `SPIN` to place bets credited to Window B in the `Tab` scoreboard.
6. **Timer ends (host-authoritative settlement):**
   - Let the timer expire (or click **Set Timer 10s** in Host's `F2` Debug modal).
   - **Expected:** Both Host and Guest open the exact same End-of-Day Summary (or Punishment) modal at the same time with per-player P&L totals; when Host clicks **Next Day**, both return to the Lobby together.
7. **Guest closes tab and reopens (rejoin) / Host leaves:**
   - Close Window B, reopen it within 2 minutes, use the same display name and room code, and join again.
   - **Expected:** Guest rejoins the exact active room, scene, floor machines, and timer with their spot restored. Closing Window A (Host) shows **"Host left the room"** on Window B with **"Continue Solo from Snapshot"**.
