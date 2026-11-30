#!/usr/bin/env python3
"""
Generate pixel-perfect Android mipmap PNGs and a multi-resolution Windows .ico
directly from YUJIN's Desk pixel-art icon.svg (no blurry scaling!).
"""
import os
import re
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SVG_PATH = os.path.join(ROOT, "icon.svg")
OUT_ANDROID_RES = os.path.join(ROOT, "native", "android", "res")
OUT_WIN = os.path.join(ROOT, "native", "windows")


def hex_to_rgba(color: str):
    c = color.strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), 255)


def render_svg_pixel_art(svg_path: str, size: int, circle_mask: bool = False) -> Image.Image:
    tree = ET.parse(svg_path)
    root = tree.getroot()
    vb = root.attrib.get("viewBox", "0 0 24 24").split()
    vb_w = float(vb[2])
    vb_h = float(vb[3])

    # Render cleanly at exact target resolution so rounded corners and pixel blocks stay crisp
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    sx = size / vb_w
    sy = size / vb_h

    for elem in root:
        tag = elem.tag.split("}")[-1]
        if tag != "rect":
            continue
        x = float(elem.attrib.get("x", "0")) * sx
        y = float(elem.attrib.get("y", "0")) * sy
        w = float(elem.attrib.get("width", str(vb_w))) * sx
        h = float(elem.attrib.get("height", str(vb_h))) * sy
        rx = float(elem.attrib.get("rx", "0")) * sx
        fill = hex_to_rgba(elem.attrib.get("fill", "#000000"))

        box = [round(x), round(y), round(x + w) - 1, round(y + h) - 1]
        if box[2] < box[0]:
            box[2] = box[0]
        if box[3] < box[1]:
            box[3] = box[1]
        if rx > 0:
            draw.rounded_rectangle(box, radius=round(rx), fill=fill)
        else:
            draw.rectangle(box, fill=fill)

    if circle_mask:
        mask = Image.new("L", (size, size), 0)
        mdraw = ImageDraw.Draw(mask)
        mdraw.ellipse([0, 0, size - 1, size - 1], fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(img, (0, 0), mask)
        return out

    return img


def main():
    os.makedirs(OUT_WIN, exist_ok=True)

    # 1. Android launcher mipmaps (standard + round)
    android_densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    for folder, px in android_densities.items():
        d = os.path.join(OUT_ANDROID_RES, folder)
        os.makedirs(d, exist_ok=True)
        render_svg_pixel_art(SVG_PATH, px, circle_mask=False).save(os.path.join(d, "ic_launcher.png"))
        render_svg_pixel_art(SVG_PATH, px, circle_mask=True).save(os.path.join(d, "ic_launcher_round.png"))

    # Also save a crisp 512x512 icon PNG for store/docs/PWA
    render_svg_pixel_art(SVG_PATH, 512, circle_mask=False).save(os.path.join(OUT_WIN, "yujins-desk-512.png"))

    # 2. Windows multi-resolution .ico (16, 32, 48, 64, 128, 256)
    ico_sizes = [16, 32, 48, 64, 128, 256]
    base_256 = render_svg_pixel_art(SVG_PATH, 256, circle_mask=False)
    ico_path = os.path.join(OUT_WIN, "yujins-desk.ico")
    base_256.save(
        ico_path,
        format="ICO",
        sizes=[(s, s) for s in ico_sizes],
        append_images=[render_svg_pixel_art(SVG_PATH, s, circle_mask=False) for s in ico_sizes[:-1]],
    )
    print(f"Generated Android mipmaps in {OUT_ANDROID_RES} and Windows icon at {ico_path}")


if __name__ == "__main__":
    main()
