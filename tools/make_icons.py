#!/usr/bin/env python3
"""Generate app icons (pure stdlib PNG encoder). A rounded clock face."""
import zlib, struct, math, os

BG = (37, 99, 235)      # blue
FG = (255, 255, 255)    # white
ACCENT = (250, 204, 21) # amber (leave!)

def px(w, h):
    return [[(0, 0, 0, 0) for _ in range(w)] for _ in range(h)]

def rounded_rect(img, w, h, radius, color):
    for y in range(h):
        for x in range(w):
            cx = min(x, w - 1 - x)
            cy = min(y, h - 1 - y)
            inside = True
            if cx < radius and cy < radius:
                dx, dy = radius - cx, radius - cy
                if dx * dx + dy * dy > radius * radius:
                    inside = False
            if inside:
                img[y][x] = (*color, 255)

def disc(img, w, h, cx, cy, r, color):
    for y in range(max(0, int(cy - r)), min(h, int(cy + r) + 1)):
        for x in range(max(0, int(cx - r)), min(w, int(cx + r) + 1)):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                img[y][x] = (*color, 255)

def line(img, w, h, x0, y0, x1, y1, thick, color):
    steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
    for i in range(steps + 1):
        t = i / steps
        x = x0 + (x1 - x0) * t
        y = y0 + (y1 - y0) * t
        disc(img, w, h, x, y, thick, color)

def make(size, path):
    img = px(size, size)
    rounded_rect(img, size, size, int(size * 0.22), BG)
    cx = cy = size / 2
    disc(img, size, size, cx, cy, size * 0.36, FG)
    disc(img, size, size, cx, cy, size * 0.31, BG)
    disc(img, size, size, cx, cy, size * 0.29, FG)
    # hour hand
    line(img, size, size, cx, cy, cx, cy - size * 0.16, size * 0.028, BG)
    # minute hand -> pointing to "leave" accent
    line(img, size, size, cx, cy, cx + size * 0.2, cy - size * 0.02, size * 0.028, BG)
    disc(img, size, size, cx, cy, size * 0.03, ACCENT)
    write_png(path, size, size, img)

def write_png(path, w, h, img):
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            raw.extend(img[y][x])
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)

if __name__ == "__main__":
    out = os.path.join(os.path.dirname(__file__), "..", "icons")
    os.makedirs(out, exist_ok=True)
    for s in (180, 192, 512):
        make(s, os.path.join(out, f"icon-{s}.png"))
        print("wrote", f"icon-{s}.png")
