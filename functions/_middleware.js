// Legacy public paths from the old single-page layout must NOT leak private data.
// /data/*, /images/*  -> gated: valid session required, then served from PRIVATE_ASSETS.
// /journal, /journal.html, /index.html aliases -> 404 (journal moved to /private/journal/).
// Everything here is included in dist/_routes.json so Functions handle it.
import {
  hasValidSession, privateObjectKey, contentTypeForKey,
  jsonNoStore, denyHtml, wantsHtml,
} from "./_lib.js";

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // Public routes: fall through to static assets untouched.
  if (!path.startsWith("/data/") && !path.startsWith("/images/") &&
      path !== "/journal" && path !== "/journal/" && path !== "/journal.html" &&
      path !== "/index.html") {
    return next();
  }

  // Old HTML aliases: the journal no longer lives at these URLs.
  if (path === "/journal" || path === "/journal/" || path === "/journal.html" || path === "/index.html") {
    if (path === "/index.html") {
      // canonical home is "/" — redirect, never serve private content here
      return new Response(null, { status: 308, headers: { Location: "/" } });
    }
    return wantsHtml(request)
      ? denyHtml(404, "日记已迁到私人区，请从首页的「私人日记」入口进入。")
      : jsonNoStore({ ok: false, error: "not found" }, 404);
  }

  // Old data/image paths: gate first, then map into the private bucket.
  if (!(await hasValidSession(request, env))) {
    if (wantsHtml(request)) {
      return new Response(null, {
        status: 302,
        headers: { Location: "/private/", "Cache-Control": "private, no-store" },
      });
    }
    return jsonNoStore({ ok: false, error: "unauthorized" }, 401);
  }

  const key = privateObjectKey(path);
  if (!key) return jsonNoStore({ ok: false, error: "not found" }, 404);

  const bucket = env.PRIVATE_ASSETS;
  if (!bucket || typeof bucket.get !== "function") {
    return jsonNoStore({ ok: false, error: "private storage unavailable" }, 503);
  }
  let obj;
  try { obj = await bucket.get(key); } catch {
    return jsonNoStore({ ok: false, error: "private storage error" }, 503);
  }
  if (!obj) return jsonNoStore({ ok: false, error: "not found" }, 404);

  return new Response(obj.body, {
    status: 200,
    headers: {
      "Content-Type": contentTypeForKey(key),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
