"""Original planetary materials for the 10 pc Atlas sphere renderer.

Each WebP is flat RGB albedo in equirectangular coordinates with north at
the top. The renderer provides the light, apparent spin, limb and rings.
Everything about the exoplanet appearances is illustrative. Earth uses
the outline of the countries layer from the QGIS sample world_map.gpkg,
with synthetic terrain, colours and cloud cover. No imagery is used.

Run python render_maps.py [name ...] to rebuild the exoplanet maps only.
Historic Solar System presets are retained to preserve the random seeds.
Use render_vtad.mjs for Solar System maps. Pass --world-map PATH for a QGIS
GeoPackage in a non-default installation. Requires Python, NumPy, SciPy
and Pillow with WebP support. Rendered with NumPy 2.3.5, SciPy 1.17.0,
Pillow 13.0.0. Seed, resolution and design choices are fixed below.
"""
import argparse
from pathlib import Path
import sqlite3
import struct

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter

ROOT = Path(__file__).resolve().parents[1]
if (ROOT / 'dist').is_dir():
    ROOT = ROOT / 'dist'
DEST = ROOT / 'materials'
DEST.mkdir(exist_ok=True)
W, H = 1024, 512
WORLD_MAP = Path('/usr/share/qgis/resources/data/world_map.gpkg')

# Surface styles and palettes are artistic choices, not retrieved spectra.
PRESETS = {
    'mercury': ('rock', '322d30 625c58 989089 cbc1b2 eee6d6'),
    'venus': ('mist', '77402a b46428 de9d4c eeca85 fff3c9'),
    'earth': ('earth', ''),
    'mars': ('mars', '3f2f2d 7f4a35 c56741 e69865 ffd7a8'),
    'jupiter': ('giant', '4a3330 945636 c6936a dcc3a3 f6e5ca fbf7e9'),
    'saturn': ('giant', '655e53 9a724b d2a568 e4c387 f2deb6 f6eacf'),
    'uranus': ('giant', '417486 64b7c7 91ccdb a3dbe6 cbeef1'),
    'neptune': ('giant', '182656 234396 365eac 478cca 7fb8da b7d7f9'),
    'proxima-d': ('rift', '1a1112 522e29 985237 d28047 f1b26a f9deae'),
    'proxima-b': ('sea', '0b2134 134662 4c9d9f c19660 825747 8b7a68 dbc3a5'),
    'trappist1-b': ('volcanic', '181218 302729 52413c 8f5847 b1744b d99a6b'),
    'trappist1-c': ('mist', '743a23 935722 bd7731 e1a048 f8c87b f9e3c4'),
    'trappist1-d': ('dune', '622f25 964831 c67b4f ebac70 f7d597 fff4d4'),
    'trappist1-e': ('sea', '082343 12466d 42a5a8 a6916a 4b5d43 648073 b6c4b2'),
    'trappist1-f': ('frost', '482d29 8b5741 b18f76 babfb4 e1e3d8 f8faff'),
    'trappist1-g': ('ice', '112738 2d5874 5596a7 90cedf d4f2f6 fffffc'),
    'trappist1-h': ('rock', '302d40 504d5c 898490 b7b3c0 d9dbe1 fff7fc'),
    'barnard-d': ('rock', '222023 453d37 72665a ad9e87 e3cdaa f1e6d9'),
    'barnard-b': ('rift', '361710 6e291c 9c4424 c56232 e99d4a f6bc77'),
    'barnard-c': ('frost', '462326 783c39 b56e5d d8a18a f0d1b3 fbf0d9'),
    'barnard-e': ('rock', '151b22 363e47 656b74 909997 bbbfc1 e5e5dc'),
    'gj411-b': ('volcanic', '282617 644721 987431 b6a143 d7c058 fcef88'),
    'gj411-c': ('giant', '092430 144255 28717b 5fa99f aacfc9 dceae4'),
    'epsilon-b': ('giant', '32213c 6f3c54 a05758 c78a66 e7b07f ffe3c5')
}

def saturate(f):
    return np.clip(f, 0, 1)

def smooth(f, lo, hi):
    v = saturate((f-lo)/(hi-lo))
    return v*v*(3-2*v)

def mix(a, b, weight):
    w = saturate(weight)[...,None]
    return a*(1-w)+np.asarray(b,dtype='f')*w

def color(f, palette):
    rgb = np.array([tuple(bytes.fromhex(c)) for c in palette.split()], dtype='f')
    t = saturate(f)*(len(rgb)-1)
    lo = np.minimum(t.astype(int),len(rgb)-2)
    return mix(rgb[lo],rgb[lo+1],t-lo)

def footprint(path):
    """Rasterize only geometry, avoiding borders between adjoining land polygons."""
    scale = 2
    mask = Image.new('L',(W*scale,H*scale))
    draw = ImageDraw.Draw(mask)
    with sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True) as db:
        for data, in db.execute('SELECT geom FROM countries'):
            # A few QGIS features use the SpatiaLite binary marker.
            standard = data[:2] == b'GP'
            offset = 8 + [0,32,48,48,64][(data[3]>>1)&7] if standard else 38
            flag, kind, count = struct.unpack_from('<BII',data,offset)
            assert (flag,kind)==((1 if standard else 124),6)
            offset += 9
            for _ in range(count):
                flag, kind, parts = struct.unpack_from('<BII',data,offset)
                assert (flag,kind)==((1 if standard else 105),3)
                offset += 9
                for index in range(parts):
                    n, = struct.unpack_from('<I',data,offset)
                    points = np.frombuffer(data,dtype='<f8',count=2*n,offset=offset+4).reshape(n,2)
                    xy = (points+[180,-90])*[W*scale/360,-H*scale/180]
                    draw.polygon([tuple(p) for p in xy],fill=255 if index==0 else 0)
                    offset += n*16+4
    return np.asarray(mask,dtype='f').reshape(H,scale,W,scale).mean((1,3))/255

class Material:
    def __init__(self,name):
        self.name=name
        self.kind,self.palette=PRESETS[name]
        self.rng=np.random.default_rng(432179 + list(PRESETS).index(name)*781)
        self.lon,self.lat=np.meshgrid(((np.arange(W,dtype='f')+.5)/W-.5)*2*np.pi,
                                      (.5-(np.arange(H,dtype='f')+.5)/H)*np.pi)
        self.coslat=np.cos(self.lat)
        self.x=np.sin(self.lon)*self.coslat
        self.y=np.sin(self.lat)
        self.z=np.cos(self.lon)*self.coslat

    def noise(self,scale,layers=5,decay=.62,stretch=1.,distortion=None):
        """Sample periodic features directly in 3D so the 180° seam is invisible."""
        x,y,z=self.x,self.y,self.z
        if distortion is not None:
            x,y,z=distortion
        field=np.zeros_like(x)
        for i in range(layers):
            grid=self.rng.standard_normal((39,41,43),dtype='f')
            freq=2**i/scale
            coords=[x*(stretch*freq),y*freq,z*(stretch*freq)]
            field += decay**i * map_coordinates(grid,coords,order=1,mode='grid-wrap')
        return field

    def impacts(self,n):
        pits=np.zeros_like(self.x)
        for _ in range(n):
            cy=self.rng.uniform(.045,.955)*H
            cx=self.rng.uniform(0,W)
            width=np.exp(self.rng.uniform(-.25,2.66))
            k=max(.135,np.sin(cy*np.pi/H))
            rx,ry=int(width*1.6/k)+1,int(width*1.6)+1
            x=np.arange(int(cx)-rx,int(cx)+rx+1)
            y=np.arange(max(0,int(cy)-ry),min(H,int(cy)+ry+1))
            radius=np.hypot((x-cx)*k,(y-cy)[:,None])/width
            pit=.21*np.exp(-((radius-.97)/.15)**2)-.13*saturate(1-radius**2)
            pits[np.ix_(y,x%W)] += pit*self.rng.uniform(.35,1.1)
        return pits

    def vapor(self):
        x,y,z=self.x.copy(),self.y.copy(),self.z.copy()
        lon=self.lon+.16*np.sin(9*y)+.11*np.sin(6*y)
        x,z=np.sin(lon)*self.coslat,np.cos(lon)*self.coslat
        for center,a,size in [(.2,-.56,.27),(-1.1,.55,.31),(1.65,.41,.25),
                              (-2.58,-.67,.26),(.75,.15,.12)]:
            u=x*np.cos(center)-z*np.sin(center)
            v=y-a
            visible=smooth(z*np.cos(center)+x*np.sin(center),0,.5)
            turn=np.sign(a)*3*np.exp(-(u*u+v*v)/size**2)*visible
            dx=u*(np.cos(turn)-1)-v*np.sin(turn)
            y+=u*np.sin(turn)+v*(np.cos(turn)-1)
            x+=dx*np.cos(center)
            z-=dx*np.sin(center)
        field=self.noise(.18,7,.73,.63,(x,y,z))
        field+=.34*self.noise(.037,4,.73)
        return smooth(field,.25,1.80)

    def coast(self,world_map):
        terrain=self.noise(.13,6,.7)
        regions=self.noise(.48,7,.65)
        if self.name=='earth':
            mask=footprint(world_map)
            lat=np.rad2deg(self.lat)
            tropics=np.abs(lat)-2*terrain
            drylands=np.exp(-((tropics-24)/10.1)**2)
            forest=.23+.091*terrain+.065*regions+.64*drylands
            land=color(forest,'17372c 38523b 525e41 857b59 b89766 d8b183 e0c49d')
            shelf=gaussian_filter(maximum_filter(mask,8),1.4,mode='wrap')
            ocean=color(.27+.033*terrain+.22*self.coslat+.42*shelf,
                        '031022 081e43 123767 196090 348c9b')
            ice=smooth(np.abs(lat)+1.75*terrain,68,77)
        else:
            high=regions+terrain*.28+(0.14 if self.name=='proxima-b' else -.33)
            mask=smooth(high,-.045,.05)
            colors=self.palette.split()
            ocean=color(.61+.35*high+.22*np.exp(-6*np.abs(high)),' '.join(colors[:3]))
            land=color(.29*high+.31*terrain,' '.join(colors[3:]))
            ice=smooth(np.abs(self.y)+.065*regions+.013*terrain,.85,.97)
        rgb=mix(ocean,land,mask)
        rgb=mix(rgb,[231,241,242],ice)
        clouds=self.vapor()*(.7 if self.name=='proxima-b' else .96)
        return mix(rgb,[253,251,246],clouds)

    def gas(self):
        north=self.lat
        shear=self.noise(.135,6,.61,.9)
        cloud=self.noise(.074,6,.61,.14)
        belt=north+.015*shear+.012*cloud
        belt+=self.coslat*.016*np.sin(9*self.lon+5*north)
        micro=self.noise(.030,4,.57,.19)
        if self.name=='jupiter':
            base=np.interp(belt,[-1.5,-.8,-.67,-.51,-.43,-.37,-.31,-.197,-.12,-.08,
                                 .055,.12,.21,.29,.35,.395,.47,.52,.65,.75,1.57],
                           [.23,.56,.44,.58,.76,.53,.38,.21,.46,.75,.82,.36,
                            .26,.45,.8,.38,.54,.69,.36,.62,.24])
            level=base+.078*cloud+.07*shear+.052*micro+.056*np.sin(106*belt)
            rgb=color(level,self.palette)
            red=np.hypot((self.lon+.29)/.19,(north+.378)/.095)+.068*shear
            spot=color(.23+.56*red+.05*micro+.075*np.sin(18*red),
                       '903421 d06432 c85e32 c4976e f0ddc4 f9c98d')
            return mix(rgb,spot,1-smooth(red,1.22,1.48))
        if self.name=='saturn':
            level=.74-.27*np.abs(north)+.047*np.sin(31*belt)+.036*np.sin(82*belt)
            level+=.041*cloud+.022*micro+.07*np.cos(14*belt)+.07*np.cos(5*belt)
        elif self.name in ('uranus','neptune'):
            level=.47+.066*cloud+.05*np.sin(24*belt)+.085*np.sin(belt*7)+.085*north
            if self.name=='neptune':
                storm=np.hypot((self.lon+.41)/.17,(north+.24)/.083)+.044*shear
                level-=.32*(1-smooth(storm,.28,1.1))
                level+=.48*smooth(cloud+shear*.5,1.24,2.38)
        else:
            frequency=11 if self.name=='gj411-c' else 26
            level=.48+.22*cloud+.067*micro+.093*np.sin(belt*frequency)
            level+=.06*np.sin(85*belt)+.065*np.cos(7*belt)
            for center,lat,s in [(.15,.29,.2),(-.33,-.5,.12),(-1.08,-.34,.26)]:
                distance=np.hypot(self.lon-center,(north-lat)*1.8)/s+.094*shear
                level+=.29*np.exp(-13*(distance-.88)**2)-.40*np.exp(-2*distance**2)
        return color(level,self.palette)

    def rocky(self):
        region=self.noise(.38,8,.69)
        fine=self.noise(.095,6,.67)
        gravel=self.noise(.024,4,.66)
        terrain=.49+.174*region+.07*fine+.041*gravel
        if self.kind=='mist':
            flow=self.noise(.34,7,.67,.4)
            turbulence=self.noise(.14,5,.62,.38)
            field=.54+.135*flow+.077*turbulence+.018*fine
            return color(field,self.palette)
        if self.kind=='rock':
            basin=np.hypot(self.x+.32,self.y-.2)+.005*fine
            rays=np.cos(24*np.arctan2(self.y-.2,self.x+.32)+.25*fine)**8
            level=.50+.119*region+.086*fine+.045*gravel+self.impacts(6800)
            level-=.18*(1-smooth(basin,.137,.195))
            level+=(.21*rays+.13*np.exp(-((basin-.17)/.034)**2))*np.exp(-6*np.abs(basin-.17))
            return color(level,self.palette)
        if self.kind=='mars':
            level=terrain+.14*np.sin(6*self.y+self.x+.2*fine)+self.impacts(1300)*.58
            rift=self.y+.19+.035*region+.013*fine
            level-=.42*np.exp(-29*np.abs(rift))*np.exp(-3*(self.x+.13)**2)
            ice=smooth(np.abs(self.lat)+.041*fine,1.24,1.43)
            return mix(color(level,self.palette),[254,239,216],ice)
        if self.kind=='volcanic':
            flow=self.noise(.39,7,.55,distortion=(self.x+.19*region,self.y,self.z))
            vein=np.exp(-6*np.abs(flow+.041*fine+.016*gravel))*smooth(region,-1.4,.63)
            base=color(.81*terrain+self.impacts(1120)*.44,self.palette)
            hot=[243,155,42] if self.name=='gj411-b' else [238,66,13]
            base=mix(base,hot,smooth(vein,.04,.52))
            return mix(base,[255,221,116],smooth(vein,.39,.96))
        if self.kind=='rift':
            fault=self.y+.078*np.sin(8*self.x)+.064*region+.034*fine
            level=terrain-.5*np.exp(-21*np.abs(fault))
            level+=.25*np.exp(-167*(np.abs(fault)-.13)**2)
            level+=self.impacts(750)*.75
        elif self.kind=='dune':
            dunes=self.noise(.073,5,.65,.14)
            level=.47+.14*region+.115*dunes+.041*fine
            return mix(color(level,self.palette),[255,230,190],self.vapor()*.62)
        else:
            scratches=self.noise(.24,6,.52,distortion=(self.x+.027*fine,self.y,self.z))
            breaks=np.exp(-12*np.abs(scratches))
            level=terrain+.20*np.abs(self.y)-.26*breaks
            if self.kind=='ice':
                level=.66+.149*region+.06*fine-.37*breaks
            else:
                level+=.108*np.sin(10*self.y+1.22*region+.23*fine)
            level+=.41*self.impacts(530)
        return color(level,self.palette)

    def render(self,world_map):
        if self.kind in ('earth','sea'):
            result=self.coast(world_map)
        elif self.kind=='giant':
            result=self.gas()
        else:
            result=self.rocky()
        # Smooth the very last latitude samples to a single value per pole.
        latitude=smooth(self.coslat,.004,.091)
        result=mix(result.mean(1,keepdims=True),result,latitude)
        return np.clip(np.rint(result),0,255).astype(np.uint8)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--world-map',type=Path,default=WORLD_MAP)
    parser.add_argument('names',nargs='*')
    args=parser.parse_args()
    exoplanets = [name for name in PRESETS if '-' in name]
    for target in args.names or exoplanets:
        if target not in exoplanets:
            parser.error(f'unknown object {target}')
        albedo=Material(target).render(args.world_map)
        Image.fromarray(albedo).save(DEST/(target+'.webp'),quality=94,method=5)
        print(target,flush=True)
