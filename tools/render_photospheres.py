"""Generate periodic 2:1 longitude/latitude stellar materials in arbitrary display units.

Run python render_photospheres.py [sun k m late] [--raw] [--preview].
The original textures used NumPy 2.3.5, SciPy 1.17.0 and Pillow 13.0.0.
The procedural maps are purely illustrative. All field evaluation occurs on the
unit sphere, independent of the camera. Limb darkening belongs to the renderer.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree


ROOT = Path(__file__).resolve().parents[1]
if (ROOT / 'dist').is_dir():
    ROOT = ROOT / 'dist'
OUT = ROOT / 'materials'
OUT.mkdir(exist_ok=True)
HEIGHT = 1024
WIDTH = HEIGHT * 2
SEEDS = dict(sun=7981, k=2390, m=4117, late=9842)
PALETTES = {
    "sun": "230b02 671501 bb3305 f25d06 ff9312 ffc33f ffe77e fff6bd fffff0",
    "k": "250801 670e02 ad2000 df3a00 fe6806 ff9e27 ffce64 fff2b7 ffffe3",
    "m": "210502 590803 a01604 d52600 f84205 ff691a ffa945 ffd585 fffcd6",
    "late": "1c0401 490404 951005 b91b04 e32c07 ff4910 ff851c ffc35d fff3bc",
}


def clamp(x):
    return np.clip(x, 0, 1)


def surface_positions():
    longitude = (np.arange(WIDTH, dtype=np.float32) + .5) * (2*np.pi / WIDTH)
    latitude = (np.pi / 2 - (np.arange(HEIGHT, dtype=np.float32) + .5) * (np.pi / HEIGHT))[:, None]
    positions = np.empty((3, HEIGHT, WIDTH), np.float32)
    positions[0] = np.cos(latitude) * np.cos(longitude)
    positions[1] = np.sin(latitude)
    positions[2] = np.cos(latitude) * np.sin(longitude)
    return positions


class Photosphere:
    def __init__(self, kind):
        self.kind = kind
        self.random = np.random.default_rng(SEEDS[kind])
        self.grid = self.random.standard_normal((98, 97, 99), np.float32)
        self.points = surface_positions()

    def field(self, points, scale):
        """Seamless noise evaluated in three dimensions."""
        offset = self.random.uniform(0, 90, (3, 1, 1)).astype(np.float32)
        coords = points * (1 / scale) + offset
        return map_coordinates(self.grid, coords, order=1, mode='grid-wrap') * 1.82

    def displace(self, points, scale, distance):
        warped = np.empty_like(points)
        for axis in range(3):
            warped[axis] = points[axis] + distance * self.field(points, scale)
        return warped

    def active_regions(self):
        """Grouped spots and bright ribbons in a local tangent plane."""
        points = self.points.copy()
        regions = np.zeros((HEIGHT, WIDTH), np.float32)
        count = 34 if self.kind in ("m", "late") else 28
        for i in range(count):
            longitude = (i + self.random.uniform(0, .9)) * (2*np.pi/count)
            latitude = self.random.uniform(.11, .77) * ((-1)**i)
            lon_s, lon_c = np.sin(longitude), np.cos(longitude)
            lat_s, lat_c = np.sin(latitude), np.cos(latitude)
            normal = np.array([lat_c*lon_c, lat_s, lat_c*lon_s], np.float32)
            east = np.array([-lon_s, 0, lon_c], np.float32)
            north = np.cross(east, normal)
            radius = self.random.uniform(.095, .25)
            mask = sum(v * a for v, a in zip(self.points, normal)) > np.cos(radius*1.85)
            patch = self.points[:, mask]
            u = east @ patch / radius
            v = north @ patch / radius
            radial2 = u*u + v*v
            taper = clamp((3.32 - radial2) * 1.5)
            sign = self.random.choice([-1., 1.])
            twist = sign * np.exp(-radial2 * 1.18) * self.random.uniform(1.2, 3.8) * taper
            angle = twist + self.random.uniform(-.7, .7)
            x = u * np.cos(angle) - v * np.sin(angle)
            y = u * np.sin(angle) + v * np.cos(angle)
            du = u * np.cos(twist) - v * np.sin(twist) - u
            dv = u * np.sin(twist) + v * np.cos(twist) - v
            points[:, mask] += radius * (east[:, None]*du + north[:, None]*dv)
            grain = self.field(patch[:, :, None], .023)[:, 0]
            small = self.field(patch[:, :, None], .008)[:, 0]
            x = x + .047 * grain
            y = y + .024 * small
            loop = np.sqrt(.62*x*x + y*y)
            ribbons = np.exp(-np.abs(loop - .43) * 17) + .6*np.exp(-np.abs(loop - .27) * 23)
            center = np.exp(-1.6*x*x - 5.4*y*y)
            spots = center * (.23 + .085*grain + .05*small) + ribbons*(.13 + .058*grain)
            if i % 5 != 0:
                for j in range(self.random.integers(2, 7)):
                    dx = self.random.uniform(-.56, .56)
                    dy = np.sin(dx * 5.1)*.095 + self.random.normal(0, .064)
                    size = self.random.uniform(.062, .155) if not j else self.random.uniform(.024, .073)
                    d = np.hypot((x-dx)*.87, y-dy) / size
                    spots -= .36*np.exp(-.21*d*d) + .47*clamp(2.25-d*1.5)
            regions[mask] += spots * taper
        return points, regions

    def granules(self, positions):
        """Voronoi lanes built from randomized points on the sphere."""
        centers = self.random.standard_normal((115000, 3), np.float32)
        centers /= np.linalg.norm(centers, axis=1, keepdims=True)
        tree = cKDTree(centers)
        distance, _ = tree.query(positions.reshape(3, -1).T, k=2)
        difference = distance[:, 1] - distance[:, 0]
        return (1 - np.exp(-difference * 1360)).reshape(HEIGHT, WIDTH).astype(np.float32)

    def render(self):
        points, active = self.active_regions()
        flow = self.displace(points, .26, .089)
        flow = self.displace(flow, .116, .035)
        flow = self.displace(flow, .042, .011)
        flow = self.displace(flow, .016, .004)
        flow = self.displace(flow, .006, .00145)
        broad = .60*self.field(flow, .31) + .37*self.field(flow, .13)
        patches = self.field(points, .22)
        texture = self.field(flow, .06) + .46*self.field(flow, .018)
        currents = self.field(flow, .13) + .32*self.field(flow, .048) + .12*self.field(flow, .012)
        lines = np.exp(-np.abs(currents)*9) + .36*np.exp(-np.abs(currents-.31)*13)
        strands = np.exp(-np.abs(texture)*6) + .5*np.exp(-np.abs(texture-.52)*8)
        channels = np.exp(-np.abs(currents+.83)*6) * clamp(.5 - .42*patches)
        grain_points = self.displace(self.points, .008, .0023)
        grain_points /= np.linalg.norm(grain_points, axis=0, keepdims=True)
        cell = self.granules(grain_points)
        fine = .66*self.field(grain_points, .005) + .52*self.field(self.points, .0034)
        detail = self.field(flow, .013) + .45*self.field(flow, .005)
        light = .582 + .074*broad + .037*texture + .03*patches + .039*detail + .051*fine
        light += .125*(cell-.68) - .177*channels + active
        light += (.119*lines + .091*strands) * clamp(.73 + .38*patches)
        colors = np.array([list(bytes.fromhex(code)) for code in PALETTES[self.kind].split()])
        levels = [0, .15, .26, .38, .49, .61, .71, .82, .96]
        rgb = np.empty((HEIGHT, WIDTH, 3), np.uint8)
        for i in range(3):
            rgb[:, :, i] = np.rint(np.interp(light, levels, colors[:, i]))
        return rgb


def preview(rgb, kind):
    """Orthographic test projection with illustrative limb darkening."""
    n = 600
    y, x = np.mgrid[:n, :n].astype(np.float32)
    x = (x - n/2 + .5) / (n*.47)
    y = (n/2 - y - .5) / (n*.47)
    mu = np.sqrt(clamp(1-x*x-y*y))
    longitude = WIDTH * (np.arctan2(x, mu)/(2*np.pi) + .18) - .5
    latitude = HEIGHT * (.5 - np.arcsin(np.clip(y, -1, 1))/np.pi) - .5
    result = np.full((n,n,3), 3, np.uint8)
    for channel in range(3):
        val = map_coordinates(rgb[:,:,channel], [latitude, longitude], order=1, mode="grid-wrap")
        result[:,:,channel] = np.where(mu > 0, val*(.6+.4*mu), 3)
    Image.fromarray(result).save(OUT / f"{kind}-preview.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("types", nargs="*")
    parser.add_argument("--raw", action="store_true")
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args()
    for kind in args.types or SEEDS:
        if kind not in SEEDS:
            parser.error(f"Unknown material {kind}")
        rgb = Photosphere(kind).render()
        Image.fromarray(rgb).save(OUT / f"{kind}.webp", method=6, quality=93)
        if args.raw:
            rgb.tofile(OUT / f"{kind}.rgb")
        if args.preview:
            preview(rgb, kind)
        print(kind, rgb.mean(axis=(0,1)).round(1), flush=True)
