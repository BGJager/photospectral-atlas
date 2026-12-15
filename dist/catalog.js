// Catalog snapshot 2026-12-15. a is semimajor axis (AU), period is in Earth days.
// These central values set orbital scale and relative motion, not instantaneous positions.
window.ORBIT_CATALOG = {
  sun: {
    planets: [
      { id: 'mercury', name: '水星', a: 0.38709927, period: 87.9693 },
      { id: 'venus', name: '金星', a: 0.72333566, period: 224.7008 },
      { id: 'earth', name: '地球', a: 1.00000261, period: 365.2564 },
      { id: 'mars', name: '火星', a: 1.52371034, period: 686.9796 },
      { id: 'jupiter', name: '木星', a: 5.20288700, period: 4332.82 },
      { id: 'saturn', name: '土星', a: 9.53667594, period: 10755.70 },
      { id: 'uranus', name: '天王星', a: 19.18916464, period: 30687.15 },
      { id: 'neptune', name: '海王星', a: 30.06992276, period: 60190.03 }
    ],
    note: '八大行星的半长轴取 JPL 表 1 的 J2000 近似轨道根数，地球采用地月质心。恒星公转周期按每儒略年 365.25 日换算。',
    source: 'https://ssd.jpl.nasa.gov/planets/approx_pos.html',
    periodSource: 'https://ssd.jpl.nasa.gov/planets/phys_par.html',
    citation: 'NASA/JPL · 近似轨道根数表 1'
  },
  proxima: {
    planets: [
      { id: 'd', name: '比邻星 d', a: 0.02881, period: 5.12338 },
      { id: 'b', name: '比邻星 b', a: 0.04848, period: 11.18465 }
    ],
    note: 'NASA 系外行星档案将比邻星 d 和 b 列为已确认行星，c 仍属候选。两颗行星均采用 Suárez Mascareño 等（2025）表 3 的径向速度解。',
    source: 'https://exoplanetarchive.ipac.caltech.edu/overview/GJ551',
    citation: 'NASA Exoplanet Archive · 比邻星',
    paper: 'https://www.aanda.org/articles/aa/pdf/2025/08/aa53728-25.pdf#page=14'
  },
  trappist1: {
    planets: [
      { id: 'b', name: 'TRAPPIST-1 b', a: 0.01154, period: 1.510826 },
      { id: 'c', name: 'TRAPPIST-1 c', a: 0.01580, period: 2.421937 },
      { id: 'd', name: 'TRAPPIST-1 d', a: 0.02227, period: 4.049219 },
      { id: 'e', name: 'TRAPPIST-1 e', a: 0.02925, period: 6.101013 },
      { id: 'f', name: 'TRAPPIST-1 f', a: 0.03849, period: 9.207540 },
      { id: 'g', name: 'TRAPPIST-1 g', a: 0.04683, period: 12.352446 },
      { id: 'h', name: 'TRAPPIST-1 h', a: 0.06189, period: 18.772866 }
    ],
    note: '七颗已确认凌星行星 b 至 h 的半长轴和公转周期均取 NASA 系外行星档案中 Agol 等（2021）的同一组解。恒定周期的示意运动省略了凌星时间变化。',
    source: 'https://exoplanetarchive.ipac.caltech.edu/overview/TRAPPIST-1',
    citation: 'NASA Exoplanet Archive · TRAPPIST-1',
    paper: 'https://ntrs.nasa.gov/citations/20210000129'
  }
};

// Additional nearby components in the same archive snapshot.
// Empty arrays mean that no confirmed planet is listed for the specific host component.
Object.assign(window.ORBIT_CATALOG, {
  alphaA: {
    planets: [],
    note: '档案将 α Cen A b 列为直接成像候选。2025 年发表的 JWST 观测仍需后续确认。目前 A 分量的已确认行星数为零。',
    source: 'https://exoplanetarchive.ipac.caltech.edu/overview/alpha%20centauri',
    citation: 'NASA Exoplanet Archive · α Cen A',
    paper: 'https://assets.science.nasa.gov/content/dam/science/missions/webb/science/2025/08/STScI-01K1ZYWJ0J3JAGKV9AVB24ZAAE.pdf#page=22'
  },
  alphaB: {
    planets: [],
    note: '档案将早期报告的 α Cen B b 标为假阳性。目前 B 分量的已确认行星数为零。比邻星的两颗行星单独列在比邻星名下。',
    source: 'https://exoplanetarchive.ipac.caltech.edu/overview/alpha%20centauri',
    citation: 'NASA Exoplanet Archive · α Cen B',
    paper: 'https://doi.org/10.1093/mnrasl/slv164'
  },
  barnard: {
    planets: [
      { id: 'd', name: '巴纳德星 d', a: 0.0188, period: 2.3402 },
      { id: 'b', name: '巴纳德星 b', a: 0.0229, period: 3.1542 },
      { id: 'c', name: '巴纳德星 c', a: 0.0274, period: 4.1244 },
      { id: 'e', name: '巴纳德星 e', a: 0.0381, period: 6.7392 }
    ],
    note: '四颗已确认行星按半长轴从小到大依次为 d、b、c、e。轨道参数统一采用 Basant 等（2025）的径向速度解。',
    source: 'https://exoplanetarchive.ipac.caltech.edu/overview/GJ-699',
    citation: 'NASA Exoplanet Archive · 巴纳德星',
    paper: 'https://doi.org/10.3847/2041-8213/adb8d5'
  },
  gj411: {
    planets: [
      { id: 'b', name: 'GJ 411 b', a: 0.07879, period: 12.9394 },
      { id: 'c', name: 'HD 95735 c', a: 2.94, period: 2946 }
    ],
    note: 'GJ 411、HD 95735 和 Lalande 21185 指同一颗恒星。档案收录两颗已确认行星，参数取 Hurt 等（2022）。文中另提及的约 215 日信号仍缺乏行星确认。',
    source: 'https://exoplanetarchive.ipac.caltech.edu/overview/GJ-411',
    citation: 'NASA Exoplanet Archive · GJ 411',
    paper: 'https://doi.org/10.3847/1538-3881/ac5c47'
  },
  epsilon: {
    planets: [
      { id: 'b', name: '波江座 ε b', a: 3.53, period: 2680 }
    ],
    note: '档案收录一颗已确认行星 ε Eri b。半长轴与公转周期取 Thompson 等（2025）表 3 的径向速度与天体测量联合解。',
    source: 'https://exoplanetarchive.ipac.caltech.edu/overview/eps%20Eri',
    citation: 'NASA Exoplanet Archive · 波江座 ε',
    paper: 'https://doi.org/10.3847/1538-3881/ae0cbd'
  }
});

// Akeson et al. 2021, Table 8, "Present work". Relative visual orbit.
window.ALPHA_ORBIT = {
  periodYears:79.762, eccentricity:.51947, massFractionA:.54266,
  semimajorArcsec:17.4930, parallaxArcsec:.75081,
  source:'https://iopscience.iop.org/article/10.3847/1538-3881/abfaff/pdf#page=9'
};

// RA and Dec in degrees. Origin is the Sun.
window.POSITIONS = {
  "proxima": {
    "ra": 217.392321472,
    "dec": -62.676075117,
    "pc": 1.3019705975979945,
    "epoch": 2016.0,
    "component": "R10PC-CMP-0001"
  },
  "alphaA": {
    "ra": 219.902058332,
    "dec": -60.833992688,
    "pc": 1.3458950201884252,
    "epoch": 2000.0,
    "component": "R10PC-CMP-0003"
  },
  "alphaB": {
    "ra": 219.89609629,
    "dec": -60.837527566,
    "pc": 1.3458950201884252,
    "epoch": 2000.0,
    "component": "R10PC-CMP-0004"
  },
  "barnard": {
    "ra": 269.448502525,
    "dec": 4.739420051,
    "pc": 1.828234114153841,
    "epoch": 2016.0,
    "component": "R10PC-CMP-0005"
  },
  "gj411": {
    "ra": 165.830959676,
    "dec": 35.948653033,
    "pc": 2.546130149516401,
    "epoch": 2016.0,
    "component": "R10PC-CMP-0010"
  },
  "epsilon": {
    "ra": 53.228293415,
    "dec": -9.458168216,
    "pc": 3.2198103338524744,
    "epoch": 2016.0,
    "component": "R10PC-CMP-0019"
  },
  "trappist1": {
    "ra": 346.626375,
    "dec": -5.043461111111111,
    "pc": 12.43
  },
  "sun": {
    "ra": 0,
    "dec": 0,
    "pc": 0
  }
};
