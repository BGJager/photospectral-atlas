'use strict';
(() => {
  // NASA/JPL Solar System Dynamics, Approximate Positions of the Planets,
  // Table 1 at T = 0 (J2000.0, JD 2451545.0 TDB), accessed 2026-12-15.
  // https://ssd.jpl.nasa.gov/planets/approx_pos.html
  // e is dimensionless. Angles in degrees, referred to the mean J2000 ecliptic:
  // i = inclination, L = mean longitude, peri = longitude of perihelion,
  // node = longitude of ascending node. Earth stands for the Earth–Moon barycentre.
  // catalog.js supplies a (AU) from the same table and sidereal periods (days)
  // from https://ssd.jpl.nasa.gov/planets/phys_par.html .
  const elements = {
    mercury: {e:0.20563593, i: 7.00497902, L:252.25032350, peri: 77.45779628, node: 48.33076593},
    venus:   {e:0.00677672, i: 3.39467605, L:181.97909950, peri:131.60246718, node: 76.67984255},
    earth:   {e:0.01671123, i:-0.00001531, L:100.46457166, peri:102.93768193, node:  0.00000000},
    mars:    {e:0.09339410, i: 1.84969142, L: -4.55343205, peri:-23.94362959, node: 49.55953891},
    jupiter: {e:0.04838624, i: 1.30439695, L: 34.39644051, peri: 14.72847983, node:100.47390909},
    saturn:  {e:0.05386179, i: 2.48599187, L: 49.95424423, peri: 92.59887831, node:113.66242448},
    uranus:  {e:0.04725744, i: 0.77263783, L:313.23810451, peri:170.95427630, node: 74.01692503},
    neptune: {e:0.00859048, i: 1.77004347, L:-55.12002969, peri: 44.96476227, node:131.78422574}
  };
  const rad = Math.PI / 180;
  const turn = 2 * Math.PI;
  const cache = new Map();

  // Use AU for heliocentric distances and km in a parent's local frame.
  // A linear display preserves the exact ellipse and its focus.
  function geometry(el, a, radial) {
    const argument = (el.peri - el.node) * rad;
    const cosArg = Math.cos(argument), sinArg = Math.sin(argument);
    const cosInc = Math.cos(el.i * rad), sinInc = Math.sin(el.i * rad);
    const cosNode = Math.cos(el.node * rad), sinNode = Math.sin(el.node * rad);
    const b = a * Math.sqrt(1 - el.e * el.e);
    function at(E) {
      const x = a * (Math.cos(E) - el.e);
      const y = b * Math.sin(E);
      const u = x * cosArg - y * sinArg;
      const v = x * sinArg + y * cosArg;
      // Scene convention: ecliptic X, Z (north), Y, matching the x → z orbit sense.
      const radius=a*(1-el.e*Math.cos(E));
      const scale=radial(radius)/radius;
      return [(u*cosNode-v*cosInc*sinNode)*scale,
              v*sinInc*scale,
              (u*sinNode+v*cosInc*cosNode)*scale];
    }
    return {reference:radial(1),edge:radial(a),at};
  }

  window.JPL_ELEMENTS = elements;
  window.solarPosition = function solarPosition(body, days) {
    const el = body.elements || elements[body.id];
    // Advance from the element epoch, or from the illustrative lunar phases at day zero.
    // Secular rates and perturbations are omitted, so times are illustrative.
    const elapsed = body.moon ? days : days + (2451545 - (el.epoch || 2451545));
    const M = (el.L - el.peri) * rad + turn * (elapsed % body.period) / body.period;
    let E = M + el.e * Math.sin(M);
    for (let step = 0; step < 8; step++) {
      const correction = (M - E + el.e * Math.sin(E)) / (1 - el.e * Math.cos(E));
      E += correction;
      if (Math.abs(correction) < 1e-12) break;
    }
    return {E,au:body.a*(1-el.e*Math.cos(E))};
  };
  window.solarOrbit = function solarOrbit(body, days, radial) {
    const el = body.elements || elements[body.id];
    let orbit = cache.get(body.id);
    if (orbit?.reference !== radial(1) || orbit.edge !== radial(body.a)) {
      orbit = geometry(el, body.a, radial);
      cache.set(body.id, orbit);
    }
    const {E,au}=window.solarPosition(body,days);
    return {position:orbit.at(E), at:delta=>orbit.at(E+delta),au};
  };
})();
