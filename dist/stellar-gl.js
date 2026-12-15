// Shared offscreen renderer. The scene still determines angular sizes, positions
// and occlusion. Only the illustrative photospheres get synthesized detail.
'use strict';
window.atlasStellarGL = (() => {
  const vertex = `#version 300 es
    void main() {
      vec2 corner = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
      gl_Position = vec4(corner, 0., 1.);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    precision highp int;
    uniform sampler2D surface;
    uniform int layer;
    uniform mat3 toStellar;
    uniform float resolution;
    uniform float extent;
    uniform vec3 distantColour;
    uniform float exposure;
    out vec4 outColour;
    const float PI = 3.14159265;

    // The GONG grid has rows linear in sin(latitude), starting in the south.
    // Unpack exact uint16 intensities before interpolating. Preserve the mask.
    float sampleGong(ivec2 cell) {
      ivec2 index = ivec2((cell.x + 720) % 720, clamp(cell.y, 0, 359));
      vec2 bytes = round(texelFetch(surface, index, 0).rg * 255.);
      return dot(bytes, vec2(1., 256.));
    }

    float gongIntensity(vec2 uv) {
      vec2 pixel = uv * vec2(720., 360.) - .5;
      ivec2 cell = ivec2(floor(pixel));
      float a = sampleGong(cell);
      float b = sampleGong(cell + ivec2(1, 0));
      float c = sampleGong(cell + ivec2(0, 1));
      float d = sampleGong(cell + ivec2(1, 1));
      if (min(min(a, b), min(c, d)) == 0.) {
        return sampleGong(ivec2(floor(pixel + .5)));
      }
      vec2 t = fract(pixel);
      return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
    }

    vec3 solarRamp(float value, float mu) {
      float v = asinh((value - 14980.) / 310.);
      float bright = max(0., v);
      vec3 colour = vec3(244., 132., 36.) + vec3(61., 68., 33.) * v
                  + vec3(0., 6., 19.) * bright * bright;
      return clamp(colour, vec3(25., 6., 3.), vec3(255.)) * ((.73 + .27 * sqrt(mu)) / 255.);
    }

    // Three-dimensional lattice noise stays attached to the star under
    // rotation, including at both poles and the texture's wrap meridian.
    float hash(vec3 p) {
      p = fract(p * vec3(.1031, .1030, .0973));
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    float noise3(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3. - 2. * f);
      vec3 x = vec3(1., 0., 0.);
      vec3 y = x.yxz;
      vec3 z = x.yzx;
      float low = mix(mix(hash(i), hash(i+x), f.x), mix(hash(i+y), hash(i+x+y), f.x), f.y);
      float high = mix(mix(hash(i+z), hash(i+z+x), f.x), mix(hash(i+z+y), hash(i+z+x+y), f.x), f.y);
      return mix(low, high, f.z) - .5;
    }

    vec3 photosphere(vec3 rgb, vec3 point, float mu, float radius) {
      // Fade small structures before their spatial frequency reaches the
      // screen's sampling limit, especially at grazing viewing angles.
      float detail = radius * mu;
      if (detail > 35.) {
        float flow = noise3(point * 19.);
        float ribbons = noise3(point * 65. + flow * vec3(3., -2., 4.));
        float thread = 1. - smoothstep(.0, .052, abs(ribbons));
        float fine = noise3(point * 316. + 1.6 * ribbons) * smoothstep(165., 480., detail);
        float contrast = smoothstep(35., 125., detail);
        rgb += vec3(.5, .95, .72) * (flow*.054 + thread*.07 + fine*.27) * contrast;
      }
      // Approximate continuum limb darkening and an optically thin rim.
      float rim = pow(1. - mu, 6.);
      return rgb * (.62 + .43 * mu) + vec3(.23, .16, .07) * rim;
    }

    void main() {
      vec2 xy = (gl_FragCoord.xy * (2. / resolution) - 1.) * extent;
      float edge = 1. - dot(xy, xy);
      float radius = resolution * .5 / extent;
      float alpha = clamp(edge * .5 * radius + .5, 0., 1.);
      if (alpha <= 0.) {
        outColour = vec4(0.);
        return;
      }
      float mu = sqrt(max(0., edge));
      vec3 point = toStellar * vec3(xy.x, -xy.y, mu);
      float longitude = fract(.75 - atan(point.z, point.x) / (2. * PI));
      vec3 rgb;
      if (layer == 1) {
        float intensity = gongIntensity(vec2(longitude, point.y * .5 + .5));
        rgb = intensity > 0. ? solarRamp(intensity, mu) : vec3(59.,59.,62.) / 255.;
        if (intensity > 0.) rgb = mix(rgb, distantColour, exposure);
      } else {
        vec2 uv = vec2(longitude, .5 - asin(clamp(point.y, -1., 1.)) / PI);
        // Explicit LOD avoids the discontinuity of UV derivatives at longitude 0.
        float density = float(textureSize(surface, 0).x) / (2. * PI * radius);
        float lod = max(0., log2(density / max(.09, mu)));
        rgb = textureLod(surface, uv, lod).rgb;
        if (layer == 0) rgb = mix(photosphere(rgb, point, mu, radius), distantColour, exposure);
      }
      outColour = vec4(clamp(rgb, 0., 1.) * alpha, alpha);
    }`;

  function setup() {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', {
      alpha:true, antialias:false, depth:false, stencil:false, premultipliedAlpha:true
    });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [stage, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(stage);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('Could not link stellar shaders: ' + gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);
    const location = name => gl.getUniformLocation(program, name);
    const transform = location('toStellar');
    const layer = location('layer');
    const resolution = location('resolution');
    const extent = location('extent');
    const colour = location('distantColour');
    const exposure = location('exposure');
    const textures = new Map();

    function bind(key, map) {
      if (textures.has(key)) {
        gl.bindTexture(gl.TEXTURE_2D, textures.get(key));
        return;
      }
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (key === 'halpha') {
        const bytes = new Uint8Array(map.length * 2);
        for (let i = 0; i < map.length; i++) {
          bytes[2*i] = map[i] & 255;
          bytes[2*i+1] = map[i] >> 8;
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 720, 360, 0, gl.RG, gl.UNSIGNED_BYTE, bytes);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, map.width, map.height, 0,
          gl.RGBA, gl.UNSIGNED_BYTE, map.data);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      }
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Unable to upload stellar map');
      textures.set(key, texture);
    }

    canvas.addEventListener('webglcontextlost', () => { renderer = null; });
    return function draw(ctx, map, view, size, margin) {
      if (gl.isContextLost()) return false;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      gl.viewport(0, 0, size, size);
      const {key, azimuth, roll, tilt} = view;
      try {
        bind(key, map);
      } catch (error) {
        console.warn('Stellar rendering switched to Canvas', error);
        renderer = null;
        return false;
      }
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      const ca = Math.cos(azimuth), sa = Math.sin(azimuth);
      // Column-major inverse camera rotation, matching the Canvas renderer.
      gl.uniformMatrix3fv(transform, false, [
        cr*ca-sr*st*sa, sr*ct, -cr*sa-sr*st*ca,
        sr*ca+cr*st*sa, -cr*ct, -sr*sa+cr*st*ca,
        ct*sa, st, ct*ca
      ]);
      gl.uniform1i(layer, key === 'halpha' ? 1 : key === 'euv' ? 2 : 0);
      gl.uniform1f(resolution, size);
      gl.uniform1f(extent, margin);
      const [red, green, blue] = view.distantColour;
      gl.uniform3f(colour, red/255, green/255, blue/255);
      gl.uniform1f(exposure, view.exposure);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (gl.isContextLost()) return false;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(canvas, 0, 0);
      return true;
    };
  }

  let renderer;
  return function getRenderer() {
    if (renderer === undefined) {
      try {
        renderer = setup();
      } catch (error) {
        console.warn('Stellar rendering switched to Canvas', error);
        renderer = null;
      }
    }
    return renderer;
  };
})();
