// POST /api/journal/login  { name?, passcode }
// name is interaction-only: never validated, never logged.
// passcode is checked server-side against the Cloudflare Secret JOURNAL_PASSCODE.
import {
  jsonNoStore, issueSessionToken, sessionCookie, passcodeMatches,
  clientIp, rateLimitCheck, rateLimitRecordFailure, rateLimitReset, nowSeconds,
} from "../../_lib.js";

export async function onRequestPost({ request, env }) {
  const now = nowSeconds();
  const ip = clientIp(request);
  const limit = rateLimitCheck(ip, now);
  if (!limit.allowed) {
    return jsonNoStore(
      { ok: false, error: "尝试次数过多，请稍后再试。" },
      429,
      { "Retry-After": String(limit.retryAfter) }
    );
  }

  const passExpected = env.JOURNAL_PASSCODE;
  const secret = env.JOURNAL_SESSION_SECRET;
  if (!passExpected || !secret || String(secret).length < 16) {
    // fail closed: auth not configured -> private area unavailable
    return jsonNoStore({ ok: false, error: "私人区暂未开放。" }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonNoStore({ ok: false, error: "请求格式不正确。" }, 400);
  }
  const passcode = typeof body?.passcode === "string" ? body.passcode : "";
  if (!/^\d{6}$/.test(passcode)) {
    rateLimitRecordFailure(ip, now);
    return jsonNoStore({ ok: false, error: "暗号是六位数字。" }, 400);
  }

  if (!passcodeMatches(passcode, String(passExpected))) {
    rateLimitRecordFailure(ip, now);
    return jsonNoStore({ ok: false, error: "暗号不对。" }, 401);
  }

  rateLimitReset(ip);
  const token = await issueSessionToken(String(secret), now);
  return jsonNoStore(
    { ok: true, redirect: "/private/journal/" },
    200,
    { "Set-Cookie": sessionCookie(token, 2 * 60 * 60) }
  );
}

export function onRequest({ request }) {
  return jsonNoStore({ ok: false, error: "Method not allowed" }, 405, { Allow: "POST" });
}