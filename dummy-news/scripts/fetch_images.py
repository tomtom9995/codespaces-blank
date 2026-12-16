#!/usr/bin/env python3
"""Download one deterministic Picsum photo per article into the app bundle.

Picsum (https://picsum.photos) serves Unsplash photos. A seed URL always maps to
the same photo, so runs are reproducible. Credits are written to credits.json.

Usage: python3 scripts/fetch_images.py [--count 100] [--force]
"""
import argparse
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "App" / "DummyNews" / "Resources" / "Images"
WIDTH, HEIGHT = 800, 450


def get(url: str) -> urllib.request.addinfourl:
    req = urllib.request.Request(url, headers={"User-Agent": "dummy-news-fetch/1.0"})
    return urllib.request.urlopen(req, timeout=30)


def fetch(article_id: str, force: bool) -> dict:
    target = OUT / f"{article_id}.jpg"
    with get(f"https://picsum.photos/seed/{article_id}/{WIDTH}/{HEIGHT}.jpg") as resp:
        final_url = resp.geturl()
        data = resp.read() if force or not target.exists() else None
    if data:
        target.write_bytes(data)
    match = re.search(r"/id/(\d+)/", final_url)
    picsum_id = match.group(1) if match else None
    info = {}
    if picsum_id:
        with get(f"https://picsum.photos/id/{picsum_id}/info") as resp:
            info = json.load(resp)
    return {
        "imageName": article_id,
        "picsumId": picsum_id,
        "author": info.get("author"),
        "source": info.get("url"),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--count", type=int, default=100)
    parser.add_argument("--force", action="store_true", help="re-download existing files")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    credits = []
    for n in range(1, args.count + 1):
        article_id = f"faz-{n:04d}"
        for attempt in range(4):
            try:
                credits.append(fetch(article_id, args.force))
                break
            except Exception as exc:  # network hiccup: retry with backoff
                if attempt == 3:
                    print(f"failed {article_id}: {exc}", file=sys.stderr)
                    return 1
                time.sleep(2 ** attempt)
        print(f"\r{n}/{args.count}", end="", flush=True)
    (OUT / "credits.json").write_text(json.dumps(credits, indent=2, ensure_ascii=False) + "\n")
    print(f"\nwrote {args.count} images + credits.json to {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
