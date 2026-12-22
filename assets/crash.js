/* [ SYS.ERROR ]: salta la corrente. La pagina si strappa, l'insegna perde lettere, la luce diventa rossa.
   Si ripara dal riquadro, dalla barra in basso o scrivendo "fix" nel terminale. */
(() => {
  const root = document.documentElement;
  const dialog = byId('crash');
  if (!dialog) return;
  const log = byId('crash-log');
  const strip = byId('crash-strip');
  const stripText = byId('crash-strip-text');
  const TRACE = ['crash.trace1', 'crash.trace2', 'crash.trace3', 'crash.trace4'];
  // nel nome: la "l" e la "y" si sganciano, la "o", la "a" e il punto si spengono, la "n" sfarfalla
  const HANGING = [[2, 17], [6, -24]];
  const DEAD = [1, 5, 8];
  const FLICKERING = 4;

  let state = 'up'; // up, down, repairing
  let burst = 0;
  let swings = [];
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reducedMotion.matches ? 0 : ms));
  const letters = () => [...document.querySelectorAll('.hero-name .letter')];

  /* ---------- lo strappo: righe intere della pagina che scivolano di lato ---------- */

  const NS = 'http://www.w3.org/2000/svg';
  let filter = null;
  function buildFilter() {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.innerHTML = `<filter id="tear" x="-5%" y="0" width="110%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0 .012" numOctaves="2" seed="1" result="noise"/>
      <feComponentTransfer in="noise" result="rows"><feFuncR type="discrete" tableValues=".5 .5 .1 .5 .5 .85 .5 .3 .5 .5"/><feFuncB type="linear" slope="0" intercept=".5"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
      <feDisplacementMap in="SourceGraphic" in2="rows" xChannelSelector="R" yChannelSelector="B" scale="0" result="torn"/>
      <feColorMatrix in="torn" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red"/>
      <feColorMatrix in="torn" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="rest"/>
      <feOffset in="red" dx="0" result="shifted"/>
      <feBlend in="shifted" in2="rest" mode="screen"/>
    </filter>`;
    document.body.append(svg);
    filter = {
      noise: svg.querySelector('feTurbulence'),
      map: svg.querySelector('feDisplacementMap'),
      split: svg.querySelector('feOffset')
    };
  }

  async function tear(duration, strength) {
    if (reducedMotion.matches) return;
    if (!filter) buildFilter();
    // solo le parti sullo schermo: filtrare tutta la pagina sarebbe lento
    const visible = [...document.querySelectorAll('.topbar, main > *')].filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < innerHeight;
    });
    visible.forEach((el) => el.classList.add('is-torn'));
    const end = performance.now() + duration;
    while (performance.now() < end) {
      const force = strength * (.35 + Math.random() * .65);
      filter.noise.setAttribute('seed', String(Math.floor(Math.random() * 90)));
      filter.map.setAttribute('scale', force.toFixed(0));
      filter.split.setAttribute('dx', ((Math.random() - .5) * force * .14).toFixed(1));
      await wait(55);
    }
    visible.forEach((el) => el.classList.remove('is-torn'));
  }

  function scheduleBurst() {
    burst = setTimeout(async () => {
      if (state !== 'down') return;
      if (!document.hidden && !document.querySelector('dialog[open]')) await tear(170, 46);
      if (state === 'down') scheduleBurst();
    }, 2600 + Math.random() * 3800);
  }

  /* ---------- pezzi che penzolano da un solo gancio ---------- */

  function hang(el, angle, origin, duration = 1700) {
    el.style.transformOrigin = origin;
    const frames = [0, 1.75, .45, 1.4, .75, 1.14, .94, 1].map((k) => ({ transform: `rotate(${(angle * k).toFixed(1)}deg)`, easing: 'ease-in-out' }));
    const swing = el.animate(frames, { duration: reducedMotion.matches ? 0 : duration, fill: 'forwards' });
    swings.push({ el, swing });
  }

  function hookBack() {
    swings.forEach(({ el, swing }) => {
      const from = getComputedStyle(el).transform;
      swing.cancel();
      if (!reducedMotion.matches) el.animate([{ transform: from }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3, 1.5, .5, 1)' });
    });
    swings = [];
  }

  function setStatus(text, ok) {
    const label = byId('top-status-text');
    if (label) label.textContent = text;
    byId('top-status-dot')?.classList.toggle('online', ok);
  }

  function writeTrace() {
    log.replaceChildren(...TRACE.map((key) => {
      const line = document.createElement('li');
      line.textContent = t(key);
      return line;
    }));
  }

  async function start() {
    if (state !== 'up') return;
    state = 'down';
    await tear(420, 150);
    root.classList.add('is-down');
    setStatus('STATUS : ERROR', false);
    const sign = letters();
    DEAD.forEach((i) => sign[i]?.classList.add('is-dead'));
    sign[FLICKERING]?.classList.add('is-failing');
    HANGING.forEach(([i, angle]) => sign[i] && hang(sign[i], angle, angle > 0 ? '15% 12%' : '85% 25%'));
    const card = document.querySelector('.profile-wrap');
    if (card) hang(card, 5, '0 0', 2100);
    await tear(260, 70);
    await wait(650);
    if (state !== 'down') return;
    writeTrace();
    stripText.textContent = t('crash.strip');
    strip.hidden = false;
    if (!document.querySelector('dialog[open]')) dialog.showModal();
    scheduleBurst();
  }

  async function repair() {
    if (state !== 'down') return;
    state = 'repairing';
    clearTimeout(burst);
    if (dialog.open) dialog.close();
    strip.classList.add('is-working');
    // lo scorrimento lo fa il sito: quello del browser è istantaneo se Windows ha le animazioni spente
    if (reducedMotion.matches) scrollTo({ top: 0, behavior: 'instant' });
    else dispatchEvent(new CustomEvent('custom-scroll-to', { detail: { top: 0 } }));
    const report = async (key, pause) => { stripText.textContent = t(key); await wait(pause); };

    await report('crash.fix1', 800);
    hookBack();
    await report('crash.fix2', 750);
    const style = getComputedStyle(root);
    root.classList.remove('is-down');
    window.themeWave?.(style.getPropertyValue('--blue2'), style.getPropertyValue('--blue'));
    for (const letter of letters()) {
      letter.classList.remove('is-dead', 'is-failing');
      if (!reducedMotion.matches) letter.animate([{ opacity: .25 }, { opacity: 1 }, { opacity: .4 }, { opacity: 1 }], { duration: 260 });
      await wait(70);
    }
    setStatus('STATUS : ONLINE', true);
    await report('crash.fix3', 1700);
    strip.hidden = true;
    strip.classList.remove('is-working');
    state = 'up';
  }

  byId('glitch-trigger')?.addEventListener('click', start);
  byId('crash-repair').addEventListener('click', repair);
  byId('crash-strip-repair').addEventListener('click', repair);
  byId('crash-terminal').addEventListener('click', () => { dialog.close(); window.openTerminal(); });
  byId('crash-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  onLanguageChange(() => { if (state === 'down') { writeTrace(); stripText.textContent = t('crash.strip'); } });
  window.crash = { start, repair, get isDown() { return state === 'down'; } };
})();
