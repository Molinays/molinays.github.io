/* Movimento del sito: le lettere del titolo che si staccano e tornano al loro posto,
   le comparse delle sezioni, la luce che corre nelle icone. */
(() => {
  const root = document.documentElement;
  const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const motionOff = () => root.classList.contains('motion-off');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  /* ---------- il titolo si smonta ---------- */

  // ogni lettera è un pezzo: si solleva sotto il mouse, si trascina via e torna con una molla
  function setupLoose(title) {
    const word = title.textContent.trim();
    title.setAttribute('aria-label', word);
    title.textContent = '';
    const letters = [...word].map((char) => {
      const el = document.createElement('span');
      el.className = char === '.' ? 'letter dot' : 'letter';
      el.setAttribute('aria-hidden', 'true');
      el.textContent = char;
      title.append(el);
      return { el, x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 };
    });

    let pointerX = null;
    let held = null;
    let frame = 0;
    let last = 0;

    // centro della lettera a riposo, senza lo spostamento che ha adesso
    const homeOf = (letter) => {
      const rect = letter.el.getBoundingClientRect();
      return rect.left + rect.width / 2 - letter.x;
    };

    function step(now) {
      const dt = last ? Math.min(2.5, (now - last) / 16.67) : 1;
      last = now;
      const damp = Math.pow(.78, dt);
      let moving = false;
      for (const letter of letters) {
        let tx = 0, ty = 0, tr = 0, near = 0;
        if (held && held.letter === letter) {
          tx = held.dx;
          ty = held.dy;
          tr = clamp(held.dx / 8, -18, 18);
        } else if (pointerX !== null && !held) {
          const away = homeOf(letter) - pointerX;
          const pull = Math.max(0, 1 - Math.abs(away) / 150);
          ty = -26 * pull * pull;
          near = pull;
          tr = clamp(away / 12, -7, 7) * pull;
        }
        letter.vx = (letter.vx + (tx - letter.x) * .11 * dt) * damp;
        letter.vy = (letter.vy + (ty - letter.y) * .11 * dt) * damp;
        letter.vr = (letter.vr + (tr - letter.r) * .11 * dt) * damp;
        letter.x += letter.vx * dt;
        letter.y += letter.vy * dt;
        letter.r += letter.vr * dt;
        const still = Math.abs(letter.vx) + Math.abs(letter.vy) + Math.abs(letter.vr) < .08
          && Math.abs(tx - letter.x) + Math.abs(ty - letter.y) + Math.abs(tr - letter.r) < .2;
        if (still) {
          letter.x = tx; letter.y = ty; letter.r = tr;
          letter.vx = letter.vy = letter.vr = 0;
        } else {
          moving = true;
        }
        letter.el.style.translate = `${letter.x.toFixed(2)}px ${letter.y.toFixed(2)}px`;
        letter.el.style.rotate = `${letter.r.toFixed(2)}deg`;
        letter.el.classList.toggle('is-loose', held?.letter === letter);
        letter.el.style.setProperty('--heat', (near * .8).toFixed(2));
      }
      frame = moving || held ? requestAnimationFrame(step) : 0;
    }

    function wake() {
      if (frame || motionOff()) return;
      last = 0;
      frame = requestAnimationFrame(step);
    }

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      held = null;
      pointerX = null;
      for (const letter of letters) {
        letter.x = letter.y = letter.r = letter.vx = letter.vy = letter.vr = 0;
        letter.el.style.translate = letter.el.style.rotate = '';
        letter.el.style.removeProperty('--heat');
        letter.el.classList.remove('is-loose');
      }
    }

    const area = title.parentElement;
    area.addEventListener('pointermove', (event) => {
      if (motionOff()) return;
      if (held) {
        held.dx = held.fromX + event.clientX - held.startX;
        held.dy = held.fromY + event.clientY - held.startY;
        held.moved = Math.max(held.moved, Math.hypot(event.clientX - held.startX, event.clientY - held.startY));
      } else if (finePointer.matches) {
        pointerX = event.clientX;
      }
      wake();
    });
    area.addEventListener('pointerleave', () => { pointerX = null; wake(); });

    title.addEventListener('pointerdown', (event) => {
      const letter = letters.find((item) => item.el === event.target);
      if (!letter || motionOff() || event.button > 0) return;
      title.setPointerCapture(event.pointerId);
      held = { letter, startX: event.clientX, startY: event.clientY, fromX: letter.x, fromY: letter.y, dx: letter.x, dy: letter.y, moved: 0 };
      wake();
    });
    const drop = (event) => {
      if (!held) return;
      // un tocco senza trascinare la fa saltare
      if (event.type === 'pointerup' && held.moved < 6) held.letter.vy = -16;
      held = null;
      if (event.pointerType === 'touch') pointerX = null;
      wake();
    };
    title.addEventListener('pointerup', drop);
    title.addEventListener('pointercancel', drop);
    addEventListener('molinays:motion', () => { if (motionOff()) reset(); });

    // ingresso: i pezzi vanno al loro posto uno alla volta
    if (!motionOff() && letters[0].el.animate) {
      const start = root.classList.contains('skip-boot') ? 80 : 850;
      letters.forEach((letter, i) => {
        letter.el.animate(
          [{ transform: `translateY(-.45em) rotate(${i % 2 ? 12 : -12}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
          { duration: 650, delay: start + i * 55, easing: 'cubic-bezier(.2, 1.35, .4, 1)', fill: 'backwards' }
        );
        // e si accendono come un'insegna al neon
        letter.el.animate(
          [{ '--heat': 1, filter: 'brightness(.25)' }, { filter: 'brightness(1.5)', offset: .15 }, { filter: 'brightness(.3)', offset: .25 }, { filter: 'brightness(1.4)', offset: .4 }, { filter: 'brightness(.6)', offset: .5 }, { filter: 'none' }],
          { duration: 750, delay: start + 250 + i * 70, fill: 'backwards' }
        );
      });
    }
  }

  /* ---------- comparsa delle sezioni, inclinazione della card ---------- */

  function setupRise() {
    const items = $$('[data-reveal]');
    if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-in')); return; }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    items.forEach((el) => observer.observe(el));
  }

  // righe di elenchi e tabelle: ognuna entra quando arriva, una dopo l'altra
  function setupRows() {
    const items = $$('.works, .features, .downloads, .news').flatMap((list) => {
      list.classList.add('rows');
      return [...list.children];
    });
    const show = (el, i = 0) => { el.style.setProperty('--i', i); el.classList.add('is-in'); };
    if (!('IntersectionObserver' in window)) { items.forEach((el) => show(el)); return; }
    const observer = new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach((entry, i) => {
        show(entry.target, i);
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -5% 0px' });
    items.forEach((el) => observer.observe(el));
    // le novità possono essere riscritte quando esce una versione nuova
    $$('.news').forEach((list) => new MutationObserver(() => [...list.children].forEach((el, i) => show(el, i))).observe(list, { childList: true }));
  }

  function setupTilt() {
    if (!finePointer.matches) return;
    $$('[data-tilt]').forEach((el) => {
      el.addEventListener('pointermove', (event) => {
        if (motionOff()) return;
        const rect = el.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - .5;
        const y = (event.clientY - rect.top) / rect.height - .5;
        el.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${(x * 7).toFixed(2)}deg`);
        el.style.setProperty('--gx', `${((x + .5) * 100).toFixed(1)}%`);
        el.style.setProperty('--gy', `${((y + .5) * 100).toFixed(1)}%`);
      });
      el.addEventListener('pointerleave', () => {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    });
  }

  // le icone restano disegnate: sopra corre una luce, che entra ed esce in dissolvenza
  function setupIcons() {
    $$('.life-icon').forEach((icon) => {
      const spark = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      spark.setAttribute('class', 'spark');
      spark.append(...$$('path', icon).map((path) => {
        const copy = path.cloneNode();
        copy.removeAttribute('class');
        return copy;
      }));
      icon.append(spark);
    });
  }

  root.classList.add('fx-ready');
  $$('[data-loose]').forEach(setupLoose);
  setupRise();
  setupTilt();
  setupIcons();
  setupRows();
})();
