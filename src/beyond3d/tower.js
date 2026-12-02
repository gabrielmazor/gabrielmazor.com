// Procedural Beyond Tower: a rounded-square shaft that tapers, twists slightly and
// has one corner cut back more and more with height. Units: metres, y up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp, smoother } from './timeline.js';

export const FLOORS = 72, FH = 4.0, TOTAL_WINDOWS = 8003;
export const TOWER_H = FLOORS * FH; // 288 m of floors, crown on top
export const HERO_FLOOR = 38;
const BAY = 1.44; // target bay width
const RING = 160; // points per footprint ring

// footprint at height fraction f (0 bottom, 1 top), counter-clockwise seen from above
export function footprint(f, n = RING) {
  const a = lerp(21.5, 18.8, f);
  const p = 6;
  const twist = (f * 11 * Math.PI) / 180;
  const cut = smoother((f - 0.28) / 0.68) * 11; // north-east corner cut back with height
  const corner = a / Math.pow(2 * Math.pow(Math.SQRT1_2, p), 1 / p);
  const lim = corner - cut;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const rr = a / Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), 1 / p);
    let x = rr * c, z = rr * s;
    const d = (x - z) * Math.SQRT1_2; // toward north-east (+x, -z)
    if (d > lim) { x -= (d - lim) * Math.SQRT1_2; z += (d - lim) * Math.SQRT1_2; }
    const ct = Math.cos(twist), st = Math.sin(twist);
    pts.push(new THREE.Vector2(x * ct - z * st, x * st + z * ct));
  }
  return pts;
}

// bays per floor so that the whole tower has exactly TOTAL_WINDOWS
function perimeter(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) L += pts[i].distanceTo(pts[(i + 1) % pts.length]);
  return L;
}
function sampleRing(pts, n) {
  const segs = [], N = pts.length;
  let L = 0;
  for (let i = 0; i < N; i++) { const l = pts[i].distanceTo(pts[(i + 1) % N]); segs.push(l); L += l; }
  const out = [];
  let j = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const target = ((k + 0.5) / n) * L;
    while (acc + segs[j] < target) { acc += segs[j]; j = (j + 1) % N; }
    const a = pts[j], b = pts[(j + 1) % N], u = (target - acc) / segs[j];
    const tx = (b.x - a.x) / segs[j], tz = (b.y - a.y) / segs[j];
    out.push({ x: lerp(a.x, b.x, u), z: lerp(a.y, b.y, u), tx, tz, w: L / n });
  }
  return out;
}

export function windowLayout() {
  const rings = [], counts = [];
  for (let k = 0; k < FLOORS; k++) {
    const pts = footprint((k + 0.5) / FLOORS);
    rings.push(pts);
    counts.push(Math.round(perimeter(pts) / BAY));
  }
  let diff = TOTAL_WINDOWS - counts.reduce((a, b) => a + b, 0), k = 0;
  while (diff !== 0) { counts[k % FLOORS] += Math.sign(diff); diff -= Math.sign(diff); k += 7; }
  const wins = [];
  rings.forEach((pts, floor) => {
    sampleRing(pts, counts[floor]).forEach((s, i) => {
      wins.push({ floor, i, x: s.x, z: s.z, nx: s.tz, nz: -s.tx, tx: s.tx, tz: s.tz, w: s.w, y: floor * FH + FH / 2 });
    });
  });
  return wins;
}

// solid shaft behind the windows (casts the shadow), plus the crown
export function shaftGeometry() {
  const inset = 1.9, rows = [];
  for (let k = 0; k <= FLOORS; k++) {
    const f = k / FLOORS;
    rows.push(footprint(f).map((p) => { const l = p.length(); return p.clone().multiplyScalar((l - inset) / l); }));
  }
  const pos = [], idx = [];
  rows.forEach((pts, k) => pts.forEach((p) => pos.push(p.x, k * FH, p.y)));
  const N = RING;
  for (let k = 0; k < FLOORS; k++) for (let i = 0; i < N; i++) {
    const a = k * N + i, b = k * N + ((i + 1) % N), c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function crownGeometry() {
  const top = footprint(1);
  const shape = new THREE.Shape(top.map((p) => new THREE.Vector2(p.x, -p.y)));
  const parts = [];
  // a glass-fin parapet: the facade continues 14 m above the roof, closed by a lid
  const ring = new THREE.ExtrudeGeometry(shape, { depth: 14, bevelEnabled: false, curveSegments: 1 });
  ring.rotateX(-Math.PI / 2); ring.translate(0, TOWER_H, 0);
  parts.push(ring);
  const lid = new THREE.ExtrudeGeometry(new THREE.Shape(top.map((p) => new THREE.Vector2(p.x * 0.9, -p.y * 0.9))), { depth: 3, bevelEnabled: false });
  lid.rotateX(-Math.PI / 2); lid.translate(0, TOWER_H + 14, 0);
  parts.push(lid);
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

/* ---------- window module, in metres, centred on the bay, +z out of the façade ---------- */
// part: 0 frame, 2 spandrel, 3 interior, 4 blind (scales from the top), 5 blind bar (slides)
export const MOD = { W: BAY, top: 1.92, sill: -1.08, glassZ: -0.08, blindZ: -0.26 };
function tag(g, part) {
  const n = g.attributes.position.count;
  g.setAttribute('part', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1));
  return g.index ? g.toNonIndexed() : g;
}
function box(x0, x1, y0, y1, z0, z1, part) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return tag(g, part);
}
function quad(x0, x1, y0, y1, z, part, rotX = 0) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  if (rotX) g.rotateX(rotX);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, z);
  return tag(g, part);
}
function side(x, part) {
  const g = new THREE.PlaneGeometry(1.7, FH);
  g.rotateY(Math.PI / 2); g.translate(x, 0, -0.85);
  return tag(g, part);
}
export function moduleGeometry() {
  const W = MOD.W, h = W / 2, m = 0.06, H = FH / 2;
  const parts = [
    box(-h, -h + m, -H, H, -0.05, 0.2, 0),            // mullion (the neighbour's covers the right edge)
    box(-h, h, -H, -H + 0.12, -0.05, 0.14, 0),         // slab edge
    quad(-h + m, h, -H + 0.12, MOD.sill, -0.03, 2),    // spandrel panel
    box(-h + m, h, MOD.sill - 0.03, MOD.sill, -0.3, -0.02, 0), // sill
    quad(-h - 0.12, h + 0.12, -H, H, -1.7, 3),         // room, back (overlaps its neighbours on curves)
    side(-h + 0.001, 3),                                // room, left wall (the neighbour's closes the right)
    quad(-h, h, -0.85, 0.85, 0, 3, -Math.PI / 2).translate(0, MOD.sill, -0.85), // room, floor
    quad(-h, h, -0.85, 0.85, 0, 3, Math.PI / 2).translate(0, H, -0.85),         // room, ceiling
    box(-h + m, h, MOD.top - 0.02, H, -0.36, -0.1, 0), // blind cassette
    quad(-h + m + 0.04, h - 0.04, MOD.sill + 0.04, MOD.top, MOD.blindZ, 4), // blind fabric, fully down
    box(-h + m + 0.04, h - 0.04, MOD.sill + 0.02, MOD.sill + 0.08, MOD.blindZ - 0.03, MOD.blindZ + 0.03, 5),
  ];
  return mergeGeometries(parts);
}
export function glassGeometry() {
  const h = MOD.W / 2;
  return quad(-h + 0.06, h, MOD.sill, MOD.top + 0.06, MOD.glassZ, 1);
}

// placement matrix for a window: x along the façade, y up, z out
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3();
export function windowMatrix(w, out = new THREE.Matrix4()) {
  _x.set(-w.tx, 0, -w.tz); _z.set(w.nx, 0, w.nz);
  out.makeBasis(_x.multiplyScalar(w.w / MOD.W), _y, _z);
  out.setPosition(w.x, w.y, w.z);
  return out;
}
export { _m };
