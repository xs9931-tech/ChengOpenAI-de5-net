// Shared helpers for the private area (Cloudflare Pages Functions).
// Secrets: JOURNAL_PASSCODE (6-digit), JOURNAL_SESSION_SECRET (random server key).
// Binding: PRIVATE_ASSETS (private R2 bucket, public access OFF).
// Fail-closed: any missing config / storage / verification error denies access.

export const SESSION_COOKIE = "journal_session";
export const SESSION_TTL_SECONDS = 2 * 60 * 60; // 2 h

// ---------- base64url ----------
export function b64urlEncode(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlDecode(str) {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---------- HMAC session token ----------
async function hmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function issueSessionToken(secret, nowSeconds) {
  const exp = nowSeconds + SESSION_TTL_SECONDS;
  const nonce = b64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
  const payload = `v1.${exp}.${nonce}`;
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return `${payload}.${b64urlEncode(new Uint8Array(sig))}`;
}

export async function verifySessionToken(token, secret, nowSeconds) {
  if (typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp <= nowSeconds) return false;
  if (exp - nowSeconds > SESSION_TTL_SECONDS + 60) return false; // reject far-future tokens
  const payload = parts.slice(0, 3).join(".");
  let sig;
  try { sig = b64urlDecode(parts[3]); } catch { return false; }
  if (sig.length !== 32) return false;
  const key = await hmacKey(secret);
  return crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(payload));
}

// ---------- cookies ----------
export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx < 0) continue;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

export function sessionCookie(token, maxAge) {
  return `${SESSION_COOKIE}=${token}; Path=/private; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/private; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

// ---------- request helpers ----------
export function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

export function jsonNoStore(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

export function denyHtml(status, message) {
  // Minimal, non-revealing denial page for HTML navigations.
  const body = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>私人区暂不可用</title><link rel="stylesheet" href="/styles.css"></head>
<body><div class="site"><main id="main"><h1 style="font-size:1.5rem">私人区暂不可用</h1>
<p class="intro">${message}</p><p style="margin-top:18px"><a href="/private/">回到入口</a> · <a href="/">返回首页</a></p>
</main></div></body></html>`;
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function wantsHtml(request) {
  const accept = request.headers.get("Accept") || "";
  return accept.includes("text/html");
}

// ---------- session gate (used by every private request) ----------
export async function hasValidSession(request, env) {
  const secret = env.JOURNAL_SESSION_SECRET;
  if (!secret || typeof secret !== "string" || secret.length < 16) return false;
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[SESSION_COOKIE];
  if (!token) return false;
  try {
    return await verifySessionToken(token, secret, nowSeconds());
  } catch {
    return false;
  }
}

// ---------- rate limiting (best-effort, per-isolate; see README) ----------
const attempts = new Map(); // ip -> { count, windowStart, blockedUntil }
const WINDOW_SECONDS = 15 * 60;
const MAX_FAILURES = 8;
const BLOCK_SECONDS = 15 * 60;

export function clientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    "unknown"
  );
}

export function rateLimitCheck(ip, now) {
  const rec = attempts.get(ip);
  if (!rec) return { allowed: true, retryAfter: 0 };
  if (rec.blockedUntil && rec.blockedUntil > now) {
    return { allowed: false, retryAfter: rec.blockedUntil - now };
  }
  return { allowed: true, retryAfter: 0 };
}

export function rateLimitRecordFailure(ip, now) {
  let rec = attempts.get(ip);
  if (!rec || now - rec.windowStart > WINDOW_SECONDS) {
    rec = { count: 0, windowStart: now, blockedUntil: 0 };
    attempts.set(ip, rec);
  }
  rec.count += 1;
  if (rec.count >= MAX_FAILURES) rec.blockedUntil = now + BLOCK_SECONDS;
  // keep the map bounded
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) {
      if (now - v.windowStart > WINDOW_SECONDS && (!v.blockedUntil || v.blockedUntil <= now)) attempts.delete(k);
    }
  }
}

export function rateLimitReset(ip) {
  attempts.delete(ip);
}

// ---------- constant-time-ish passcode compare ----------
export function passcodeMatches(input, expected) {
  if (typeof input !== "string" || typeof expected !== "string") return false;
  if (input.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < input.length; i++) diff |= input.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// ---------- private asset key mapping (fixed prefix, no traversal) ----------
// URL /private/journal/            -> journal/index.html
// URL /private/journal/records.json-> journal/records.json
// URL /private/journal/images/x.jpg-> journal/images/x.jpg
// URL /private/images/album/x.jpg  -> journal/images/album/x.jpg (legacy alias, gated)
export function privateObjectKey(pathname) {
  let p = pathname;
  if (p === "/private" || p === "/private/") return "journal/index.html";
  if (p === "/private/journal" || p === "/private/journal/") return "journal/index.html";
  // legacy aliases from the old public layout, now gated:
  if (p === "/data/records.json") return "journal/records.json";
  if (p.startsWith("/images/")) p = "/private/journal" + p;
  if (p.startsWith("/private/journal/images/")) {
    p = "/private/images/" + p.slice("/private/journal/images/".length);
  }
  if (p === "/journal" || p === "/journal/" || p === "/journal.html" || p === "/index.html") {
    return null; // old HTML aliases: handled by caller as 404 (no private content at old URLs)
  }
  if (!p.startsWith("/private/")) return null;
  const rel = p.slice("/private/".length);
  // /private/ itself is the gate page; anything else must live under journal/
  if (rel === "" || rel === "index.html") return null;
  if (!rel.startsWith("journal/") && !rel.startsWith("images/")) return null;
  const tail = rel.startsWith("images/") ? rel : rel.slice("journal/".length);
  if (!tail) return "journal/index.html";
  // reject traversal, absolute paths, backslashes, query-ish chars, dotfiles
  if (
    tail.includes("..") || tail.includes("\\") || tail.startsWith("/") ||
    /[%\x00-\x1f]/.test(tail) || tail.split("/").some((s) => s.startsWith("."))
  ) return null;
  if (!/^[A-Za-z0-9._\-/]+$/.test(tail)) return null;
  return "journal/" + tail;
}

export function contentTypeForKey(key) {
  if (key.endsWith(".html")) return "text/html; charset=utf-8";
  if (key.endsWith(".json")) return "application/json; charset=utf-8";
  if (key.endsWith(".css")) return "text/css; charset=utf-8";
  if (key.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (key.endsWith(".jpg") || key.endsWith(".jpeg")) return "image/jpeg";
  if (key.endsWith(".png")) return "image/png";
  if (key.endsWith(".webp")) return "image/webp";
  if (key.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}
