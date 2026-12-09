# Shark's Paradise (v1.0)

Pure front-end 3D first-person co-op casino survival game built with Three.js (ES modules via import map), cannon-es physics/ragdolls, Web Audio procedural sound & music, and PeerJS WebRTC co-op + HRTF proximity voice chat.

## Run Locally
```bash
python3 -m http.server 8000
```
Then open `http://localhost:8000` in Chrome or Edge.

## Publish as a Shareable Public Link (Free, ~1 Minute)
Because there is no build step and no backend server, you can publish this folder directly on any static HTTPS host:
1. **Netlify Drop:** Drag and drop the `sharks-paradise` folder onto https://app.netlify.com/drop
2. **GitHub Pages:** Push the folder to a GitHub repo and enable Pages (Deploy from branch `main`).
3. **Cloudflare Pages / itch.io:** Upload the zip directly as an HTML5 game.

HTTPS is provided automatically by all of these hosts, enabling WebRTC co-op rooms and proximity voice chat across friends' browsers.

## Configuration
All tunable numbers (quotas, bet limits, payouts, RTP bounds, item prices/effects, timers, and `[VERIFY]` items) live in `js/config.js`.
