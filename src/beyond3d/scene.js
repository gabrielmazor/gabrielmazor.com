import * as THREE from 'three';
import { FLOORS, FH, TOWER_H, HERO_FLOOR, MOD, windowLayout, shaftGeometry, crownGeometry, moduleGeometry, glassGeometry, windowMatrix } from './tower.js';
import { buildCity } from './city.js';
import { CAM, cameraAt, sun, moon, blindSun, skyColors, nightness, blindClosure, clamp, lerp, smoother } from './timeline.js';

const SRGB = THREE.SRGBColorSpace;
const CLAY = new THREE.Color('#a39b8f');

// GLSL twin of blindClosure() in timeline.js
const BLIND_GLSL = /* glsl */ `
  uniform vec3 uBlindDir; uniform float uSunAlt; uniform float uGate;
  float blindClosure(vec2 n, float jitter){
    vec2 s = normalize(uBlindDir.xz + 1e-5);
    float facing = clamp(dot(n, s), 0.0, 1.0);
    float low = 1.0 - sin(radians(clamp(uSunAlt, 0.0, 90.0)));
    float glare = facing * (0.4 + 0.6 * low);
    return smoothstep(0.22, 0.7, glare + jitter) * 0.94 * uGate;
  }
`;

const LIGHT_GLSL = /* glsl */ `
  uniform vec3 uSunCol; uniform float uSunI; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uGround; uniform float uNight;
  vec3 skyAt(vec3 d){ float k = smoothstep(-0.05, 0.6, d.y); return mix(uSkyHor, uSkyTop, k); }
  vec3 ambient(vec3 n){ return mix(uGround * 0.55, skyAt(normalize(vec3(n.x, max(n.y, 0.0) + 0.25, n.z))), 0.5 + 0.5 * n.y); }
`;

function windowMaterial() {
  return new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uBlindDir: { value: new THREE.Vector3(0, 1, 0) }, uSunAlt: { value: 30 }, uGate: { value: 1 }, uSunCol: { value: new THREE.Color() }, uSunI: { value: 1 },
      uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uGround: { value: CLAY.clone() }, uNight: { value: 0 },
      uTop: { value: MOD.top }, uSill: { value: MOD.sill },
    }]),
    vertexShader: /* glsl */ `
      ${BLIND_GLSL}
      uniform float uTop, uSill;
      attribute float part; attribute vec4 aData; // jitter, lit, floor fraction, unused
      varying float vPart; varying vec3 vN; varying vec3 vFacade; varying vec4 vData; varying float vClose; varying vec2 vLocal;
      #include <fog_pars_vertex>
      void main(){
        vec3 p = position;
        vec3 facade = normalize(mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));
        float c = blindClosure(facade.xz, (aData.x - 0.5) * 0.12);
        float shown = max(c, 0.012);
        if (part > 3.5 && part < 4.5) p.y = uTop + (p.y - uTop) * shown;           // fabric unrolls from the top
        if (part > 4.5) p.y += (1.0 - shown) * (uTop - uSill - 0.06);               // bottom bar follows it
        vPart = part; vData = aData; vClose = c; vLocal = p.xy;
        vFacade = facade;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_GLSL}
      uniform vec3 uSunDir;
      varying float vPart; varying vec3 vN; varying vec3 vFacade; varying vec4 vData; varying float vClose; varying vec2 vLocal;
      #include <fog_pars_fragment>
      void main(){
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float direct = max(dot(n, uSunDir), 0.0) * uSunI;
        float through = max(dot(vFacade, uSunDir), 0.0) * uSunI * 0.75;       // sun through the glass
        bool lit = vData.y < uNight * 0.3;                                      // rooms switch on one by one
        vec3 warm = vec3(1.0, 0.58, 0.26);
        vec3 col;
        if (vPart < 0.5) {                     // frame: pale anodised aluminium
          vec3 base = vec3(0.34, 0.35, 0.36);
          col = base * (ambient(n) * 0.9 + uSunCol * direct);
        } else if (vPart < 2.5) {              // spandrel: dark glass panel
          vec3 base = vec3(0.10, 0.12, 0.15);
          col = base * (ambient(n) + uSunCol * direct) + skyAt(reflect(vec3(0.0, -0.2, -1.0), n)) * 0.08;
        } else if (vPart < 3.5) {              // the room behind the glass
          // which surface of the room: back wall, ceiling, floor or side wall
          float face = n.y < -0.5 ? 0.75 : (n.y > 0.5 ? 0.3 : (dot(n, vFacade) > 0.7 ? 0.45 : 0.36));
          vec3 base = vec3(0.30, 0.29, 0.27);
          float open = 1.0 - vClose;
          col = base * (ambient(vec3(0.0, 1.0, 0.0)) * 0.18 * (0.6 + face) + uSunCol * through * 0.45 * open * (n.y > 0.5 ? 1.2 : 0.6));
          if (lit) col += warm * face * 1.25;
        } else {                               // blind fabric and bar
          vec3 base = vPart < 4.5 ? vec3(0.86, 0.82, 0.74) : vec3(0.55, 0.54, 0.52);
          col = base * (ambient(vec3(vFacade.x, 0.3, vFacade.z)) * 0.35 + uSunCol * through * 1.1);
          if (lit) col += warm * 0.5 * base;                                      // backlit at night
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function glassMaterial() {
  return new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uSunI: { value: 1 },
      uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uGround: { value: CLAY.clone() }, uNight: { value: 0 },
    }]),
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT_GLSL}
      uniform vec3 uSunDir;
      varying vec3 vN; varying vec3 vW;
      #include <fog_pars_fragment>
      void main(){
        vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float fres = 0.16 + 0.74 * pow(1.0 - ndv, 2.2);
        vec3 r = reflect(-v, n);
        vec3 refl = r.y > 0.0 ? skyAt(r) : mix(uSkyHor, uGround * 0.5, smoothstep(0.0, 0.4, -r.y));
        float spec = pow(max(dot(r, uSunDir), 0.0), 600.0) * uSunI * 3.0;
        vec3 tint = vec3(0.05, 0.08, 0.12);
        vec3 col = tint * 0.6 + refl * fres + uSunCol * spec;
        float a = clamp(0.26 + fres * 0.9 + spec, 0.0, 1.0);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uSkyTop: { value: new THREE.Color() }, uSkyMid: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3() }, uSunI: { value: 1 }, uNight: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonVis: { value: 0 }, uSunAlt: { value: 0 },
    },
    vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSkyTop, uSkyMid, uSkyHor, uSunDir, uMoonDir; uniform float uSunI, uNight, uMoonVis, uSunAlt;
      varying vec3 vD;
      vec3 hash33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      // one star per lucky cell of a 3D grid, placed at a random point, projected onto the sky
      vec3 starLayer(vec3 d, float scale, float density){
        vec3 q = d * scale, base = floor(q), sum = vec3(0.0);
        // look at the neighbouring cells too, so a star near a cell edge is drawn whole
        for (int i = 0; i < 27; i++) {
          vec3 cell = base + vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0;
          vec3 h = hash33(cell);
          if (h.x > density) continue;
          vec3 h2 = hash33(cell + 17.0);
          vec3 sp = normalize(cell + 0.2 + 0.6 * h2) * scale;
          float dist = length(q - sp);
          float size = mix(0.035, 0.11, pow(h.y, 3.0));           // mostly small, a few larger
          if (dist > size * 4.0) continue;
          float aa = max(fwidth(length(q)), 0.004) + 0.02;
          float core = 1.0 - smoothstep(size - aa, size + aa, dist);   // round, soft-edged
          float glow = exp(-dist * dist / (size * size * 6.0)) * 0.25;
          float bright = mix(0.18, 1.0, pow(h.z, 4.0));            // most faint, a few bright
          vec3 tint = mix(vec3(1.0, 0.82, 0.66), vec3(0.72, 0.82, 1.0), h2.x); // warm to blue-white
          tint = mix(vec3(1.0), tint, 0.55 * h2.y);
          sum += tint * (core + glow) * bright;
        }
        return sum;
      }
      void main(){
        vec3 d = normalize(vD);
        float y = d.y;
        vec3 col = mix(uSkyHor, uSkyMid, smoothstep(0.0, 0.22, y));
        col = mix(col, uSkyTop, smoothstep(0.18, 0.75, y));
        if (y < 0.0) col = uSkyHor;
        float s = max(dot(d, uSunDir), 0.0);
        // the sun: a warm halo and a crisp disc, deeper orange near the horizon
        vec3 sunTint = mix(vec3(1.0, 0.55, 0.25), vec3(1.0, 0.9, 0.75), smoothstep(0.0, 20.0, uSunAlt));
        float sunVis = smoothstep(-1.2, 0.6, uSunAlt);
        col += sunTint * (pow(s, 12.0) * 0.35 + pow(s, 900.0) * 1.6) * uSunI;
        col += sunTint * 6.0 * smoothstep(0.99985, 0.99992, s) * sunVis;
        // the moon: a lit sphere, its phase from the real sun direction, with soft grey maria
        float mc = dot(d, uMoonDir);
        if (uMoonVis > 0.0) {
          float R = 0.0105;                                  // angular radius, a touch larger than life
          vec3 off = d - uMoonDir * mc;
          float ru = length(off) / R;
          col += vec3(0.75, 0.82, 1.0) * pow(max(mc, 0.0), 3000.0) * 0.25 * uMoonVis; // halo
          if (ru < 1.05 && mc > 0.0) {
            vec3 ref = abs(uMoonDir.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
            vec3 ex = normalize(cross(ref, uMoonDir)), ey = cross(uMoonDir, ex);
            vec2 u = vec2(dot(off, ex), dot(off, ey)) / R;
            vec3 n = -uMoonDir * sqrt(max(1.0 - dot(u, u), 0.0)) + ex * u.x + ey * u.y;
            vec3 L = normalize(-uMoonDir * 0.5 + ex * 0.78 + ey * 0.32); // a bright waxing gibbous
            float lit = smoothstep(-0.08, 0.15, dot(n, L));
            float maria = 1.0 - 0.22 * (smoothstep(0.42, 0.1, length(u - vec2(-0.25, 0.2))) + smoothstep(0.32, 0.05, length(u - vec2(0.3, 0.05))) + smoothstep(0.28, 0.05, length(u - vec2(0.05, -0.38))));
            float edge = 1.0 - smoothstep(0.96, 1.02, ru);
            vec3 moonCol = vec3(0.98, 0.96, 0.9) * maria * (0.06 + 1.25 * lit);
            col = mix(col, moonCol, edge * uMoonVis);
          }
        }
        // a few stars at night
        float fade = smoothstep(0.06, 0.45, y) * uNight;
        if (fade > 0.0) col += (starLayer(d, 70.0, 0.028) * 1.3 + starLayer(d, 160.0, 0.032) * 0.8) * fade;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// clay with warm window dots that switch on at night
function clayMaterial(color, nightU) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = nightU;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight; varying vec3 vWP; varying vec3 vWN;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.01 && abs(vWN.y) < 0.5 && vWP.y > 2.5) {
          vec2 a = vec2(dot(vWP.xz, normalize(vec2(-vWN.z, vWN.x))), vWP.y);
          vec2 cell = floor(a / vec2(2.6, 3.4)); vec2 f = fract(a / vec2(2.6, 3.4));
          float win = step(0.35, f.x) * step(f.x, 0.65) * step(0.4, f.y) * step(f.y, 0.7);
          float on = step(h21(cell + floor(vWP.xz * 0.05)), uNight * 0.16);
          totalEmissiveRadiance += vec3(1.0, 0.7, 0.4) * win * on * 0.9;
        }`);
  };
  return m;
}

export function createScene(canvas, { lowPower = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.0011);
  const camera = new THREE.PerspectiveCamera(32, 1127 / 1400, 0.4, 6000);

  /* windows first: the hero window decides where the camera lands */
  const wins = windowLayout();
  const heroCandidates = wins.filter((w) => w.floor === HERO_FLOOR);
  const hero = heroCandidates.reduce((best, w) => (-w.nx > -best.nx ? w : best));
  const heroIndex = wins.indexOf(hero);
  CAM.hClose = hero.y + 0.6; CAM.tClose = hero.y + 0.3;
  // close up, the camera orbits the window itself
  CAM.center = { x: hero.x, z: hero.z };
  CAM.rClose = 13;
  CAM.phiClose = (Math.atan2(hero.nx, -hero.nz) * 180) / Math.PI + 360;
  CAM.hero = hero;

  const pose = (T) => {
    const c = cameraAt(T);
    const k = c.k;
    const cx = CAM.center.x * k, cz = CAM.center.z * k;
    return {
      pos: new THREE.Vector3(cx + Math.sin(c.phi) * c.r, c.h, cz - Math.cos(c.phi) * c.r),
      look: new THREE.Vector3(lerp(0, hero.x, c.kLook), c.target, lerp(0, hero.z, c.kLook)),
      r: c.r,
    };
  };
  const path = [];
  for (let i = 0; i <= 600; i++) { const p = pose(i / 600).pos; path.push({ x: p.x, z: p.z, y: p.y }); }

  const nightU = { value: 0 };
  const city = buildCity(path);
  const clay = clayMaterial(CLAY, nightU);
  const cityMesh = new THREE.Mesh(city.blocks, clay);
  cityMesh.castShadow = cityMesh.receiveShadow = true;
  const podium = new THREE.Mesh(city.podium, clayMaterial(new THREE.Color('#b0a89b'), nightU));
  podium.castShadow = podium.receiveShadow = true;
  const podiumGlass = new THREE.Mesh(city.podiumGlass, new THREE.MeshStandardMaterial({ color: '#2a3340', roughness: 0.25, metalness: 0.4, emissive: '#ffb36b', emissiveIntensity: 0 }));
  scene.add(cityMesh, podium, podiumGlass);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(2600, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#9c958a', roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  const shaft = new THREE.Mesh(shaftGeometry(), new THREE.MeshStandardMaterial({ color: '#1a1f27', roughness: 0.6 }));
  shaft.castShadow = true;
  const crown = new THREE.Mesh(crownGeometry(), new THREE.MeshStandardMaterial({ color: '#c2bcb2', roughness: 0.8 }));
  crown.castShadow = true;
  scene.add(shaft, crown);

  const winMat = windowMaterial(), glassMat = glassMaterial();
  const modules = new THREE.InstancedMesh(moduleGeometry(), winMat, wins.length);
  const glass = new THREE.InstancedMesh(glassGeometry(), glassMat, wins.length);
  const data = new Float32Array(wins.length * 4);
  const mtx = new THREE.Matrix4();
  let seed = 7;
  const r01 = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  wins.forEach((w, i) => {
    windowMatrix(w, mtx);
    modules.setMatrixAt(i, mtx); glass.setMatrixAt(i, mtx);
    w.jitter = (r01() - 0.5) * 0.12;
    data.set([w.jitter / 0.12 + 0.5, r01(), w.floor / FLOORS, 0], i * 4);
  });
  // the hero room is always among the first to light up
  data[heroIndex * 4 + 1] = 0.02;
  const aData = new THREE.InstancedBufferAttribute(data, 4);
  modules.geometry.setAttribute('aData', aData);
  glass.geometry.setAttribute('aData', aData);
  modules.frustumCulled = glass.frustumCulled = false;
  glass.renderOrder = 2;
  scene.add(modules, glass);

  const skyMat = skyMaterial();
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), skyMat);
  skyMesh.frustumCulled = false; skyMesh.renderOrder = -1;
  scene.add(skyMesh);

  const sunLight = new THREE.DirectionalLight(0xffffff, 3);
  sunLight.castShadow = true;
  const sm = lowPower ? 1024 : 2048;
  sunLight.shadow.mapSize.set(sm, sm);
  sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.6; sunLight.shadow.radius = 3;
  scene.add(sunLight, sunLight.target);
  const hemi = new THREE.HemisphereLight(0xbfd6ff, 0x8a7f70, 1.0);
  scene.add(hemi);

  const tmpC = new THREE.Color(), sunCol = new THREE.Color(), dir = new THREE.Vector3();
  const lightCols = { low: new THREE.Color('#ffb070'), high: new THREE.Color('#fff3e2'), moon: new THREE.Color('#9fb6e8') };

  function setTime(T) {
    const s = sun(T);
    const night = nightness(T);
    const [top, mid, hor] = skyColors(T);
    const sunUp = clamp(s.altDeg / 6 + 0.5) ; // fades across the horizon
    const sunI = smoother(sunUp);
    const mo = moon(T);
    const moonI = smoother(clamp((night - 0.5) * 2)) * 0.35 * (0.4 + 0.6 * mo.vis);
    const moonLight = new THREE.Vector3(mo.dir[0], Math.max(mo.dir[1], 0.45), mo.dir[2]).normalize();

    dir.set(...s.dir);
    sunCol.copy(lightCols.low).lerp(lightCols.high, smoother(s.altDeg / 35));
    const useMoon = sunI < 0.02;
    const ldir = useMoon ? moonLight : dir;
    const lcol = useMoon ? lightCols.moon : sunCol;
    const li = useMoon ? moonI : sunI * 3.2;

    sunLight.color.copy(lcol); sunLight.intensity = li;
    const p = pose(T);
    const span = clamp(p.r * 0.75, 28, 420);
    const sc = sunLight.shadow.camera;
    sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 2400; sc.updateProjectionMatrix();
    sunLight.target.position.copy(p.look);
    sunLight.position.copy(p.look).addScaledVector(ldir, 1000);

    tmpC.setRGB(...top, SRGB); skyMat.uniforms.uSkyTop.value.copy(tmpC);
    skyMat.uniforms.uSkyMid.value.setRGB(...mid, SRGB);
    skyMat.uniforms.uSkyHor.value.setRGB(...hor, SRGB);
    skyMat.uniforms.uSunDir.value.copy(dir); skyMat.uniforms.uSunI.value = sunI; skyMat.uniforms.uNight.value = night;
    skyMat.uniforms.uMoonDir.value.set(...mo.dir); skyMat.uniforms.uMoonVis.value = mo.vis; skyMat.uniforms.uSunAlt.value = s.altDeg;
    scene.fog.color.setRGB(...hor, SRGB);
    scene.fog.density = lerp(0.0011, 0.0008, night);

    hemi.color.setRGB(...mid, SRGB).lerp(new THREE.Color(1, 1, 1), 0.25);
    hemi.groundColor.copy(CLAY).multiplyScalar(lerp(0.6, 0.15, night));
    hemi.intensity = lerp(1.15, 0.35, night);

    for (const m of [winMat, glassMat]) {
      const u = m.uniforms;
      u.uSunDir.value.copy(ldir); u.uSunCol.value.copy(lcol); u.uSunI.value = useMoon ? moonI * 0.3 : sunI;
      u.uSkyTop.value.setRGB(...mid, SRGB); u.uSkyHor.value.setRGB(...hor, SRGB); u.uNight.value = night;
      u.uGround.value.copy(CLAY).multiplyScalar(lerp(1, 0.2, night));
    }
    // blinds follow the glare rule (same inputs as counts()); lighting follows the real sun
    const bs = blindSun(T);
    winMat.uniforms.uBlindDir.value.set(...bs.dir);
    winMat.uniforms.uSunAlt.value = bs.altDeg;
    winMat.uniforms.uGate.value = bs.gate;
    winMat.uniforms.uSunDir.value.copy(dir);
    winMat.uniforms.uSunI.value = useMoon ? 0 : sunI;
    nightU.value = night;
    podiumGlass.material.emissiveIntensity = night * 0.6;

    camera.position.copy(p.pos);
    camera.lookAt(p.look);
    return { s, night, p };
  }

  // readout: count every window with the same rule the shader uses
  function counts(T) {
    const bs = blindSun(T);
    let open = 0, partial = 0, closed = 0;
    for (const w of wins) {
      const c = blindClosure(w.nx, w.nz, bs, w.jitter);
      if (c < 0.06) open++; else if (c > 0.8) closed++; else partial++;
    }
    return { open, partial, closed, hero: blindClosure(hero.nx, hero.nz, bs, hero.jitter) };
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  const heroPoint = new THREE.Vector3(hero.x + hero.nx * 0.2, hero.y + 1.2, hero.z + hero.nz * 0.2);
  function heroScreen() {
    const v = heroPoint.clone().project(camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, visible: v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2 };
  }

  return {
    setTime, counts, resize, heroScreen, hero, total: wins.length,
    render: () => renderer.render(scene, camera),
    compile: () => (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve()),
    dispose: () => renderer.dispose(),
    gl: renderer,
    meshes: { modules, glass, shaft, crown, cityMesh, podium, ground, skyMesh },
  };
}

export { TOWER_H, FH };
