/* La corrente dietro al vetro: filamenti di luce che scorrono piano e si accendono vicino al mouse.
   Prende i colori dal tema, si ferma con l'interruttore delle animazioni e quando la scheda è nascosta. */
(() => {
  const canvas = document.createElement('canvas');
  canvas.className = 'voltage';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return; // resta lo sfondo a sfumature del CSS

  const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
  const FRAGMENT = `
    precision highp float;
    uniform vec2 size; uniform vec2 mouse; uniform float time; uniform float scroll; uniform float heat;
    uniform vec3 deep; uniform vec3 bright;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0., a = .5;
      for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; }
      return v;
    }
    void main() {
      vec2 uv = gl_FragCoord.xy / size;
      vec2 p = (gl_FragCoord.xy - .5 * size) / size.y;
      vec2 q = p; q.y -= scroll;
      float away = length(p - mouse);
      float near = exp(-away * away * 7.) * heat;
      vec2 warp = vec2(fbm(q * 1.3 + time * .05), fbm(q * 1.3 + 7.3 - time * .04));
      float field = fbm(q * 1.1 + warp * 1.7 + near * .16);
      float vein = 1. - abs(field * 2. - 1.);
      float filament = pow(smoothstep(.72, 1., vein), 5.);
      float mist = smoothstep(.35, .85, warp.x) * .5;
      float place = mix(.45, 1., smoothstep(-.5, .75, p.x)) * mix(.6, 1., uv.y);
      vec3 color = deep * (mist * .34 + pow(vein, 6.) * .2) * place;
      color += bright * filament * (.38 * place + near * .7);
      color += deep * near * .3;
      // tetto di luminosità: sopra ci sta il testo, e deve restare leggibile
      float level = dot(pow(color, vec3(2.2)), vec3(.2126, .7152, .0722));
      if (level > .034) color *= pow((.034 + .022 * (1. - exp((.034 - level) / .022))) / level, 1. / 2.2);
      gl_FragColor = vec4(color, 0.);
    }`;

  function shader(type, source) {
    const item = gl.createShader(type);
    gl.shaderSource(item, source);
    gl.compileShader(item);
    return gl.getShaderParameter(item, gl.COMPILE_STATUS) ? item : null;
  }
  const program = gl.createProgram();
  const parts = [shader(gl.VERTEX_SHADER, VERTEX), shader(gl.FRAGMENT_SHADER, FRAGMENT)];
  if (parts.includes(null)) return;
  parts.forEach((part) => gl.attachShader(program, part));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['size', 'mouse', 'time', 'scroll', 'heat', 'deep', 'bright'].map((name) => [name, gl.getUniformLocation(program, name)]));

  document.body.prepend(canvas);
  document.documentElement.classList.add('has-light');

  const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  let quality = small ? .3 : .5;
  let deep = [0, 0, 0];
  let bright = [0, 0, 0];
  let deepTo = null;
  let brightTo = null;
  const mouse = { x: .5, y: .2, tx: .5, ty: .2, heat: 0, to: 0 };

  function resize() {
    const scale = Math.min(quality, 1100 / innerWidth);
    canvas.width = Math.max(2, Math.round(innerWidth * scale));
    canvas.height = Math.max(2, Math.round(innerHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function readColors() {
    const style = getComputedStyle(document.documentElement);
    const parse = (name) => {
      const { r, g, b } = hexToRgb(style.getPropertyValue(name));
      return [r / 255, g / 255, b / 255];
    };
    deepTo = parse('--blue');
    brightTo = parse('--blue2');
    if (!frame) { deep = deepTo; bright = brightTo; }
  }

  function draw(now) {
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform2f(at.mouse, mouse.x, mouse.y);
    gl.uniform1f(at.time, 40 + now / 1000);
    gl.uniform1f(at.scroll, scrollY / innerHeight * .35);
    gl.uniform1f(at.heat, mouse.heat);
    gl.uniform3fv(at.deep, deep);
    gl.uniform3fv(at.bright, bright);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let frame = 0;
  let last = 0;
  let colorsAt = 0;
  let slow = 0;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const gap = now - last;
    if (gap < (small ? 46 : 30)) return; // trenta fotogrammi al secondo bastano (venti sul telefono), e il resto della pagina respira
    last = now;
    // se il PC fatica si disegna più piccolo, invece di rallentare la pagina
    slow = gap > 55 && gap < 400 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 20 && quality > .2) { quality *= .7; slow = 0; resize(); }
    if (now - colorsAt > 150) { colorsAt = now; readColors(); }
    deep = deep.map((value, i) => value + (deepTo[i] - value) * .08);
    bright = bright.map((value, i) => value + (brightTo[i] - value) * .08);
    mouse.x += (mouse.tx - mouse.x) * .09;
    mouse.y += (mouse.ty - mouse.y) * .09;
    mouse.heat += (mouse.to - mouse.heat) * .06;
    draw(now);
  }

  function run() {
    cancelAnimationFrame(frame);
    frame = 0;
    readColors();
    if (reducedMotion.matches || document.hidden) { mouse.heat = 0; draw(0); return; }
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    mouse.tx = (event.clientX - innerWidth / 2) / innerHeight;
    mouse.ty = (innerHeight / 2 - event.clientY) / innerHeight;
    mouse.to = 1;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse.to = 0; });
  addEventListener('resize', () => { resize(); if (!frame) draw(0); });
  addEventListener('molinays:motion', run);
  document.addEventListener('visibilitychange', run);
  // ad animazioni spente il tema può cambiare lo stesso: si ridisegna il fotogramma fermo
  new MutationObserver(() => { if (!frame) { readColors(); draw(0); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(frame); canvas.remove(); document.documentElement.classList.remove('has-light'); });
  resize();
  // prima la pagina, poi la luce: sale in dissolvenza quando il browser è libero
  const begin = () => { run(); canvas.classList.add('is-on'); };
  const soon = () => ('requestIdleCallback' in window ? requestIdleCallback(begin, { timeout: 900 }) : setTimeout(begin, 200));
  if (document.readyState === 'complete') soon();
  else addEventListener('load', soon, { once: true });
})();
