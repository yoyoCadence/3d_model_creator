// The tide on paper: where moon and sun stand, how fast each constituent runs, the harmonic constants of four ports. No three.js in here, so it can be checked on its own.
const { cos, sin, atan2, hypot, PI, floor, ceil } = Math; export const RAD = PI / 180, mod = (x, n) => ((x % n) + n) % n;

// ---- mean astronomy (degrees; days from 2000-01-01 12:00 UT): s moon, h sun, p perigee of the moon, N node of the moon, all along the ecliptic
const RATE = { s: 13.17639647, h: 0.98564736, p: 0.11140353, N: -0.05295377 }, AT = { s: 218.3164477, h: 280.4664601, p: 83.3532465, N: 125.0445479 };
export const days = (utc) => (utc - Date.UTC(2000, 0, 1, 12)) / 864e5;
export const sky = (d) => Object.fromEntries(Object.keys(AT).map((k) => [k, mod(AT[k] + RATE[k] * d, 360)]));
export const moonAge = (utc) => { const a = sky(days(utc)); return mod(a.s - a.h, 360); };                   // 0 new, 180 full

/**
 * The ten constituents of Thomson's machine of 1872, in the order of its pulleys from the left; odd ones above, even ones below.
 * A constituent is a count of T (hour angle of the mean sun, 15 degrees an hour), s, h, p and a constant c. node: factor f and shift u (degrees) for the 18.6-year
 * swing of the moon's path, the usual short formulas of the tide tables (N and p in radians).
 */
const m2 = (N) => [1 - 0.037 * cos(N), -2.1 * sin(N)], one = () => [1, 0];
export const WAVES = [
  { id: 'M2', zh: '月亮拉的，一天約兩次', T: 2, s: -2, h: 2, p: 0, c: 0, node: m2 },
  { id: 'S2', zh: '太陽拉的，一天剛好兩次', T: 2, s: 0, h: 0, p: 0, c: 0, node: one },
  { id: 'N2', zh: '月亮忽近忽遠', T: 2, s: -3, h: 2, p: 1, c: 0, node: m2 },
  { id: 'K1', zh: '日月偏南偏北，一天一次', T: 1, s: 0, h: 1, p: 0, c: -90, node: (N) => [1.006 + 0.115 * cos(N), -8.9 * sin(N)] },
  { id: 'O1', zh: '月亮偏南偏北，一天一次', T: 1, s: -2, h: 1, p: 0, c: 90, node: (N) => [1.009 + 0.187 * cos(N), 10.8 * sin(N)] },
  { id: 'K2', zh: '日月偏南偏北，一天兩次', T: 2, s: 0, h: 2, p: 0, c: 0, node: (N) => [1.024 + 0.286 * cos(N), -17.7 * sin(N)] },
  { id: 'L2', zh: '月亮忽近忽遠，另一半', T: 2, s: -1, h: 2, p: -1, c: 180, node: (N, p) => { const x = 1 - 0.2505 * cos(2 * p) - 0.1102 * cos(2 * p - N) - 0.0156 * cos(2 * p - 2 * N) - 0.037 * cos(N), y = -0.2505 * sin(2 * p) - 0.1102 * sin(2 * p - N) - 0.0156 * sin(2 * p - 2 * N) - 0.037 * sin(N); return [hypot(x, y), atan2(y, x) / RAD]; } },
  { id: 'P1', zh: '太陽偏南偏北，一天一次', T: 1, s: 0, h: -1, p: 0, c: 90, node: one },
  { id: 'M4', zh: '淺水把 M2 擠歪', T: 4, s: -4, h: 4, p: 0, c: 0, node: (N) => { const [f, u] = m2(N); return [f * f, 2 * u]; } },
  { id: 'MS4', zh: '淺水裡 M2 和 S2 互相影響', T: 4, s: -2, h: 2, p: 0, c: 0, node: m2 },
].map((w, i) => ({ ...w, i, low: i % 2 === 1 }));
/** Degrees an hour; and the argument V in degrees at a moment of universal time. */
export const speed = (w) => 15 * w.T + (w.s * RATE.s + w.h * RATE.h + w.p * RATE.p) / 24;
export const argument = (w, utc) => { const a = sky(days(utc)); return w.T * (180 + mod(utc, 864e5) / 36e5 * 15) + w.s * a.s + w.h * a.h + w.p * a.p + w.c; };

// ---- four ports. H in metres, g Greenwich phase lag in degrees, in the order of WAVES; scale: millimetres of paper for a metre of water.
// Kaohsiung and Keelung: TICON-4 (Hart-Davis, Dettmering, Seitz 2025, doi 10.17882/109129, CC BY 4.0), from tide gauge records 1997 to 2016. Boston (8443970) and Pensacola (8729840): NOAA CO-OPS,
// public domain. All four read from the package @neaps/tide-database 0.10.20260924 and rounded.
const port = (id, zh, en, zone, scale, kind, H, g) => ({ id, zh, en, zone, scale, kind, H, g });
export const PORTS = [
  port('kaohsiung', '高雄', 'KAOHSIUNG', 8, 210, '混合潮：一天兩次，一高一低', [0.1788, 0.0688, 0.0408, 0.1730, 0.1593, 0.0183, 0.0030, 0.0562, 0.0024, 0.0019], [349.87, 351.92, 339.68, 166.18, 129.24, 357.35, 27.35, 161.41, 208.33, 245.38]),
  port('keelung', '基隆', 'KEELUNG', 8, 190, '混合潮：潮差很小', [0.2241, 0.0560, 0.0569, 0.1869, 0.1544, 0.0142, 0.0121, 0.0616, 0.0104, 0.0077], [46.89, 40.87, 20.14, 107.01, 82.62, 32.09, 133.03, 104.24, 177.43, 193.41]),
  port('boston', '波士頓', 'BOSTON', -5, 62, '半日潮：一天兩次，差不多高', [1.371, 0.208, 0.305, 0.143, 0.116, 0.059, 0.068, 0.047, 0.023, 0.009], [109.2, 146.2, 76.7, 205.6, 187.1, 146.1, 160.4, 204.8, 29, 74]),
  port('pensacola', '彭薩科拉', 'PENSACOLA', -6, 380, '全日潮：一天只有一次', [0.017, 0.005, 0.003, 0.125, 0.122, 0.006, 0.001, 0.037, 0.002, 0.001], [172.1, 175.9, 195.9, 58.2, 47.9, 186.2, 163.9, 63.8, 320, 324.3]),
];
export const YEAR = 2027, start = (p) => Date.UTC(YEAR, 0, 1) - p.zone * 36e5;                             // midnight of New Year at the port
const MID = sky(days(Date.UTC(YEAR, 6, 2)));                                                              // the clerk used the node factors of the middle of the year for all of it
/** What has to be set for a port: height f·H in metres and starting angle V0 + u − g in radians, for each constituent. */
export const settings = (p) => WAVES.map((w, i) => { const [f, u] = w.node(MID.N * RAD, MID.p * RAD); return { H: f * p.H[i], phase: mod(argument(w, start(p)) + u - p.g[i], 360) * RAD }; });
/** The sum by calculation, metres above mean level, t in hours from New Year. */
export const exact = (set, t) => set.reduce((a, q, i) => a + q.H * cos(speed(WAVES[i]) * RAD * t + q.phase), 0);
/** Local calendar of the port at t hours: '1/7 12:40'. */
export const clock = (t) => { const d = new Date(Date.UTC(YEAR, 0, 1) + Math.round(t * 60) * 6e4), z = (x) => String(x).padStart(2, '0'); return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), time: `${z(d.getUTCHours())}:${z(d.getUTCMinutes())}` }; };
