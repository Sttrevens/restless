"""Export proposal/restless-proposal.html to a 3-page US Letter PDF."""

import argparse
import base64
import os
import shutil
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
IMG_DIR = BASE / "images"
DEFAULT_OUT = ROOT / "Restless_Proposal.pdf"

IMAGES = {
    "__IMG_01__": "01_bedroom_hero.jpg",
    "__IMG_02__": "02_panels_posture.jpg",
    "__IMG_03__": "03_corridor_water.jpg",
    "__IMG_04__": "04_corridor_toilet.jpg",
    "__IMG_05__": "05_corridor_sofa.jpg",
    "__IMG_06__": "06_corridor_chair.jpg",
    "__IMG_07__": "07_corridor_floor.jpg",
    "__IMG_08__": "08_dream_thoughts.jpg",
    "__IMG_09__": "09_dream_tablets.jpg",
    "__IMG_10__": "10_bedroom_anomaly.jpg",
    "__IMG_11__": "11_dawn_morning.jpg",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()

    html = (BASE / "restless-proposal.html").read_text(encoding="utf-8")
    for token, name in IMAGES.items():
        img_path = IMG_DIR / name
        mime = "image/png" if img_path.suffix.lower() == ".png" else "image/jpeg"
        b64 = base64.b64encode(img_path.read_bytes()).decode("ascii")
        html = html.replace(token, f"data:{mime};base64,{b64}")

    chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    tmp = tempfile.mkdtemp(prefix="restless_pdf_")
    try:
        rendered = Path(tmp) / "render.html"
        rendered.write_text(html, encoding="utf-8")
        with sync_playwright() as p:
            ctx = p.chromium.launch_persistent_context(
                tmp,
                executable_path=chrome if os.path.exists(chrome) else None,
                headless=True,
                viewport={"width": 816, "height": 1056},
                args=["--no-sandbox"],
            )
            try:
                page = ctx.pages[0] if ctx.pages else ctx.new_page()
                page.goto(f"file://{rendered}", wait_until="load")
                page.wait_for_timeout(400)
                overflows = page.evaluate(
                    """() => [...document.querySelectorAll('.page')].map((el, i) => ({
                        page: i + 1,
                        overflowPx: el.scrollHeight - el.clientHeight
                    }))"""
                )
                print("Page fit check:", overflows)
                page.pdf(
                    path=str(args.out),
                    width="8.5in",
                    height="11in",
                    print_background=True,
                    margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
                    prefer_css_page_size=True,
                )
            finally:
                ctx.close()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    size_mb = args.out.stat().st_size / (1024 * 1024)
    print(f"Exported {args.out} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
