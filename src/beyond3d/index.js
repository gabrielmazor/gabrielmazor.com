// Beyond Tower, live: mounts a WebGL scene over the illustration and plays a 30 s day.
// Plays when the figure is in view, scrolling nudges it faster (up to 2x), the timeline scrubs it.
import { createScene } from './scene.js';
import { LOOP_SECONDS, SUNRISE_T, clockText, clamp, sun as sunAt, CAM } from './timeline.js';

const CHAPTERS = [
  [0.04, 'Sunrise'], [0.4, 'Window'], [0.6, 'Sunset'], [0.8, 'Night'],
];
const fmt = (n) => n.toLocaleString('en-US');

function supported() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

function mount(figure) {
  if (!figure || figure.classList.contains('is-3d') || !supported()) return false;
  const stage = figure.querySelector('.sky__stage');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  const frozen = params.has('beyondT') ? clamp(parseFloat(params.get('beyondT')) || 0, 0, 0.9999) : null;

  const canvas = document.createElement('canvas');
  canvas.className = 'sky__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  stage.appendChild(canvas);

  let view;
  performance.mark('b3d:start');
  try { view = createScene(canvas, { lowPower: Math.min(screen.width, screen.height) < 700 }); }
  catch (e) { canvas.remove(); console.warn('Beyond 3D unavailable', e); return false; }

  // hero window label
  const tag = document.createElement('div');
  tag.className = 'sky__tag';
  tag.setAttribute('aria-hidden', 'true');
  tag.innerHTML = '<span>Floor 38 · west</span><b>Open</b>';
  stage.appendChild(tag);
  const tagVal = tag.querySelector('b');

  // timeline: play/pause, scrubber with chapters, clock
  const bar = document.createElement('div');
  bar.className = 'sky__timeline';
  bar.innerHTML = `
    <button class="sky__play" type="button" aria-label="Pause"><svg viewBox="0 0 16 16" aria-hidden="true"><path class="i-pause" d="M4 3h3v10H4zM9 3h3v10H9z"/><path class="i-play" d="M4.5 2.5l9 5.5-9 5.5z"/></svg></button>
    <div class="sky__track">
      <input class="sky__range" type="range" min="0" max="1000" step="1" value="0" aria-label="Time of day in the simulation">
      <div class="sky__fill" aria-hidden="true"></div>
      <ol class="sky__chapters" aria-hidden="true">${CHAPTERS.map(([t, n]) => `<li style="--at:${t}"><span>${n}</span></li>`).join('')}</ol>
    </div>`;
  stage.after(bar);
  const btn = bar.querySelector('.sky__play'), range = bar.querySelector('.sky__range');

  const r = Object.fromEntries([...figure.querySelectorAll('[data-r]')].map((el) => [el.dataset.r, el]));
  const barEl = Object.fromEntries([...figure.querySelectorAll('[data-bar]')].map((el) => [el.dataset.bar, el]));

  let T = frozen ?? (reduce ? 0.5 : SUNRISE_T + 0.005); // first look: sunrise, wide
  let wanted = !reduce && frozen === null; // the visitor's play/pause choice
  let inView = false, dragging = false, boost = 1, scrollV = 0, lastY = window.scrollY, last = 0, dirty = true, raf = 0;
  const shown = {};
  const put = (el, v) => { if (el && shown[el.dataset.r || el.dataset.bar] !== v) { shown[el.dataset.r || el.dataset.bar] = v; return true; } return false; };

  function draw() {
    const { s } = view.setTime(T);
    view.render();
    const c = view.counts(T);
    const tt = clockText(T);
    if (put(r.time, tt)) r.time.textContent = tt;
    const alt = s.altDeg > 0 ? s.altDeg.toFixed(1) + '°' : '–';
    if (put(r.alt, alt)) r.alt.textContent = alt;
    const az = s.altDeg > -6 ? Math.round(s.azDeg) + '°' : '–';
    if (put(r.az, az)) r.az.textContent = az;
    for (const k of ['open', 'partial', 'closed']) {
      if (put(r[k], c[k])) r[k].textContent = fmt(c[k]);
      barEl[k].style.width = ((c[k] / view.total) * 100).toFixed(2) + '%';
    }
    // hero label follows the window on screen while the camera is close
    const k = clamp((T - 0.36) / 0.04) * clamp((0.72 - T) / 0.04);
    const hs = view.heroScreen();
    tag.style.opacity = hs.visible ? k.toFixed(3) : 0;
    if (k > 0) {
      const px = hs.x * stage.clientWidth, py = hs.y * stage.clientHeight;
      const flip = px + tag.offsetWidth + 30 > stage.clientWidth; // keep the card inside the frame
      tag.classList.toggle('is-left', flip);
      tag.style.transform = `translate(${(flip ? px - tag.offsetWidth - 36 : px).toFixed(1)}px, ${py.toFixed(1)}px)`;
      const pct = Math.round(c.hero * 100);
      tagVal.textContent = pct < 3 ? 'Blind open' : `Blind ${pct}% down`;
    }
    if (!dragging) range.value = Math.round(T * 1000);
    bar.style.setProperty('--t', T.toFixed(4));
    range.setAttribute('aria-valuetext', `${tt}, ${fmt(c.closed)} blinds closed, ${fmt(c.partial)} partly closed`);
    dirty = false;
  }

  const playing = () => wanted && inView && !dragging && !document.hidden;
  let ready = false; // first frame waits for the shaders, compiled in parallel
  function frame(now) {
    raf = 0;
    if (!ready) return;
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
    last = now;
    if (playing()) {
      // scrolling nudges the day forward, up to twice the speed, and settles back smoothly
      const y = window.scrollY;
      scrollV = dt > 0 ? Math.abs(y - lastY) / dt : 0;
      lastY = y;
      const target = 1 + clamp(scrollV / 1500);
      boost += (target - boost) * (1 - Math.exp(-dt / (target > boost ? 0.15 : 0.6)));
      T = (T + (dt / LOOP_SECONDS) * boost) % 1;
      dirty = true;
    }
    if (dirty) draw();
    if (playing()) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function setWanted(v) {
    wanted = v;
    btn.setAttribute('aria-label', v ? 'Pause' : 'Play');
    bar.classList.toggle('is-paused', !v);
    lastY = window.scrollY;
    kick();
  }
  btn.addEventListener('click', () => setWanted(!wanted));
  range.addEventListener('input', () => { T = range.value / 1000; dirty = true; kick(); });
  range.addEventListener('pointerdown', () => { dragging = true; bar.classList.add('is-dragging'); });
  const release = () => { if (!dragging) return; dragging = false; bar.classList.remove('is-dragging'); lastY = window.scrollY; kick(); };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  document.addEventListener('visibilitychange', kick);

  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    lastY = window.scrollY;
    kick();
  }, { threshold: 0.35 }).observe(stage);

  const ro = new ResizeObserver(() => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    view.resize(w, h); dirty = true; kick();
  });
  ro.observe(stage);

  performance.mark('b3d:scene');
  setWanted(wanted);
  view.resize(stage.clientWidth, stage.clientHeight);
  view.setTime(T);
  const start = () => {
    ready = true; draw();
    performance.mark('b3d:first-frame');
    requestAnimationFrame(() => figure.classList.add('is-3d'));
    kick();
  };
  // compile shaders without blocking scrolling, then draw in a fresh task
  setTimeout(() => view.compile().then(() => setTimeout(start), start), 0);

  // test hook
  window.__beyond = { view, redraw: () => { dirty = true; kick(); }, get T() { return T; }, set T(v) { T = v; dirty = true; kick(); }, get boost() { return boost; }, CAM, sun: sunAt };
  return true;
}

window.Beyond3D = { mount };
