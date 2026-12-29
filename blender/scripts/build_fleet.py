"""The aircraft players can board and fly -> public/models/vehicles/fleet/*.glb.

Run from the repo root, in Blender 4.2 or later:
    blender -b --factory-startup -P blender/scripts/build_fleet.py -- [names...]

Every shape is made here from published overall dimensions. Colours are KAIRO's own, in the spirit
of the airlines that fly these types; there are no airline names, emblems, national markings or
weapons. The sizes, doors and eye points match `src/data/airportFleet.ts`.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fleet_kit import *  # noqa: E402,F403

OUT = os.path.abspath("public/models/vehicles/fleet")
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


# --- airliners --------------------------------------------------------------------
def airliner(s):
    c = Craft()
    R, L, axis = s["R"], s["L"], s["axis"]
    nose, tail = -L / 2, L / 2
    k = R / 1.75
    nl, tl = 4.6 * k * s.get("blunt", 1), s["cone"]

    def section(y):
        if y < nose + nl:
            t = max(0.0, (y - nose) / nl)
            return R * (1 - (1 - t) ** 2.15) ** 0.58, -0.3 * R * (1 - t) ** 1.7
        if y > tail - tl:
            t = (y - tail + tl) / tl
            r = R * (1 - 0.9 * t ** 1.55)
            return r, (R - r) * 0.72
        return R, 0.0

    def skin(y, a, off=0.0):
        r, rise = section(y)
        return ((r + off) * math.cos(a), y, axis + rise + (r + off) * math.sin(a))

    def height(y, z):
        """Where a place lies on the round of the fuselage, -1 at the keel and 1 at the crown."""
        r, rise = section(y)
        return (z - axis - rise) / max(0.05, r)

    paint = s["paint"]
    sides = 40
    ys = [nose + nl * (i / 12) ** 1.7 for i in range(13)]
    mid = tail - tl - ys[-1]
    ys += [ys[-1] + mid * i / 6 for i in range(1, 7)] + [tail - tl + tl * i / 11 for i in range(1, 12)]
    c.loft([[skin(y, TAU * i / sides) for i in range(sides)] for y in ys], lambda x, y, z: paint["body"](y, height(y, z)))

    def patch(y0, y1, a0, a1, colour, mat=PAINT, off=0.014, skew=0.0, ny=1, na=2):
        def at(i, j):
            return skin(y0 + (y1 - y0) * i / ny + skew * j / na, math.radians(a0 + (a1 - a0) * j / na), off)
        c.face_to([(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)) for i in range(ny) for j in range(na)], colour,
                  lambda x, y, z: (x, 0, z - axis - section(y)[1]), mat, smooth=True)

    deg = lambda metres: math.degrees(math.asin(max(-0.98, min(0.98, metres / R))))
    sill = s["sill"] - axis
    kw = k ** 0.55
    for side in (0, 1):
        m = (lambda a: a) if side == 0 else (lambda a: 180 - a)
        if s.get("mask"):
            patch(nose + 1.02 * k, nose + 1.02 * k + 1.75 * kw, m(88), m(12), DARK, GLASS, 0.012, 0.3 * k, 5, 8)
        for y0, y1, a0, a1, skew in ((1.22, 1.98, 88, 62, 0.06), (1.30, 2.14, 59, 38, 0.22), (1.58, 2.42, 35, 19, 0.16)):
            start = nose + y0 * k
            patch(start, start + (y1 - y0) * kw * 1.05, m(a0), m(a1), PANE, GLASS, 0.024, skew * kw, 3, 3)
        doors = s["doors"]
        y = doors[0] + 1.5
        while y < doors[-1] - 0.9:
            if all(abs(y + 0.13 - d - 0.45) > 0.95 for d in doors) and not (s.get("exit") and abs(y - s["exit"]) < 0.4):
                patch(y, y + s.get("pane", 0.27), m(deg(sill + 1.02)), m(deg(sill + 1.44)), PANE, GLASS, 0.016)
            y += s.get("pitch", 0.62)
        for d in doors:
            lo, hi = deg(sill), deg(sill + 1.86)
            patch(d - 0.05, d + 0.97, m(lo - 1.4), m(hi + 1.4), LINE, off=0.014, ny=2, na=6)
            patch(d, d + 0.92, m(lo), m(hi), paint["body"](d, 0.3), off=0.024, ny=2, na=6)
            patch(d + 0.33, d + 0.59, m(deg(sill + 1.1)), m(deg(sill + 1.4)), PANE, GLASS, 0.032)
        if side:
            for y0 in s["holds"]:
                patch(y0 - 0.06, y0 + 1.9 * kw, 180 + 14, 180 + 46, LINE, na=4)
                patch(y0, y0 + 1.9 * kw - 0.06, 180 + 16, 180 + 44, paint["body"](y0, -0.5), off=0.022, na=4)
    for side in (1, -1):
        def reach(y, z):
            r, rise = section(y)
            return math.sqrt(max(0.0, r * r - (z - axis - rise) ** 2))
        base = sill + 1.6
        lettering(c, "KAIRO", min(s["title"][0], 0.93 * R - base), s["title"][1], axis + base, side, paint["title"], reach)

    # Wings, fairing, flap tracks and tips.
    root, kink, tip = s["wing"]
    grey = rgb("c3c9ce")
    if not s.get("high"):
        f0, f1 = root[1] - 1.2 * k, root[1] + root[2] + 1.6 * k
        c.loft([[(x * q * k, y, axis + z * k) for x, z in ((-1.7, -1.55), (-1.35, -1.98), (1.35, -1.98), (1.7, -1.55), (1.75, -0.7), (-1.75, -0.7))]
                for y, q in ((f0, 0.55), (f0 + 1.6 * k, 1.02), (f1 - 2 * k, 1.02), (f1, 0.5))], paint["body"](0, -0.9))
    else:
        c.loft([[(x * q, y, axis + z) for x, z in ((-1.35, 0.7), (1.35, 0.7), (1.2, 1.72), (-1.2, 1.72))] for y, q in ((root[1] - 1.7, 0.45), (root[1] - 0.4, 1), (root[1] + root[2] + 0.4, 1), (root[1] + root[2] + 2.6, 0.4))], paint["body"](0, 0.9))
    for q in (-1, 1):
        c.wing(q, [root, kink, tip], grey)
        kind = s["tip"]
        x, y, ch, z, t = tip
        accent = paint["tip"]
        if kind == "sharklet":
            c.wing(q, [tip, (x + 0.55, y + 0.4, ch * 0.88, z + 0.16, t * 0.8), (x + 0.95, y + 0.95, ch * 0.74, z + 0.7, t * 0.6), (x + 1.15, y + 1.9, ch * 0.42, z + 2.3, t * 0.3)], lambda a, b, h: accent if h > z + 0.4 else grey)
        elif kind == "curl":
            c.wing(q, [tip, (x + 0.9, y + 0.8, ch * 0.85, z + 0.3, t * 0.8), (x + 1.7, y + 1.8, ch * 0.62, z + 1.0, t * 0.6), (x + 2.1, y + 3.1, ch * 0.26, z + 2.1, t * 0.3)], lambda a, b, h: accent if h > z + 0.35 else grey)
        elif kind == "raked":
            c.wing(q, [tip, (x + 1.6, y + 1.7, ch * 0.62, z + 0.3, t * 0.7), (x + 3.1, y + 3.7, ch * 0.2, z + 0.75, t * 0.3)], grey)
        elif kind == "split":
            c.wing(q, [tip, (x + 0.3, y + 0.25, ch * 0.9, z + 0.25, t * 0.8), (x + 0.75, y + 1.7, ch * 0.4, z + 2.35, t * 0.3)], accent)
            c.wing(q, [(x, y + 0.3, ch * 0.8, z, t * 0.7), (x + 0.65, y + 1.3, ch * 0.34, z - 1.1, t * 0.25)], accent)
        # Aileron and flap gaps, drawn along the trailing edge, and the tracks beneath.
        for i, u in enumerate(s.get("tracks", (0.24, 0.42, 0.62, 0.8))):
            a, b = (root, kink) if u < 0.4 else (kink, tip)
            v = u / 0.4 if u < 0.4 else (u - 0.4) / 0.6
            px, pe, pz = a[0] + (b[0] - a[0]) * v, a[1] + a[2] + (b[1] + b[2] - a[1] - a[2]) * v, a[3] + (b[3] - a[3]) * v
            c.loft([[(q * px + dx * w * k, pe + dy * k, pz - 0.06 + dz * w * k) for dx, dz in ((-0.13, 0), (0, -0.24), (0.13, 0), (0, 0.12))] for dy, w in ((-1.5, 0.2), (-0.5, 1), (0.5, 0.75), (1.0, 0.1))], grey)
        c.box(min(q * (x - 0.5), q * (x - 0.1)), max(q * (x - 0.5), q * (x - 0.1)), y + 0.02, y + 0.2, z - 0.03, z + 0.08, GREEN if q < 0 else RED, node="Detail")
        # Tail.
        c.wing(q, s["stab"], grey)
        # Engines.
        if s.get("prop"):
            px, py, pz = s["prop"]
            body = paint["engine"]
            rows = ((py, 0.3, 0.3, 0.0), (py + 0.5, 0.52, 0.5, -0.05), (py + 1.6, 0.6, 0.72, -0.12), (py + 3.6, 0.6, 0.78, -0.05), (py + 5.4, 0.3, 0.42, 0.22))
            c.loft([[(q * px + w * math.cos(TAU * i / 16), y, pz + dz + h * math.sin(TAU * i / 16)) for i in range(16)] for y, w, h, dz in rows], body)
            c.box(q * px - 0.26, q * px + 0.26, py + 0.02, py + 0.16, pz - 0.62, pz - 0.36, DARK)
            c.tube(q * (px + 0.62), pz + 0.1, [(py + 2.6, 0.12), (py + 3.3, 0.16)], DARK, METAL, 10, caps=True)
            node = "PropL" if q > 0 else "PropR"
            c.pivots[node] = (q * px, py - 0.25, pz)
            c.tube(q * px, pz, [(py - 0.62, 0.02), (py - 0.45, 0.2), (py - 0.05, 0.31)], DARK, METAL, 14, node, True)
            for i in range(6):
                t = TAU * i / 6
                ca, sa = math.cos(t), math.sin(t)
                rows = ((0.2, 0.1, 0.05), (0.8, 0.19, 0.03), (1.5, 0.21, 0.02), (1.88, 0.15, 0.012), (1.965, 0.06, 0.008))
                c.loft([[(q * px + ca * rr - sa * u, py - 0.25 + v + u * 0.5, pz + sa * rr + ca * u) for u, v in ((-w, 0), (0, -h), (w, 0), (0, h))] for rr, w, h in rows], lambda x, y, z, px=q * px, pz=pz: YELLOW if math.hypot(x - px, z - pz) > 1.86 else DARK, PAINT, node)
        else:
            ex, ey, ez, er, el = s["jet"]
            c.jet(q * ex, ey, ez, er, el, paint["engine"])
            top = root[3] + (tip[3] - root[3]) * (ex / tip[0]) - 0.1
            c.loft([[(q * ex + dx, yy, zz) for dx, yy, zz in ((-0.13, y0, z0), (0.13, y0, z0), (0.13, y1, z0), (-0.13, y1, z0))] for y0, y1, z0 in ((ey + er * 0.9, ey + el * 0.95, ez + er * 0.85), (ey + el * 0.75, ey + el * 1.5, top))], paint["engine"], smooth=False)

    c.fin(0, s["fin"], paint["fin"])
    fz, tz = s["fin"][0][2], s["fin"][-1][2]

    def at_height(z):
        for a, b in zip(s["fin"], s["fin"][1:]):
            if z <= b[2] or b is s["fin"][-1]:
                t = (z - a[2]) / (b[2] - a[2])
                return tuple(a[i] + (b[i] - a[i]) * t for i in (0, 1, 3))
    for q in (-1, 1):
        for band in paint.get("bands", ()):
            colour, shape = band
            def place(u, v):  # along the chord, and up
                lead, chord, t = at_height(fz + (tz - fz) * v)
                foil = ((0, 0), (0.08, 0.7), (0.3, 1), (0.65, 0.7), (1, 0.04))
                thick = next(t * (b + (d - b) * (u - a) / (c0 - a)) for (a, b), (c0, d) in zip(foil, foil[1:]) if u <= c0)
                return (q * (thick + 0.05), lead + chord * u, fz + (tz - fz) * v)
            # Cut across into strips, so that it lies along the curve of the fin.
            n = 6
            edge = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            p0, p1, p2, p3 = shape
            c.face_to([[place(*edge(p0, p1, i / n)), place(*edge(p0, p1, (i + 1) / n)), place(*edge(p3, p2, (i + 1) / n)), place(*edge(p3, p2, i / n))] for i in range(n)], colour, (q, 0, 0))
    r, rise = section(tail)
    c.tube(0, axis + rise, [(tail - 0.4, r * 1.02), (tail + 0.12, r * 0.8)], DARK, METAL, 12, caps=True)
    crown = axis + R
    c.box(-0.03, 0.03, nose + nl + 2, nose + nl + 2.5, crown - 0.02, crown + 0.34, WHITE, node="Detail")
    c.box(-0.1, 0.1, 0.4, 0.7, crown - 0.02, crown + 0.12, RED, node="Detail")
    if s.get("dome"):
        c.loft([[(math.cos(TAU * i / 12) * 0.45 * w, s["dome"] + yy, crown - 0.05 + h * max(0, math.sin(TAU * i / 12))) for i in range(12)] for yy, w, h in ((-1, 0.1, 0.02), (-0.5, 1, 0.3), (0.6, 1, 0.32), (1.4, 0.1, 0.04))], WHITE)
    g = s["gear"]
    c.bogie(0, g["nose"][0], axis - R * 0.75, g["nose"][1], g["nose"][2], door=paint["body"](0, -0.9))
    for q in (-1, 1):
        x, y, radius, twin, axles, top = g["main"]
        c.bogie(q * x, y, top, radius, twin, axles, radius * 2.35, paint["body"](0, -0.9))
        if s.get("high"):
            c.loft([[(q * (1.4 + math.cos(TAU * i / 12) * w * 0.85), yy, 1.3 + math.sin(TAU * i / 12) * w * 0.52) for i in range(12)] for yy, w in ((y - 2.9, 0.15), (y - 1.6, 1), (y + 1.6, 1), (y + 3.1, 0.15))], paint["body"](0, -0.9))
    return c


def split(low, top, line=-0.42, stripe=None):
    """Two colours round the body, with a line between them."""
    def at(y, h):
        if stripe and line <= h < line + stripe[1]:
            return stripe[0]
        return low if h < line else top
    return at


SNOW, IVORY = rgb("f5f6f7"), rgb("fbf7ee")
CRIMSON, GOLD, ORANGE = rgb("b3142b"), rgb("e0a53a"), rgb("e4742a")
ROYAL, SKY, NAVY = rgb("1c3f94"), rgb("6fa8dc"), rgb("142a5e")
TEAL, SAND = rgb("0e7c86"), rgb("f2c14e")

AIRLINERS = {
    "auralis": dict(
        L=66.8, R=2.98, axis=5.05, cone=20.5, sill=4.55, mask=True, doors=(-26.9, -14.6, 5.2, 21.0), holds=(-19.5, 12.5), title=(1.75, -20.6), dome=8, pitch=0.64, pane=0.3,
        wing=((2.2, -9.4, 13.4, 3.55, 0.92), (9.4, -2.6, 8.4, 4.15, 0.6), (29.8, 11.2, 2.9, 6.15, 0.2)), tip="curl",
        stab=((0.9, 24.4, 6.4, 6.1, 0.4), (9.3, 30.3, 2.2, 7.05, 0.14)), jet=(10.4, -11.6, 2.62, 1.95, 6.3),
        fin=((20.6, 11.6, 7.4, 0.12), (24.2, 8.8, 9.0, 0.34), (31.2, 3.7, 17.1, 0.14)),
        gear=dict(nose=(-26.0 + 3.4, 0.53, 0.32), main=(5.3, 2.6, 0.7, 0.62, 2, 3.5)),
        paint=dict(body=split(SNOW, SNOW, -0.3, (CRIMSON, 0.13)), engine=SNOW, title=CRIMSON, fin=CRIMSON, tip=CRIMSON,
                   bands=((ORANGE, ((0.05, 0.16), (0.36, 0.12), (0.72, 0.92), (0.5, 0.92))), (GOLD, ((0.42, 0.14), (0.62, 0.14), (0.88, 0.8), (0.74, 0.86)))))),
    "caelora": dict(
        L=62.8, R=2.9, axis=4.85, cone=20.0, sill=4.35, doors=(-25.4, -13.8, 5.0, 19.6), holds=(-18.6, 11.8), title=(1.5, -19.6), dome=-6, pitch=0.66, pane=0.34,
        wing=((2.1, -8.6, 12.4, 3.35, 0.88), (9.2, -1.6, 7.6, 4.1, 0.56), (26.9, 10.4, 2.5, 6.6, 0.18)), tip="raked",
        stab=((0.9, 23.4, 5.8, 5.9, 0.38), (9.4, 29.0, 1.9, 6.75, 0.13)), jet=(9.9, -10.7, 2.5, 1.85, 5.6),
        fin=((19.6, 10.9, 7.1, 0.12), (22.9, 8.2, 8.6, 0.32), (28.8, 3.4, 16.9, 0.13)),
        gear=dict(nose=(-21.6, 0.51, 0.31), main=(4.9, 2.6, 0.68, 0.6, 2, 3.3)),
        paint=dict(body=split(SNOW, SNOW, -0.08, (NAVY, 0.12)), engine=SNOW, title=NAVY, fin=NAVY, tip=NAVY,
                   bands=((GOLD, ((0.16, 0.5), (0.3, 0.36), (0.72, 0.66), (0.4, 0.6))), (GOLD, ((0.3, 0.3), (0.42, 0.22), (0.8, 0.5), (0.52, 0.42)))))),
    "lumera": dict(
        L=37.6, R=1.98, axis=3.75, cone=12.4, sill=3.4, doors=(-15.0, 11.2), holds=(-10.6, 6.6), title=(1.05, -9.3), exit=-0.8,
        wing=((1.4, -5.3, 7.2, 2.55, 0.52), (6.3, -2.2, 4.3, 2.98, 0.36), (16.6, 3.9, 1.7, 3.95, 0.14)), tip="sharklet",
        stab=((0.5, 13.6, 3.6, 4.7, 0.25), (6.2, 16.9, 1.35, 5.35, 0.09)), jet=(5.75, -7.4, 1.78, 1.24, 3.9),
        fin=((10.6, 7.0, 5.35, 0.07), (12.6, 5.4, 6.1, 0.2), (16.6, 2.2, 11.7, 0.09)),
        gear=dict(nose=(-13.0, 0.38, 0.25), main=(3.79, 0.4, 0.58, 0.46, 1, 2.7)),
        paint=dict(body=split(ROYAL, SNOW, -0.32), engine=ROYAL, title=ROYAL, fin=ROYAL, tip=ROYAL,
                   bands=tuple((SNOW, tuple((u + 0.02 * a, v + 0.022 * b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)))) for u, v in ((0.3, 0.32), (0.42, 0.36), (0.54, 0.42), (0.36, 0.46), (0.48, 0.5), (0.6, 0.56), (0.42, 0.6), (0.54, 0.64), (0.66, 0.7))))),
    "solenne": dict(
        L=39.5, R=1.88, axis=3.2, cone=13.0, sill=2.75, doors=(-15.9, 12.0), holds=(-11.0, 7.4), title=(1.0, -10.2), exit=-0.6, blunt=0.92,
        wing=((1.35, -5.0, 7.6, 2.1, 0.5), (5.6, -1.9, 4.6, 2.55, 0.35), (16.9, 4.7, 1.65, 3.7, 0.13)), tip="split",
        stab=((0.5, 14.4, 3.8, 4.1, 0.25), (7.1, 18.0, 1.3, 4.9, 0.08)), jet=(4.95, -7.6, 1.62, 1.13, 4.1),
        fin=((8.4, 9.6, 4.75, 0.05), (13.2, 5.8, 5.9, 0.2), (17.9, 2.3, 12.2, 0.09)),
        gear=dict(nose=(-13.9, 0.35, 0.23), main=(2.86, 0.9, 0.57, 0.44, 1, 2.3)),
        paint=dict(body=split(TEAL, IVORY, -0.5, (SAND, 0.1)), engine=TEAL, title=TEAL, fin=TEAL, tip=SAND,
                   bands=((SAND, ((0.0, 0.62), (0.98, 0.78), (0.98, 0.9), (0.02, 0.74))), (IVORY, ((0.0, 0.46), (0.98, 0.62), (0.98, 0.7), (0.0, 0.54)))))),
    "pelora": dict(
        L=27.2, R=1.38, axis=2.55, cone=9.4, sill=1.42, high=True, doors=(-9.3, 8.0), holds=(-7.6,), title=(0.62, -4.2), blunt=0.85, pitch=0.76,
        wing=((0.4, -1.5, 2.62, 4.02, 0.24), (4.7, -1.45, 2.55, 4.04, 0.23), (13.3, -0.72, 1.5, 4.35, 0.11)), tip="none", tracks=(0.42, 0.7),
        stab=((0.15, 11.6, 1.95, 7.45, 0.12), (3.65, 12.2, 1.15, 7.5, 0.06)), prop=(4.05, -4.0, 3.75),
        fin=((6.4, 6.2, 3.75, 0.05), (9.2, 4.2, 4.7, 0.18), (11.4, 2.4, 7.6, 0.13)),
        gear=dict(nose=(-10.2, 0.27, 0.17), main=(2.05, 0.6, 0.43, 0.24, 1, 1.15)),
        paint=dict(body=split(SKY, SNOW, -0.45, (NAVY, 0.12)), engine=SNOW, title=NAVY, fin=NAVY, tip=NAVY,
                   bands=((SKY, ((0.02, 0.3), (0.98, 0.5), (0.98, 0.66), (0.02, 0.42))),))),
}


# --- fighters ---------------------------------------------------------------------
def rounded(w, up, down, z, square=2.4, n=20):
    """A superellipse, squarer as `square` grows, from the middle out to `w`, up by `up` and down by `down`."""
    ring = []
    for i in range(n):
        a = TAU * i / n
        ca, sa = math.cos(a), math.sin(a)
        ring.append((w * math.copysign(abs(ca) ** (2 / square), ca), z + (up if sa > 0 else down) * math.copysign(abs(sa) ** (2 / square), sa)))
    return ring


def fighter(s):
    c = Craft()
    top, low, dome = s["colours"]
    ys = [b[0] for b in s["body"]]
    nose = ys[0]
    c.loft([[(x, y, z) for x, z in rounded(w, up, down, z, sq)] for y, w, up, down, z, sq in s["body"]],
           lambda x, y, z: dome if y < nose + s["dome"] else low if z < s["waterline"] else top)
    # Canopy: glass, its arch and the seat's head seen through it.
    y0, y1, w, high, sit = s["canopy"]
    rows = [(0.0, 0.15, 0.02), (0.14, 0.62, 0.52), (0.32, 0.95, 0.92), (0.52, 1.0, 1.0), (0.74, 0.8, 0.78), (0.92, 0.42, 0.34), (1.0, 0.12, 0.04)]
    arch = lambda a, b, t, g=0.0: [(math.cos(math.pi * i / 12) * (w * a + g), y0 + (y1 - y0) * t, sit + math.sin(math.pi * i / 12) * (high * b + g)) for i in range(13)]
    rings = [arch(a, b, t) for t, a, b in rows]
    c.face_to([(p[i], q[i], q[i + 1], p[i + 1]) for p, q in zip(rings, rings[1:]) for i in range(12)], s.get("glass", PANE), lambda x, y, z: (x, 0, z - sit + 0.3), GLASS, "Plane", True)
    for t, a, b in ((0.3, 0.92, 0.9), (0.76, 0.78, 0.75)):
        g, h = arch(a, b, t, 0.025), arch(a, b, t + 0.03, 0.025)
        c.face_to([(g[i], h[i], h[i + 1], g[i + 1]) for i in range(12)], top, lambda x, y, z: (x, 0, z - sit + 0.3))
    for q in (-1, 1):
        for sections in s["wings"]:
            c.wing(q, sections, lambda x, y, z: top)
        # A lighter leading edge, a darker line where the flaps begin and lamps at the tips.
        for sections in s["wings"][:1]:
            a, b = sections[0], sections[-1]
            c.box(min(q * (b[0] - 0.05), q * (b[0] + 0.05)), max(q * (b[0] - 0.05), q * (b[0] + 0.05)), b[1] + 0.05, b[1] + 0.3, b[3] - 0.03, b[3] + 0.06, GREEN if q < 0 else RED, node="Detail")
            for (x0, e0, c0, z0, t0), (x1, e1, c1, z1, t1) in zip(sections, sections[1:]):
                line = [(q * x0, e0 + c0 * 0.76, z0 + t0 * 0.56), (q * x0, e0 + c0 * 0.78, z0 + t0 * 0.54), (q * x1, e1 + c1 * 0.78, z1 + t1 * 0.54), (q * x1, e1 + c1 * 0.76, z1 + t1 * 0.56)]
                c.face_to([line], DARK, (0, 0, 1))
        for x, lean, sections in s.get("fins", ()):
            c.fin(q * x, sections, top, q * lean)
        if "intake" in s:
            rows = s["intake"]  # (y, inner x, outer x, bottom, top)
            c.loft([[(q * xa, y, za), (q * xb, y, za + 0.06), (q * xb, y, zb - 0.06), (q * xa, y, zb)] for y, xa, xb, za, zb in rows], lambda x, y, z: low if z < s["waterline"] else top, smooth=False)
            y, xa, xb, za, zb = rows[0]
            c.face_to([[(q * (xa + 0.05), y - 0.012, za + 0.08), (q * (xb - 0.05), y - 0.012, za + 0.1), (q * (xb - 0.05), y - 0.012, zb - 0.1), (q * (xa + 0.05), y - 0.012, zb - 0.06)]], DARK, (0, -1, 0))
    if "fin" in s:
        c.fin(0, s["fin"], top)
    for x, y, z, r, length in s["nozzles"]:
        for px in ({x, -x}):
            if s.get("flat"):
                c.loft([[(px + dx, yy, z + dz * h) for dx, dz in ((-r, -1), (r, -1), (r, 1), (-r, 1))] for yy, h in ((y, 0.42), (y + length, 0.16))], STEEL, METAL, smooth=False)
                c.face_to([[(px + dx, y + length + 0.012, z + dz * 0.12) for dx, dz in ((-r * 0.9, -1), (r * 0.9, -1), (r * 0.9, 1), (-r * 0.9, 1))]], DARK, (0, 1, 0))
            else:
                c.tube(px, z, [(y, r), (y + length * 0.35, r * 0.98), (y + length, r * 0.78)], rgb("5a5f63"), METAL, 18)
                ring = lambda yy, rr: [(px + rr * math.cos(TAU * i / 18), yy, z + rr * math.sin(TAU * i / 18)) for i in range(18)]
                a, b = ring(y + length, r * 0.77), ring(y + length * 0.3, r * 0.6)
                c.face_to([(a[i], a[(i + 1) % 18], b[(i + 1) % 18], b[i]) for i in range(18)], DARK, lambda cx, cy, cz: (px - cx, 0, z - cz), node="Plane")
                c.face_to([ring(y + length * 0.32, r * 0.62)], rgb("3a2a22"), (0, 1, 0), node="Plane")
    c.tube(0, s["body"][0][4], [(nose - s.get("probe", 0.8), 0.015), (nose + 0.05, 0.035)], STEEL, METAL, 6, "Detail", True)
    ny, nr, mx, my, mr, t = s["gear"]
    c.bogie(0, ny, t, nr, 0.16 if s.get("twin") else 0, door=low)
    for q in (-1, 1):
        c.bogie(q * mx, my, t, mr, 0, door=low)
    # A few panel lines and the walkway warnings on the back.
    return c


GHOST, STONE, SLATE = rgb("9aa3ab"), rgb("b4bcc2"), rgb("6e7880")
FIGHTERS = {
    # Delta with canards close to the cockpit, twin side intakes and one tall fin.
    "zephrin": dict(
        body=((-7.6, 0.03, 0.03, 0.03, 1.95, 2), (-6.9, 0.26, 0.24, 0.26, 1.98, 2), (-5.6, 0.5, 0.5, 0.5, 2.06, 2.1), (-4.2, 0.62, 0.72, 0.62, 2.12, 2.2), (-2.4, 0.78, 0.86, 0.7, 2.14, 2.4), (0, 1.12, 0.82, 0.8, 2.1, 2.8), (3, 1.3, 0.72, 0.78, 2.08, 3), (5.6, 1.12, 0.62, 0.62, 2.1, 3), (6.7, 0.95, 0.5, 0.5, 2.1, 2.6)),
        dome=1.5, waterline=1.9, colours=(SLATE, GHOST, rgb("52595f")), canopy=(-5.4, -1.9, 0.5, 0.78, 2.5),
        wings=[((1.0, -1.7, 7.7, 1.9, 0.17), (4.6, 3.3, 2.6, 1.82, 0.08), (5.45, 4.6, 1.2, 1.8, 0.05)), ((0.7, -3.35, 1.7, 2.62, 0.07), (2.5, -2.0, 0.72, 2.7, 0.03))],
        intake=((-1.9, 0.72, 1.42, 1.42, 2.3), (0.6, 0.6, 1.45, 1.36, 2.45), (4.2, 0.5, 1.2, 1.5, 2.4)),
        fin=((2.3, 4.5, 2.7, 0.12), (4.9, 1.9, 5.3, 0.05)), nozzles=((0.48, 6.4, 2.08, 0.46, 1.2),), gear=(-3.3, 0.26, 1.35, 1.2, 0.4, 1.6), twin=True, probe=0.5),
    # Broad and flat-sided, leaning tails and squared nozzles.
    "umbrix": dict(
        body=((-9.4, 0.03, 0.02, 0.02, 2.0, 2), (-8.4, 0.42, 0.26, 0.24, 2.0, 1.7), (-6.8, 0.74, 0.5, 0.44, 2.05, 1.7), (-5.0, 0.95, 0.66, 0.6, 2.1, 1.8), (-3, 1.35, 0.66, 0.72, 2.1, 2.4), (0, 2.0, 0.62, 0.78, 2.06, 3), (4, 2.1, 0.52, 0.7, 2.02, 3.4), (7, 1.7, 0.4, 0.5, 2.02, 3.4)),
        dome=1.7, waterline=1.95, colours=(rgb("7b858d"), rgb("8f989f"), rgb("666f76")), canopy=(-7.0, -2.9, 0.58, 0.82, 2.42), glass=rgb("4a3a1c"),
        wings=[((1.6, -2.0, 8.6, 2.05, 0.18), (6.78, 3.4, 1.7, 2.0, 0.05)), ((1.4, 6.0, 3.9, 2.0, 0.09), (4.4, 7.9, 1.6, 2.0, 0.04))],
        fins=[(1.75, 0.52, ((4.0, 4.3, 2.3, 0.1), (6.0, 1.9, 5.05, 0.04)))],
        intake=((-4.4, 0.85, 1.75, 1.35, 2.3), (-1, 1.0, 2.0, 1.26, 2.4), (3.5, 1.0, 1.9, 1.4, 2.3)), flat=True,
        nozzles=((0.72, 6.9, 2.0, 0.6, 1.9),), gear=(-4.6, 0.3, 1.65, 1.6, 0.47, 1.5), probe=0.0),
    # Long drooped nose, humped back, widely spaced engines and upright tails.
    "draxen": dict(
        body=((-10.9, 0.03, 0.03, 0.03, 2.12, 2), (-9.8, 0.36, 0.34, 0.34, 2.2, 2), (-8.0, 0.62, 0.62, 0.58, 2.42, 2), (-6.0, 0.7, 0.9, 0.62, 2.55, 2.1), (-3.6, 0.85, 1.0, 0.5, 2.62, 2.2), (-1, 1.15, 0.78, 0.3, 2.62, 2.6), (3, 1.0, 0.5, 0.26, 2.6, 2.6), (7, 0.4, 0.26, 0.2, 2.55, 2), (9.7, 0.16, 0.16, 0.16, 2.52, 2)),
        dome=2.6, waterline=2.35, colours=(rgb("8b97a0"), rgb("a9b4bb"), rgb("d6d9da")), canopy=(-7.6, -2.6, 0.55, 0.92, 3.1),
        wings=[((1.0, -4.2, 11.6, 2.6, 0.2), (2.4, -0.6, 7.0, 2.58, 0.17), (7.0, 4.0, 2.4, 2.52, 0.07), (7.35, 4.4, 1.7, 2.52, 0.05)), ((0.9, -4.6, 2.5, 2.78, 0.08), (3.2, -2.9, 1.0, 2.84, 0.04)), ((1.9, 6.8, 3.6, 2.4, 0.1), (4.9, 9.4, 1.2, 2.4, 0.04))],
        fins=[(2.05, 0.0, ((4.6, 4.4, 2.5, 0.1), (7.2, 2.0, 6.35, 0.05)))],
        intake=((-1.9, 0.75, 1.95, 1.05, 2.15), (1.5, 0.72, 2.0, 1.0, 2.6), (6.2, 0.75, 1.9, 1.35, 2.6)),
        nozzles=((1.32, 6.1, 1.95, 0.66, 2.1),), gear=(-5.2, 0.36, 2.15, 1.5, 0.52, 1.7), twin=True, probe=1.1),
    # Long leading-edge aprons running to the cockpit and canted tails set well forward.
    "veylan": dict(
        body=((-9.1, 0.03, 0.03, 0.03, 1.98, 2), (-8.0, 0.36, 0.34, 0.34, 2.02, 2), (-6.4, 0.56, 0.58, 0.55, 2.1, 2.1), (-4.6, 0.66, 0.76, 0.66, 2.16, 2.2), (-2, 0.95, 0.74, 0.72, 2.12, 2.6), (2, 1.3, 0.62, 0.74, 2.06, 3), (6, 1.35, 0.46, 0.6, 2.02, 3), (7.6, 1.15, 0.4, 0.46, 2.02, 2.8)),
        dome=2.0, waterline=1.92, colours=(rgb("868f96"), rgb("a2abb1"), rgb("7a838a")), canopy=(-6.7, -2.7, 0.52, 0.82, 2.55),
        wings=[((0.6, -5.4, 11.4, 2.42, 0.07), (1.7, -1.6, 7.2, 2.36, 0.13), (6.6, 2.2, 2.7, 2.28, 0.07)), ((1.3, 5.6, 3.5, 1.98, 0.1), (4.3, 7.8, 1.5, 1.96, 0.04))],
        fins=[(1.2, 0.36, ((2.9, 4.0, 2.4, 0.1), (5.3, 1.8, 4.9, 0.05)))],
        intake=((-1.5, 0.85, 1.65, 1.24, 2.2), (1.5, 0.85, 1.7, 1.2, 2.3), (5.6, 0.8, 1.6, 1.4, 2.2)),
        nozzles=((0.62, 7.2, 2.0, 0.55, 1.8),), gear=(-5.0, 0.28, 1.5, 1.7, 0.4, 1.5), twin=True, probe=0.4),
    # Small tailless delta with a cranked leading edge and one engine.
    "isken": dict(
        body=((-6.6, 0.03, 0.03, 0.03, 1.8, 2), (-5.8, 0.26, 0.25, 0.25, 1.83, 2), (-4.6, 0.46, 0.46, 0.44, 1.9, 2), (-3.2, 0.55, 0.68, 0.54, 1.94, 2.1), (-1.4, 0.72, 0.82, 0.6, 1.96, 2.2), (1.5, 0.92, 0.74, 0.64, 1.92, 2.5), (4.2, 0.72, 0.6, 0.56, 1.92, 2.3), (5.4, 0.56, 0.52, 0.52, 1.92, 2)),
        dome=1.6, waterline=1.72, colours=(rgb("7d8890"), rgb("9da7ad"), rgb("4c5357")), canopy=(-4.6, -1.7, 0.44, 0.72, 2.3),
        wings=[((0.7, -1.6, 6.6, 2.28, 0.14), (1.9, 0.5, 4.6, 2.26, 0.1), (4.1, 3.6, 1.3, 2.22, 0.04))],
        intake=((-1.3, 0.58, 1.06, 1.42, 2.1), (1.2, 0.56, 1.1, 1.38, 2.2), (3.6, 0.5, 0.9, 1.5, 2.1)),
        fin=((0.8, 4.6, 2.55, 0.1), (4.0, 1.6, 4.4, 0.04)), nozzles=((0, 5.2, 1.92, 0.5, 1.3),), gear=(-2.9, 0.22, 1.1, 1.1, 0.33, 1.45), twin=True, probe=0.7),
}


# --- helicopters --------------------------------------------------------------------
def rotor(c, node, hub, radius, blades, chord, colour, tip, droop=0.0, mast=0.7):
    c.pivots[node] = hub
    x, y, z = hub
    c.post(x, y, [(z - mast, 0.13), (z + 0.1, 0.13)], STEEL, METAL, 10, node)
    c.post(x, y, [(z - 0.16, 0.32), (z + 0.06, 0.36), (z + 0.18, 0.16)], DARK, METAL, 12, node)
    for i in range(blades):
        a = TAU * i / blades
        ca, sa = math.cos(a), math.sin(a)
        rows = ((0.3, 0.09, 0.05), (radius * 0.16, 0.1, 0.045), (radius * 0.2, chord / 2, 0.035), (radius * 0.93, chord / 2, 0.022), (radius, chord * 0.3, 0.01))
        c.loft([[(x + ca * r - sa * u, y + sa * r + ca * u, z - droop * (r / radius) ** 2 + v) for u, v in ((-w, 0), (-w * 0.3, h), (w, 0), (-w * 0.3, -h))] for r, w, h in rows],
               lambda px, py, pz: tip if math.hypot(px - x, py - y) > radius * 0.93 else colour, PAINT, node)


def helicopter(s):
    c = Craft()
    body = s["paint"]
    c.loft([[(x, y, z) for x, z in rounded(w, up, down, z, sq, 24)] for y, w, up, down, z, sq in s["body"]], body)
    c.loft([[(x, y, z) for x, z in rounded(w, up, down, z, sq, 14)] for y, w, up, down, z, sq in s["cowl"]], body)

    def skin(y, a, off):
        """The outline at a station, by angle, a little outside it."""
        rows = s["body"]
        for p, q in zip(rows, rows[1:]):
            if p[0] <= y <= q[0]:
                t = (y - p[0]) / (q[0] - p[0])
                w, up, down, z, sq = (p[i] + (q[i] - p[i]) * t for i in range(1, 6))
                ca, sa = math.cos(a), math.sin(a)
                return ((w + off) * math.copysign(abs(ca) ** (2 / sq), ca), y, z + ((up if sa > 0 else down) + off) * math.copysign(abs(sa) ** (2 / sq), sa))
        raise ValueError(y)

    def patch(y0, y1, a0, a1, colour, mat, off, skew=0.0, ny=4, na=5):
        at = lambda i, j: skin(y0 + (y1 - y0) * i / ny + skew * j / na, math.radians(a0 + (a1 - a0) * j / na), off)
        c.face_to([(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)) for i in range(ny) for j in range(na)], colour, lambda x, y, z: (x, y - s["middle"], (z - 1.6) * 1.2), mat, "Plane", True)

    for q in (0, 1):
        m = (lambda a: a) if q == 0 else (lambda a: 180 - a)
        for y0, y1, a0, a1, skew in s["panes"]:
            patch(y0, y1, m(a0), m(a1), PANE, GLASS, 0.02, skew)
        for y0, y1, a0, a1 in s["doors"]:
            for u0, u1, v0, v1 in ((y0, y0 + 0.04, a0, a1), (y1 - 0.04, y1, a0, a1), (y0, y1, a0, a0 + 2), (y0, y1, a1 - 2, a1)):
                patch(u0, u1, m(v0), m(v1), DARK, PAINT, 0.014, 0, 2, 3)
    c.loft([[(x, y, z) for x, z in rounded(w, h, h, z, 2.2, 14)] for y, w, h, z in s["boom"]], body)
    for sections in s["fins"]:
        c.fin(0, sections, s["accent"])
    for q in (-1, 1):
        for sections in s["stabs"]:
            c.wing(q, sections, s["accent"])
        for x, lean, sections in s.get("plates", ()):
            c.fin(q * x, sections, s["accent"], q * lean)
        for y, z, r in s["exhausts"]:
            c.tube(q * s["exhaust_x"], z, [(y, r), (y + 0.7, r * 1.05)], DARK, METAL, 12, caps=True)
            c.box(min(q * (s["exhaust_x"] - r), q * (s["exhaust_x"] + r)), max(q * (s["exhaust_x"] - r), q * (s["exhaust_x"] + r)), y - 2.0, y - 1.9, z - r, z + r, DARK, node="Detail")
    rotor(c, "Rotor", s["hub"], s["radius"], s["blades"], s["chord"], rgb("2b2f33"), s.get("tip", YELLOW), 0.12)
    tx, ty, tz, tr, tb = s["tail_rotor"]
    c.pivots["TailRotor"] = (tx, ty, tz)
    if s.get("fenestron"):
        c.loft([[(dx, ty + math.cos(TAU * i / 24) * r, tz + math.sin(TAU * i / 24) * r) for i in range(24)] for dx, r in ((-0.16, tr * 1.2), (-0.24, tr * 1.08), (0.24, tr * 1.08), (0.16, tr * 1.2))], s["accent"])
        for d in (-1, 1):
            c.face_to([[(d * 0.245, ty + math.cos(TAU * i / 24) * tr, tz + math.sin(TAU * i / 24) * tr) for i in range(24)]], DARK, (d, 0, 0), node="Plane")
    c.loft([[(tx + dx, ty + math.cos(TAU * i / 10) * 0.12, tz + math.sin(TAU * i / 10) * 0.12) for i in range(10)] for dx in (-0.27 if s.get("fenestron") else -0.3, 0.27 if s.get("fenestron") else 0.12)], STEEL, METAL, "TailRotor")
    for i in range(tb):
        a = TAU * i / tb
        ca, sa = math.cos(a), math.sin(a)
        w = 0.06 if s.get("fenestron") else 0.12
        for d in ((-0.255, 0.255) if s.get("fenestron") else (0.05,)):
            c.loft([[(tx + d + v, ty + ca * r - sa * u, tz + sa * r + ca * u) for u, v in ((-w, 0), (0, 0.012), (w, 0), (0, -0.012))] for r in (0.1, tr * 0.97)], rgb("8d949a") if s.get("fenestron") else rgb("33383c"), PAINT, "TailRotor")
    if s.get("skids"):
        x, y0, y1 = s["skids"]
        for q in (-1, 1):
            c.bar((q * x, y0 + 0.35, 0.08), (q * x, y1, 0.08), 0.11, DARK, node="Plane")
            c.bar((q * x, y0 + 0.35, 0.08), (q * x, y0, 0.3), 0.1, DARK, node="Plane")
            for y in (y0 + 0.9, y1 - 0.6):
                c.bar((q * x, y, 0.1), (q * 0.55, y, 0.85), 0.09, DARK, node="Plane")
            c.box(min(q * (x - 0.36), q * (x - 0.1)), max(q * (x - 0.36), q * (x - 0.1)), y0 + 1.1, y1 - 0.8, 0.42, 0.46, STEEL, METAL)
    else:
        for x, y, r, t in s["wheels"]:
            for q in ((-1, 1) if x else (1,)):
                c.bogie(q * x, y, t, r, 0 if x else 0.12)
    c.box(-0.06, 0.06, s["hub"][1] + 1.6, s["hub"][1] + 1.8, s["cowl"][-1][4], s["cowl"][-1][4] + 0.4, RED, node="Detail")
    return c


OLIVE, DUSK = rgb("4c5439"), rgb("34382f")
SUN, INK = rgb("f1b51c"), rgb("17294f")


HELICOPTERS = {
    "sival": dict(
        body=((-5.3, 0.05, 0.05, 0.05, 1.15, 2), (-4.9, 0.55, 0.42, 0.35, 1.18, 2), (-4.1, 0.9, 0.86, 0.6, 1.25, 2.1), (-3.0, 1.06, 1.22, 0.78, 1.32, 2.4), (-1, 1.12, 1.3, 0.86, 1.36, 3), (1.4, 1.1, 1.24, 0.8, 1.4, 3), (3.0, 0.7, 0.85, 0.35, 1.75, 2.4), (4.0, 0.42, 0.42, 0.3, 2.05, 2.1)),
        cowl=((-2.3, 0.35, 0.2, 0.1, 2.6, 2.4), (-1.2, 0.75, 0.5, 0.2, 2.7, 2.8), (1.4, 0.8, 0.52, 0.3, 2.7, 2.8), (3.6, 0.35, 0.26, 0.2, 2.45, 2.2)),
        boom=((3.4, 0.5, 0.48, 2.05), (6, 0.33, 0.34, 2.2), (8.0, 0.22, 0.26, 2.3)), middle=-1,
        panes=((-4.75, -3.5, 84, 28, 0.55), (-3.95, -3.0, 22, -18, 0.0), (-2.7, -1.75, 48, 6, 0), (-1.45, -0.35, 48, 6, 0), (0.0, 1.1, 48, 6, 0)), doors=((-2.85, -1.6, -40, 56), (-1.55, 0.05, -40, 56)),
        fins=[((7.0, 2.2, 2.2, 0.14), (8.1, 1.3, 4.0, 0.08))], stabs=[((0.1, 6.5, 0.7, 2.75, 0.05), (1.45, 6.7, 0.55, 2.78, 0.03)), ((0.1, 7.0, 0.65, 3.4, 0.05), (1.45, 7.2, 0.5, 3.43, 0.03))],
        exhaust_x=0.62, exhausts=((2.2, 2.85, 0.2),), hub=(0, -0.5, 3.72), radius=6.7, blades=5, chord=0.42, tail_rotor=(0, 8.35, 2.55, 0.55, 10), fenestron=True,
        wheels=((0, -3.3, 0.24, 0.75), (1.05, 1.0, 0.3, 0.85)), accent=INK, tip=SUN,
        paint=lambda x, y, z: INK if z < 1.12 + max(0, y) * 0.16 or y > 4.8 else SUN),
    "tulva": dict(
        body=((-5.7, 0.05, 0.05, 0.05, 1.35, 2), (-5.3, 0.5, 0.4, 0.36, 1.35, 2), (-4.4, 0.88, 0.84, 0.62, 1.42, 2.2), (-3.3, 1.02, 1.12, 0.76, 1.5, 2.6), (-1, 1.05, 1.2, 0.82, 1.56, 3.2), (1.8, 1.05, 1.18, 0.78, 1.58, 3.2), (3.2, 0.8, 0.95, 0.4, 1.85, 2.6), (4.0, 0.5, 0.55, 0.3, 2.1, 2.2)),
        cowl=((-2.6, 0.4, 0.25, 0.1, 2.7, 2.6), (-1.4, 0.85, 0.62, 0.2, 2.75, 3), (1.7, 0.85, 0.62, 0.3, 2.75, 3), (3.8, 0.4, 0.3, 0.2, 2.5, 2.4)),
        boom=((3.6, 0.55, 0.52, 2.15), (6.4, 0.34, 0.36, 2.35), (8.6, 0.2, 0.26, 2.6)), middle=-1,
        panes=((-5.15, -4.0, 82, 26, 0.5), (-4.3, -3.35, 20, -20, 0.0), (-2.2, -1.2, 46, 8, 0), (-0.8, 0.2, 46, 8, 0)), doors=((-3.2, -2.4, -44, 58), (-2.35, 0.35, -44, 58)),
        fins=[((7.6, 1.7, 2.4, 0.12), (8.9, 1.0, 4.3, 0.07))], stabs=[((0.1, 6.6, 1.0, 2.5, 0.06), (1.75, 6.8, 0.8, 2.5, 0.04))], plates=[(1.75, 0.0, ((6.55, 1.2, 1.9, 0.04), (6.8, 0.8, 3.3, 0.03)))],
        exhaust_x=0.7, exhausts=((2.3, 2.95, 0.24),), hub=(0, -0.4, 3.9), radius=6.6, blades=4, chord=0.5, tail_rotor=(0.32, 9.35, 3.9, 1.25, 4),
        skids=(1.25, -3.9, 1.7), accent=OLIVE, paint=lambda x, y, z: OLIVE if z > 1.05 else DUSK),
    "orrin": dict(
        body=((-7.0, 0.05, 0.05, 0.05, 1.3, 2), (-6.6, 0.5, 0.36, 0.3, 1.3, 2.2), (-5.6, 0.86, 0.7, 0.52, 1.36, 2.4), (-4.4, 1.08, 1.0, 0.7, 1.42, 2.8), (-2, 1.18, 1.06, 0.8, 1.46, 3.6), (1.6, 1.18, 1.06, 0.8, 1.46, 3.6), (3.4, 0.85, 0.85, 0.55, 1.62, 2.8), (4.6, 0.5, 0.5, 0.4, 1.8, 2.2)),
        cowl=((-3.6, 0.45, 0.2, 0.1, 2.45, 2.6), (-2.2, 0.95, 0.62, 0.2, 2.5, 3), (1.4, 1.1, 0.62, 0.3, 2.5, 3), (3.9, 0.4, 0.3, 0.2, 2.25, 2.4)),
        boom=((4.0, 0.58, 0.56, 1.82), (6.6, 0.38, 0.42, 1.95), (9.0, 0.26, 0.32, 2.1)), middle=-2,
        panes=((-6.15, -5.0, 80, 28, 0.45), (-5.3, -4.35, 24, -14, 0.0), (-3.0, -2.2, 34, 4, 0), (-1.5, -0.6, 34, 4, 0), (-0.4, 0.5, 34, 4, 0)), doors=((-4.2, -3.2, -40, 40), (-1.7, 0.7, -40, 40)),
        fins=[((8.0, 1.9, 1.9, 0.16), (9.7, 1.3, 4.1, 0.1))], stabs=[((0.1, 8.7, 1.1, 1.95, 0.07), (2.1, 8.9, 0.8, 1.95, 0.04))],
        exhaust_x=1.0, exhausts=((1.7, 2.6, 0.26),), hub=(0, -0.9, 3.75), radius=8.18, blades=4, chord=0.55, tail_rotor=(-0.4, 10.2, 3.95, 1.68, 4),
        wheels=((1.35, -3.9, 0.34, 0.95), (0, 7.4, 0.24, 1.7)), accent=rgb("4a5044"), paint=lambda x, y, z: rgb("4a5044") if z > 1.1 else rgb("3a3f36")),
}

names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for group, build in ((AIRLINERS, airliner), (FIGHTERS, fighter), (HELICOPTERS, helicopter)):
    for name, spec in group.items():
        if names and name not in names:
            continue
        craft = build(spec)
        path = os.path.join(OUT, name + ".glb")
        tris = craft.export(path)
        print("FLEET", name, tris, os.path.getsize(path) // 1024, "KB")
