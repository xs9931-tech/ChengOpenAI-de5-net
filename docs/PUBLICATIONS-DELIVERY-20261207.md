# 我参与的工作 · 逐篇交付表（2026-12-07）

栏目按站主 2026-12-07 修改口径执行：栏目名「我参与的工作」，不分组，每篇一条作品记录；
贡献有确认再写（当前全部「待站主确认」，页面无任何贡献宣称）；缺图回退为文字卡片+原文链接。

## 核验链

| 环节 | 方法 | 结果 |
|---|---|---|
| 作品清单 | ORCID 公开 API `pub.orcid.org/v3.0/0009-0004-1947-3550/works`（2026-12-07 拉取） | 10 个 work group，与任务书清单一致 |
| 题录复核 | Crossref `api.crossref.org/works/<doi>`（2026-12-07） | 10/10 解析成功；标题/期刊/年份一致；**10 篇作者名单均含 Cheng Wang** |
| Angewandte 双 DOI | ORCID 收录德文版 `10.1002/ange.202506546`；Crossref 国际版 `10.1002/anie.202506546` 同题同作者 | 同一论文，页面以国际版为主入口并在卡片注明 |
| TOC 图素材 | ①交接目录扫描：仅 RacconFace 私人相册 10 张（**不得公开**），无任何 TOC 导出图；②出版社页逐篇探测（见下表）；③恢复梯子：wayback API 不可达、archive.today 四域超时/404、真实浏览器 Cloudflare 质询、无 JINA_API_KEY | **0 张可用且许可明确的 TOC 图** → 全部文字卡片回退（符合任务书铁律） |

## 逐篇状态

| # | id | 期刊 / 年份 | DOI | 出版社页探测（2026-12-07） | 许可状态 | 配图 | 贡献 |
|---|---|---|---|---|---|---|---|
| 1 | d5ta08263c | J. Mater. Chem. A / 2026 | 10.1039/d5ta08263c | 403 bot 墙 | RSC terms-of-use，转载许可待核 | 待补 | 待确认 |
| 2 | d6ta00761a | J. Mater. Chem. A / 2026 | 10.1039/d6ta00761a | 403 bot 墙 | 同上 | 待补 | 待确认 |
| 3 | jacs-5c10862 | JACS / 2025 | 10.1021/jacs.5c10862 | 403 bot 墙 | ACS policy-029/037/045，待核 | 待补 | 待确认 |
| 4 | orglett-5c01930 | Org. Lett. / 2025 | 10.1021/acs.orglett.5c01930 | 403 bot 墙 | 同上 | 待补 | 待确认 |
| 5 | anie-202506546 | Angew. Chem. Int. Ed. / 2025 | 10.1002/anie.202506546 | 403 bot 墙 | Wiley TDM 1.1 / vor，待核 | 待补 | 待确认 |
| 6 | jacs-5c01698 | JACS / 2025 | 10.1021/jacs.5c01698 | 403 bot 墙 | ACS policy，待核 | 待补 | 待确认 |
| 7 | orglett-5c00815 | Org. Lett. / 2025 | 10.1021/acs.orglett.5c00815 | 403 bot 墙 | 同上 | 待补 | 待确认 |
| 8 | adsc-202401440 | Adv. Synth. Catal. / 2025 | 10.1002/adsc.202401440 | TLS 超时 | Wiley vor，待核 | 待补 | 待确认 |
| 9 | ccschem-024-202405016 | CCS Chemistry / 2025 | 10.31635/ccschem.024.202405016 | 连接重置 | Crossref 无 license 字段，待核 | 待补 | 待确认 |
| 10 | orglett-4c04494 | Org. Lett. / 2024 | 10.1021/acs.orglett.4c04494 | 403 bot 墙 | ACS policy，待核 | 待补 | 待确认 |

「待核」= 未获得出版社明确许可或站主授权原稿，**不下载不转载**；卡片仅链接出版社页面（链接不受转载限制）。

## 站主待补短清单（按省事程度排序）

1. **贡献标注**：逐篇回一句即可，如「1/2/5 参与研究；3 绘制 TOC 图」。收到后写入卡片与 publications.json。
2. **TOC 原稿**：你手里有授权原稿（自己画的/课题组留档）的，把文件按 DOI 命名放进交接夹
   `hermes-handoff\toc-assets\`（如 `10.1021_jacs.5c10862.png`），我按 DOI 匹配上图并记 credit line。
3. **许可确认**：没有原稿的篇目，若你确认某出版社允许作者个人主页展示 TOC（或走 RightsLink 拿到许可），
   告诉我篇目+依据，我再从出版社页取图。在此之前一律文字卡片。

## 后续更新方式

- 数据源：`docs/publications.json`（schema publications-manifest-v1）。每篇含
  image_path / image_version / contribution / credit_line / license_status / toc_source_checked 字段，
  补素材时只改 json + 对应卡片 `<li>`，加 `<figure class="pub-fig">`（样式已就位：等比缩放、白底、边框、figcaption credit）。
- 新论文：ORCID 出现新 work group 后追加卡片（年份倒序插入），同步 json。