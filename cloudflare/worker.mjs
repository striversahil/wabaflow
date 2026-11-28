const BACKEND_KEY = "backend_url";
const ADMIN_PATH = "/__wabaflow/tunnel";
const HEALTH_PATH = "/__wabaflow/health";
const HOST_PATTERN = /^[a-z0-9-]+\.trycloudflare\.com$/i;

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

function parseBackend(value) {
  if (typeof value !== "string") return null;
  const raw = value.trim().replace(/\/+$/, "");
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (!HOST_PATTERN.test(parsed.hostname)) return null;
    if (parsed.pathname !== "/" || parsed.search || parsed.hash) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

async function getBackend(env) {
  if (!env.TUNNEL_KV) return null;
  return parseBackend(await env.TUNNEL_KV.get(BACKEND_KEY));
}

function sanitizeCookie(cookie) {
  return cookie.replace(/;\s*domain=[^;]*/gi, "");
}

async function handleSync(request, env) {
  const expected = "Bearer " + (env.SYNC_SECRET || "");
  if (!env.SYNC_SECRET || !safeEqual(request.headers.get("authorization") || "", expected)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid json" }, 400);
  }
  const backend = parseBackend(body && body.url);
  if (!backend) {
    return json({ ok: false, error: "expected a https://<name>.trycloudflare.com URL" }, 400);
  }
  await env.TUNNEL_KV.put(BACKEND_KEY, backend);
  return json({ ok: true, backend: backend });
}

async function proxy(request, env) {
  const backend = await getBackend(env);
  if (!backend) {
    return new Response("WabaFlow backend is not connected yet. Restart the tunnel and try again.", {
      status: 503,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "retry-after": "15",
      },
    });
  }

  const incoming = new URL(request.url);
  const target = new URL(backend);
  target.pathname = incoming.pathname;
  target.search = incoming.search;

  const headers = new Headers(request.headers);
  for (const name of [
    "host",
    "cf-connecting-ip",
    "cf-connecting-ipv6",
    "cf-ipcountry",
    "cf-ray",
    "cf-visitor",
    "x-real-ip",
  ]) {
    headers.delete(name);
  }
  headers.set("x-forwarded-host", incoming.host);
  headers.set("x-forwarded-proto", "https");

  const init = {
    method: request.method,
    headers: headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  const upstream = await fetch(target.toString(), init);
  const out = new Headers(upstream.headers);
  out.delete("transfer-encoding");
  out.delete("connection");
  out.delete("keep-alive");

  const cookies = typeof upstream.headers.getSetCookie === "function"
    ? upstream.headers.getSetCookie()
    : [];
  if (cookies.length > 0) {
    out.delete("set-cookie");
    for (const cookie of cookies) {
      out.append("set-cookie", sanitizeCookie(cookie));
    }
  }

  const location = out.get("location");
  if (location) {
    try {
      const resolved = new URL(location, backend);
      if (resolved.origin === backend) {
        out.set("location", resolved.pathname + resolved.search + resolved.hash);
      }
    } catch {
      // Leave malformed or external redirects untouched.
    }
  }

  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: out,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === ADMIN_PATH) {
      if (request.method !== "POST") return json({ ok: false, error: "method not allowed" }, 405);
      return handleSync(request, env);
    }
    if (url.pathname === HEALTH_PATH) {
      const backend = await getBackend(env);
      return json({
        ok: Boolean(backend),
        configured: Boolean(backend),
        backendHost: backend ? new URL(backend).host : null,
      });
    }
    return proxy(request, env);
  },
};
