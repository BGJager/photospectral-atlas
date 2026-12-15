// Decorative sky, in screen coordinates. It has no astrometric meaning.
(() => {
  'use strict';
  function seededRandom(seed) {
    return function next() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function layer(canvas) {
    const {width, height} = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    const ctx = canvas.getContext('2d');
    ctx.scale(pixelRatio, pixelRatio);
    return {ctx, width, height};
  }

  function sky(canvas) {
    const {ctx, width, height} = layer(canvas);
    const random = seededRandom(1947);
    const mobile = width <= 700;
    const heightHero = document.querySelector('#visual').offsetHeight;
    const band = x => heightHero * (mobile ? .83 : 1.6) - x * heightHero / width * (mobile ? .72 : 1.44);
    const cloud = (x, y, radius, colour, opacity) => {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, 'rgba(' + colour + ',' + opacity + ')');
      gradient.addColorStop(1, 'rgba(' + colour + ',0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x-radius, y-radius, radius*2, radius*2);
    };
    ctx.fillStyle = '#05080e';
    ctx.fillRect(0,0,width,height);
    cloud(width*.67, heightHero*.45, width*.72, '32,50,82', .31);
    ctx.globalCompositeOperation = 'lighter';
    for (let i=0; i<1200; i++) {
      const x = random()*width;
      const y = band(x) + (random()+random()-1)*heightHero*.72;
      const radius = 6 + random()**3*heightHero*.27;
      cloud(x, y, radius, random()>.65 ? '102,95,134' : '70,104,154', (mobile ? .022 : .045)*random());
    }
    for (let n=0; n<width*height/74; n++) {
      const x = random()*width;
      const y = n%3 ? random()*height : band(x) + (random()+random()-1)*heightHero*.47;
      const brightness = random()**8;
      const dim = !mobile && x<width*.43 ? .56 : 1;
      const colour = random()>.84 ? '255,215,162' : random()>.58 ? '153,190,255' : '229,236,255';
      const r = .19 + brightness*.57;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2*Math.PI);
      ctx.fillStyle = 'rgba('+colour+','+dim*(.12+random()*.63)+')';
      ctx.fill();
      if (brightness>.958) {
        cloud(x,y,5+5*random(),colour,.24*dim);
        cloud(x,y,2,colour,.8*dim);
        if (n%4===0) {
          ctx.fillStyle = 'rgba('+colour+',.45)';
          ctx.fillRect(x-3,y-.3,6,.6);
          ctx.fillRect(x-.3,y-4,.6,8);
        }
      }
    }
  }

  function orbitLines(canvas) {
    const {ctx, width, height} = layer(canvas);
    const size = Math.min(document.querySelector('#visual').offsetWidth, height);
    const tau = 2 * Math.PI;
    ctx.translate(width/2, height/2);
    const arc = (a,b,tilt,opacity,dashes=[]) => {
      ctx.setLineDash(dashes);
      ctx.beginPath();
      ctx.ellipse(0,0,a*size,b*size,tilt,0,tau);
      ctx.strokeStyle = 'rgba(209,219,236,'+opacity+')';
      ctx.stroke();
    };
    ctx.lineWidth = .8;
    arc(.441,.441,0,.24);
    arc(.465,.465,0,.42,[1.2,5]);
    arc(.69,.69,0,.14);
    arc(.98,.326,-.33,.27);
    arc(1.16,.424,-.33,.16);
    ctx.setLineDash([]);
    for(let i=0; i<72; i++) {
      ctx.rotate(tau/72);
      if (i%9!==8) continue;
      ctx.beginPath();
      ctx.moveTo(size*.441-4,0);
      ctx.lineTo(size*.441+4,0);
      ctx.strokeStyle = '#ffffff95';
      ctx.stroke();
    }
    function marker(a,b,angle,tilt) {
      ctx.save();
      ctx.rotate(tilt);
      ctx.translate(size*a*Math.cos(angle), size*b*Math.sin(angle));
      ctx.beginPath();
      ctx.arc(0,0,2.5,0,tau);
      ctx.fillStyle = '#ffe0a4';
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#ffcc7f';
      ctx.fill();
      ctx.restore();
    }
    marker(.441,.441,-.85,0);
    marker(.441,.441,2.41,0);
    marker(.98,.326, .88,-.33);
    marker(.98,.326,4.11,-.33);
  }
  const field = document.getElementById('field');
  const orbits = document.getElementById('orbits');
  new ResizeObserver(() => {
    if (!field.offsetWidth) return;
    sky(field);
    orbitLines(orbits);
  }).observe(field);
})();
