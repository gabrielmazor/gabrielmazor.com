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

  /* ---------- Beyond Tower: a simulated day over the illustration ---------- */
  const sky = document.querySelector('.sky');
  const svgNS = 'http://www.w3.org/2000/svg';
  const TOTAL = 8003;
  // geometry in the image's own 1127 x 1400 space
  const ARC = { cx: 563, cy: 1150, rx: 640, ry: 1050 };
  const TOWER_X = 565, TOWER_HALF = 70;
  const FLOORS = [{ n: 62, y: 250 }, { n: 38, y: 470 }, { n: 14, y: 680 }];
  let drawSky = () => {};
  if (sky) {
    const $ = (q) => sky.querySelector(q);
    const sun = $('.sky__sun'), trail = $('.sky__trail');
    const imgM = $('.sky__img--morning'), imgE = $('.sky__img--evening');
    const r = Object.fromEntries([...sky.querySelectorAll('[data-r]')].map((el) => [el.dataset.r, el]));
    const bar = Object.fromEntries([...sky.querySelectorAll('[data-bar]')].map((el) => [el.dataset.bar, el]));
    const gCall = $('.sky__callouts'), labelsBox = $('.sky__labels');
    const call = FLOORS.map((f) => {
      const line = document.createElementNS(svgNS, 'line');
      const ring = document.createElementNS(svgNS, 'circle'); ring.setAttribute('r', 11); ring.setAttribute('class', 'ring');
      const dot = document.createElementNS(svgNS, 'circle'); dot.setAttribute('r', 4); dot.setAttribute('class', 'dot');
      gCall.append(line, ring, dot);
      const label = document.createElement('div'); label.className = 'sky__label';
      label.innerHTML = `Floor ${f.n}<b>0%</b>`;
      labelsBox.append(label);
      return { ...f, line, ring, dot, label, val: label.querySelector('b') };
    });
    const stage = $('.sky__stage');
    // sky colours through the day: [day, top, mid, horizon]
    const SKY = [
      [0.00, [16, 24, 44], [52, 62, 92], [214, 128, 78]],
      [0.18, [34, 86, 158], [92, 144, 204], [238, 196, 150]],
      [0.50, [31, 111, 209], [79, 155, 230], [185, 220, 247]],
      [0.82, [36, 84, 152], [104, 136, 190], [244, 178, 118]],
      [1.00, [18, 22, 46], [70, 56, 92], [228, 110, 58]],
    ];
    const skyAt = (day) => {
      let i = 0; while (i < SKY.length - 2 && day > SKY[i + 1][0]) i++;
      const [d0, ...c0] = SKY[i], [d1, ...c1] = SKY[i + 1];
      const t = clamp((day - d0) / (d1 - d0)), e = t * t * (3 - 2 * t);
      return c0.map((c, k) => `rgb(${c.map((v, j) => Math.round(v + (c1[k][j] - v) * e)).join(',')})`);
    };
    const fmt = (n) => n.toLocaleString('en-US');
    const pad = (n) => String(n).padStart(2, '0');
    let last = -1;
    drawSky = (day) => {
      if (Math.abs(day - last) < 0.0015) return;
      last = day;
      const a = Math.PI * day, sin = Math.sin(a), cos = Math.cos(a);
      sun.setAttribute('transform', `translate(${(ARC.cx - ARC.rx * cos).toFixed(1)} ${(ARC.cy - ARC.ry * sin).toFixed(1)})`);
      trail.style.strokeDashoffset = (1 - day).toFixed(4);

      const [top, mid, hor] = skyAt(day);
      stage.style.setProperty('--sky-top', top);
      stage.style.setProperty('--sky-mid', mid);
      stage.style.setProperty('--sky-hor', hor);

      // light: morning image fades out toward noon, evening image fades in after
      imgM.style.opacity = clamp(1 - day / 0.42).toFixed(3);
      imgE.style.opacity = clamp((day - 0.58) / 0.38).toFixed(3);

      // blinds model: low sun on a facing façade closes more blinds
      const exposure = Math.abs(cos), low = 1 - sin;
      const closed = Math.round(TOTAL * clamp(exposure * low * 0.42));
      const partial = Math.min(TOTAL - closed, Math.round(TOTAL * clamp(0.1 + 0.5 * exposure)));
      const open = TOTAL - closed - partial;
      r.open.textContent = fmt(open); r.partial.textContent = fmt(partial); r.closed.textContent = fmt(closed);
      bar.open.style.width = (open / TOTAL * 100).toFixed(2) + '%';
      bar.partial.style.width = (partial / TOTAL * 100).toFixed(2) + '%';
      bar.closed.style.width = (closed / TOTAL * 100).toFixed(2) + '%';

      // day of the presentation: sunrise 06:42, sunset 18:14
      const mins = 6 * 60 + 42 + Math.round(day * (11 * 60 + 32));
      r.time.textContent = `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
      r.alt.textContent = (sin * 50).toFixed(1) + '°';
      r.az.textContent = Math.round(100 + day * 160) + '°';

      // floor callouts sit on the sunlit side of the tower
      const side = day < 0.5 ? -1 : 1;
      const rect = sky.querySelector('.sky__stage').getBoundingClientRect();
      const k = rect.width / 1127;
      const narrow = rect.width < 480;
      call.forEach((c, i) => {
        const hide = narrow && i === 0;
        [c.line, c.ring, c.dot, c.label].forEach((el) => { el.style.display = hide ? 'none' : ''; });
        const x0 = TOWER_X + side * TOWER_HALF * 0.55;
        const x1 = TOWER_X + side * (TOWER_HALF + 150 + i * 10);
        const yl = c.y - 34;
        c.ring.setAttribute('cx', x0); c.ring.setAttribute('cy', c.y);
        c.dot.setAttribute('cx', x0); c.dot.setAttribute('cy', c.y);
        c.line.setAttribute('x1', x0); c.line.setAttribute('y1', c.y);
        c.line.setAttribute('x2', x1); c.line.setAttribute('y2', yl);
        const height = 1 - c.y / 1400; // upper floors see more sky
        const v = Math.round(clamp(0.08 + exposure * (0.45 + 0.35 * low) + (height - 0.5) * 0.5 * exposure) * 100);
        c.val.textContent = v + '%';
        c.label.style.left = (x1 * k) + 'px';
        c.label.style.top = (yl * k) + 'px';
      });
    };
    window.addEventListener('resize', () => { const d = last; last = -1; drawSky(d); });
  }
  drawSky(motion ? 0.06 : 0.28);

  /* ---------- Beyond Tower, live 3D: loads just before the figure scrolls in ---------- */
  if (sky && 'IntersectionObserver' in window) {
    const io3d = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io3d.disconnect();
      const s = document.createElement('script');
      s.src = 'js/beyond3d.js'; s.async = true;
      s.onload = () => { try { if (window.Beyond3D && window.Beyond3D.mount(sky)) { const b = sky.querySelector('.sky__badge'); if (b) b.textContent = '3D model · simulated day'; } } catch (err) { /* keep the illustration */ } };
      document.head.appendChild(s);
    }, { rootMargin: '600px 0px' });
    io3d.observe(sky);
  }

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
    if (skyVisible && !sky.classList.contains('is-3d')) {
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
