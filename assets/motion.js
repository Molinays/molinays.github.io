/* Animazioni del sito: un solo campo di particelle che si smonta e si rimonta
   (nome, simboli dei progetti, cornici), più la coreografia legata allo scorrimento.
   Le forme si dichiarano nell'HTML: <div data-shape="gauge"> è il riquadro in cui
   le particelle si compongono quando è in vista. */
(() => {
  const root = document.documentElement;
  const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const smooth = (from, to, value) => { const t = clamp((value - from) / (to - from)); return t * t * (3 - 2 * t); };
  const motionOff = () => root.classList.contains('motion-off');
  const narrow = matchMedia('(max-width: 900px)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  /* ---------- forme ---------- */

  const ICONS = {
    gauge: 'M4 18.5a9.5 9.5 0 1 1 16 0M12 13.5l5-5M12 13.5h.01M8 18.5h8',
    download: 'M12 3v12M6.5 10l5.500 5.5L17.5 10M4 16.5V20h16v-3.5',
    compress: 'M3.5 3.5l6 6M9.5 4v5.5H4M20.500 3.500l-6 6M14.500 4v5.5H20M3.500 20.500l6-6M4 14.500h5.500V20M20.500 20.500l-6-6M20 14.500h-5.500V20',
    envelope: 'M3 5.5h18v13H3zM3.5 6l8.500 7 8.500-7'
  };

  const masks = new Map();

  // disegna la forma fuori schermo e tiene solo i pixel pieni, ritagliati
  function maskFor(key, anchor) {
    let mask = masks.get(key);
    if (mask) return mask;
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (key.startsWith('text:')) {
      const text = key.slice(5);
      const font = '900 220px Archivo, "Segoe UI Black", sans-serif';
      const prepare = () => {
        g.font = font;
        if ('fontStretch' in g) g.fontStretch = 'expanded';
      };
      prepare();
      canvas.width = Math.ceil(g.measureText(text).width) + 40;
      canvas.height = 320;
      prepare();
      g.fillStyle = '#fff';
      g.textBaseline = 'middle';
      g.fillText(text, 20, 165);
    } else {
      canvas.width = canvas.height = 480;
      g.scale(20, 20);
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = '#fff';
      g.stroke(new Path2D(ICONS[key] || ICONS.gauge));
    }
    const { width, height } = canvas;
    const data = g.getImageData(0, 0, width, height).data;
    let minX = width, minY = height, maxX = 0, maxY = 0, filled = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        if (data[(y * width + x) * 4 + 3] > 128) {
          filled += 4;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    mask = {
      data, width, filled,
      x: minX, y: minY,
      w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY),
      grids: new Map()
    };
    masks.set(key, mask);
    return mask;
  }

  // punti su una griglia regolare, tanti quanti le particelle disponibili
  function pointsFor(mask, wanted) {
    let points = mask.grids.get(wanted);
    if (points) return points;
    const step = Math.max(2, Math.sqrt(mask.filled / wanted));
    points = [];
    for (let y = mask.y; y <= mask.y + mask.h; y += step) {
      for (let x = mask.x; x <= mask.x + mask.w; x += step) {
        if (mask.data[(Math.floor(y) * mask.width + Math.floor(x)) * 4 + 3] > 128) {
          points.push({ u: (x - mask.x) / mask.w, v: (y - mask.y) / mask.h });
        }
      }
    }
    for (let i = points.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [points[i], points[j]] = [points[j], points[i]];
    }
    mask.grids.set(wanted, points);
    return points;
  }

  /* ---------- campo di particelle ---------- */

  const canvas = document.getElementById('field');
  const ctx = canvas ? canvas.getContext('2d') : null;
  const pointer = { x: -1e4, y: -1e4 };
  let particles = [];
  let width = 0;
  let height = 0;
  let count = 0;
  let color = [101, 199, 255];
  let activeKey = '';
  let activeBox = null;

  const rgb = (value) => {
    const hex = String(value).trim().replace('#', '');
    if (!/^[\da-f]{6}$/i.test(hex)) return null;
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  };
  let themeColor = null;
  let baseColor = [101, 199, 255];
  function readColors() {
    baseColor = rgb(getComputedStyle(root).getPropertyValue('--blue2')) || baseColor;
    themeColor = root.dataset.theme ? baseColor : null;
  }

  function makeParticle(i) {
    return {
      x: Math.random() * width, y: Math.random() * height,
      vx: 0, vy: 0,
      hx: Math.random() * width, hy: Math.random() * height,
      k: .010 + Math.random() * .030,
      depth: .15 + Math.random() * .85,
      seed: Math.random() * Math.PI * 2,
      size: (1.2 + Math.random() * 1.4) * (width < 600 ? .72 : 1),
      spark: i % 6 === 0,
      loose: i % 7 === 3
    };
  }

  function resize() {
    if (!ctx) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    width = innerWidth;
    height = innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    count = Math.round(clamp(width * height / 250, 1500, 4400));
    particles = Array.from({ length: count }, (_, i) => makeParticle(i));
    activeKey = '';
  }

  function shapeOf(anchor) {
    const shape = anchor.dataset.shape;
    return shape === 'text' ? `text:${anchor.dataset.text}` : shape;
  }

  // sceglie il riquadro più centrato fra quelli visibili
  function pickAnchor(anchors) {
    let best = null;
    let bestScore = .34;
    for (const anchor of anchors) {
      const rect = anchor.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const visible = Math.max(0, Math.min(rect.bottom, height) - Math.max(rect.top, 0)) / Math.min(rect.height, height);
      const offCenter = Math.abs(rect.top + rect.height / 2 - height / 2) / height;
      const score = visible - offCenter * .45;
      if (score > bestScore) {
        bestScore = score;
        best = { anchor, rect };
      }
    }
    return best;
  }

  function boxFor(anchor, rect, mask) {
    const aspect = mask.w / mask.h;
    const w = Math.min(rect.width, rect.height * aspect);
    const h = w / aspect;
    return { x: rect.left + (rect.width - w) / 2, y: rect.top + (rect.height - h) / 2, w, h };
  }

  // punto sul contorno di un rettangolo, t da 0 a 1
  function onFrame(box, t) {
    const total = 2 * (box.w + box.h);
    let d = t * total;
    if (d < box.w) return [box.x + d, box.y];
    d -= box.w;
    if (d < box.h) return [box.x + box.w, box.y + d];
    d -= box.h;
    if (d < box.w) return [box.x + box.w - d, box.y + box.h];
    return [box.x, box.y + box.h - (d - box.w)];
  }

  function burst(x, y, radius, force) {
    for (const p of particles) {
      const dx = p.x - x, dy = p.y - y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance > radius) continue;
      const push = (1 - distance / radius) * force * (.5 + Math.random());
      p.vx += dx / distance * push;
      p.vy += dy / distance * push;
    }
  }

  let slowFrames = 0;

  function stepField(anchors, dt, scrolled, now) {
    if (!ctx) return;
    const glitched = document.body.classList.contains('is-glitched');
    const picked = glitched ? null : pickAnchor(anchors);
    let key = '';
    let box = null;
    let points = null;
    let hue = null;
    const wanted = Math.round(count * .86 / 100) * 100;

    if (picked) {
      const { anchor, rect } = picked;
      const shape = shapeOf(anchor);
      key = `${anchor.dataset.id}|${shape}`;
      hue = rgb(anchor.dataset.hue || '');
      if (shape === 'frame') {
        const frame = anchor.parentElement.querySelector('[data-frame]') || anchor;
        const r = frame.getBoundingClientRect();
        box = { x: r.left - 16, y: r.top - 16, w: r.width + 32, h: r.height + 32 };
      } else {
        const mask = maskFor(shape, anchor);
        box = boxFor(anchor, rect, mask);
        points = pointsFor(mask, wanted);
      }
    }

    const changed = key !== activeKey;
    // il riquadro si è mosso (scorrimento): le particelle composte lo seguono
    const shiftX = !changed && box && activeBox ? box.x - activeBox.x : 0;
    const shiftY = !changed && box && activeBox ? box.y - activeBox.y : 0;
    activeKey = key;
    activeBox = box;

    const target = themeColor || hue || baseColor;
    color = color.map((value, i) => value + (target[i] - value) * Math.min(1, .06 * dt));
    const paint = glitched ? [255, 77, 94] : color.map(Math.round);

    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    const damp = Math.pow(.84, dt);
    const formed = [];
    const sparks = [];
    const loose = [];

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      let tx = null, ty = null;
      if (box && !p.loose) {
        if (points) {
          if (points.length) {
            const point = points[i % points.length];
            const extra = i >= points.length ? 5 : 0;
            tx = box.x + point.u * box.w + Math.cos(p.seed + now * .0016) * (.7 + extra);
            ty = box.y + point.v * box.h + Math.sin(p.seed + now * .0021) * (.7 + extra);
          }
        } else {
          const [fx, fy] = onFrame(box, (i / particles.length + now * .000028) % 1);
          const spread = Math.sin(p.seed * 3 + now * .002) * 6 * p.depth;
          tx = fx + Math.cos(p.seed) * spread;
          ty = fy + Math.sin(p.seed) * spread;
        }
      }
      if (changed && !glitched) {
        p.vx += (Math.random() - .5) * 14;
        p.vy += (Math.random() - .5) * 14;
      }

      if (glitched) {
        p.vy += .38 * dt;
        if (p.y > height - 4) { p.y = height - 4; p.vy *= -.35; p.vx *= .8; }
      } else if (tx !== null) {
        p.x += shiftX;
        p.y += shiftY;
        p.vx += (tx - p.x) * p.k * dt;
        p.vy += (ty - p.y) * p.k * dt;
        p.vx *= damp;
        p.vy *= damp;
      } else {
        p.hy -= scrolled * p.depth * .35;
        if (p.hy < -20) { p.hy += height + 40; p.y = p.hy; }
        if (p.hy > height + 20) { p.hy -= height + 40; p.y = p.hy; }
        const wx = p.hx + Math.sin(now * .00025 + p.seed) * 40;
        const wy = p.hy + Math.cos(now * .0002 + p.seed) * 40;
        p.vx += (wx - p.x) * .0025 * dt;
        p.vy += (wy - p.y) * .0025 * dt;
        p.vx *= damp;
        p.vy *= damp;
      }

      // il mouse smonta quello che tocca
      const dx = p.x - pointer.x, dy = p.y - pointer.y;
      const near = dx * dx + dy * dy;
      if (near < 16900 && near > .1) {
        const distance = Math.sqrt(near);
        const push = Math.pow(1 - distance / 130, 2) * 7 * dt;
        p.vx += dx / distance * push;
        p.vy += dy / distance * push;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (tx === null && !glitched) loose.push(p);
      else if (p.spark) sparks.push(p);
      else formed.push(p);
    }

    const draw = (list, style, scale) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      for (const p of list) {
        const size = p.size * scale;
        ctx.rect(p.x - size / 2, p.y - size / 2, size, size);
      }
      ctx.fill();
    };
    draw(formed, `rgba(${paint[0]},${paint[1]},${paint[2]},.92)`, 1.15);
    draw(sparks, 'rgba(236,246,255,.9)', 1.1);
    draw(loose, `rgba(${paint[0]},${paint[1]},${paint[2]},.34)`, .9);

    // su un PC lento diradiamo, invece di scattare
    slowFrames = dt > 1.6 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 90 && particles.length > 1400) {
      particles.length = Math.round(particles.length * .72);
      count = particles.length;
      slowFrames = 0;
    }
  }

  /* ---------- coreografia legata allo scorrimento ---------- */

  const chapters = $$('.chapter').map((el) => ({ el, stage: el.querySelector('.stage'), anchor: el.querySelector('[data-symbol]'), p: 0 }));
  const road = document.querySelector('.road');
  const track = road?.querySelector('.road-track');
  const stops = track ? $$('.stop', track) : [];
  let roadP = 0;
  const marquees = $$('.marquee-track').map((el) => ({ el, x: 0, direction: Number(el.dataset.direction || -1) }));
  let velocity = 0;
  let lastDirection = 1;

  function stepScroll(dt, scrolled) {
    velocity += (Math.min(60, Math.abs(scrolled)) - velocity) * .08 * dt;
    if (scrolled) lastDirection = scrolled > 0 ? 1 : -1;

    for (const marquee of marquees) {
      const half = marquee.el.scrollWidth / 2;
      if (!half) continue;
      marquee.x += marquee.direction * lastDirection * (.7 + velocity * .45) * dt;
      if (marquee.x <= -half) marquee.x += half;
      if (marquee.x > 0) marquee.x -= half;
      marquee.el.style.transform = `translate3d(${marquee.x.toFixed(1)}px,0,0) skewX(${(-lastDirection * marquee.direction * Math.min(9, velocity * .35)).toFixed(2)}deg)`;
    }

    for (const chapter of chapters) {
      const rect = chapter.el.getBoundingClientRect();
      chapter.el.classList.toggle('is-current', rect.top < height * .5 && rect.bottom > height * .5);
      if (rect.bottom < -200 || rect.top > height + 200) continue;
      let target;
      if (narrow.matches) {
        const stage = chapter.stage.getBoundingClientRect();
        target = clamp((height - stage.top) / (height * .95));
      } else {
        target = clamp(-rect.top / Math.max(1, rect.height - height));
      }
      chapter.p += (target - chapter.p) * Math.min(1, .14 * dt);
      const p = chapter.p;
      const enter = narrow.matches ? smooth(.45, .85, p) : smooth(.14, .46, p);
      const second = narrow.matches ? smooth(.8, 1, p) : smooth(.56, .84, p);
      chapter.el.style.setProperty('--enter', enter.toFixed(4));
      chapter.el.style.setProperty('--second', second.toFixed(4));
      if (chapter.anchor) chapter.anchor.dataset.shape = enter < .04 ? chapter.anchor.dataset.symbol : 'frame';
    }

    if (road && track && !narrow.matches) {
      const rect = road.getBoundingClientRect();
      const target = clamp(-rect.top / Math.max(1, rect.height - height));
      roadP += (target - roadP) * Math.min(1, .12 * dt);
      const travel = Math.max(0, track.scrollWidth - road.clientWidth);
      road.style.setProperty('--p', roadP.toFixed(4));
      track.style.transform = `translate3d(${(-travel * roadP).toFixed(1)}px,0,0)`;
      stops.forEach((stop, i) => stop.classList.toggle('is-on', roadP >= i / Math.max(1, stops.length - 1) - .12));
    }
  }

  /* ---------- ciclo ---------- */

  let frameId = 0;
  let last = 0;
  let lastScroll = scrollY;
  let anchors = [];

  function loop(now) {
    const dt = last ? Math.min(2.5, (now - last) / 16.67) : 1;
    last = now;
    const scrolled = scrollY - lastScroll;
    lastScroll = scrollY;
    stepScroll(dt, scrolled);
    stepField(anchors, dt, scrolled, now);
    frameId = requestAnimationFrame(loop);
  }

  function start() {
    if (frameId || motionOff() || document.hidden) return;
    last = 0;
    lastScroll = scrollY;
    frameId = requestAnimationFrame(loop);
  }

  function stop() {
    cancelAnimationFrame(frameId);
    frameId = 0;
  }

  function rest() {
    stop();
    ctx?.clearRect(0, 0, width, height);
    activeKey = '';
    chapters.forEach((chapter) => { chapter.el.style.removeProperty('--enter'); chapter.el.style.removeProperty('--second'); });
    track?.style.removeProperty('transform');
    marquees.forEach((marquee) => marquee.el.style.removeProperty('transform'));
    stops.forEach((item) => item.classList.add('is-on'));
  }

  /* ---------- entrata dei titoli, inclinazione, bottoni magnetici ---------- */

  function setupRise() {
    const items = $$('[data-rise]');
    if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-in')); return; }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    items.forEach((el) => observer.observe(el));
  }

  function setupTilt() {
    if (!finePointer.matches) return;
    $$('[data-tilt]').forEach((el) => {
      el.addEventListener('pointermove', (event) => {
        if (motionOff()) return;
        const rect = el.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - .5;
        const y = (event.clientY - rect.top) / rect.height - .5;
        el.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${(x * 14).toFixed(2)}deg`);
        el.style.setProperty('--gx', `${((x + .5) * 100).toFixed(1)}%`);
        el.style.setProperty('--gy', `${((y + .5) * 100).toFixed(1)}%`);
      });
      el.addEventListener('pointerleave', () => {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    });
    $$('.button').forEach((button) => {
      button.addEventListener('pointermove', (event) => {
        if (motionOff()) return;
        const rect = button.getBoundingClientRect();
        button.style.translate = `${((event.clientX - rect.left - rect.width / 2) * .22).toFixed(1)}px ${((event.clientY - rect.top - rect.height / 2) * .3).toFixed(1)}px`;
      });
      button.addEventListener('pointerleave', () => { button.style.translate = ''; });
    });
  }

  /* ---------- avvio ---------- */

  function init() {
    resize();
    readColors();
    anchors = $$('[data-shape]:not(canvas)');
    anchors.forEach((anchor, i) => { anchor.dataset.id = String(i); });
    root.classList.add('fx-ready');
    if (motionOff()) rest();
    else start();
  }

  setupRise();
  setupTilt();

  addEventListener('pointermove', (event) => { pointer.x = event.clientX; pointer.y = event.clientY; }, { passive: true });
  addEventListener('pointerup', (event) => { if (event.pointerType === 'touch') pointer.x = pointer.y = -1e4; }, { passive: true });
  addEventListener('pointercancel', () => { pointer.x = pointer.y = -1e4; }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer.x = pointer.y = -1e4; });
  addEventListener('pointerdown', (event) => {
    if (event.target.closest('a, button, input, textarea, dialog')) return;
    burst(event.clientX, event.clientY, 320, 28);
  }, { passive: true });
  addEventListener('molinays:burst', () => burst(width / 2, height / 2, Math.max(width, height), 34));
  addEventListener('molinays:motion', () => { if (motionOff()) rest(); else start(); });
  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (innerWidth !== width || Math.abs(innerHeight - height) > 120) resize(); else height = innerHeight; }, 150);
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  new MutationObserver(readColors).observe(root, { attributes: true, attributeFilter: ['data-theme', 'style'] });

  // le scritte si campionano col font vero: lo aspettiamo, ma non per sempre
  const fontReady = document.fonts?.load('900 100px Archivo') || Promise.resolve();
  Promise.race([fontReady, new Promise((resolve) => setTimeout(resolve, 1800))]).then(init, init);
})();
