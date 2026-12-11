/**
 * Shark's Paradise — Cloudflare Worker (Static Assets + Same-Origin TURN Credentials API)
 *
 * Routes:
 *   GET /api/turn-credentials  -> Returns ephemeral Cloudflare Realtime TURN ICE servers
 *                                 (gracefully degrades to STUN-only when Secrets are unset).
 *   *                          -> Serves static assets via env.ASSETS.
 */

const TURN_TTL_SECONDS = 3600;
const TURN_UPSTREAM_TIMEOUT_MS = 5000;

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
      ...extraHeaders,
    },
  });
}

function isSameOriginRequest(request, requestUrl) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== requestUrl.origin) {
    return false;
  }

  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const referer = request.headers.get('Referer');
  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (refUrl.origin !== requestUrl.origin) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

async function handleTurnCredentials(request, env, requestUrl) {
  if (request.method !== 'GET') {
    return jsonResponse(
      { error: 'Method Not Allowed' },
      405,
      { Allow: 'GET' }
    );
  }

  if (!isSameOriginRequest(request, requestUrl)) {
    return jsonResponse({ error: 'Forbidden: same-origin requests only' }, 403);
  }

  const tokenId = typeof env?.CF_TURN_TOKEN_ID === 'string' ? env.CF_TURN_TOKEN_ID.trim() : '';
  const apiToken = typeof env?.CF_TURN_API_TOKEN === 'string' ? env.CF_TURN_API_TOKEN.trim() : '';

  if (!tokenId || !apiToken) {
    return jsonResponse({
      iceServers: [],
      mode: 'stun-only',
    });
  }

  const endpoint = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(tokenId)}/credentials/generate-ice-servers`;

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ttl: TURN_TTL_SECONDS }),
      signal: AbortSignal.timeout(TURN_UPSTREAM_TIMEOUT_MS),
    });

    if (!upstream.ok) {
      console.error(JSON.stringify({
        event: 'turn_credentials_upstream_error',
        status: upstream.status,
      }));
      return jsonResponse({
        iceServers: [],
        mode: 'stun-only',
        error: 'upstream_turn_error',
      }, 502);
    }

    const data = await upstream.json();
    const rawServers = Array.isArray(data?.iceServers)
      ? data.iceServers
      : (data?.iceServers ? [data.iceServers] : []);

    return jsonResponse({
      iceServers: rawServers,
      ttl: TURN_TTL_SECONDS,
    });
  } catch (err) {
    console.error(JSON.stringify({
      event: 'turn_credentials_fetch_failed',
      message: err instanceof Error ? err.message : String(err),
    }));
    return jsonResponse({
      iceServers: [],
      mode: 'stun-only',
      error: 'turn_fetch_failed',
    }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/turn-credentials') {
      return handleTurnCredentials(request, env, url);
    }

    if (env?.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
