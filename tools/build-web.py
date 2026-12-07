#!/usr/bin/env python3
"""Post-process an `npx expo export --platform web` build into docs/app/.

GitHub Pages for this repository serves `main` /docs, and the store-review pages
(`privacy.html`, `terms.html`, root `app-ads.txt`) live at the site root. The web
app therefore ships under /myon-v05/app/ so nothing at the root moves.

Usage: python3 tools/build-web.py <export-dir> [--dest docs/app] [--base-url /myon-v05/app]
"""
import argparse
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("export_dir")
    ap.add_argument("--dest", default="docs/app")
    ap.add_argument("--base-url", default="/myon-v05/app")
    args = ap.parse_args()

    exported = (ROOT / args.export_dir).resolve()
    dest = (ROOT / args.dest).resolve()
    html = (exported / "index.html").read_text(encoding="utf-8")

    m = re.search(r'src="([^"]+\.js)"', html)
    if not m:
        print("error: no bundle script found in exported index.html", file=sys.stderr)
        return 1
    bundle = m.group(1)
    if not bundle.startswith(args.base_url + "/"):
        print(
            f"error: bundle path {bundle!r} is not under {args.base_url!r}; "
            "check expo.experiments.baseUrl in app.json",
            file=sys.stderr,
        )
        return 1
    asset = exported / bundle[len(args.base_url) + 1 :]
    if not asset.is_file():
        print(f"error: bundle file missing: {asset}", file=sys.stderr)
        return 1

    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)

    shutil.copytree(exported / "_expo", dest / "_expo")
    if (exported / "assets").is_dir():
        shutil.copytree(exported / "assets", dest / "assets")

    template = (ROOT / "web/index.template.html").read_text(encoding="utf-8")
    page = template.replace("{{BUNDLE}}", bundle)
    (dest / "index.html").write_text(page, encoding="utf-8")
    # Single-page app: any unknown sub-path of /app/ should still boot the app.
    (dest / "404.html").write_text(page, encoding="utf-8")

    shutil.copy2(ROOT / "web/manifest.webmanifest", dest / "manifest.webmanifest")
    icons = dest / "icons"
    icons.mkdir()
    for png in sorted((ROOT / "web/icons").glob("*.png")):
        shutil.copy2(png, icons / png.name)

    size = sum(p.stat().st_size for p in dest.rglob("*") if p.is_file())
    print(f"docs/app ready: {dest}  ({size / 1024:.0f} KB, bundle {bundle})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
