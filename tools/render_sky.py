"""Render a decorative, fictional Milky Way in deep.webp beside this file.

Run python render_sky.py. Reference libraries: NumPy 2.3.5, SciPy 1.17.0,
Pillow 13.0.0. No external data, sky maps or astronomical coordinates.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


W, H = 2400, 1480
RNG = np.random.default_rng(81799813)


def noise(scale, octaves, falloff=.68):
    field = np.zeros((H,W), dtype=np.float32)
    weight = 1
    for _ in range(octaves):
        seed = RNG.standard_normal((round(H/scale), round(W/scale)), dtype=np.float32)
        enlarged = Image.fromarray(seed).resize((W,H), Image.Resampling.BICUBIC)
        field += np.asarray(enlarged) * weight
        weight *= falloff
        scale /= 2
    return (field-field.mean()) / field.std()


def gaussian(argument):
    return np.exp(-argument*argument)


def fog(sky, field, tint):
    for channel, component in enumerate(tint):
        sky[...,channel] += field * component


def diffuse_light():
    x = np.linspace(0,1,W,dtype=np.float32)[None,:]
    y = np.linspace(0,1,H,dtype=np.float32)[:,None]
    midplane = y - .961 + .852*x - .014*np.sin(x*13)
    bulge = gaussian((x-.616)/.22)
    width = .126 + .031*bulge + .026*np.sin(x*20)
    warped = midplane + .027*noise(164,7,.76)
    wide = gaussian(warped/.36)
    disk = gaussian(warped/width)
    core = gaussian((warped+.018)/.084)
    knots = noise(241,8,.84)
    clouds = np.exp(.37*knots + .14*noise(90,6,.83))
    dust = noise(166,7,.77)
    displaced = midplane + .029*dust + .014*np.sin(33*x)
    narrow = gaussian((displaced-.012)/.033)
    secondary = gaussian((displaced+.083-.049*noise(329,7))/.026)
    absorption = .96*narrow + .54*secondary + .33*np.maximum(dust+.25,0)
    absorption *= np.exp(.4*noise(95,6,.83) + .21*noise(31,5,.91))
    transmission = np.exp(-absorption)
    density = (.28 + .73*transmission) * clouds
    brightness = .65 + .43*bulge + .11*np.sin(15*x)
    stellar = density * brightness

    sky = np.zeros((H,W,3), dtype=np.float32)
    sky[:] = (2,4,9)
    fog(sky, wide * (.7 + .3*stellar), (2.4,3.5,5.3))
    fog(sky, stellar * disk, (9.3,12.4,17.7))
    fog(sky, core * clouds * transmission * (.4 + 1.14*bulge), (23.5,14.9,6.4))
    lit_edges = gaussian((np.abs(displaced)-.047)/.018)
    fog(sky, transmission * lit_edges * clouds, (5.7,4.5,3.4))
    fog(sky, np.maximum(0,noise(152,6,.73)-.35) * wide, (1.9,1.4,2.5))
    glow = (sky - (2,4,9)).astype(np.float32)
    sky = (sky - glow) + 48 * np.tanh(glow/48)
    # Fine luminous grains evoke a much denser unresolved stellar population.
    grains = RNG.standard_normal((H,W),dtype=np.float32)
    grain_light = np.maximum(grains,0)**3
    fog(sky, grain_light * disk * stellar, (1.32,1.36,1.39))
    return sky, disk * stellar


def stars(sky, density):
    # Individual point spread functions have a Gaussian core and a soft halo.
    candidates = 187000
    sx = RNG.uniform(0,W,candidates)
    sy = RNG.uniform(0,H,candidates)
    local = density[sy.astype(int),sx.astype(int)]
    visible = RNG.uniform(0,1,candidates) < .12 + .59*local
    sx, sy, local = sx[visible], sy[visible], local[visible]
    count = sx.size
    size = RNG.uniform(0,1,count)**5
    peak = (12 + 108*size + 245*size**14) / (1 + .96*local)
    sigma = .34 + .15*size + .34*size**29
    hue = RNG.uniform(0,1,count)
    stops = [0,.16,.55,.84,.96,1]
    palette = [(136,177,255),(172,201,255),(214,226,255),
               (255,246,218),(255,209,167),(255,166,119)]
    color = np.stack([np.interp(hue,stops,c) for c in zip(*palette)],axis=-1)/255
    light = (peak[:,None]*color).astype(np.float32)
    ix, iy = sx.astype(int), sy.astype(int)
    for dy in range(-2,4):
        for dx in range(-2,4):
            xx, yy = ix+dx, iy+dy
            keep = (xx>=0)&(xx<W)&(yy>=0)&(yy<H)
            weight = np.exp(-((xx-sx)**2+(yy-sy)**2)/(2*sigma**2))
            np.add.at(sky,(yy[keep],xx[keep]), (light*weight[:,None])[keep])
    for spread, strength in [(1.33,.22), (3.65,.051), (9.7,.012)]:
        bright = peak>140
        halos = np.zeros_like(sky)
        flux = (light[bright]-45).clip(min=0)*strength*(2*np.pi*spread**2)
        np.add.at(halos,(iy[bright],ix[bright]),flux)
        sky += gaussian_filter(halos, sigma=(spread,spread,0))


if __name__ == '__main__':
    background, band = diffuse_light()
    stars(background,band)
    image = Image.fromarray(np.clip(background+.5,0,255).astype(np.uint8))
    image.save(Path(__file__).with_name("deep.webp"),quality=97,method=6)
