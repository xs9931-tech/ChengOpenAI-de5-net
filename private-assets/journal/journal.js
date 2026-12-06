(function () {
  "use strict";
  var state = { records: [], tags: [], photos: [], activeTag: "", query: "", view: "list" };

  var listEl = document.getElementById("record-list");
  var albumEl = document.getElementById("album");
  var emptyEl = document.getElementById("empty");
  var countEl = document.getElementById("count");
  var tagbarEl = document.getElementById("tagbar");
  var searchEl = document.getElementById("search");
  var detail = document.getElementById("detail");

  // greet by the name typed at the gate (interaction only, stored client-side)
  try {
    var who = sessionStorage.getItem("journal_visitor");
    if (who) document.getElementById("journal-hello").textContent = who + "，欢迎进来。";
  } catch (e) {}

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function filtered() {
    var q = state.query.trim().toLowerCase();
    return state.records.filter(function (r) {
      if (state.activeTag && r.tags.indexOf(state.activeTag) < 0) return false;
      if (!q) return true;
      return [r.title, r.body, r.tags.join(" "), r.location, r.mood].join(" ").toLowerCase().includes(q);
    });
  }

  function render() {
    var rows = filtered();
    countEl.textContent = rows.length + " / " + state.records.length + " 条";
    emptyEl.hidden = rows.length > 0;
    listEl.innerHTML = rows.map(function (r) {
      return '<li class="record-card" tabindex="0" role="button" data-id="' + esc(r.id) + '" aria-label="打开记录：' + esc(r.title) + '">' +
        '<div class="row"><h3>' + esc(r.title) + '</h3><time datetime="' + esc(r.date) + '">' + esc(r.date) + '</time></div>' +
        '<div class="tags">' + r.tags.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") +
        (r.mood ? "<span>" + esc(r.mood) + "</span>" : "") + '</div>' +
        '<p class="excerpt">' + esc(r.body) + '</p></li>';
    }).join("");
    var photos = state.photos.concat(rows.filter(function (r) { return r.cover; }).map(function (r) {
      return { src: r.cover, title: r.title, date: r.date, label: r.date };
    }));
    albumEl.innerHTML = photos.map(function (photo) {
      return '<figure><img loading="lazy" src="' + esc(photo.src) + '" alt="' + esc(photo.title) + '">' +
        '<figcaption>' + esc(photo.title) + ' · <time datetime="' + esc(photo.date) + '">' +
        esc(photo.label || photo.date) + '</time></figcaption></figure>';
    }).join("") || '<p class="empty">相册还没有照片。</p>';
  }

  function openDetail(id) {
    var r = state.records.find(function (x) { return x.id === id; });
    if (!r) return;
    document.getElementById("detail-title").textContent = r.title;
    var d = document.getElementById("detail-date");
    d.textContent = r.date; d.setAttribute("datetime", r.date);
    document.getElementById("detail-meta").innerHTML =
      r.tags.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") +
      (r.mood ? "<span>心情：" + esc(r.mood) + "</span>" : "") +
      (r.location ? "<span>" + esc(r.location) + "</span>" : "");
    document.getElementById("detail-body").textContent = r.body;
    var img = document.getElementById("detail-img");
    if (r.cover) { img.src = r.cover; img.alt = r.title + " 的配图"; img.hidden = false; }
    else { img.hidden = true; img.removeAttribute("src"); }
    if (typeof detail.showModal === "function") detail.showModal();
    else detail.setAttribute("open", "");
    document.getElementById("detail-close").focus();
  }

  listEl.addEventListener("click", function (e) {
    var card = e.target.closest(".record-card");
    if (card) openDetail(card.getAttribute("data-id"));
  });
  listEl.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var card = e.target.closest(".record-card");
    if (card) { e.preventDefault(); openDetail(card.getAttribute("data-id")); }
  });
  document.getElementById("detail-close").addEventListener("click", function () { detail.close ? detail.close() : detail.removeAttribute("open"); });
  detail.addEventListener("click", function (e) { if (e.target === detail) detail.close(); });

  searchEl.addEventListener("input", function () { state.query = searchEl.value; render(); });

  function buildTagbar() {
    var html = '<button type="button" data-tag="" aria-pressed="true">全部</button>';
    state.tags.forEach(function (t) {
      html += '<button type="button" data-tag="' + esc(t) + '" aria-pressed="false">' + esc(t) + '</button>';
    });
    tagbarEl.innerHTML = html;
  }
  tagbarEl.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    state.activeTag = b.getAttribute("data-tag");
    tagbarEl.querySelectorAll("button").forEach(function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    render();
  });

  var tabList = document.getElementById("tab-list");
  var tabAlbum = document.getElementById("tab-album");
  function setView(v) {
    state.view = v;
    tabList.setAttribute("aria-selected", v === "list" ? "true" : "false");
    tabAlbum.setAttribute("aria-selected", v === "album" ? "true" : "false");
    document.getElementById("panel-list").hidden = v !== "list";
    document.getElementById("panel-album").hidden = v !== "album";
  }
  tabList.addEventListener("click", function () { setView("list"); });
  tabAlbum.addEventListener("click", function () { setView("album"); });

  document.getElementById("logout-btn").addEventListener("click", function () {
    fetch("/api/journal/logout", { method: "POST" })
      .then(function () { try { sessionStorage.removeItem("journal_visitor"); } catch (e) {} window.location.href = "/private/"; })
      .catch(function () { window.location.href = "/private/"; });
  });

  fetch("./records.json", { cache: "no-store" })
    .then(function (r) {
      if (r.status === 401 || r.status === 403) { window.location.href = "/private/"; throw new Error("unauthorized"); }
      if (!r.ok) throw new Error("load failed");
      return r.json();
    })
    .then(function (data) {
      state.records = (data.records || []).slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
      state.tags = data.tags || [];
      state.photos = data.photos || [];
      buildTagbar();
      render();
    })
    .catch(function (err) {
      if (String(err.message) !== "unauthorized") {
        emptyEl.hidden = false;
        emptyEl.textContent = "记录加载失败，请刷新重试。";
      }
    });
})();
