// gabrielmazor.com
(() => {
  const root = document.documentElement;
  const motion = root.classList.contains('motion');
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ---------- Split text into masked words / letters ---------- */
  function splitWords(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/([ \t\n\r]+)/).forEach((part) => {
            if (!part) return;
            if (/^[ \t\n\r]+$/.test(part)) { frag.append(' '); return; }
            const w = document.createElement('span');
            w.className = 'w';
            const inner = document.createElement('span');
            inner.textContent = part;
            inner.style.setProperty('--i', i++);
            w.append(inner);
            frag.append(w);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) walk(child);
      });
    };
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    const first = el.firstChild, last = el.lastChild;
    if (first && first.nodeType === 3) first.textContent = first.textContent.replace(/^[ \t\n\r]+/, '');
    if (last && last.nodeType === 3) last.textContent = last.textContent.replace(/[ \t\n\r]+$/, '');
    walk(el);
  }

  function splitLetters(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          [...child.textContent].forEach((ch) => {
            const s = document.createElement('span');
            s.className = 'l';
            s.textContent = ch;
            s.style.setProperty('--i', i++);
            frag.append(s);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) walk(child);
      });
    };
    walk(el);
  }

  if (motion) {
    document.querySelectorAll('[data-split]').forEach(splitWords);
    document.querySelectorAll('[data-letters]').forEach(splitLetters);
  }

  /* ---------- Hero intro ---------- */
  const hero = document.querySelector('.hero');
  const introDelay = { 0: 0, 3: 420, 4: 520, 5: 680 };
  document.querySelectorAll('[data-intro]').forEach((el) => el.style.setProperty('--d', introDelay[el.dataset.intro] ?? 0));
  const heroTitle = hero.querySelector('[data-split]');
  if (heroTitle) heroTitle.style.setProperty('--base', '120ms');

  function countUp(el) {
    const end = +el.dataset.count;
    const dur = 1400;
    const t0 = performance.now();
    const tick = (t) => {
      const k = clamp((t - t0) / dur);
      el.textContent = Math.round(end * (1 - Math.pow(1 - k, 4)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function startIntro() {
    hero.classList.add('is-loaded');
    document.body.classList.add('is-loaded');
    if (heroTitle) heroTitle.classList.add('is-in');
    if (motion) {
      document.querySelectorAll('[data-count]').forEach((el) => {
        el.textContent = '0';
        setTimeout(() => countUp(el), 700);
      });
    }
  }
  if (motion && document.fonts && document.fonts.ready) {
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 700))]).then(() => requestAnimationFrame(startIntro));
  } else startIntro();

  /* ---------- Scroll reveals ---------- */
  const gaps = [0, 90, 170, 240, 300, 350, 390, 420];
  if (motion && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      const batch = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      batch.forEach((entry, idx) => {
        const el = entry.target;
        io.unobserve(el);
        const delay = gaps[Math.min(idx, gaps.length - 1)];
        el.style.setProperty('--delay', delay + 'ms');
        el.style.setProperty('--base', delay + 'ms');
        let last = delay;
        if (el.dataset.reveal === 'stagger') {
          [...el.children].forEach((c, i) => {
            const d = delay + gaps[Math.min(i, gaps.length - 1)];
            c.style.setProperty('--i', d);
            last = d;
          });
        }
        el.classList.add('is-in');
        // hand the element back to its normal hover states once it has landed
        if (el.hasAttribute('data-reveal')) {
          setTimeout(() => { el.removeAttribute('data-reveal'); el.classList.remove('is-in'); }, last + 1100);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

    document.querySelectorAll('[data-reveal], [data-split]:not(.hero__title), [data-letters]').forEach((el) => io.observe(el));
  }

  /* ---------- Nav: border + active section indicator ---------- */
  const nav = document.querySelector('.nav');
  const links = [...document.querySelectorAll('.nav__links a')];
  const indicator = document.querySelector('.nav__indicator');
  function moveIndicator(link) {
    links.forEach((l) => l.classList.toggle('is-active', l === link));
    if (!indicator) return;
    if (!link) { indicator.style.opacity = 0; return; }
    indicator.style.opacity = 1;
    indicator.style.transform = `translateX(${link.offsetLeft}px) scaleX(${link.offsetWidth})`;
  }
  if ('IntersectionObserver' in window) {
    const sectionIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) moveIndicator(links.find((l) => l.hash === '#' + e.target.id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main section[id]').forEach((s) => sectionIO.observe(s));
  }

  /* ---------- Beyond Tower: sun + blinds ---------- */
  const sky = document.querySelector('.sky');
  const svgNS = 'http://www.w3.org/2000/svg';
  const sun = sky && sky.querySelector('.sky__sun');
  const ray = sky && sky.querySelector('.sky__ray');
  const readout = sky ? Object.fromEntries([...sky.querySelectorAll('[data-r]')].map((el) => [el.dataset.r, el])) : {};
  const blindsE = [];
  const blindsW = [];
  const ROWS = 24, TOP = 70, BOTTOM = 396;
  const rowH = (BOTTOM - TOP) / ROWS;
  if (sky) {
    const gE = sky.querySelector('.sky__blinds--e');
    const gW = sky.querySelector('.sky__blinds--w');
    for (let r = 0; r < ROWS; r++) {
      const y = TOP + r * rowH;
      const k = (400 - y) / 338;
      const xl = 268 + k * 12 + 2;
      const xr = 332 - k * 12 - 2;
      const e = document.createElementNS(svgNS, 'rect');
      e.setAttribute('x', xl.toFixed(1)); e.setAttribute('y', y.toFixed(1));
      e.setAttribute('width', (298 - xl).toFixed(1)); e.setAttribute('opacity', '.55');
      const w = document.createElementNS(svgNS, 'rect');
      w.setAttribute('x', '302'); w.setAttribute('y', y.toFixed(1));
      w.setAttribute('width', (xr - 302).toFixed(1)); w.setAttribute('opacity', '.8');
      gE.append(e); gW.append(w);
      blindsE.push(e); blindsW.push(w);
    }
  }
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  let lastDay = -1;
  function drawSky(day) {
    if (!sky || Math.abs(day - lastDay) < 0.001) return;
    lastDay = day;
    const a = Math.PI * day;
    const sin = Math.sin(a), cos = Math.cos(a);
    const sx = 300 - 260 * cos, sy = 400 - 300 * sin;
    sun.setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);

    const east = Math.max(0, cos), west = Math.max(0, -cos), low = 1 - sin;
    const cE = clamp(0.1 + east * (0.5 + 0.4 * low));
    const cW = clamp(0.1 + west * (0.5 + 0.4 * low));
    const hE = (rowH * 0.82 * cE).toFixed(1), hW = (rowH * 0.82 * cW).toFixed(1);
    blindsE.forEach((b) => b.setAttribute('height', hE));
    blindsW.forEach((b) => b.setAttribute('height', hW));

    const tx = day < 0.5 ? 286 : 314;
    const ty = clamp(sy + 90, 120, 370);
    ray.setAttribute('x1', sx.toFixed(1)); ray.setAttribute('y1', sy.toFixed(1));
    ray.setAttribute('x2', tx); ray.setAttribute('y2', ty.toFixed(1));
    ray.style.opacity = (Math.max(east, west) * 0.7).toFixed(2);

    sky.style.setProperty('--sky-top', rgb(mix([14, 17, 25], [18, 30, 44], sin)));
    sky.style.setProperty('--sky-bot', rgb(mix([46, 28, 22], [22, 26, 32], sin)));

    const mins = 6 * 60 + Math.round(day * 13 * 60);
    readout.time.textContent = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    readout.az.textContent = Math.round(90 + day * 180) + '°';
    readout.el.textContent = Math.round(sin * 72) + '°';
    readout.bl.textContent = Math.round(Math.max(cE, cW) * 100) + '%';
  }
  drawSky(motion ? 0.08 : 0.3);

  /* ---------- Scroll-linked work, one rAF per frame ---------- */
  const timelines = [...document.querySelectorAll('[data-timeline]')];
  let skyVisible = false;
  if (sky && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { skyVisible = e.isIntersecting; }).observe(sky);
  }
  let ticking = false;
  function onFrame() {
    ticking = false;
    const vh = window.innerHeight;
    nav.classList.toggle('is-scrolled', window.scrollY > 8);
    if (!motion) return;
    if (skyVisible) {
      const r = sky.getBoundingClientRect();
      const p = clamp((vh - r.top) / (vh + r.height));
      drawSky(clamp((p - 0.12) / 0.76));
    }
    timelines.forEach((tl) => {
      const r = tl.getBoundingClientRect();
      const line = vh * 0.62;
      tl.style.setProperty('--progress', clamp((line - r.top) / r.height).toFixed(3));
      tl.querySelectorAll('li').forEach((li) => li.classList.toggle('is-lit', li.getBoundingClientRect().top + 30 < line));
    });
  }
  const requestFrame = () => { if (!ticking) { ticking = true; requestAnimationFrame(onFrame); } };
  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', requestFrame);
  onFrame();

  /* ---------- Pointer micro-interactions (fine pointers only) ---------- */
  if (canHover && motion) {
    // spotlight on cards
    document.querySelectorAll('.spot').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${e.clientX - r.left}px`);
        el.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    });

    // portrait: gentle tilt + sheen
    const photo = document.querySelector('.hero__photo');
    if (photo) {
      photo.addEventListener('pointermove', (e) => {
        const r = photo.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        photo.style.setProperty('--ry', `${((x - 0.5) * 7).toFixed(2)}deg`);
        photo.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
        photo.style.setProperty('--px', `${(x * 100).toFixed(1)}%`);
        photo.style.setProperty('--py', `${(y * 100).toFixed(1)}%`);
      });
      photo.addEventListener('pointerleave', () => {
        photo.style.setProperty('--rx', '0deg');
        photo.style.setProperty('--ry', '0deg');
      });
    }

    // hero glow drifts lazily toward the pointer
    const glow = hero.querySelector('.hero__glow');
    let gx = innerWidth * 0.75, gy = innerHeight * 0.2, tx = gx, ty = gy, running = false;
    const drift = () => {
      gx += (tx - gx) * 0.06; gy += (ty - gy) * 0.06;
      glow.style.transform = `translate3d(${gx.toFixed(1)}px, ${gy.toFixed(1)}px, 0)`;
      if (Math.abs(tx - gx) + Math.abs(ty - gy) > 0.5) requestAnimationFrame(drift); else running = false;
    };
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      tx = e.clientX - r.left; ty = e.clientY - r.top;
      if (!running) { running = true; requestAnimationFrame(drift); }
    });
  }

  /* ---------- Copy email ---------- */
  const status = document.getElementById('copy-status');
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    const label = btn.textContent;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
      } catch {
        window.location.href = 'mailto:' + btn.dataset.copy;
        return;
      }
      btn.textContent = 'Copied ✓';
      btn.classList.add('is-done');
      status.textContent = 'Email address copied';
      setTimeout(() => { btn.textContent = label; btn.classList.remove('is-done'); status.textContent = ''; }, 1800);
    });
  });

  document.getElementById('year').textContent = new Date().getFullYear();
})();
