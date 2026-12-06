"""Prepare the backed-up journal for private R2 storage."""

import argparse
import json
import shutil
from html.parser import HTMLParser
from pathlib import Path

from build_private_assets import parse_md


class AlbumParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.photos = []
        self.photo = None
        self.field = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "figure" and "photo-card" in attrs.get("class", "").split():
            self.photo = {"title": "", "label": ""}
        if self.photo is None:
            return
        if tag == "img":
            self.photo["src"] = attrs["src"].removeprefix("./")
        if tag == "time":
            self.photo["date"] = attrs["datetime"]
            self.field = "label"
        if tag == "strong":
            self.field = "title"

    def handle_data(self, data):
        if self.photo is not None and self.field:
            self.photo[self.field] += data

    def handle_endtag(self, tag):
        if tag in ("time", "strong"):
            self.field = None
        if tag == "figure" and self.photo is not None:
            self.photos.append(self.photo)
            self.photo = None


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("backup", type=Path)
    args.add_argument("output", type=Path)
    options = args.parse_args()
    backup = options.backup
    output = options.output
    allowed = Path(__file__).resolve().parents[1] / "private-assets-real"
    if not output.resolve().is_relative_to(allowed):
        args.error("output must be inside the ignored private-assets-real directory")

    dist = backup / "dist"
    entries = json.loads((dist / "data/records.json").read_text(encoding="utf-8-sig"))
    originals = {item.name: parse_md(item) for item in (backup / "content/records").glob("*.md")}
    records = []
    for entry in entries:
        source = Path(entry.get("source") or "").name
        original = originals.get(source, {})
        records.append({
            "id": original.get("id") or f"{entry['date']}-{len(records) + 1}",
            "title": entry["title"],
            "date": entry["date"],
            "tags": entry.get("tags", []),
            "mood": entry.get("mood"),
            "location": entry.get("location"),
            "body": original.get("body") or entry.get("body") or entry.get("summary") or "",
        })

    parser = AlbumParser()
    parser.feed((dist / "index.html").read_text(encoding="utf-8-sig"))
    album = dist / "images/album"
    for photo in parser.photos:
        src = dist / photo["src"]
        if src.resolve().parent != album.resolve() or not src.is_file():
            raise ValueError("Album references a missing or unexpected image")

    shutil.copytree(Path(__file__).resolve().parents[1] / "private-assets/journal", output)
    for photo in parser.photos:
        target = output / photo["src"]
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(dist / photo["src"], target)
    data = {
        "records": records,
        "tags": sorted({tag for entry in records for tag in entry["tags"]}),
        "photos": parser.photos,
    }
    (output / "records.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Private export: {len(records)} records, {len(parser.photos)} dated photos")


if __name__ == "__main__":
    main()
