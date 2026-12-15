"""Render a procedural illustration in arbitrary visual units.

Use python3 render.py [sun|k|m|late|alphaA|alphaB|barnard|gj411]. Dependencies for the originals
were NumPy 2.3.5, SciPy 1.17.0, and Pillow 13.0.0.
"""


from pathlib import Path
import sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, spline_filter
from PIL import Image


OUT = Path(__file__).parent
size = 1280
star_radius = size * 0.34
center_pixel = size / 2
float_type = np.float32
star_type = sys.argv[1] if len(sys.argv) > 1 else 'sun'
# Palette family, random seed offset and display colour balance.
designs = {
    'sun': (0, 0, (1, 1, 1)),
    'k': (1, 1, (1, 1, 1)),
    'm': (2, 2, (1, 1, 1)),
    'late': (3, 3, (1, 1, 1)),
    'alphaA': (0, 4, (1, 1.07, 1.30)),
    'alphaB': (1, 5, (1, 1.08, 1.15)),
    'barnard': (2, 6, (1, 1.10, 1.12)),
    'gj411': (2, 7, (1, 1.23, 1.05)),
}
style, seed, balance = designs[star_type]
rng = np.random.default_rng(1931 + 489 * seed)
noise_size = 680
noise_map = rng.standard_normal((noise_size, noise_size), dtype=float_type)
filtered_map = spline_filter(noise_map, output=float_type, mode='grid-wrap')


def noise(x, y, scale):
    shift = rng.uniform(0, 500, 2).astype(float_type)
    coords = [x / scale + shift[0], y / scale + shift[1]]
    if scale >= 6:
        return map_coordinates(filtered_map, coords, order=3, mode='grid-wrap', prefilter=False) * 1.13
    return map_coordinates(noise_map, coords, order=1, mode='grid-wrap', prefilter=False) * 1.45


def clamp(x):
    return np.clip(x, 0, 1)


def gauss(x, sigma):
    return gaussian_filter(x, sigma).astype(float_type)


def screen(x):
    return 1 - np.exp(-np.maximum(x, 0))


y, x = np.mgrid[:size, :size].astype(float_type) + 0.5 - center_pixel
rad = np.hypot(x, y)
r = rad / star_radius
limb_offset = rad - star_radius
mu = np.sqrt(clamp(1 - r * r))
projection = np.arcsin(np.minimum(0.99999, r)) / np.maximum(r, 0.01)
X = x * projection
Y = y * projection


def warp(u, v, scale, amp):
    """Displace the texture coordinates at the given length scale."""
    return (u + amp * noise(u, v, scale), v + amp * noise(u, v, scale))


def surface():
    u, v = warp(X, Y, 76, 20)
    u, v = warp(u, v, 36, 9)
    u, v = warp(u, v, 13, 3.5)
    u, v = warp(u, v, 6, 1.48)
    u, v = warp(u, v, 2.25, 0.45)
    large = 0.53 * noise(u, v, 109) + 0.28 * noise(u, v, 51) + 0.28 * noise(u, v, 27) + 0.2 * noise(u, v, 13)
    patch = clamp(gauss(noise(X, Y, 80), 8) * 0.38 + 0.37)
    flux = gauss(noise(u, v, 25), 1) * 0.65 + gauss(noise(u, v, 13), 0.7) * 0.3 + noise(u, v, 6) * 0.12
    fibrils = np.exp(-abs(flux) * 10) + 0.4 * np.exp(-abs(flux - 0.25) * 13)
    fibrils *= 0.24 + 0.85 * patch

    # Granules are edged with dark lanes of different sizes.
    cells = noise(u, v, 5) + noise(u, v, 2.9) * 0.53 + noise(u, v, 1.15) * 0.3
    lane = clamp(np.abs(cells) * 2.4)
    rough = noise(u, v, 1.5) * 0.4 + noise(X, Y, 2.4) * 0.35 + noise(X, Y, 1.2) * 0.35
    convection = noise(u, v, 7) * 0.42 + noise(u, v, 15) * 0.3 + noise(u, v, 3) * 0.42 + 0.28 * rough

    # Long low-contrast filaments follow the distorted field.
    ribbon = noise(u, v, 81) + 0.35 * noise(u, v, 38) + 0.15 * noise(u, v, 16)
    channels = np.exp(-np.square(ribbon / 0.13)) * clamp(0.38 - 0.45 * noise(u, v, 80))
    net = fibrils * (0.6 + clamp(0.7 + convection * 0.36))
    light = 0.626 + 0.073 * large + 0.084 * convection + 0.082 * rough + 0.086 * (lane - 0.72) + 0.125 * net - 0.123 * channels
    light += 0.022 * clamp((gauss(patch, 12) - 0.28) * 2)

    # Facular plages and grouped small umbrae.
    for i in range(9 + style * 2):
        angle = rng.random() * np.pi * 2
        dist = np.sqrt(rng.random()) * 0.935 * star_radius
        cx = dist * np.cos(angle)
        cy = dist * np.sin(angle)
        spot_scale = rng.uniform(0.35, 1.2)
        half_size = int(90 * spot_scale)
        center_x = int(cx + center_pixel)
        center_y = int(cy + center_pixel)
        region = np.s_[center_y - half_size:center_y + half_size, center_x - half_size:center_x + half_size]
        sx = (x[region] - cx) / spot_scale
        sy = (y[region] - cy) / spot_scale
        corr = sx * np.cos(angle) + sy * np.sin(angle)
        tangent = -sx * np.sin(angle) + sy * np.cos(angle)
        u2 = corr / max(0.3, np.sqrt(1 - (dist / star_radius) ** 2))
        v2 = tangent
        u2, v2 = warp(u2, v2, 18, 4)
        u2, v2 = warp(u2, v2, 5, 1.3)
        sx = u2 * 0.58 - v2 * 0.815
        sy = u2 * 0.815 + v2 * 0.58
        bright = np.exp(-((sx / 41) ** 2 + (sy / 19) ** 2))
        gradient = clamp(0.7 + 0.53 * noise(u2, v2, 9) + 0.35 * noise(u2, v2, 3))
        arc = np.exp(-abs(np.hypot(sx * 0.65, sy) - 14) * 0.36)
        light[region] += bright * (gradient * (0.3 + 0.45 * net[region]) - 0.065 + arc * 0.12)
        if i % 3 == 2:
            continue
        for j in range(rng.integers(2, 8)):
            offset = rng.random() - 0.5
            dx = sx - offset * 39
            dy = sy - 7 * np.sin(offset * 4) - rng.normal() * 3
            dr = np.hypot(dx * 1.18, dy)
            radius = rng.uniform(1.1, 3.1) if j else rng.uniform(3.1, 6.8)
            penumbra = np.exp(-(dr / (radius * 2.25)) ** 2)
            core = clamp(1.8 - dr / radius)
            light[region] -= 0.25 * penumbra + 0.285 * core

    # Soft sphere and a thin, bright rim.
    light = light + 0.142 * (mu - 0.65) - 0.24 * (1 - mu) ** 2.3 + 0.18 * np.exp(-np.abs(limb_offset) * 0.56)
    return light


surface_field = surface()


def arcades():
    """Paint a set of luminous arcs at the limb."""
    field = np.zeros_like(x)
    angles = [-2.36, -0.97, -0.26, 0.75, 1.67, 2.85]
    offset = style * 0.66
    for i, center in enumerate(angles):
        angle = center + offset + rng.uniform(-0.14, 0.14)
        strength = [1.35, 1.64, 1.95, 0.54, 0.86, 0.68][i]
        height = rng.uniform(24, 51) * strength
        width = height * rng.uniform(0.82, 1.55)
        lean = (rng.random() - 0.5) * height * 1.71

        # A small halo of tangled field lines around each arcade.
        t = np.linspace(0, 1, 200, dtype=float_type)
        curve = clamp(np.sin(t * np.pi))
        for _ in range(55):
            w = width * (0.46 + 0.65 * rng.random())
            h = height * (0.43 + 0.57 * rng.random())
            shift = rng.normal() * width * 0.067
            ripple = np.sin(t * 5 * np.pi + rng.random() * 6) * curve * 1.9
            ang = angle + (shift - 0.5 * w * np.cos(t * np.pi) + lean * curve + ripple) / star_radius
            rr = star_radius - 1.7 + h * curve ** 0.94 + 1.2 * np.sin(t * 7 * np.pi + rng.random() * 6) * curve
            xy = np.column_stack([rr * np.cos(ang) + center_pixel, rr * np.sin(ang) + center_pixel])
            bright = rng.uniform(0.028, 0.18) * (1.28 if i == 2 else 0.84)
            weights = (0.68 + np.square(np.cos(t * np.pi)) * 0.6) * bright * (h / height) ** 0.4
            it = xy.astype(int)
            np.add.at(field, (it[:, 1], it[:, 0]), weights)
    return gauss(field, 0.65) * 0.9 + gauss(field, 2) * 0.8 + gauss(field, 6) * 0.9


def corona():
    pos = np.maximum(limb_offset, 0)
    ex = x / np.maximum(rad, 1)
    ey = y / np.maximum(rad, 1)
    loose = noise(ex, ey, 0.24) * 0.24 + noise(ex, ey, 0.067) * 0.19 + noise(ex, ey, 0.014) * 0.1
    streamer = clamp(0.51 + loose)
    base = np.exp(-pos / 58) * (0.28 + 0.18 * streamer) + np.exp(-pos / 15) * (0.45 + 0.35 * streamer)
    warpfield = noise(x, y, 17) * 5.0 + noise(x, y, 6) * 1.85 + noise(x, y, 2) * 0.65
    brush = noise(ex, ey, 0.012) * 0.5 + noise(ex, ey, 0.005) * 0.26 + noise(x, y, 4) * 0.23
    layer = clamp(0.8 + brush) * np.exp(-np.maximum(0, pos + warpfield) / 9) * 1.66
    knots = clamp(noise(ex, ey, 0.084) * 0.6 - 0.13)
    fine = clamp(0.55 + noise(ex + warpfield * 0.0012, ey, 0.005) * 0.35)
    hot = knots * fine * np.exp(-np.maximum(0, pos + warpfield) / (21 + streamer * 11)) * 0.87
    return (base + layer + hot + arcades()) * clamp((star_radius * 0.468 - pos) / 39)


halo = corona()
palettes = [
    [
        [48, 9, 2], [113, 30, 3], [188, 61, 5],
        [242, 100, 10], [255, 148, 24], [255, 193, 57],
        [255, 222, 106], [255, 249, 184], [255, 255, 243],
    ],
    [
        [46, 6, 1], [110, 22, 2], [186, 41, 0],
        [235, 70, 5], [255, 104, 10], [255, 158, 45],
        [255, 201, 84], [255, 237, 160], [255, 250, 209],
    ],
    [
        [40, 3, 2], [96, 12, 4], [171, 24, 7],
        [226, 49, 19], [252, 73, 35], [255, 114, 64],
        [255, 168, 95], [255, 217, 151], [255, 244, 207],
    ],
    [
        [35, 3, 3], [77, 5, 5], [156, 15, 10],
        [202, 28, 22], [234, 52, 38], [250, 92, 64],
        [255, 142, 97], [255, 201, 138], [255, 233, 191],
    ],
]


def shade():
    """Preserve transparency with additive-looking chromatic emission."""
    opacity = screen(halo * 1.15)
    t = clamp(halo / 4) ** 0.68
    rgb = np.zeros((*surface_field.shape, 4), dtype=np.uint8)
    areas = clamp(0.5 - limb_offset)
    glow_colors = [(255, 93, 4), (255, 67, 2), (255, 41, 5), (250, 26, 5)]
    core_colors = [(255, 197, 59), (255, 156, 54), (255, 109, 66), (255, 92, 62)]
    levels = [-0.05, 0.12, 0.24, 0.4, 0.54, 0.68, 0.805, 0.965, 1.14]
    for c in range(3):
        surface = np.interp(surface_field, levels, np.asarray(palettes[style])[:, c])
        glow = glow_colors[style][c] * (1 - t) + core_colors[style][c] * t
        radiance = (areas * surface + (1 - areas) * glow) * balance[c]
        rgb[:, :, c] = np.round(np.clip(radiance, 0, 255))
    rgb[:, :, 3] = np.round((areas + (1 - areas) * opacity) * 255)
    return Image.fromarray(rgb)


im = shade()
im.save(OUT / (star_type + '.webp'), quality=91, method=5)
