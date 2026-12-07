// Middleware for /private/* — gate the gate-page, serve private journal assets.
//
// /private/            -> public gate HTML (six-digit passcode UI), or 302 to
//                         /private/journal/ when a valid session exists.
// /private/journal/*   -> session required; assets come ONLY from PRIVATE_ASSETS
//                         (private R2). Fail closed on any config/storage error.
import {
  hasValidSession, privateObjectKey, contentTypeForKey,
  jsonNoStore, denyHtml, wantsHtml,
} from "../_lib.js";

const GATE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>你是谁？ · ChengOpenAI</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <a class="skip" href="#main">跳到暗号输入</a>
  <div class="site">
    <header class="masthead">
      <a class="wordmark" href="/">ChengOpenAI <span>de5.net</span></a>
      <nav class="topnav" aria-label="站点导航">
        <a href="/">首页</a>
        <a href="/research/">计算项目</a>
        <a href="/private/" aria-current="page">私人日记</a>
      </nav>
    </header>
    <main id="main" tabindex="-1">
      <div class="gate">
        <h1>你是谁？</h1>
        <p class="hint">留个称呼，再对六位暗号。称呼只是页面上的招呼，不校验、不记录。</p>
        <form id="gate-form" autocomplete="off">
          <label for="visitor-name">称呼</label>
          <input type="text" id="visitor-name" name="name" maxlength="24" placeholder="比如：老朋友" autocomplete="off">
          <label id="code-label">六位暗号</label>
          <div class="code-grid" role="group" aria-labelledby="code-label">
            <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="1" class="code-cell" aria-label="暗号第 1 位" autocomplete="off">
            <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="1" class="code-cell" aria-label="暗号第 2 位" autocomplete="off">
            <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="1" class="code-cell" aria-label="暗号第 3 位" autocomplete="off">
            <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="1" class="code-cell" aria-label="暗号第 4 位" autocomplete="off">
            <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="1" class="code-cell" aria-label="暗号第 5 位" autocomplete="off">
            <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="1" class="code-cell" aria-label="暗号第 6 位" autocomplete="off">
          </div>
          <button type="submit" id="gate-submit">开门</button>
          <p class="msg" id="gate-msg" role="status" aria-live="polite"></p>
        </form>
        <p class="fineprint">暗号在服务端核对；连续输错会暂时限流。会话两小时后过期。</p>
      </div>
    </main>
    <footer class="sitefoot">
      <span><a href="/">← 返回首页</a></span>
      <span>私人内容仅对通过验证的访客展示</span>
    </footer>
  </div>
  <script>
  (function () {
    var cells = Array.prototype.slice.call(document.querySelectorAll(".code-cell"));
    var msg = document.getElementById("gate-msg");
    var form = document.getElementById("gate-form");
    var btn = document.getElementById("gate-submit");
    var nameInput = document.getElementById("visitor-name");

    cells.forEach(function (cell, i) {
      cell.addEventListener("input", function () {
        cell.value = cell.value.replace(/[^0-9]/g, "").slice(0, 1);
        if (cell.value && i < cells.length - 1) cells[i + 1].focus();
      });
      cell.addEventListener("keydown", function (e) {
        if (e.key === "Backspace" && !cell.value && i > 0) cells[i - 1].focus();
        if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); cells[i - 1].focus(); }
        if (e.key === "ArrowRight" && i < cells.length - 1) { e.preventDefault(); cells[i + 1].focus(); }
      });
      cell.addEventListener("paste", function (e) {
        e.preventDefault();
        var text = (e.clipboardData || window.clipboardData).getData("text").replace(/[^0-9]/g, "");
        for (var j = 0; j < cells.length; j++) cells[j].value = text[j] || "";
        cells[Math.min(text.length, cells.length - 1)].focus();
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var code = cells.map(function (c) { return c.value; }).join("");
      if (code.length !== 6) { msg.textContent = "请把六位暗号填完整。"; return; }
      btn.disabled = true;
      msg.textContent = "核对中…";
      fetch("/api/journal/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: code })
      }).then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
        .then(function (res) {
          if (res.body && res.body.ok) {
            try { sessionStorage.setItem("journal_visitor", nameInput.value || ""); } catch (err) {}
            msg.textContent = "门开了，正在进入…";
            window.location.href = res.body.redirect || "/private/journal/";
          } else {
            btn.disabled = false;
            msg.textContent = (res.body && res.body.error) || "开门失败，请稍后再试。";
            cells.forEach(function (c) { c.value = ""; });
            cells[0].focus();
          }
        })
        .catch(function () {
          btn.disabled = false;
          msg.textContent = "网络不通，请稍后再试。";
        });
    });
  })();
  </script>
</body>
</html>`;

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // --- the gate itself is public ---
  if (path === "/private" || path === "/private/" || path === "/private/index.html") {
    if (path === "/private") {
      return new Response(null, { status: 308, headers: { Location: "/private/" } });
    }
    if (await hasValidSession(request, env)) {
      return new Response(null, {
        status: 302,
        headers: { Location: "/private/journal/", "Cache-Control": "private, no-store" },
      });
    }
    return new Response(GATE_HTML, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // --- everything else under /private requires a valid session ---
  if (!(await hasValidSession(request, env))) {
    if (wantsHtml(request)) {
      return new Response(null, {
        status: 302,
        headers: { Location: "/private/", "Cache-Control": "private, no-store" },
      });
    }
    return jsonNoStore({ ok: false, error: "unauthorized" }, 401);
  }

  if (path === "/private/journal") {
    return new Response(null, {
      status: 308,
      headers: { Location: "/private/journal/", "Cache-Control": "private, no-store" },
    });
  }

  const key = privateObjectKey(path);
  if (!key) {
    return wantsHtml(request)
      ? denyHtml(404, "没有这个页面。")
      : jsonNoStore({ ok: false, error: "not found" }, 404);
  }

  const bucket = env.PRIVATE_ASSETS;
  if (!bucket || typeof bucket.get !== "function") {
    // fail closed: storage binding missing -> never fall back to static files
    return wantsHtml(request)
      ? denyHtml(503, "私人存储尚未配置，暂时无法打开日记。")
      : jsonNoStore({ ok: false, error: "private storage unavailable" }, 503);
  }

  let obj;
  try {
    obj = await bucket.get(key);
  } catch {
    return wantsHtml(request)
      ? denyHtml(503, "私人存储读取出错，暂时无法打开日记。")
      : jsonNoStore({ ok: false, error: "private storage error" }, 503);
  }
  if (!obj) {
    return wantsHtml(request)
      ? denyHtml(404, "没有这份记录。")
      : jsonNoStore({ ok: false, error: "not found" }, 404);
  }

  const headers = new Headers({
    "Content-Type": contentTypeForKey(key),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (obj.httpEtag) headers.set("ETag", obj.httpEtag);
  return new Response(obj.body, { status: 200, headers });
}
