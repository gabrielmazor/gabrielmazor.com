// One clock, T in [0, 1), drives the sun, the sky, the camera and the blinds.
// World axes: +x east, -x west, -z north, +z south, +y up. Units are metres.

export const LOOP_SECONDS = 30;
export const SUNRISE_T = 0.04;  // 06:42
export const SUNSET_T = 0.6;    // 18:14

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoother = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const seg = (T, a, b) => clamp((T - a) / (b - a));

/* ---------- clock ---------- */
export function clockMinutes(T) {
  if (T >= SUNRISE_T && T <= SUNSET_T) return 6 * 60 + 42 + ((T - SUNRISE_T) / (SUNSET_T - SUNRISE_T)) * (11 * 60 + 32);
  const n = T > SUNSET_T ? T - SUNSET_T : T + 1 - SUNSET_T; // night length 0.44
  return (18 * 60 + 14 + (n / 0.44) * (12 * 60 + 28)) % (24 * 60);
}
export const clockText = (T) => {
  const m = Math.round(clockMinutes(T)) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/* ---------- sun ---------- */
// day fraction 0..1 between sunrise and sunset; outside -> night
export function sun(T) {
  const d = (T - SUNRISE_T) / (SUNSET_T - SUNRISE_T);
  const day = d >= 0 && d <= 1;
  // keeps sinking past the horizon, so light fades instead of switching off
  const altDeg = Math.sin(Math.PI * clamp(d, -0.15, 1.15)) * 50;
  const azDeg = 100 + clamp(d, -0.1, 1.1) * 160;
  const a = (altDeg * Math.PI) / 180, A = (azDeg * Math.PI) / 180;
  const dir = [Math.sin(A) * Math.cos(a), Math.sin(a), -Math.cos(A) * Math.cos(a)];
  return { day, altDeg, azDeg, dir, d: clamp(d) };
}

/* ---------- moon ---------- */
// Rises in the east after sunset and climbs up and to the right (south) through the night,
// in view of the opening shot; fades out into the morning sky. Continuous across the loop seam.
export function moon(T) {
  const m = (T - SUNSET_T + 1) % 1;              // 0 at sunset
  const altDeg = lerp(-4, 24, m / 0.42);   // up and to the right, clear of the tower
  const azDeg = lerp(101.5, 107.5, m / 0.42);
  const a = (altDeg * Math.PI) / 180, A = (azDeg * Math.PI) / 180;
  const dir = [Math.sin(A) * Math.cos(a), Math.sin(a), -Math.cos(A) * Math.cos(a)];
  const vis = smoother(altDeg / 3 + 1) * (1 - smoother((m - 0.36) / 0.06)); // gone before sunrise
  return { dir, altDeg, azDeg, vis };
}

/* ---------- sky colours ---------- */
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const SKY = [
  [0.0, '#0b1226', '#1d2846', '#5d4458'],
  [0.04, '#18223d', '#3a4f7a', '#e0905a'],
  [0.12, '#2a5c99', '#5d93cf', '#eac39a'],
  [0.32, '#1f6fd1', '#4f9be6', '#b9dcf7'],
  [0.52, '#2b5f9e', '#6c97cf', '#f0c08c'],
  [0.6, '#1d2445', '#4a3f6a', '#e86e3a'],
  [0.68, '#0c1124', '#1b2140', '#4a3550'],
  [0.8, '#05070f', '#0a0f1e', '#141a2c'],
  [0.94, '#060914', '#101830', '#2a2840'],
  [1.0, '#0b1226', '#1d2846', '#5d4458'],
].map(([t, a, b, c]) => [t, hex(a), hex(b), hex(c)]);

export function skyColors(T) {
  let i = 0;
  while (i < SKY.length - 2 && T > SKY[i + 1][0]) i++;
  const [t0, ...c0] = SKY[i], [t1, ...c1] = SKY[i + 1];
  const e = smoother(seg(T, t0, t1));
  return c0.map((c, k) => c.map((v, j) => lerp(v, c1[k][j], e)));
}

// 0 by day, 1 at full night (window glow, moonlight). Holds through the loop seam.
export const nightness = (T) => {
  if (T >= SUNSET_T) return smoother(seg(T, SUNSET_T - 0.01, 0.72));
  return 1 - smoother(seg(T, 0.0, SUNRISE_T + 0.03));
};

/* ---------- blinds ---------- */
// The glare rule follows the real sun until it sets, then holds its last position;
// a time gate lowers blinds after sunrise and releases them just after sunset, so
// the west blinds stay down through the low evening sun and roll up once it's gone.
export function blindSun(T) {
  const s = sun(clamp(T, SUNRISE_T, SUNSET_T));
  const gate = smoother(seg(T, SUNRISE_T, SUNRISE_T + 0.03)) * (1 - smoother(seg(T, SUNSET_T + 0.005, SUNSET_T + 0.06)));
  return { dir: s.dir, altDeg: Math.max(0, s.altDeg), gate };
}
// One rule for every window, the hero window included. Mirrored in GLSL (scene.js).
// nx, nz: outward façade normal (horizontal, unit); b: blindSun(T); jitter: small per-window offset.
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function blindClosure(nx, nz, b, jitter = 0) {
  const len = Math.hypot(b.dir[0], b.dir[2]) || 1;
  const facing = clamp((nx * b.dir[0] + nz * b.dir[2]) / len);
  const low = 1 - Math.sin((b.altDeg * Math.PI) / 180);
  const glare = facing * (0.4 + 0.6 * low);
  return sstep(0.22, 0.7, glare + jitter) * 0.94 * b.gate;
}

/* ---------- camera path ---------- */
// Wide framing at T=0 and T=1 is the same pose, so the loop has no seam.
// Every segment starts and ends at zero velocity (quintic smootherstep).
// phiStart: the opening shot stands west of the tower looking east, into the sunrise and the night moon
export const CAM = { rWide: 600, hWide: 70, tWide: 150, tClose: 150, rClose: 40, hClose: 150, phiClose: 270, off: -24, phiStart: 275 };
const wave = (s) => (1 - Math.cos(2 * Math.PI * s)) / 2; // 0 -> 1 -> 0, flat at both ends
// phi: degrees around the tower (0 = north, 90 = east); k: how far the orbit has moved
// from the tower's axis onto the hero window's line of sight; kLook: same for the aim
export function cameraAt(T) {
  const c = CAM, pc = c.phiClose + c.off, ps = c.phiStart;
  let phi, r, h, target, k;
  if (T < 0.05) {
    phi = ps; r = c.rWide; h = c.hWide; target = c.tWide; k = 0;
  } else if (T < 0.4) {
    // logarithmic spiral in: three quarters of a turn, east -> south -> west, following the sun
    const s = smoother(seg(T, 0.05, 0.4));
    phi = lerp(ps - 360, pc, s); // nearly a full circle: north, east, south, round to the west
    r = c.rWide * Math.pow(c.rClose / c.rWide, Math.pow(s, 1.5)); // the circle tightens late
    k = smoother(seg(T, 0.06, 0.33)); // rise ahead of the zoom, so we never look up at the window
    h = lerp(c.hWide, c.hClose, k);
    target = lerp(c.tWide, c.tClose, k);
  } else if (T < 0.68) {
    // the hold: the frame breathes, but every motion starts and ends at rest
    const s = seg(T, 0.4, 0.68);
    phi = pc + Math.sin(2 * Math.PI * s) * wave(s) * 2.5;
    r = c.rClose - 1.2 * wave(s);
    h = c.hClose + 0.3 * wave(s); target = c.tClose; k = 1;
  } else if (T < 0.96) {
    // spiral back out: the rest of the turn, home to the start
    const s = smoother(seg(T, 0.68, 0.96));
    phi = lerp(pc, ps, s);
    r = c.rClose * Math.pow(c.rWide / c.rClose, Math.pow(s, 0.67));
    k = 1 - smoother(seg(T, 0.68, 0.93));
    h = lerp(c.hWide, c.hClose, k);
    target = lerp(c.tWide, c.tClose, k);
  } else {
    phi = ps; r = c.rWide; h = c.hWide; target = c.tWide; k = 0;
  }
  return { phi: (phi * Math.PI) / 180, r, h, target, k, kLook: k };
}
