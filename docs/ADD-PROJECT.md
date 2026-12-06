# 新增计算项目指南（/research/<slug>/）

1. 复制 `dist/research/teim/index.html` 到 `dist/research/<slug>/index.html`，改：
   - `<title>`、`<h1>`、`<meta name="description">`
   - `.dateline` 里的 `<time datetime="YYYY-MM-DD">` 与显示日期
   - `.intro` 项目简介
   - `<ol class="progress">` 进展条目：每条 `<li>` 含 `.row`（h3 标题 + 状态徽章）、正文 `<p>`、`<p class="read">如何理解…</p>`
   - 状态徽章：`badge ok`（已收敛/频率确认）、`badge warn`（试算未收敛/待确认）、`badge pending`（阶段性/未启动）
   - `.finding` 目前的判断、`#next-title` 下一步
2. `dist/research/index.html`：在 `<ul class="project-list">` 里加一个 `<li><a class="project-card" href="/research/<slug>/">…</a></li>`（标题、资料日期、徽章、摘要），并把「共 N 项」计数 +1。
3. （可选）`dist/index.html`「最近公开更新」加同款卡片。
4. 不需要改 `functions/`、`_routes.json`、样式——公开页纯静态，导航自动生效。
5. 文案纪律：标注更新日期/状态/证据/下一步；区分正常结束、几何收敛、频率结果、路径验证；作业编号、内部站点地址、实验室归属、原始文件不进公开页。