// Shark's Paradise — Feedback & Cloudflare Workers AI Triage Worker
// Endpoint: https://sp-feedback-ai.joexiaoshenjing.workers.dev
// Routes:
//   POST /api/feedback              -> Player submits feedback; Workers AI triages & stores in KV
//   GET  /api/feedback?key=...      -> Developer fetches pending/all triaged items (JSON)
//   POST /api/feedback/decide       -> Developer approves/rejects/marks fixed (requires key)
//   GET  /admin?key=...             -> Lightweight developer review UI
//   GET  /health                    -> Health check

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

function htmlResp(html, status = 200) {
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function extractJsonObject(rawText) {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {}
  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first >= 0 && last > first) {
    try {
      return JSON.parse(trimmed.slice(first, last + 1));
    } catch {}
  }
  return null;
}

async function runAiTriage(env, payload) {
  const { category, message, locale, context } = payload;
  const systemPrompt = `You are the QA Triage Engineer for "Shark's Paradise" (鲨鱼天堂), a 1-6 player 3D Godot WebGL2 co-op casino game (inspired by Gamble With Your Friends) with:
- Lobby (Phone, Item Trailer shop, Body Shredder, Wardrobe, Basketball, Bat, Limo)
- Casino Entrance, Elevator (4 day-gated floors: F1 Days 1-3, F2 Days 4-6, F3 Days 7-9, F4 Days 10-12)
- 16 gambling machines, 15 sketchy items, dynamic quotas, bankruptcy auto-end, Burial Pit, Day 13 Penthouse
- Room-code WebRTC multiplayer (MQTT-WSS + Cloudflare TURN 443)

Your job: Review a player's feedback and decide whether it is a REAL, ACTIONABLE issue or constructive suggestion worth escalating to the developer for human review.

Reject (is_valid_issue: false) if:
- Gibberish, random characters, test spam ("asdf", "111", "test"), insults/profanity without actionable info
- Pure complaining about losing a fair gamble ("I lost all my money on roulette, rigged!") without describing an actual bug
- Completely unrelated to the game

Accept (is_valid_issue: true) if:
- Bug, crash, softlock, stuck state, visual/model/collider glitch, multiplayer sync/connection issue, UI/translation error, or a clear, thoughtful gameplay suggestion.

Respond ONLY with a valid JSON object (no markdown fences, no extra text):
{
  "is_valid_issue": true or false,
  "severity": "critical" | "high" | "medium" | "low" | "invalid",
  "category": "bug" | "softlock" | "multiplayer" | "collision_3d" | "balance" | "suggestion" | "spam",
  "title": "简短中文标题（不超过25字）",
  "summary": "给开发者看的中文精炼总结（包含问题本质与复现场景）",
  "suspected_area": "可能涉及的模块（如 net.gd / lobby / machines / ui）",
  "player_reply": "${locale === "en" ? "Short polite reply in English telling the player whether it was escalated for developer review or needs more detail." : "给玩家的简短礼貌中文回复（纯简体中文，说明已通过审核提交给开发者，或说明未通过原因并请补充细节）"}"
}`;

  const userPrompt = JSON.stringify({
    player_category: category,
    player_message: message,
    locale,
    game_context: context,
  });

  const models = [
    "@cf/zai-org/glm-4.7-flash",
    "@cf/meta/llama-3.1-8b-instruct-fast",
    "@cf/meta/llama-3.1-8b-instruct",
  ];

  let lastErr = null;
  for (const model of models) {
    try {
      const out = await env.AI.run(model, {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 450,
        temperature: 0.1,
      });
      const text = typeof out === "string"
        ? out
        : (out?.choices?.[0]?.message?.content || out?.response || out?.result?.response || "");
      const parsed = extractJsonObject(text);
      if (parsed && typeof parsed.is_valid_issue === "boolean") {
        return { model, parsed };
      }
      lastErr = new Error("Unparseable AI output: " + String(text).slice(0, 120));
    } catch (e) {
      lastErr = e;
    }
  }
  console.error("AI triage failed, falling back to manual review:", lastErr?.message);
  return {
    model: "fallback",
    parsed: {
      is_valid_issue: true,
      severity: "medium",
      category: category || "bug",
      title: String(message).slice(0, 24),
      summary: `AI 审核暂不可用，已转人工复核：${String(message).slice(0, 200)}`,
      suspected_area: "unknown",
      player_reply: locale === "en"
        ? "Thank you! Your feedback has been queued for developer review."
        : "感谢反馈！已提交给开发者进行复核。",
    },
  };
}

async function maybeCreateGithubIssue(env, record) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return null;
  try {
    const body = [
      `## AI 初审结论`,
      `- **严重程度**：\`${record.ai.severity}\``,
      `- **分类**：\`${record.ai.category}\``,
      `- **疑似模块**：\`${record.ai.suspected_area}\``,
      `- **摘要**：${record.ai.summary}`,
      ``,
      `## 玩家原话`,
      `> ${record.message.replace(/\n/g, "\n> ")}`,
      ``,
      `## 游戏上下文`,
      `- **玩家**：${record.player_name} (${record.locale})`,
      `- **反馈编号**：\`${record.id}\``,
      `- **环境**：\`${JSON.stringify(record.context)}\``,
    ].join("\n");

    const resp = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
        "Accept": "application/vnd.github+json",
        "User-Agent": "sp-feedback-ai-worker",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: `[玩家反馈/${record.ai.severity}] ${record.ai.title}`,
        body,
        labels: ["player-feedback", `severity:${record.ai.severity}`],
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      return { number: data.number, url: data.html_url };
    }
  } catch (e) {
    console.error("GitHub issue creation failed:", e?.message);
  }
  return null;
}

function checkAdminKey(request, env, bodyKey = "") {
  const url = new URL(request.url);
  const supplied = url.searchParams.get("key") || request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") || bodyKey || "";
  if (!env.ADMIN_KEY) return true;
  return supplied === env.ADMIN_KEY;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return jsonResp({ ok: true, service: "sp-feedback-ai" });
    }

    // 1. Player submits feedback -> Workers AI triage -> KV (+ optional GitHub Issue)
    if (url.pathname === "/api/feedback" && request.method === "POST") {
      let body = null;
      try {
        body = await request.json();
      } catch {
        return jsonResp({ ok: false, error: "invalid_json" }, 400);
      }

      const message = String(body?.message || "").trim();
      const category = String(body?.category || "bug").trim().slice(0, 32);
      const playerName = String(body?.player_name || "Player").trim().slice(0, 32);
      const locale = String(body?.locale || "zh_CN").trim();
      const context = typeof body?.context === "object" && body.context !== null ? body.context : {};

      if (message.length < 4) {
        return jsonResp({
          ok: false,
          accepted: false,
          reply: locale === "en" ? "Please describe the issue in at least 4 characters." : "请至少输入 4 个字描述遇到的问题。",
        }, 400);
      }
      if (message.length > 1500) {
        return jsonResp({
          ok: false,
          accepted: false,
          reply: locale === "en" ? "Feedback is too long (max 1500 chars)." : "反馈内容过长（最多 1500 字）。",
        }, 400);
      }

      // Lightweight IP rate limit (max 6 submissions per 10 minutes)
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const rlKey = `rl:${ip}`;
      const rlCount = parseInt((await env.FEEDBACK_KV.get(rlKey)) || "0", 10);
      if (rlCount >= 6) {
        return jsonResp({
          ok: false,
          accepted: false,
          reply: locale === "en" ? "Too many submissions. Please try again in a few minutes." : "提交过于频繁，请几分钟后再试。",
        }, 429);
      }
      await env.FEEDBACK_KV.put(rlKey, String(rlCount + 1), { expirationTtl: 600 });

      const { model, parsed } = await runAiTriage(env, { category, message, locale, context });
      const now = Date.now();
      const id = `fb_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const accepted = Boolean(parsed.is_valid_issue);

      const record = {
        id,
        created_at: new Date(now).toISOString(),
        status: accepted ? "pending_review" : "ai_rejected",
        player_name: playerName,
        locale,
        player_category: category,
        message,
        context,
        ai_model: model,
        ai: {
          is_valid_issue: accepted,
          severity: String(parsed.severity || (accepted ? "medium" : "invalid")),
          category: String(parsed.category || category),
          title: String(parsed.title || message.slice(0, 24)),
          summary: String(parsed.summary || ""),
          suspected_area: String(parsed.suspected_area || ""),
          player_reply: String(parsed.player_reply || ""),
        },
        github_issue: null,
      };

      if (accepted) {
        record.github_issue = await maybeCreateGithubIssue(env, record);
      }

      await env.FEEDBACK_KV.put(`item:${id}`, JSON.stringify(record));

      // Update recent index
      const allRaw = await env.FEEDBACK_KV.get("index:all");
      const allList = allRaw ? JSON.parse(allRaw) : [];
      allList.unshift(id);
      if (allList.length > 200) allList.length = 200;
      await env.FEEDBACK_KV.put("index:all", JSON.stringify(allList));

      if (accepted) {
        const pendRaw = await env.FEEDBACK_KV.get("index:pending");
        const pendList = pendRaw ? JSON.parse(pendRaw) : [];
        pendList.unshift(id);
        if (pendList.length > 100) pendList.length = 100;
        await env.FEEDBACK_KV.put("index:pending", JSON.stringify(pendList));
      }

      console.log(JSON.stringify({ event: "feedback_triaged", id, accepted, severity: record.ai.severity, category: record.ai.category }));

      return jsonResp({
        ok: true,
        id,
        accepted,
        severity: record.ai.severity,
        title: record.ai.title,
        reply: record.ai.player_reply || (accepted
          ? (locale === "en" ? "AI approved! Escalated for developer review." : "AI 审核通过，已提交给开发者复核！")
          : (locale === "en" ? "AI could not confirm an actionable issue. Please add more details." : "AI 暂未识别到具体问题，请补充更详细的复现步骤。")),
      });
    }

    // 2. Developer lists feedback items
    if (url.pathname === "/api/feedback" && request.method === "GET") {
      if (!checkAdminKey(request, env)) {
        return jsonResp({ ok: false, error: "unauthorized" }, 401);
      }
      const statusFilter = url.searchParams.get("status") || "pending_review";
      const idxKey = statusFilter === "pending_review" ? "index:pending" : "index:all";
      const raw = await env.FEEDBACK_KV.get(idxKey);
      const ids = raw ? JSON.parse(raw) : [];
      const items = [];
      for (const id of ids.slice(0, 50)) {
        const it = await env.FEEDBACK_KV.get(`item:${id}`);
        if (it) {
          const parsed = JSON.parse(it);
          if (statusFilter === "all" || parsed.status === statusFilter) {
            items.push(parsed);
          }
        }
      }
      return jsonResp({ ok: true, count: items.length, items });
    }

    // 3. Developer updates review status (approved_for_antigravity | dismissed | fixed)
    if (url.pathname === "/api/feedback/decide" && request.method === "POST") {
      let body = null;
      try {
        body = await request.json();
      } catch {
        return jsonResp({ ok: false, error: "invalid_json" }, 400);
      }
      if (!checkAdminKey(request, env, String(body?.key || ""))) {
        return jsonResp({ ok: false, error: "unauthorized" }, 401);
      }
      const id = String(body?.id || "");
      const status = String(body?.status || "");
      if (!id || !["approved_for_antigravity", "dismissed", "fixed", "pending_review"].includes(status)) {
        return jsonResp({ ok: false, error: "invalid_params" }, 400);
      }
      const raw = await env.FEEDBACK_KV.get(`item:${id}`);
      if (!raw) return jsonResp({ ok: false, error: "not_found" }, 404);
      const record = JSON.parse(raw);
      record.status = status;
      record.reviewed_at = new Date().toISOString();
      await env.FEEDBACK_KV.put(`item:${id}`, JSON.stringify(record));

      if (status !== "pending_review") {
        const pendRaw = await env.FEEDBACK_KV.get("index:pending");
        if (pendRaw) {
          const pendList = JSON.parse(pendRaw).filter((x) => x !== id);
          await env.FEEDBACK_KV.put("index:pending", JSON.stringify(pendList));
        }
      }
      return jsonResp({ ok: true, record });
    }

    // 4. Lightweight Developer Review UI
    if (url.pathname === "/admin" && request.method === "GET") {
      if (!checkAdminKey(request, env)) {
        return htmlResp("<h1>401 Unauthorized</h1><p>Pass ?key=YOUR_ADMIN_KEY</p>", 401);
      }
      const key = url.searchParams.get("key") || "";
      return htmlResp(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>鲨鱼天堂 · 玩家反馈审核台</title>
<style>body{font-family:system-ui,sans-serif;background:#111827;color:#f3f4f6;max-width:960px;margin:24px auto;padding:0 16px}
.card{background:#1f2937;border:1px solid #374151;border-radius:10px;padding:16px;margin:12px 0}
.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;margin-right:6px;background:#374151}
.high,.critical{background:#991b1b}.medium{background:#92400e}.low{background:#065f46}
button{padding:6px 12px;border:0;border-radius:6px;cursor:pointer;margin-right:8px;font-weight:600}
.approve{background:#10b981;color:#052e16}.dismiss{background:#6b7280;color:#fff}.fixed{background:#3b82f6;color:#fff}
pre{background:#0f172a;padding:8px;border-radius:6px;overflow:auto;font-size:12px}</style></head>
<body><h1>鲨鱼天堂 · AI 初审反馈审核台</h1>
<div><button onclick="load('pending_review')">待审核</button><button onclick="load('all')">全部记录</button></div>
<div id="list">加载中...</div>
<script>
const KEY = ${JSON.stringify(key)};
async function load(st='pending_review'){
  const r = await fetch('/api/feedback?status='+st+'&key='+encodeURIComponent(KEY));
  const d = await r.json();
  const el = document.getElementById('list');
  if(!d.items || !d.items.length){ el.innerHTML='<p>暂无记录</p>'; return; }
  el.innerHTML = d.items.map(it => \`<div class="card">
    <div><span class="badge \${it.ai.severity}">\${it.ai.severity}</span><span class="badge">\${it.ai.category}</span><span class="badge">\${it.status}</span> <strong>\${it.ai.title}</strong></div>
    <p><b>AI 摘要：</b>\${it.ai.summary}（疑似模块：\${it.ai.suspected_area}）</p>
    <p><b>玩家原话（\${it.player_name}）：</b>\${it.message}</p>
    <pre>\${JSON.stringify(it.context)}</pre>
    <div>
      <button class="approve" onclick="decide('\${it.id}','approved_for_antigravity')">批准（交给 Antigravity 修改）</button>
      <button class="fixed" onclick="decide('\${it.id}','fixed')">标记已修复</button>
      <button class="dismiss" onclick="decide('\${it.id}','dismissed')">忽略</button>
    </div>
  </div>\`).join('');
}
async function decide(id, status){
  await fetch('/api/feedback/decide', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id, status, key: KEY})});
  load('pending_review');
}
load('pending_review');
</script></body></html>`);
    }

    return jsonResp({ ok: false, error: "not_found" }, 404);
  },
};
