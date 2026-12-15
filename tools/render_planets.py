"""Generate original orbital-view illustrations in WebP.

Run python render_planets.py or give individual names as positional arguments.
Add --surface for the uniform-fill textures used by the orbit lighting shader,
or --both to render both sets. Use --exoplanets for all 16 exoplanets only.
The reference render used NumPy 2.3.5, SciPy 1.17.0 and Pillow 13.0.0.
All shapes and colours are schematic. Exoplanet terrain, composition, weather,
lighting and colours are invented for visual distinction.
"""

import argparse
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter


SIZE = 384
AA = 2
N = SIZE * AA
OUT = Path(__file__).resolve().parent
SOLAR = ("mercury", "venus", "earth", "mars", "jupiter", "saturn",
         "uranus", "neptune")


@dataclass(frozen=True)
class World:
    """Art direction only. The values here have no physical interpretation."""
    terrain: str
    colors: str
    tilt: float
    scale: float
    impacts: int = 0


WORLDS = {
    "proxima-d": World("rift", "231c1d 654239 a3603a dd8741 fbb76c f6d7a6", -.28, .38, 720),
    "proxima-b": World("coast", "112748 1b5772 55a4a8 c59e6b 866351 ded2bf", .31, .46),
    "trappist1-b": World("caldera", "1e1820 3f3437 6e5651 956f57 be8360 f2ad67", .55, .28, 380),
    "trappist1-c": World("ochre", "73502d 9b672e bc8032 dfa143 f3c979 fcecbf", .32, .29, 60),
    "trappist1-d": World("dune", "633931 9e5037 d4895a eab174 f9dbad fcf6ea", -.45, .52),
    "trappist1-e": World("coast", "0c304f 146675 4ab1ab 9e936d 4d6b53 b4c3aa", -.19, .32),
    "trappist1-f": World("frost", "482e2e 905a3b b18f76 bfc3be e4e6da f8fcff", -.37, .39, 230),
    "trappist1-g": World("ice", "19334a 356f87 5cabb6 9dd6de deecf1 fffffc", .19, .36, 187),
    "trappist1-h": World("rock", "393447 625c71 898490 aba9b8 ccced6 f2f7ff", -.71, .58, 1765),
    "barnard-d": World("rock", "262427 4c443f 807466 b5a790 e1ceaf eee7d9", .42, .25, 925),
    "barnard-b": World("rift", "411d18 6e2b1e a74e2b d47542 e7a762 f8c28e", .64, .26, 380),
    "barnard-c": World("frost", "43252b 78464a b57562 d8a38a f0d4b5 f8f2df", .63, .44, 80),
    "barnard-e": World("rock", "242932 3f4850 6e7781 969d9d c6c9c4 e9ede6", -.11, .44, 2340),
    "gj411-b": World("caldera", "2f2a21 6f5029 a68237 bfb445 dfcd70 fce9a0", -.88, .245, 730),
    "gj411-c": World("giant", "112837 164858 2e7782 61a99e a8d6c9 daede6", -.47, .19),
    "epsilon-b": World("giant", "3c3045 714151 aa6666 c58768 e9b887 ffe9cc", .13, .095)
}
NAMES = SOLAR + tuple(WORLDS)
LAMP = np.array([-0.54, 0.47, 0.75], dtype=np.float32)
LAMP /= np.linalg.norm(LAMP)


def clip(value):
    return np.clip(value, 0, 1)


def smooth(value, low, high):
    f = clip((value - low) / (high - low))
    return f * f * (3 - 2 * f)


def mix(a, b, fraction):
    amount = clip(fraction)[..., None]
    return a * (1 - amount) + b * amount


def palette(field, *colors):
    stops = np.linspace(0, 1, len(colors))
    return np.stack([np.interp(field, stops, channel) for channel in zip(*colors)],
                    axis=-1).astype(np.float32)


def rotate(x, y, angle):
    c, s = np.cos(angle), np.sin(angle)
    return x * c + y * s, -x * s + y * c


class Globe:
    def __init__(self, name, surface=False):
        self.name = name
        self.surface = surface
        self.random = np.random.default_rng(645392 + NAMES.index(name) * 113)
        self.diameter = .4 if name == "saturn" else .9
        axis = ((np.arange(N, dtype=np.float32) + .5) / N - .5) * 2 / self.diameter
        self.x, self.y = np.meshgrid(axis, -axis)
        self.radius = np.hypot(self.x, self.y)
        self.z = np.sqrt(clip(1 - self.radius ** 2))
        self.sun = self.x * LAMP[0] + self.y * LAMP[1] + self.z * LAMP[2]
        self.day = clip(self.sun)

    def noise(self, scale, layers=1, decay=.58, coords=None):
        """Value noise in projected coordinates. The scale is in planet radii."""
        x, y = coords if coords is not None else (self.x, self.y)
        total = np.zeros_like(self.z)
        weight = 1.
        for _ in range(layers):
            field = self.random.standard_normal((149, 151), dtype=np.float32)
            total += weight * map_coordinates(field, [y / scale, x / scale],
                                               mode="grid-wrap", order=3)
            scale *= .5
            weight *= decay
        return total

    def light(self, albedo, air=None, gloss=0., relief=None):
        """Approximate diffuse light, grazing light and a thin limb atmosphere."""
        direct = (.80 + .16*self.z) if self.surface else self.day ** .62
        if relief is not None:
            dy, dx = np.gradient(relief)
            normal_change = dy * LAMP[1] - dx * LAMP[0]
            direct *= np.clip(1 + normal_change, .55, 1.6)
        value = albedo * (.105 + .99 * direct)[..., None]
        if self.surface:
            return value, (self.radius <= 1).astype(np.float32)
        if air:
            rim = (1 - self.z) ** 2.45
            scatter = (.03 + .77 * rim) * smooth(self.sun, -.18, .65)
            value = mix(value, air, scatter)
        highlight = clip((self.sun + self.z) / np.sqrt(2 + 2 * LAMP[2])) ** 54
        value = mix(value, (248, 250, 254), highlight * gloss)
        alpha = (self.radius <= 1).astype(np.float32)
        if air:
            glow = np.exp(-130 * np.maximum(self.radius - 1, 0)) * .67 * self.day
            value = np.where((self.radius > 1)[..., None], air, value)
            alpha += (self.radius > 1) * glow
        return value, alpha

    def craters(self, count):
        """Small impact bowls with raised rims and oblique illumination."""
        height = np.zeros_like(self.z)
        for _ in range(count):
            x, y = self.random.uniform(-1, 1, 2)
            if x*x + y*y >= .99:
                continue
            radius = np.exp(self.random.uniform(-5.6, -2.5))
            size = N * self.diameter / 2
            i, j = N/2 - y*size, N/2 + x*size
            extent = size * radius * 1.5
            bounds = np.s_[max(0,int(i-extent)):int(i+extent+1),
                           max(0,int(j-extent)):int(j+extent+1)]
            u, v = self.x[bounds] - x, self.y[bounds] - y
            r = np.sqrt(u*u + v*v + (u*x + v*y)**2 / (1 - x*x - y*y)) / radius
            rim = np.exp(-((r-1)/.13)**2)
            height[bounds] += (.5 * rim - clip(1 - r*r)) * min(1, 55 * radius)
        return height

    def rocky(self):
        x, y = rotate(self.x, self.y, -.24)
        rough = self.noise(.024, 4)
        regions = self.noise(.34, 7, .64)
        fine = self.noise(.076, 5, .68)
        if self.name == "mercury":
            impacts = self.craters(2700)
            surface = .53 + regions*.087 + fine*.057 + rough*.064 + impacts*.19
            color = palette(surface, (55,55,57), (122,115,105), (168,162,156),
                            (215,209,201), (249,244,226))
            return self.light(color, relief=rough*.41 + impacts*1.22)
        red = .54 + regions*.12 + fine*.043 + rough*.022
        red += .18 * np.sin(6*y + x + .35 * fine)
        color = palette(red, (80,49,39), (127,66,42), (212,101,57),
                        (238,141,88), (255,198,141))
        ice = smooth(np.abs(y + .18*self.z) + .017 * fine + .014 * regions, .90, .965)
        color = mix(color, (246,229,215), ice)
        return self.light(color, (255,183,136), relief=rough*.13 + self.craters(450)*.59)

    def clouds(self, u, v):
        """Vortices and a multiscale cloud mask."""
        for cx, cy, size in [(-.59,.23,.188), (.54,-.33,.26), (-.28,-.47,.27)]:
            dx, dy = u-cx, v-cy
            turn = 1.42 * np.exp(-(dx*dx + dy*dy)/size**2)
            if cy < 0:
                turn = -turn
            du, dv = rotate(dx, dy, turn)
            u, v = cx+du, cy+dv
        warped = u + .16 * np.sin(7 * v - 1), v * 1.34
        shape = self.noise(.19, 7, .73, warped) + .22*self.noise(.04, 4)
        return smooth(shape + .16, .37, 2.2)

    def earth(self):
        # Hand-drawn schematic outlines, viewed from over the eastern Atlantic.
        land = Image.new("L", (1441,721))
        pen = ImageDraw.Draw(land)
        for polygon in [
            [(-17,15),(-17,21),(-10,27),(-5,35),(11,37),(12,32),(22,33),
             (29,31),(33,31),(42,12),(52,11),(49,5),(41,-3),(40,-12),
             (34,-19),(35,-24),(27,-34),(18,-35),(11,-20),(13,-6),(9,0),
             (9,4),(-4,5),(-10,5),(-16,13)],
            [(44,-15),(50,-12),(48,-23),(44,-25)],
            [(-10,36),(-9,43),(-2,44),(-5,48),(3,51),(15,55),(21,56),(29,61),
             (11,58),(5,59),(17,69),(32,71),(43,66),(57,71),(90,78),(148,70),
             (151,52),(127,37),(119,25),(108,22),(103,3),(99,18),(88,23),
             (79,7),(73,16),(69,23),(59,25),(48,30),(55,23),(56,16),
             (43,12),(35,28),(35,35),(26,38),(18,43),(13,46),(16,39),(11,41),
             (8,45),(1,42),(-4,36)],
            [(-11,51),(-8,55),(-6,54),(-3,59),(2,52),(-3,50)],
            [(-80,9),(-69,12),(-54,6),(-49,0),(-35,-7),(-42,-23),(-55,-35),
             (-66,-55),(-74,-52),(-73,-24),(-81,-5)],
            [(-159,67),(-130,50),(-99,21),(-78,7),(-82,20),(-96,28),(-83,30),
             (-71,41),(-52,52),(-63,68),(-82,79),(-140,70)],
            [(-55,60),(-71,78),(-20,83),(-18,70),(-41,61)]
        ]:
            pen.polygon([(int((lon+180)*4),int((90-lat)*4)) for lon,lat in polygon],fill=255)
        x, y = rotate(self.x, self.y, .17)
        north, forward = rotate(y, self.z, .18)
        lon = np.degrees(np.arctan2(x, forward)) + 8
        lat = np.degrees(np.arcsin(np.clip(north,-1,1)))
        coast = self.noise(.057, 5, .61)
        terrain = self.noise(.096, 6, .68)
        coords = [(90 - lat + coast*.68)*4, (180 + lon + terrain*.75)*4]
        mask = map_coordinates(np.asarray(land,dtype=np.float32),coords,order=1)/255
        mask = gaussian_filter(mask, .8)
        shore = maximum_filter(mask, 13)
        ocean = palette(.41 + .042*terrain + .32*shore + .12*y,
                        (2,21,58),(16,57,120),(28,112,155),(54,157,168))
        desert = np.exp(-((np.abs(lat)-23+terrain*1.7)/10)**2)
        vegetation = .22 + .095*terrain + .76 * desert + .055 * coast
        ground = palette(vegetation, (26,69,54),(68,112,64),(133,135,75),
                         (196,159,99),(232,201,142))
        color = mix(ocean, ground, mask)
        cap = smooth(np.abs(lat) + 2*terrain, 68, 77)
        color = mix(color, (225,243,254), cap)
        cloud = self.clouds(x, y)
        color *= 1 - .31*np.roll(cloud, shift=(2,2), axis=(0,1))[...,None]
        color = mix(color, (255,255,255), cloud)
        color = mix(color, (64,157,243), .13 + .28*(1 - self.z)**2)
        return self.light(color, (137,220,255), .31 * (1-mask) * (1-cloud))

    def gas(self):
        # Apparent spin tilt, plus a small view above the equatorial plane.
        angle = {"saturn":.38, "jupiter":-.17, "uranus":1.22,
                 "neptune":.27, "venus":.26}[self.name]
        x, y = rotate(self.x, self.y, angle)
        elevation = .33 if self.name == "saturn" else .12
        lat, _ = rotate(y, self.z, elevation)
        u = np.arctan2(x, self.z)
        v = np.arcsin(np.clip(lat, -1, 1))
        if self.name == "venus":
            v += .18*np.sin(u*4 + v*3) + .09*np.sin(u*2 - v*5)
            billow = self.noise(.255, 7, .62, (u*.44,v))
            color = palette(.51 + .118*billow + .042*self.noise(.05,4),
                            (152,92,42),(195,144,80),(240,192,125),
                            (252,224,168),(255,247,213))
            return self.light(color, (253,221,172))
        flow = self.noise(.12, 6, .56, (u*.65,v))
        bend = .012*flow + .013*np.sin(8*u + 7*v)
        belt = v + bend
        fine = self.noise(.07, 5, .61, (u*.14, belt))
        if self.name == "jupiter":
            bands = np.interp(belt,
                [-1,-.63,-.56,-.51,-.46,-.41,-.33,-.25,-.16,-.11,
                 .06,.12,.18,.26,.35,.43,.48,.58,.67,.83,1.23],
                [.34,.56,.68,.32,.55,.81,.35,.23,.51,.82,
                 .80,.39,.25,.36,.77,.41,.73,.58,.51,.63,.27])
            surface = bands + .058*fine + .041*flow + .064*np.sin(93*belt)
            color = palette(surface,(81,51,42),(151,83,45),(191,145,104),
                            (228,199,160),(255,244,222))
            # Stylized Great Red Spot in the south tropical zone.
            r = np.hypot((u+.29)/.19, (v+.378)/.09) + .072*flow
            spot = palette(r*.8, (161,65,33),(221,107,53),(185,92,48),
                           (244,219,180),(240,201,163))
            color = mix(color,spot,1-smooth(r,1.13,1.48))
            return self.light(color, (238,194,157))
        if self.name == "saturn":
            belt = v + .002*flow
            cloud = .75 - .29*np.abs(v) + .056*np.sin(29*belt) + .035*np.sin(77*belt)
            cloud += .032*fine + .07*np.cos(14*belt) + .08*np.cos(5*belt)
            color = palette(cloud,(100,99,82),(174,136,86),(216,180,118),
                            (255,227,172),(241,209,139))
            return self.rings(x,y,angle,elevation,color)
        haze = .49 + .05*fine + .058*np.sin(belt*21) + .075*np.sin(v*7) + .093*v
        if self.name == "uranus":
            color = palette(haze, (94,170,184),(137,207,215),(181,229,227),(228,252,243))
            return self.light(color,(188,237,252))
        color = palette(haze,(20,46,116),(46,87,181),(57,136,221),(127,187,250))
        wisps = smooth(fine + .4*flow, 1.56, 2.8)
        color = mix(color,(191,222,255),wisps*.65)
        storm = np.hypot((u+.41)/.17, (v+.24)/.083)
        color = mix(color,(30,53,115),.8*(1-smooth(storm,.38,1.31)))
        return self.light(color,(99,172,253))

    def rings(self, x, y, angle, elevation, surface):
        # For the equatorial plane, y*cos(elevation) + z*sin(elevation) = 0.
        depth = -y/np.tan(elevation)
        r = np.sqrt(x*x+y*y+depth*depth)
        lx, ly = rotate(LAMP[0], LAMP[1], angle)
        lz = LAMP[2]
        hit = x*lx + y*ly + depth*lz
        separation = np.sqrt(np.maximum(r*r - hit*hit,0))
        shadow = (hit < 0) * (1 - smooth(separation,.965,1.04))
        spread = self.random.normal(size=400)
        grooves = np.interp(r, np.linspace(1.19,2.4,400), spread)
        reflectance = .54 + .061*grooves + .065*np.sin(96*r) + .08*np.cos(24*r)
        reflectance += .25*np.exp(-((r-1.8)/.21)**2) - .31*shadow
        rings = palette(reflectance,(55,46,41),(144,124,101),(212,191,156),
                        (251,230,195),(252,249,237))
        opacity = np.interp(r, [1.16,1.21,1.47,1.5,1.91,1.941,1.967,2.009,
                                2.013,2.23,2.24,2.25,2.32,2.34,2.4,2.405],
                               [0,.2,.42,.89,.94,.91,.07,.01,.83,.69,.12,.62,.63,0,.35,0])
        opacity = clip(opacity * (1 + .115*grooves))
        # Project the ring shadow onto the visible hemisphere.
        t = -(y*np.cos(elevation) + self.z*np.sin(elevation)) / (
            ly*np.cos(elevation) + lz*np.sin(elevation))
        crossing = np.sqrt((x+t*lx)**2+(y+t*ly)**2+(self.z+t*lz)**2)
        shade = (t>0) * smooth(crossing,1.23,1.62) * (1-smooth(crossing,2.26,2.36))
        surface *= 1 - .44*shade[...,None]
        color, alpha = self.light(surface, (255,226,171))
        opacity *= (depth > self.z) | (self.radius > 1)
        coverage = opacity + alpha*(1-opacity)
        rgb = mix(color,rings,opacity/np.maximum(coverage,1e-8))
        return rgb, coverage

    def cloud_belts(self, preset, colors):
        """Stretch turbulent flow along the parallels and curl the edges of storms."""
        x, y = rotate(self.x, self.y, preset.tilt)
        north, center = rotate(y, self.z, -.23)
        u = np.arctan2(x, center)
        v = np.arcsin(np.clip(north,-1,1))
        cool = self.name == 'gj411-c'
        storms = [(-.45, .34, .22), (.5,-.19,.13)] if cool else [
            (.12, .163, .136), (-.59,-.35,.11), (.43,-.4,.056)]
        clouds = np.zeros_like(v)
        for cx, cy, scale in storms:
            du, dv = u-cx, (v-cy)*1.67
            distance = np.hypot(du,dv)/scale
            turn = 2.25*np.exp(-.93*distance**2)
            wx, wy = rotate(du, dv, turn)
            u, v = cx+wx, cy+wy/1.67
            clouds += .25*np.exp(-10*(distance-.92)**2) - .29*np.exp(-2*distance**2)
        shear = self.noise(.135, 6, .57, (u*.79, v))
        latitude = v + .016*shear + .028*np.sin(u*4.8 + v*1.5)
        belts = self.noise(preset.scale, 6, .63, (u*.16,latitude))
        wisps = self.noise(.055, 4, .62, (u*.27,latitude + .013*belts))
        field = .59 + .17*belts + .05*wisps + clouds
        field += .13*np.sin(latitude/preset.scale*1.85) - .12*np.abs(v)
        if cool:
            veil = smooth(wisps + .33*shear, 1.5,2.78)
            color = mix(palette(field,*colors), (223,239,235),veil*.69)
            return color, (134,208,226), .0, None
        field += .058*np.sin(69*latitude + .41*wisps) + .084*np.cos(11*v)
        color = palette(field,*colors)
        return color, (255,183,131), .02, None

    def coastal(self, x, y, regions, detail, gravel, colors):
        """Two imaginary marine worlds. Coastlines follow their own relief maps."""
        warm = self.name == 'proxima-b'
        level = -.11 if warm else .51
        height = regions + .24*detail + .089*gravel - level
        continent = smooth(height, -.07,.08)
        land = palette(.3*height + .24*detail + .083*gravel, *colors[3:])
        sea = palette(.65 + .33*height + .29*np.exp(-4*np.abs(height)), *colors[:3])
        color = mix(sea,land,continent)
        ice = smooth(np.abs(y + .18*self.z) + .041*regions + .015*detail, .83,.93)
        color = mix(color, (224,237,241), ice)
        mist = self.clouds(x,y)
        mist *= .64 if warm else .89
        color *= 1 - .25*np.roll(mist, shift=(2,2), axis=(0,1))[...,None]
        color = mix(color, (247,246,235), mist)
        color = mix(color, (82,160,214), .07 + .27*(1 - self.z)**2)
        return color, (137,207,244), .27*(1-continent)*(1-mist), gravel*.1*continent

    def exoplanet(self):
        preset = WORLDS[self.name]
        colors = [tuple(bytes.fromhex(rgb)) for rgb in preset.colors.split()]
        if preset.terrain == 'giant':
            return self.cloud_belts(preset,colors)
        x, y = rotate(self.x, self.y, preset.tilt)
        # Bend the noise field around the visible limb.
        curvature = 2 / (1 + self.z)
        coords = x*curvature, y*curvature
        regions = self.noise(preset.scale, 7, .66, coords)
        detail = self.noise(.082, 5, .64, coords)
        gravel = self.noise(.029, 4, .65, coords)
        bowls = self.craters(preset.impacts)
        if preset.terrain == 'coast':
            return self.coastal(x,y,regions,detail,gravel,colors)
        height = .55 + .173*regions + .063*detail + .035*gravel
        relief = .21*gravel + .085*detail + .78*bowls

        if preset.terrain == 'rock':
            # A large impact basin and bright ejecta on top of smaller craters.
            tx, ty = x+.27, y-.19
            angle = np.arctan2(ty,tx)
            distance = np.hypot(tx,ty) + .005*detail
            size = {'barnard-e':.32,'trappist1-h':.153,'barnard-d':.114}[self.name]
            basin = 1-smooth(distance, .78*size,size)
            edge = np.exp(-((distance-size)*11)**2)
            rays = np.cos(24*angle + .16*detail + 3*np.sin(11*angle))**8
            halo = rays * np.exp(-3.9*np.abs(distance-size))
            level = .87*height + .072 + .14*bowls - .27*basin + .18*edge + .25*halo
            return palette(level,*colors), None, .0, relief*1.28

        if preset.terrain == 'caldera':
            # Smooth lava beds bordered by ragged, branching mineral veins.
            flow = self.noise(.29, 6, .53, (x + .10*regions, y*1.21))
            seam = np.abs(flow + .15*detail + .025*gravel)
            hot = np.exp(-5.8*seam)*smooth(regions+.22*detail,-1.5,.67)
            color = palette(.83*height + .05*bowls,*colors)
            if self.name == 'gj411-b':
                color = mix(color,(242,164,43),hot)
                color = mix(color,(255,241,127),smooth(hot,.29,.91))
            else:
                color = mix(color,(255,75,15),smooth(hot,.0,.32))
                color = mix(color,(255,193,56),smooth(hot,.28,.96))
            return color, (255,141,64), .04, relief*(1-hot)

        if preset.terrain == 'rift':
            # Branching canyon system with iron-rich highlands.
            ridge = y + .073*np.sin(7*x) + .047*regions + .013*detail
            canyon = np.exp(-17*np.abs(ridge + .016*gravel))
            terrace = .23*np.exp(-144*(np.abs(ridge)-.14)**2)
            level = height + .13*bowls - .39*canyon + terrace
            color = palette(level,*colors)
            return color, (231,141,95), .0, relief + .75*terrace - .95*canyon

        if preset.terrain in ('ice','frost'):
            ridge = self.noise(.28, 6, .5, (x + .06*detail,y*1.14))
            crack = np.exp(-11*np.abs(ridge))
            if preset.terrain == 'ice':
                level = .64 + .13*regions + .044*detail - .31*crack + .07*bowls
                return palette(level,*colors), (160,215,249), .13, relief*.65-.33*crack
            bands = np.sin(10*y + 1.35*regions + .22*detail)
            level = height + .104*bands - .14*crack + .13*np.abs(y)
            return palette(level,*colors), (228,208,197), .071, relief*.74

        if preset.terrain == 'dune':
            # Narrow sedimentary streaks that follow the wind field.
            wind = y + .15*np.sin(3*x) + .035*regions
            dunes = self.noise(.074, 5, .65, (x*.17,wind))
            level = .47 + .13*regions + .109*dunes + .03*detail
            color = palette(level,*colors)
            color = mix(color,(255,245,216), self.clouds(x,y)*.45)
            return color, (245,192,142), .01, relief*.58

        # Ochre plains under a veil of suspended dust.
        haze = self.clouds(x,y)
        color = palette(.89*height + .057*bowls,*colors)
        color = mix(color,(251,237,186),haze*.87)
        return color, (250,199,127), .04, relief*.49*(1-haze)

    def save(self, rgb, alpha):
        pixels = np.dstack([np.clip(rgb,0,255), clip(alpha)*255])
        image = Image.fromarray(np.round(pixels).astype(np.uint8))
        image = image.resize((SIZE,SIZE),Image.Resampling.LANCZOS)
        stem = self.name + ("-surface" if self.surface else "")
        image.save(OUT / (stem+".webp"), method=6, quality=94)

    def render(self, both=False):
        if self.name in WORLDS:
            # The two lighting variants share identical geometry and albedo.
            material = self.exoplanet()
            self.save(*self.light(*material))
            if both:
                self.surface = True
                self.save(*self.light(*material))
            return
        if self.name == "earth":
            self.save(*self.earth())
        elif self.name in ("mercury","mars"):
            self.save(*self.rocky())
        else:
            self.save(*self.gas())
        if both:
            Globe(self.name,True).render()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    variants = parser.add_mutually_exclusive_group()
    variants.add_argument("--surface", action="store_true")
    variants.add_argument("--both", action="store_true")
    parser.add_argument("--exoplanets", action="store_true")
    parser.add_argument("names", nargs="*")
    args = parser.parse_args()
    inputs = args.names or (tuple(WORLDS) if args.exoplanets else NAMES)
    for item in inputs:
        if item not in NAMES:
            parser.error(f"Unknown planet {item}. Available names: {', '.join(NAMES)}")
        Globe(item, args.surface).render(args.both)
