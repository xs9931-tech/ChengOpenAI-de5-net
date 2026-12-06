# ChengOpenAI-de5-net

个人站：公开计算项目进展 + 私人生活日记。主色 `#8A2B27`，浅底细边线，纯 HTML/CSS + 少量 JS，无框架。

线上：<https://chengopenai-de5-net.pages.dev>（Cloudflare Pages，发布目录 `dist`）。

## 目录结构

```
dist/                     公开静态页（可直接静态服务器预览）
  index.html              首页：计算项目 / 私人日记两个入口
  research/index.html     计算项目索引
  research/teim/index.html TeiM DFT 详情（资料日期 2026-12-04）
  styles.css              全站样式
  _routes.json            Pages Functions 路由（/private、/api、旧资源路径）
functions/                Cloudflare Pages Functions（仓库根，不在 dist 内）
  _lib.js                 HMAC 会话、Cookie、限速、私有资源键映射
  _middleware.js          旧公开路径拦截（/data/*、/images/*、旧 HTML 别名）
  private/[[path]].js     暗号门 + 私人资源服务（只从 PRIVATE_ASSETS 读）
  api/journal/login.js    POST 登录（服务端核对 JOURNAL_PASSCODE）
  api/journal/logout.js   POST 退出（清 Cookie）
private-assets/journal/   私人页 HTML/JS 模板（不含任何真实记录数据）
scripts/build_private_assets.py  生成 records.json + 相册（默认合成假素材）
dev-private-assets/       本地开发用假素材（git 忽略）
.dev.vars.example         本地 Secret 模板（复制为 .dev.vars，git 忽略）
```

## 路由与访问控制

| 路径 | 访问 | 说明 |
| --- | --- | --- |
| `/` `/research/` `/research/teim/` | 公开 | 纯静态，无暗号框，不读私人数据 |
| `/private/` | 公开入口 | 「你是谁？」+ 六位暗号；已登录则 302 到日记 |
| `/private/journal/` 及其 JSON/图片 | 需有效会话 | 资源只从私有 R2（`PRIVATE_ASSETS`）读取 |
| `/data/records.json`、`/images/album/*`（旧地址） | 需有效会话 | 中间件拦截后映射进私有桶；无会话 401/302 |
| `/journal`、`/journal.html`（旧 HTML 别名） | 404 | 日记已迁私人区；`/index.html` 308 → `/` |

安全要点：
- 密码 HTTPS POST，服务端用 Cloudflare Secret `JOURNAL_PASSCODE` 核对；称呼仅前端交互，不校验不记录。
- 会话 = HMAC-SHA256 签名 Cookie（`JOURNAL_SESSION_SECRET`，独立随机密钥），2 小时有效期，`HttpOnly; Secure; SameSite=Strict; Path=/private`。
- 错误尝试限速：15 分钟窗口 8 次失败 → 封 15 分钟（best-effort，per-isolate 内存；见下方说明）。
- 私人响应一律 `Cache-Control: private, no-store`。
- **fail-closed**：Secret 缺失、R2 绑定缺失、存储/Function 出错 → 503/401，绝不回退静态文件。
- 资源键固定前缀 `journal/`，拒绝 `..`、反斜杠、百分号、控制字符、点文件。

限速说明：内存 Map 是单 isolate 尽力而为的限流，冷启动会清零。生产如需硬限流，站主可加 Cloudflare Rate Limiting 规则或 Durable Object；当前实现已满足「对错误尝试限速」的基本要求。

## 本地预览

公开页（无需任何配置）：

```
npx serve dist            # 或 python -m http.server -d dist 8788
```

完整流程（暗号门 + 私人区，需 Node）：

```
copy .dev.vars.example .dev.vars      # 改成本地测试值
python scripts/build_private_assets.py  # 生成合成假记录+占位相册到 dev-private-assets/
npx wrangler pages dev dist --r2 PRIVATE_ASSETS=journal-local --local-protocol=https --persist-to .wrangler/local
```

`wrangler pages dev` 使用空的本地 R2。将 `private-assets/journal/` 的 HTML、JS 模板和 `dev-private-assets/journal/` 的假数据写入同一个本地桶。例如：
```
npx wrangler r2 object put journal-local/journal/index.html --file private-assets/journal/index.html --local --persist-to .wrangler/local
```

本地测试参数：`.dev.vars` 里 `JOURNAL_PASSCODE=000000`（假暗号，仅本地）。

## 生产配置（站主操作）

1. **私有 R2 桶**：建桶（如 `chengopenai-private`），**关闭公网访问**（R2 → Settings → Public access 禁用；不绑自定义域）。Pages 项目 → Settings → Functions → R2 bucket bindings：绑定名 `PRIVATE_ASSETS`。
2. **Secrets**（Pages → Settings → Environment variables → Secrets，生产与预览环境都设）：
   - `JOURNAL_PASSCODE`：**站主设置的新六位暗号**（旧口令曾随前端代码分发过，必须作废）。
   - `JOURNAL_SESSION_SECRET`：独立随机长字符串（≥32 字符，如 `openssl rand -hex 32`）。
3. **上传真实私人素材**（先备份再迁移）。从旧站迁移时可用：
   ```
   py scripts/migrate_legacy_journal.py private-assets-real/backup-20261207 private-assets-real/export-20261207/journal
   ```
   将导出目录里的 HTML、JS、JSON 和照片上传到私有桶的 `journal/` 前缀。更新日记时保留 JSON 的 `photos` 数组以及照片路径和时间。
   **真实导出、用户照片、旧站快照不进 Git、不进公开预览、不写进汇报。**
4. **历史核查（站主处理，勿自行删历史/强推）**：
   - 旧公开部署的 `/data/records.json`、`/images/album/*`、旧 HTML 是否含真实私人资料；
   - Git 历史里是否提交过真实日记/照片/口令；
   - 历史部署 URL（Pages 的 preview deployments）是否仍可公开访问旧私人内容 → 在 Pages 控制台删除旧部署或设访问保护。
   本仓库当前实现已保证：新部署下旧路径无会话即 401/404/302，不会吐私人内容。

## 更新 TeiM 项目详情

编辑 `dist/research/teim/index.html`：
- 改 `<time datetime>` 与「资料更新于」日期；
- 进展条目在 `<ol class="progress">` 里，每条含标题、状态徽章（`badge ok`=已收敛/频率确认，`badge warn`=试算未收敛/待确认，`badge pending`=阶段性）、正文、「如何理解」；
- 补数据时标明具体模型、单位、参照结构、证据日期；区分几何收敛 / 正常结束 / 频率确认 / IRC 验证 / 步数触顶。
- 同步改 `dist/index.html` 与 `dist/research/index.html` 里 TeiM 卡片的日期与一句话摘要。
- 发布前站主审阅公开文案（候选稿在交接夹 `hermes-handoff/TEIM-PUBLIC-DRAFT.md`）。

## 新增一个计算项目

1. 建 `dist/research/<slug>/index.html`（复制 teim 页改内容，导航 `aria-current` 保持在「计算项目」）；
2. `dist/research/index.html` 的 `<ul class="project-list">` 加一张 `project-card`（标题、资料日期、状态徽章、摘要）；
3. 首页 `dist/index.html`「最近公开更新」区块加同款卡片（可选）；
4. 无需改 functions / _routes.json（公开页纯静态）。

## 维护日记

- 真实记录 Markdown 源由站主保管在私有备份（本仓库 `content/records/` 如含真实内容应移出 Git，见 .gitignore 策略）；
- 新增/修改记录后重跑 `build_private_assets.py --source ...`，把新的 records.json（及新图）上传到 R2 `journal/` 前缀；
- 页面模板改动：编辑 `private-assets/journal/index.html` / `journal.js`，上传到桶 `journal/index.html`、`journal/journal.js`；
- 本地永远只用合成假素材（`python scripts/build_private_assets.py` 默认模式）。

## 验收清单（交付时实测）

- [ ] 干净浏览器：`/`、`/research/`、`/research/teim/` 直接打开与刷新均 200，无暗号框；
- [ ] `/private/` 显示「你是谁？」六格输入；
- [ ] 错误密码 → 401 提示不暴露密钥；连续 8 次 → 429；
- [ ] 正确密码 → 302/跳转日记，records.json 与相册可加载，搜索/标签/详情/相册/移动端正常；
- [ ] 无会话直接请求 `/private/journal/records.json` → 401；`/data/records.json`、`/images/album/*` → 401；
- [ ] 退出后 Cookie 清除，再请求私人资源 → 401；
- [ ] 过期/伪造 Cookie → 401；
- [ ] Secret/R2 缺失 → 503，不回退静态；
- [ ] `dist/` 与 Git 改动不含私人资料、参考原稿、密钥。
