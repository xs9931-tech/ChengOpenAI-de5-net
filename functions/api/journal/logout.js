// POST /api/journal/logout — clears the session cookie.
import { jsonNoStore, clearSessionCookie } from "../../_lib.js";

export async function onRequestPost() {
  return jsonNoStore(
    { ok: true, redirect: "/private/" },
    200,
    { "Set-Cookie": clearSessionCookie() }
  );
}

export function onRequest() {
  return jsonNoStore({ ok: false, error: "Method not allowed" }, 405, { Allow: "POST" });
}