// Clay city around the tower: a seeded scatter of blocks, a few taller neighbours,
// the podium and the ground. Heights stay under the camera's path.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// keeps buildings out of the camera's way: path = camera positions sampled over the loop
function clearance(path) {
  const wide = path[0];
  return (x, z, rad) => {
    let h = Infinity;
    // the opening shot looks over the city: keep its foreground low
    const dw = Math.hypot(x - wide.x, z - wide.z) - rad;
    if (dw < 320) h = Math.min(h, 10 + dw * 0.12);
    for (const c of path) {
      const d = Math.hypot(x - c.x, z - c.z) - rad;
      if (d < 18) return -1;                       // the camera flies here: no building
      if (d < 90) h = Math.min(h, c.y - 26 + d * 0.35); // nearby: stay well under the lens
    }
    return h;
  };
}

export function buildCity(path) {
  const rand = rng(1127);
  const clear = clearance(path);
  const blocks = [];
  const add = (x, z, w, d, h, rot = 0, round = false) => {
    const g = round ? new THREE.CylinderGeometry(w / 2, w / 2, h, 28) : new THREE.BoxGeometry(w, h, d);
    g.rotateY(rot); g.translate(x, h / 2, z);
    blocks.push(g.index ? g.toNonIndexed() : g);
  };
  const tooClose = (x, z, rad) => {
    if (Math.hypot(x - 8, z - 18) < 78 + rad) return true; // podium and plaza
    return false;
  };

  // taller neighbours, placed like a real skyline: a cluster to the south-west, two to the east
  const LAND = [
    [-150, 60, 34, 24, 1, -0.3, false], [-128, 92, 22, 22, 0.86, -0.3, false], [-180, 30, 26, 20, 0.7, -0.3, false],
    [170, -40, 26, 26, 1, 0.2, true], [196, -10, 22, 30, 0.78, 0.2, false], [120, 170, 30, 22, 0.7, 0.5, false],
    [-60, -190, 40, 18, 0.6, 0.1, false], [60, -150, 22, 22, 0.66, 0, true],
  ];
  LAND.forEach(([x, z, w, d, k, rot, round]) => {
    const cap = clear(x, z, Math.max(w, d) / 2);
    if (cap < 30) return;
    add(x, z, w, d, Math.min(150 * k, cap), rot, round);
  });

  // low city grid: rotated blocks on a loose street grid, denser near the tower
  for (let i = 0; i < 520; i++) {
    const ang = rand() * Math.PI * 2;
    const r = 70 + Math.pow(rand(), 0.75) * 520;
    const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
    const w = 12 + rand() * 26, d = 10 + rand() * 22;
    if (tooClose(x, z, Math.max(w, d) / 2)) continue;
    const near = 1 - Math.min(1, r / 600);
    let h = 8 + rand() * 24 + Math.pow(rand(), 4) * 50 * near;
    const cap = clear(x, z, Math.max(w, d) / 2);
    if (cap < 6) continue;
    h = Math.min(h, cap);
    const rot = 0.32 + (rand() < 0.5 ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.08;
    add(x, z, w, d, h, rot);
  }

  // podium: stacked elliptical drums wrapping the tower's base, slightly south
  const podium = [];
  const drum = (rx, rz, y0, h, cx = 8, cz = 14) => {
    const g = new THREE.CylinderGeometry(1, 1, h, 64);
    g.scale(rx, 1, rz); g.translate(cx, y0 + h / 2, cz);
    podium.push(g.toNonIndexed());
  };
  drum(58, 40, 0, 7); drum(55, 37.5, 7, 1.2); drum(54, 37, 8.2, 6); drum(51, 35, 14.2, 1.2); drum(50, 34, 15.4, 5);
  const podiumGlass = [];
  const band = (rx, rz, y0, h) => { const g = new THREE.CylinderGeometry(1, 1, h, 64, 1, true); g.scale(rx, 1, rz); g.translate(8, y0 + h / 2, 14); podiumGlass.push(g.toNonIndexed()); };
  band(55.3, 37.8, 2, 4.4); band(54.3, 37.3, 9.2, 4.2);

  return {
    blocks: mergeGeometries(blocks),
    podium: mergeGeometries(podium),
    podiumGlass: mergeGeometries(podiumGlass),
  };
}
