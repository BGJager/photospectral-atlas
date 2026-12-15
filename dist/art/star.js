// Illustrations of stellar surfaces. Colour and texture are artistic choices.
(() => {
  'use strict';
  const scriptBase = document.currentScript?.src || document.baseURI;
  const colours = {
    sun: ['#ffdf8a', '#ffab27', '#f56407'],
    k: ['#ffd678', '#ff8c2c', '#e74905'],
    m: ['#ffad75', '#ff6035', '#dc2911'],
    late: ['#ff9365', '#e93826', '#ba1510']
  };
  const textures = new Map();
  const family = {alphaA:'sun',alphaB:'k',barnard:'m',gj411:'m'};
  const active = new WeakMap();

  function loadTexture(type) {
    if (!textures.has(type)) {
      const image = new Image();
      const loaded = new Promise(resolve => {
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
      });
      textures.set(type, { image, loaded });
      image.src = window.STAR_ART?.[type] || new URL(type + '.webp', scriptBase).href;
    }
    return textures.get(type);
  }

  function draw(canvas, type, image) {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const size = Math.min(width, height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(width / 2, height / 2);
    if (image) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
    } else if (size) {
      // The same geometry stays visible while the local texture decodes.
      const [centre, mid, edge] = colours[family[type] || type];
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size / 2);
      glow.addColorStop(0, centre);
      glow.addColorStop(0.53, mid);
      glow.addColorStop(0.68, edge);
      glow.addColorStop(0.72, edge + '73');
      glow.addColorStop(0.81, edge + '1f');
      glow.addColorStop(1, edge + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(-size / 2, -size / 2, size, size);
    }
    ctx.restore();
  }

  // Returns true once the requested WebP texture is on the canvas.
  window.paintStar = async function paintStar(canvas, type = 'sun') {
    if (!Object.hasOwn(colours,type) && !Object.hasOwn(family,type)) type = 'sun';
    const texture = loadTexture(type);
    active.set(canvas, texture);
    if (!texture.image.complete || !texture.image.naturalWidth) {
      draw(canvas, type, null);
      const ready = await texture.loaded;
      if (!ready || active.get(canvas) !== texture) return false;
    }
    draw(canvas, type, texture.image);
    return true;
  };
})();
