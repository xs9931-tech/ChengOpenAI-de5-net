#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the private journal bundle (records.json + fake album) from markdown.

Default: SYNTHETIC fake records + generated placeholder images, safe for local
dev and for the repo's ignored dev-assets area. Real content mode (--source)
is for the owner's private backup / approved private R2 upload ONLY; its
output must never enter Git or public preview.

Usage:
  python scripts/build_private_assets.py                     # fake -> dev-private-assets/
  python scripts/build_private_assets.py --source <records_dir> --tags <TAG_SYSTEM.md> --out <dir>
"""
import argparse
import json
import os
import re
import struct
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

MOODS = ["平静", "松弛", "专注", "微倦", "愉悦", "怅然", "好奇", "踏实", "明朗", "慵懒"]


def parse_md(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", text, re.S)
    if not m:
        raise ValueError("no frontmatter: " + path)
    fm, body = m.group(1), m.group(2).strip()
    rec = {}
    for line in fm.splitlines():
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        rec[k.strip()] = v.strip()
    tags = rec.get("tags", "[]")
    rec["tags"] = [t.strip() for t in tags.strip("[]").split(",") if t.strip()]
    rec["body"] = body
    rec["id"] = os.path.splitext(os.path.basename(path))[0]
    return rec


def parse_tags(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    tags = []
    for m in re.finditer(r"^- \*\*(.+?)\*\*：(.+)$", text, re.M):
        tags.append(m.group(1).strip())
        tags.extend(t.strip() for t in m.group(2).split("/") if t.strip())
    return tags


def png_chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def make_png(path, w, h, rgb, label_seed):
    """Solid-color placeholder PNG with a simple two-tone band (no deps)."""
    r, g, b = rgb
    r2, g2, b2 = min(255, r + 40), min(255, g + 40), min(255, b + 40)
    raw = b""
    band = h // 3
    for y in range(h):
        raw += b"\x00"
        if band <= y < 2 * band:
            raw += bytes((r2, g2, b2)) * w
        else:
            raw += bytes((r, g, b)) * w
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    png = (b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", ihdr)
           + png_chunk(b"IDAT", zlib.compress(raw, 9)) + png_chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)


FAKE_TITLES = [
    ("沿河走到桥洞下", ["行走", "夜路"], "平静"),
    ("试了一锅新的番茄汤", ["饮食", "家常菜"], "踏实"),
    ("把旧硬盘里的照片归了类", ["整理", "文件"], "微倦"),
    ("重读一本薄小说", ["阅读", "重读"], "愉悦"),
    ("楼下小店换了招牌", ["城市", "小店"], "好奇"),
    ("和朋友通了很长的电话", ["朋友", "远程"], "松弛"),
    ("改完一个拖了很久的小问题", ["工作", "代码"], "专注"),
    ("半夜醒来听了一会儿雨", ["日常", "睡眠"], "怅然"),
    ("看了一部老电影", ["影音", "电影"], "明朗"),
    ("记下一个没头没尾的句子", ["灵感", "片段"], "好奇"),
    ("公园的桂花开了", ["行走", "公园"], "愉悦"),
    ("整理书桌翻出旧车票", ["整理", "旧物"], "怅然"),
]
FAKE_BODIES = [
    "这是一条用于本地开发的合成记录，不是真实日记。傍晚沿河走了四公里，桥洞下有风，水面把路灯拉成一条长线。回程买了两个橘子，剥开的时候想起小时候冬天的炉子。走完这一圈，脑子里那点没理顺的事也松了一些。",
    "这是一条用于本地开发的合成记录，不是真实日记。番茄先烤过再下锅，汤色比平时深，酸味也收了一点。配了半根法棍，蘸着吃完。收拾厨房的时候发现窗台上的薄荷又长高了，掐了两片放进明天的水杯里。",
    "这是一条用于本地开发的合成记录，不是真实日记。把旧硬盘挂上，照片按年份分了文件夹，重复的挑出来删掉。翻到几年前的截图，全是当时觉得要紧、现在完全想不起上下文的东西。归类花了一晚上，倒也不亏。",
    "这是一条用于本地开发的合成记录，不是真实日记。薄小说一个晚上读完，句子短，留白多。合上书在阳台站了一会儿，楼下有人遛狗，狗不肯走，人也不催。这种不赶时间的画面，和书里的节奏刚好对得上。",
    "这是一条用于本地开发的合成记录，不是真实日记。楼下小店的招牌从红底换成墨绿，字也重新写过。进去买了瓶水，老板说换了招牌生意好像好一点。也许只是心理作用，但人愿意为一点新鲜感多走两步。",
    "这是一条用于本地开发的合成记录，不是真实日记。和朋友通了很长的电话，从工作聊到小时候的暑假，再聊到最近想吃的一家店。没什么结论，也不需要结论。挂掉之后把想吃的店记进了备忘录。",
    "这是一条用于本地开发的合成记录，不是真实日记。拖了很久的小问题今天终于改完，原因比想象简单：一个边界条件没处理。测试跑绿的那一刻挺踏实。顺手把相关的注释补了，免得下次再踩。",
    "这是一条用于本地开发的合成记录，不是真实日记。半夜醒来听见下雨，索性不开灯，躺着听了一会儿。雨点打在空调外机上，节奏不匀。想起白天没做完的事，又觉得明天做也一样，就接着睡了。",
    "这是一条用于本地开发的合成记录，不是真实日记。看了一部老电影，画质一般，故事也旧，但有几个镜头的光很好。看完查了查导演别的作品，列进待看清单。老片子的好处是不用怕剧透。",
    "这是一条用于本地开发的合成记录，不是真实日记。走路时冒出一个没头没尾的句子，赶紧记进手机。回来读了一遍，还是不知道它能用在哪儿。先留着，灵感这东西，存起来比想明白要紧。",
    "这是一条用于本地开发的合成记录，不是真实日记。公园的桂花开了，香味一阵一阵，走近反而淡。在长椅上坐了半小时，看人跑步、遛娃、拍花。秋天短，能闻到的日子要数着过。",
    "这是一条用于本地开发的合成记录，不是真实日记。整理书桌翻出几张旧车票，目的地都是去过就忘的小站。票根上的日期倒还清楚。夹进笔记本里，算是给那几趟路留个凭证。",
]


def build_fake(out_dir):
    os.makedirs(os.path.join(out_dir, "images", "album"), exist_ok=True)
    records = []
    tags = ["日常", "散步", "睡眠", "饮食", "家常菜", "阅读", "重读", "行走", "夜路", "公园",
            "城市", "小店", "工作", "代码", "整理", "文件", "旧物", "朋友", "远程", "影音", "电影", "灵感", "片段"]
    palette = [(138, 43, 39), (90, 70, 60), (60, 90, 80), (70, 60, 100), (120, 90, 40), (50, 80, 110)]
    for i, ((title, tg, mood), body) in enumerate(zip(FAKE_TITLES, FAKE_BODIES)):
        day = 5 + i * 2
        date = "2026-09-%02d" % day
        rid = "%s-fake-%02d" % (date, i + 1)
        cover = None
        if i % 2 == 0:
            fname = rid + ".png"
            make_png(os.path.join(out_dir, "images", "album", fname), 320, 240, palette[i % len(palette)], i)
            cover = "images/album/" + fname
        records.append({"id": rid, "title": title, "date": date, "tags": tg, "mood": mood,
                        "location": "本地（合成）", "cover": cover, "body": body})
    data = {"synthetic": True, "note": "本地开发用合成假记录与占位图，非真实日记。", "tags": tags, "records": records}
    with open(os.path.join(out_dir, "records.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    return len(records)


def build_real(source_dir, tags_file, out_dir):
    os.makedirs(os.path.join(out_dir, "images", "album"), exist_ok=True)
    tags = parse_tags(tags_file)
    records = []
    for name in sorted(os.listdir(source_dir)):
        if not name.endswith(".md"):
            continue
        rec = parse_md(os.path.join(source_dir, name))
        cover = rec.get("cover", "")
        if cover:
            # normalize old public/images/... references to the gated private path
            cover = re.sub(r"^public/", "", cover)
            rec["cover"] = cover
        else:
            rec["cover"] = None
        for k in ("title", "date", "tags", "mood", "location", "cover", "body", "id"):
            rec.setdefault(k, None)
        records.append({k: rec[k] for k in ("id", "title", "date", "tags", "mood", "location", "cover", "body")})
    data = {"synthetic": False, "tags": tags, "records": records}
    with open(os.path.join(out_dir, "records.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    return len(records)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", help="real records markdown dir (PRIVATE use only)")
    ap.add_argument("--tags", help="TAG_SYSTEM.md path (with --source)")
    ap.add_argument("--out", default=os.path.join(ROOT, "dev-private-assets", "journal"))
    args = ap.parse_args()
    if args.source:
        if not args.tags:
            ap.error("--source requires --tags")
        n = build_real(args.source, args.tags, args.out)
        print("REAL bundle: %d records -> %s (DO NOT commit / DO NOT publish)" % (n, args.out))
    else:
        n = build_fake(args.out)
        print("FAKE bundle: %d synthetic records + placeholder album -> %s" % (n, args.out))


if __name__ == "__main__":
    main()