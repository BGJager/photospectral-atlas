"""Create three stylized microscope thumbnails, without scale or labels.

Run python render_cells.py to write the images beside this script.
Reference render: NumPy 2.3.5, Pillow 13.0.0.
"""

from pathlib import Path

import numpy as np
from PIL import Image


SIZE = 192
SCALE = 3
N = SIZE * SCALE
OUTPUT = Path(__file__).resolve().parent
AXIS = (np.arange(N, dtype=np.float32) + .5) / N * 2 - 1
X, Y = np.meshgrid(AXIS, AXIS)
DIST = np.hypot(X, Y)


def blend(image, overlay, opacity):
    f = np.clip(opacity, 0, 1)[..., None]
    return image * (1 - f) + overlay * f


def globule(image, rng, tone, cx, cy, a, b, angle):
    """A hand-arranged, translucent painted cell with stippling and a highlight."""
    x, y = X - cx, Y - cy
    c, s = np.cos(angle), np.sin(angle)
    u = (x*c + y*s) / a
    v = (-x*s + y*c) / b
    radius = np.hypot(u,v)
    light_side = np.clip(.55 - (u*(c+s)+v*(c-s))*.31,.1,1)
    fill = .4 + .2*np.sqrt(np.clip(1 - radius**2,0,1)) + .35*light_side
    fill += rng.standard_normal(X.shape,dtype=np.float32)*.05
    fill += .08*np.sin(9*u + np.sin(v*4.0))*np.sin(8*v - np.sin(u*5))
    for _ in range(18):
        dx,dy = rng.uniform(-.75,.75,2)
        width = rng.uniform(.035,.135)
        mark = np.exp(-((u-dx)**2 + (v-dy)**2)/width**2)
        fill += mark * rng.uniform(-.42,.43)
    membrane = np.exp(-((radius-.92)/.071)**2)
    fill -= .27*np.exp(-((radius-.812)/.073)**2)
    fill += .43*membrane
    color = fill[...,None] * tone
    color += membrane[...,None]*(70,70,65)
    gleam = np.exp(-((radius-.71)/.095)**2) * light_side**5
    color += gleam[...,None]*(179,155,157)
    image += np.exp(-(radius/1.3)**2)[...,None] * tone*.27
    image = blend(image,color,(1.01-radius)*54)
    return image


def render(name, seed, hue, cells):
    rng = np.random.default_rng(seed)
    tone = np.array(hue,dtype=np.float32)
    image = (1 - DIST[...,None]**2) * tone*.11 + (3,15,30)
    for _ in range(55):
        cx,cy = rng.uniform(-1,1,2)
        size = rng.uniform(.007,.088)
        speck = np.exp(-((X-cx)**2 + (Y-cy)**2) / size**2)
        image += speck[...,None] * tone * rng.uniform(.05,.6)
    for cell in cells:
        image = globule(image, rng, tone, *cell)
    image += np.exp(-((DIST-.95)/.075)**2)[...,None] * tone*.18
    image += np.exp(-((DIST-.957)/.012)**2)[...,None] * tone*.42
    rgba = np.dstack([np.clip(image,0,255),255*(DIST<.964)])
    icon = Image.fromarray(np.round(rgba).astype(np.uint8))
    icon = icon.resize((SIZE,SIZE),Image.Resampling.LANCZOS)
    icon.save(OUTPUT/(name+'.webp'), quality=94, method=6)


if __name__ == '__main__':
    render('pcc6803',24,(64,231,171),[
        (-.50,-.35,.215,.213,-.8),(.46,-.35,.244,.252,.7),
        (-.035,-.44,.285,.292,.7),(-.38,.148,.315,.315,-.35),
        (.414,.256,.328,.318,-.44),(-.036,.538,.217,.214,.3),
        (.078,.041,.251,.256,.18)])
    render('pcc6912',43,(53,202,255),[
        (-.58,-.05,.176,.19,-.8),(-.415,-.345,.188,.18,.7),
        (-.135,-.546,.178,.18,.7),(-.42,.506,.194,.198,-.35),
        (-.072,.373,.195,.195,-.44),(.218,.136,.195,.188,.3),
        (.389,-.202,.189,.19,.18),(.483,-.561,.187,.179,.68)])
    render('mbic11017',78,(179,219,94),[
        (-.476,-.309,.302,.177,-.85),(.19,-.49,.302,.172,.455),
        (.501,.338,.312,.174,-1.075),(-.336,.316,.365,.20,.95),
        (.062,-.003,.36,.212,-.547)])
