/* Lo sfondo: un PC disegnato pezzo per pezzo che si smonta mentre scorri e in fondo alla pagina si rimonta.
   Disegno in assonometria su canvas 2D, senza librerie. Una zona è a fuoco, davanti e dietro sfuma, e il
   fuoco si sposta con lo scorrimento; il bagliore viene solo da quello che nel PC si accende davvero.
   Assi: u = profondità del case, v = altezza, n = fuori dal pannello laterale, verso chi guarda. */
(() => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx || !window.Path2D || !window.DOMMatrix) return;
  canvas.className = 'machine';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const root = document.documentElement;
  const TAU = Math.PI * 2;
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const ease = (x) => x * x * (3 - 2 * x);

  /* ---------- matita: i dettagli di una faccia, nelle sue coordinate ---------- */

  class Sheet {
    constructor() { this.path = new Path2D(); }
    line(...points) { for (let i = 0; i < points.length; i += 2) this.path[i ? 'lineTo' : 'moveTo'](points[i], points[i + 1]); return this; }
    rect(x, y, w, h) { this.path.rect(x, y, w, h); return this; }
    circle(x, y, r) { this.path.moveTo(x + r, y); this.path.arc(x, y, r, 0, TAU); return this; }
    // rettangolo con gli angoli tagliati
    chip(x, y, w, h, c = .4) { return this.line(x + c, y, x + w - c, y, x + w, y + c, x + w, y + h - c, x + w - c, y + h, x + c, y + h, x, y + h - c, x, y + c, x + c, y); }
    // righe parallele: verticali se "down", altrimenti orizzontali
    fins(x, y, w, h, count, down = true) {
      for (let i = 0; i <= count; i += 1) {
        const k = i / count;
        if (down) this.line(x + w * k, y, x + w * k, y + h); else this.line(x, y + h * k, x + w, y + h * k);
      }
      return this;
    }
    grid(x, y, w, h, columns, rows, size) {
      for (let c = 0; c < columns; c += 1) for (let r = 0; r < rows; r += 1) this.rect(x + (c + .5) * w / columns - size / 2, y + (r + .5) * h / rows - size / 2, size, size);
      return this;
    }
    // nido d'ape
    comb(x, y, w, h, r) {
      const dx = r * 1.9, dy = r * 1.65;
      for (let row = 0; (row + 1) * dy <= h; row += 1) for (let col = 0; (col + 1) * dx + (row % 2) * dx / 2 <= w; col += 1) {
        const cx = x + dx / 2 + col * dx + (row % 2) * dx / 2, cy = y + dy / 2 + row * dy;
        for (let i = 0; i <= 6; i += 1) { const a = i / 6 * TAU + Math.PI / 6; this.path[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * .82, cy + Math.sin(a) * r * .82); }
      }
      return this;
    }
  }
  const sheet = () => new Sheet();

  // pale di una ventola di raggio 1, con spessore e bordo ricurvo
  const blades = (() => {
    const s = sheet();
    for (let b = 0; b < 11; b += 1) {
      const base = b / 11 * TAU;
      for (const [offset, sweep] of [[0, .92], [.14, .87], [.3, .8]]) {
        for (let i = 0; i <= 7; i += 1) {
          const k = i / 7, a = base + offset + Math.pow(k, 1.3) * sweep, r = .3 + k * .6;
          s.path[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
      }
      const a1 = base + .92, a2 = base + .3 + .8;
      s.path.moveTo(Math.cos(a1) * .9, Math.sin(a1) * .9);
      s.path.arc(0, 0, .9, a1, a2);
    }
    return s.path;
  })();
  const hub = sheet().circle(0, 0, .29).circle(0, 0, .22).circle(0, 0, .05).line(-.12, -.06, .12, -.06).line(-.09, .07, .09, .07).path;
  const rim = (() => { const s = sheet().circle(0, 0, .94).circle(0, 0, 1.05); for (let i = 0; i < 48; i += 1) { const a = i / 48 * TAU; s.line(Math.cos(a) * 1.05, Math.sin(a) * 1.05, Math.cos(a) * 1.09, Math.sin(a) * 1.09); } return s.path; })();
  const spokes = (() => { const s = sheet(); for (let i = 0; i < 4; i += 1) { const a = i / 4 * TAU + .4; s.line(Math.cos(a) * .29, Math.sin(a) * .29, Math.cos(a + .25) * .94, Math.sin(a + .25) * .94).line(Math.cos(a + .1) * .29, Math.sin(a + .1) * .29, Math.cos(a + .31) * .94, Math.sin(a + .31) * .94); } return s.path; })();
  const ring = sheet().circle(0, 0, 1).path;
  // telaio quadrato di una ventola: viti agli angoli e razze
  const fanFrame = (size) => {
    const s = sheet().chip(.25, .25, size - .5, size - .5, .7);
    for (const x of [1.1, size - 1.1]) for (const y of [1.1, size - 1.1]) s.circle(x, y, .6).circle(x, y, .32).line(x - .2, y, x + .2, y).line(x, y - .2, x, y + .2);
    for (const k of [.3, .7]) s.line(size * k, .25, size * k, .7).line(size * k, size - .7, size * k, size - .25).line(.25, size * k, .7, size * k).line(size - .7, size * k, size - .25, size * k);
    return s;
  };
  // i due fianchi di una ventola spessa 2.4
  const edge = (size) => sheet().line(.55, 0, .55, size).line(1.85, 0, 1.85, size).fins(.55, .9, 1.3, size - 1.8, 8, false);
  const edgeUp = edge;

  /* ---------- i pezzi ----------
     box: [u, v, n, lunghezza, altezza, spessore]; away: dove va smontandosi; from/to: quando;
     fall: come cade se salta la corrente; n/u/v: dettagli sulle tre facce che si vedono */
  const parts = [];
  const add = (box, options = {}) => { const part = { box, away: [0, 0, 0], from: 0, to: 1, fall: [0, 0, 0], ...options }; parts.push(part); return part; };
  // numeri sempre uguali: i componenti piccoli stanno ogni volta nello stesso posto
  let seed = 7;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // telaio, piedini
  const bar = .9;
  const rails = [];
  for (const v of [0, 45]) for (const n of [0, 20]) rails.push(add([0, v, n, 44, bar, bar], { n: sheet().fins(2, .3, 40, .3, 40).path }));
  for (const u of [0, 43]) for (const n of [0, 20]) rails.push(add([u, bar, n, bar, 44.1, bar], { n: sheet().fins(.3, 2, .3, 40, 44, false).path, u: sheet().grid(.2, 2, .5, 40, 1, 26, .22).path }));
  for (const u of [0, 43]) for (const v of [0, 45]) rails.push(add([u, v, bar, bar, bar, 19.1], { u: sheet().fins(1, .3, 17, .3, 18).path }));
  for (const u of [3, 36]) for (const n of [2, 15.5]) add([u, -2.2, n, 5, 2, 3.4], { away: [0, -20, 0], from: .06, to: .9, n: sheet().fins(.4, .3, 4.2, 1.3, 9).chip(.2, .2, 4.6, 1.6, .3).path, fall: [0, -2, 0] });

  // coperchio: feritoie, pulsante, porte
  const lid = sheet().chip(2.4, 2.4, 30, 16.2, 1).chip(3, 3, 28.8, 15, .8);
  for (let i = 0; i < 3; i += 1) lid.fins(3.8 + i * 9.4, 4, 8, 13, 13);
  lid.circle(38.5, 4.2, 1.4).circle(38.5, 4.2, 1).circle(38.5, 4.2, .35).chip(36.7, 7, 3.6, 1.5, .2).rect(37.1, 7.4, 2.8, .7).chip(36.7, 9.3, 3.6, 1.5, .2).rect(37.1, 9.7, 2.8, .7).chip(37.3, 11.6, 2.4, 1, .4).circle(37.4, 14.2, .55).circle(37.4, 14.2, .25).circle(39.6, 14.2, .55).circle(39.6, 14.2, .25);
  add([0, 46.1, 0, 44, .6, 21], { away: [0, 17, 0], from: 0, to: .7, v: lid.path, vText: [['MOLI', 33.4, 18.6, 1.3]], fall: [-8, 5, 3] });

  // pannello posteriore: passacavi, rinforzi, fascette, fori
  const tray = sheet().chip(1, 1, 40, 42, 1);
  for (const y of [11.5, 26.5]) tray.chip(33, y, 3.6, 11.6, 1.3).chip(33.4, y + .4, 2.8, 10.8, 1.1).fins(33.8, y + 1.4, 2, 8.8, 11, false);
  for (const x of [8, 18, 28]) tray.chip(x, 40.4, 5, 1.7, .7).chip(x + .3, 40.7, 4.4, 1.1, .5);
  tray.fins(3, 3, 28, 6.4, 28).grid(37.4, 4, 2.8, 37, 3, 34, .45).line(4, 11, 30, 11, 31.5, 12.5, 31.5, 38).line(4, 11.6, 29.7, 11.6, 30.9, 12.8, 30.9, 38);
  add([1, 1, .3, 42, 44, .4], { away: [0, 0, -13], from: .5, fall: [0, 0, -5], n: tray.path });

  // retro del case: mascherina, slot, ventola di uscita
  const rear = sheet().chip(1, 27, 4, 15, .6).fins(1.4, 27.6, 3.2, 13.6, 18, false);
  for (let i = 0; i < 7; i += 1) rear.chip(2, 5 + i * 2.7, 12, 2, .3).fins(3, 5.4 + i * 2.7, 9, 1.2, 9).circle(15.2, 6 + i * 2.7, .35);
  add([.2, 1, 1, .4, 43.9, 18.9], { away: [-13, 0, 0], from: .3, fall: [-5, 0, 0], u: rear.path });
  add([1, 28.6, 6.4, 2.4, 12, 12], { away: [-7.5, 0, 0], from: .28, fall: [-3, -4, 1], u: fanFrame(12).path, side: [6, 6, 5.1], v: edge(12).path, n: edgeUp(12).path });

  // scheda madre
  const traces = sheet();
  for (let i = 0; i < 14; i += 1) {
    traces.line(13 + i * .24, 16, 13 + i * .24, 12.6 - i * .2, 17 + i * .1, 8.6 - i * .2, 24.5, 8.6 - i * .2);
    traces.line(13.6, 17 + i * .4, 16.2 + i * .08, 17 + i * .4, 17.4, 18.2 + i * .33, 17.6, 18.2 + i * .33);
    traces.line(1 + i * .2, 12.8, 1 + i * .2, 8 - i * .2, 3.6, 5.4 - i * .2, 8 + i * .15, 5.4 - i * .2, 9.6 + i * .15, 3.8 - i * .2, 17.6, 3.8 - i * .2);
    traces.line(18.6 + i * .3, 9.6, 18.6 + i * .3, 10.8 + i * .12, 19.4 + i * .3, 11.6 + i * .12, 19.4 + i * .3, 12.4);
  }
  const pcb = sheet().rect(.25, .25, 25.5, 28.5);
  for (const [x, y] of [[1, 1], [25, 1], [1, 15], [25, 15], [1, 28], [25, 28]]) pcb.circle(x, y, .7).circle(x, y, .34);
  for (let i = 0; i < 10; i += 1) pcb.circle(4.6 + i * .95, 25.7, .4).circle(4.6 + i * .95, 25.7, .16).rect(4.2 + i * .95, 24.3, .8, .8);
  for (let i = 0; i < 9; i += 1) pcb.circle(4.4, 15.6 + i * 1, .36).rect(3, 15.2 + i * 1, .8, .8);
  pcb.circle(9.4, 11.7, 1.05).circle(9.4, 11.7, .8);
  for (const [x, y, w, h] of [[2, 11, 2.2, 1.4], [5, 11.3, 1.2, 1.2], [21, 11, 2.4, 1.6], [13.2, 13.4, 1.6, 1.1], [21.4, 1.4, 2.6, 1.2], [2, 1.6, 2.8, 1.8], [8.4, .8, 3.6, 1], [17.4, .8, 2.6, .9], [23.6, 21.5, 1.4, 2.2]]) pcb.rect(x, y, w, h).rect(x + .22, y + .22, w - .44, h - .44).fins(x + .3, y - .25, w - .6, .25, Math.round(w * 3));
  pcb.grid(12.5, 14.6, 4, 1, 8, 2, .22).grid(18, 2.6, 3, 1, 6, 2, .24).grid(13, .7, 3.4, .8, 9, 2, .2);
  const tiny = sheet();
  for (let i = 0; i < 150; i += 1) { const x = 1.6 + chance() * 22.6, y = 1.4 + chance() * 26, up = chance() > .5; tiny.rect(x, y, up ? .18 : .42, up ? .42 : .18); }
  const board = { away: [0, 0, 5], from: .42, to: .95 };
  const slab = add([8, 13, 2, 26, 29, .6], { ...board, n: pcb.path, nSoft: traces.path, nFine: tiny.path, text: [['MOLI B-1337', 14.2, 9.9, 1.2], ['CR2032', 8.3, 10, .5], ['DDR5', 21.2, 11.3, .5]] });
  add([9, 27, 2.6, 2.6, 13.4, 3.6], { ...board, n: sheet().fins(.3, .5, 2, 12.4, 22, false).path, u: sheet().chip(.3, .3, 3, 12.8, .5).fins(.6, .8, 2.4, 11.8, 24, false).path, v: sheet().fins(.3, .3, 2, 3, 5).path });
  add([12.6, 38.4, 2.6, 10, 2.4, 3.2], { ...board, n: sheet().fins(.5, .3, 9, 1.8, 26).path, v: sheet().fins(.5, .3, 9, 2.6, 26).path });
  add([26.4, 16, 2.6, 6, 6, 1], { ...board, n: sheet().chip(.4, .4, 5.2, 5.2, .9).chip(.9, .9, 4.2, 4.2, .7).line(1.4, 1.6, 4.6, 4.8).line(1.4, 2.4, 3.8, 4.8).line(2.2, 1.6, 4.6, 4).path, text: [['X', 2.4, 2.2, 2]] });
  add([32.6, 17, 2.6, 1.4, 6, 1.6], { ...board, u: sheet().fins(.2, .4, 1.2, 5.2, 6, false).grid(.3, .5, 1, 5, 2, 6, .3).path, n: sheet().fins(.2, .4, 1, 5.2, 12, false).path });
  const plug24 = add([32.8, 28, 2.6, 1.2, 7.4, 1.8], { ...board, n: sheet().grid(.1, .2, 1, 7, 2, 12, .36).path, u: sheet().fins(.3, .2, 1.2, 7, 12, false).path });
  for (const v of [24.2, 20.4, 15.4]) add([12, v, 2.6, 14, .95, .9], { ...board, n: sheet().rect(.3, .3, 13.2, .35).fins(.5, .3, 12.8, .35, 64).line(3.4, .1, 3.4, .85).path });
  add([13.4, 28.8, 2.6, 8.4, 8.4, .5], { ...board, n: sheet().chip(.3, .3, 7.8, 7.8, .6).chip(.7, .7, 7, 7, .4).grid(1.1, 1.1, 6.2, 6.2, 17, 17, .16).line(8.1, 1, 8.1, 7.4).path });
  for (let i = 0; i < 4; i += 1) add([24.9 + i * 1.8, 25, 2.6, 1, 13.4, .7], { ...board, n: sheet().rect(.32, .5, .36, 12.4).fins(.32, .5, .36, 12.4, 40, false).line(0, .9, 1, .9).line(0, 12.6, 1, 12.6).path });

  // SSD M.2, processore, memorie
  add([13, 21.7, 2.8, 11, 2.2, .4], { away: [0, 0, 11], from: .36, fall: [3, -9, 6], n: sheet().rect(.5, .3, 2.3, 1.6).rect(3.3, .3, 2.3, 1.6).rect(6.1, .3, 1.7, 1.6).circle(10.4, 1.1, .4).fins(8.4, .3, 1.4, 1.6, 9).grid(.1, .3, .3, 1.6, 1, 8, .14).path, text: [['1TB', 3.6, .8, .7]] });
  add([15, 30.4, 3.1, 5.2, 5.2, .6], { away: [0, 0, 11], from: .34, fall: [-2, -7, 5], n: sheet().chip(.4, .4, 4.4, 4.4, .7).chip(.8, .8, 3.6, 3.6, .5).line(.4, 1.1, 1.1, .4).path, text: [['i5', 1.7, 2, 1.6]] });
  const stick = () => { const s = sheet().chip(.4, .5, 4.2, 11.8, .6).line(.4, 3.6, 4.6, 5.8).line(.4, 4.3, 4.6, 6.5).line(.4, 8.2, 4.6, 10.4).fins(.8, 1, 2.8, 1.8, 7, false); for (let k = 0; k < 4; k += 1) s.rect(1.2, 6.2 + k * .01 + k * 1.1 - 1.6, 1.6, .8); return s.fins(0, .4, .3, 11.8, 36, false); };
  for (let i = 0; i < 4; i += 1) add([25.1 + i * 1.8, 25.5, 3.4, .7, 12.6, 4.6], { away: [0, 0, 13 + i * 3], from: .24 + i * .04, led: i, fall: [i * 2 - 1, -12 - i * 3, 3 + i * 2], u: stick().path });

  // raffreddamento a liquido: piastra e pompa sul processore, radiatore in alto con tre ventole
  add([13.2, 28.4, 3.8, 8.8, 9, .9], { away: [0, 0, 14.5], from: .28, fall: [-3, -8, 6], n: sheet().circle(1, 1, .5).circle(7.8, 1, .5).circle(1, 8, .5).circle(7.8, 8, .5).chip(1.4, 1.4, 6, 6.2, 1).path });
  const pump = add([13.7, 29, 4.8, 7.8, 7.8, 4.4], { away: [0, 0, 20], from: .22, fall: [-5, -10, 9], pump: true,
    n: sheet().chip(.3, .3, 7.2, 7.2, 1.2).circle(3.9, 3.9, 3.3).circle(3.9, 3.9, 2.4).path, text: [['38°', 2.55, 3.35, 1.7]], u: sheet().fins(.4, .5, 3.6, 6.8, 14, false).circle(2.6, 2.9, .7).circle(2.6, 5.3, .7).path, v: sheet().chip(.5, .4, 6.8, 3.6, .5).fins(1.4, .8, 5, 2.8, 9).path });
  const core = sheet().rect(1.6, .25, 32.8, 2.3).fins(1.6, .25, 32.8, 2.3, 9, false);
  for (let i = 0; i < 82; i += 1) core.line(1.6 + i * .4, .25, 1.8 + i * .4, 2.55, 2 + i * .4, .25);
  const radiator = add([4, 40.3, 7, 36, 2.8, 12], { away: [0, 6, 0], from: .12, to: .86, fall: [2, -6, 5], n: core.path, u: sheet().chip(.4, .3, 11.2, 2.2, .5).circle(9.6, 1.4, .55).circle(9.6, 1.4, .25).circle(2.4, 1.4, .3).path, v: sheet().chip(.3, .3, 35.4, 11.4, .5).fins(1.6, .8, 32.8, 10.4, 60).path });
  for (let i = 0; i < 3; i += 1) add([4 + i * 12.02, 43.15, 7, 11.96, 1.8, 12], { away: [0, 11.5, 0], from: .06 + i * .03, to: .78 + i * .03, top: [5.98, 6, 5.15], ringLed: 3 + i, fall: [i * 5 - 4, -3 - i * 3, 6 + i * 3], v: fanFrame(12).path, n: sheet().line(0, .5, 11.96, .5).line(0, 1.3, 11.96, 1.3).fins(.8, .5, 10.3, .8, 6).path, u: sheet().line(0, .5, 12, .5).line(0, 1.3, 12, 1.3).fins(.8, .5, 10.3, .8, 6).path });

  // scheda video in verticale: scocca sagomata, tre ventole, lamelle, striscia luminosa
  const shroud = sheet().chip(.3, .3, 30, 11.4, 1.3).chip(.6, .6, 29.4, 10.8, 1.2).line(.4, 8.2, 1.4, 9.6, 1.4, 11.2).line(30.2, 3.8, 29.2, 2.4, 29.2, .4);
  for (const x of [10.2, 20]) {
    shroud.line(x - .9, .4, x, 2.1, x + .9, .4).line(x - .5, .4, x, 1.4, x + .5, .4).line(x - .9, 11.6, x, 9.9, x + .9, 11.6).line(x - .5, 11.6, x, 10.6, x + .5, 11.6).line(x - .5, 5, x - .5, 7).line(x, 4.6, x, 7.4).line(x + .5, 5, x + .5, 7);
  }
  for (const [x, y] of [[1.2, 1.4], [29.4, 1.4], [1.2, 10.6], [29.4, 10.6], [10.2, 3.2], [20, 3.2], [10.2, 8.8], [20, 8.8]]) shroud.circle(x, y, .4).line(x - .22, y, x + .22, y).line(x, y - .22, x, y + .22);
  for (const x of [5.3, 15.1, 24.9]) shroud.circle(x, 6, 4.85);
  const gpu = add([8, 12.4, 13, 30.6, 12, 3.4], { away: [2, -1, 31], from: .08, to: .8, fans: [[5.3, 6, 4.4], [15.1, 6, 4.4], [24.9, 6, 4.4]], fall: [4, -8, 10], n: shroud.path, strip: true,
    v: sheet().fins(1, .5, 21, 1.6, 90).line(1, 2.3, 22, 2.3).chip(23.2, .4, 5.8, 2.4, .3).grid(23.6, .6, 5, 2, 8, 2, .42).path, vText: [['MOLINAYS', 2, 2.4, 1]], u: sheet().fins(.5, .8, 2.4, 10.4, 30, false).circle(1.7, 3, .5).circle(1.7, 6, .5).circle(1.7, 9, .5).path });
  // piastra e staffa della scheda video
  add([8, 12.2, 11.9, 30.6, 12.4, .6], { away: [1, -1, 24], from: .12, to: .84, fall: [3, -7, 7], n: sheet().chip(.5, .5, 29.6, 11.4, 1).fins(19, 2, 9, 8, 24).rect(7, 3.6, 5, 5).rect(7.6, 4.2, 3.8, 3.8).circle(7.5, 4.1, .3).circle(11.5, 4.1, .3).circle(7.5, 8.1, .3).circle(11.5, 8.1, .3).line(1, 2, 5, 10.6).line(1.8, 2, 5.8, 10.6).path });
  add([6.9, 11.4, 9.6, .5, 14.4, 7.4], { away: [-1, -1, 27], from: .1, to: .82, fall: [1, -6, 8], u: sheet().comb(.8, 1.4, 5.8, 11.6, .5).path });

  // alimentatore
  const psu = add([2, 1, 3, 16, 9, 15], { away: [0, -15, 0], from: .3, n: sheet().chip(.4, .4, 15.2, 8.2, .6).rect(1.2, 1.4, 7.4, 6.2).rect(1.5, 1.7, 6.8, 5.6).fins(2, 2.2, 3, 2.4, 9, false).fins(5.6, 2, 2.2, 4.8, 13).line(2, 5.4, 5, 5.4).line(2, 6, 4.4, 6).line(2, 6.6, 5, 6.6).line(9.2, 1.4, 9.2, 7.6).circle(.9, .9, .25).circle(15.1, .9, .25).circle(.9, 8.1, .25).circle(15.1, 8.1, .25).path, text: [['850W', 9.8, 5, 2.1], ['80+ GOLD', 9.8, 3.4, .95], ['MOLI POWER', 9.8, 2, .8]], v: sheet().chip(.6, .6, 14.8, 13.8, .8).circle(1.2, 1.2, .3).circle(14.8, 1.2, .3).circle(1.2, 13.8, .3).circle(14.8, 13.8, .3).path, vFan: [8, 7.5, 5.8], u: sheet().comb(.6, 5.6, 13.8, 3, .42).chip(.8, .7, 5.6, 1.9, .2).grid(1, .8, 5.2, 1.7, 8, 2, .42).chip(.8, 3, 5.6, 1.9, .2).grid(1, 3.1, 5.2, 1.7, 8, 2, .42).chip(7.4, .7, 3, 1.9, .2).grid(7.6, .8, 2.6, 1.7, 4, 2, .42).chip(7.4, 3, 3, 1.9, .2).grid(7.6, 3.1, 2.6, 1.7, 4, 2, .42).chip(11.4, .7, 2.6, 4.2, .2).fins(11.8, 1.2, 1.8, 3.2, 6, false).path });
  // dischi
  for (let i = 0; i < 2; i += 1) add([21, 1.2 + i * 4.3, 4, 14.4, 3.6, 13], { away: [2 + i * 4.5, -14 + i * 4, 0], from: .34 - i * .05, fall: [2, -i * 4, 3 + i * 5], n: sheet().chip(.3, .3, 13.8, 3, .4).circle(2.2, 1.8, .5).circle(2.2, 1.8, .2).circle(12.2, 1.8, .5).circle(12.2, 1.8, .2).rect(3.8, .8, 6.8, 2).fins(4.1, 1.1, 2.2, 1.4, 14).path, text: [[i ? '2TB' : '4TB', 6.9, 1.3, 1.1]], v: sheet().chip(.5, .5, 13.4, 12, .8).circle(6, 6.4, 4.4).circle(6, 6.4, 4).circle(6, 6.4, 2.6).circle(6, 6.4, 1.2).circle(6, 6.4, .5).line(12, 2, 8.6, 5.2, 6.8, 6.2).line(12.4, 2.4, 9, 5.6, 6.8, 6.2).circle(12.1, 2, .8).circle(12.1, 2, .35).path, u: sheet().chip(.6, .5, 7, 1.5, .2).fins(.9, .8, 6.4, .9, 22).chip(8.4, .5, 3.4, 1.5, .2).fins(8.7, .8, 2.8, .9, 8).path });

  // ventole frontali con anello luminoso, filtro antipolvere
  for (let i = 0; i < 3; i += 1) add([44.1, 2.4 + i * 14.2, 3.4, 2.4, 13, 13], { away: [10 + i * 3, 0, 0], from: .12 + i * .06, side: [6.5, 6.5, 5.6], ringLed: i, fall: [7 + i * 2, -i * 13, 4], u: fanFrame(13).path, n: edgeUp(13).path, v: edge(13).path });
  add([47.2, 1.6, 2.6, .5, 43, 15], { away: [23, 0, 0], from: .02, to: .62, open: true, fall: [14, 0, 2], u: sheet().chip(.5, .5, 14, 42, 1).line(7.5, .5, 7.5, 42.5).line(.5, 14.7, 14.5, 14.7).line(.5, 28.6, 14.5, 28.6).path, uSoft: sheet().fins(1, 1, 13, 41, 24).fins(1, 1, 13, 41, 74, false).path });

  // vetro laterale e viti: sono i primi ad andarsene
  add([0, 0, 21.2, 44, 46, .3], { away: [0, 0, 41], from: 0, to: .7, glass: true, fall: [-3, 0, 6], n: sheet().chip(1, 1, 42, 44, 1).circle(2.5, 2.5, 1).circle(2.5, 2.5, .6).circle(41.5, 2.5, 1).circle(41.5, 2.5, .6).circle(2.5, 43.5, 1).circle(2.5, 43.5, .6).circle(41.5, 43.5, 1).circle(41.5, 43.5, .6).path, nSoft: sheet().line(9, 45, 1, 32).line(13, 45, 1, 26).line(43, 14, 34, 1).line(43, 9, 38, 1).path });
  const screw = (u, v, n, away, from, to, fall) => add([u, v, n, .9, .9, 1.9], { away, from, to, fall, screw: true });
  for (const u of [2, 41]) for (const v of [2, 43]) screw(u, v, 21.6, [0, 0, 50], 0, .7, [u / 9, -v + 1, 14]);
  for (const [u, v] of [[8.6, 13.6], [32.6, 13.6], [8.6, 27.6], [32.6, 27.6], [8.6, 40.6], [32.6, 40.6]]) screw(u, v, 2.8, [0, 0, 15], .42, .95, [1, -v + 2, 9]);
  for (const v of [13, 23.4]) screw(39, v, 13.4, [2, -1, 36], .06, .78, [4, -v + 1, 14]);

  /* cavi e tubi: seguono i pezzi a cui sono attaccati, senza mai comparire o sparire.
     "unplug" è quanto si allontana il connettore quando si sfila */
  const cables = [
    { width: 5.4, strands: 12, a: psu, from: [18.2, 5, 9], b: plug24, to: [34.2, 31.8, 4], bend: [[31, 4, 11], [41, 24, 6]], spread: [.1, .55, 0], unplug: [4, -5, 2], since: .3 },
    { width: 3.6, strands: 8, a: psu, from: [18.2, 2.6, 12], b: gpu, to: [34.2, 24.6, 14.7], bend: [[39, 1.6, 12.6], [46, 33, 16.5]], spread: [.42, .1, .05], unplug: [2, 6, 1], since: .12 }
  ];
  const tubes = [
    { a: pump, from: [21.5, 31.9, 7.4], b: radiator, to: [36.4, 40.4, 11], bend: [[29, 29, 13], [36.6, 30, 15]] },
    { a: pump, from: [21.5, 34.3, 7.4], b: radiator, to: [38.2, 40.4, 14.6], bend: [[28.5, 32.5, 16], [38.4, 31, 18]] }
  ];

  /* ---------- colori: vengono dal tema ---------- */

  let ink = { r: 91, g: 141, b: 239 };
  let paper = { r: 5, g: 5, b: 6 };
  let inkTo = ink;
  let paperTo = paper;
  function toRgb(value) {
    const numbers = value.startsWith('rgb') ? value.match(/[\d.]+/g).map(Number) : null;
    return numbers ? { r: numbers[0], g: numbers[1], b: numbers[2] } : hexToRgb(value);
  }
  function readColors() {
    const style = getComputedStyle(root);
    inkTo = toRgb(style.getPropertyValue('--blue2').trim());
    paperTo = toRgb(style.getPropertyValue('--bg').trim());
  }
  const shade = (amount) => {
    const c = mixRgb(paper, ink, amount);
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
  };
  const drift = (a, b, k) => ({ r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k });

  /* ---------- proiezione: ogni faccia è una trasformazione affine ---------- */

  let width = 0;
  let height = 0;
  let unit = 10;
  let size = 10;
  let centerX = 0;
  let centerY = 0;
  let du = [1, 0], dv = [0, -1], dn = [0, 1], view = [0, 0, 1];
  function aim(yaw, pitch) {
    const cosA = Math.cos(yaw), sinA = Math.sin(yaw), cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    du = [cosA * unit, sinA * sinP * unit];
    dv = [0, -cosP * unit];
    dn = [-sinA * unit, cosA * sinP * unit];
    view = [sinA * cosP, sinP, cosA * cosP];
  }
  const point = (u, v, n) => [
    centerX + (u - 22) * du[0] + (n - 10) * dn[0],
    centerY + (u - 22) * du[1] + (v - 23) * dv[1] + (n - 10) * dn[1]
  ];
  const depth = (u, v, n) => (u - 22) * view[0] + (v - 23) * view[1] + (n - 10) * view[2];
  const matrix = (origin, x, y) => new DOMMatrix([x[0], x[1], y[0], y[1], origin[0], origin[1]]);

  /* ---------- pennelli ---------- */

  let detail = 2; // 2 tutto, 1 senza le righe più fini, 0 solo le forme
  let tone = {};
  function mixTones(strength, broken) {
    tone = {
      line: shade(.5 * strength), fine: shade(.33 * strength), faint: shade(.2 * strength),
      n: shade(.035 * strength), u: shade(.065 * strength), v: shade(.1 * strength),
      light: (k) => shade((.22 + .7 * k * (1 - broken) * (1 - calm * .62)) * strength)
    };
  }

  // angolo del foglio su cui si sta disegnando
  let originX = 0;
  let originY = 0;
  const lay = (path, m) => { const placed = new Path2D(); placed.addPath(path, m); return placed; };

  function write(c, m, scale, lines) {
    for (const [text, x, y, size] of lines) {
      c.save();
      c.setTransform(new DOMMatrix([scale, 0, 0, scale, -originX * scale, -originY * scale]).multiply(m).translate(x, y).scale(1, -1));
      c.font = `800 ${size}px Archivo, sans-serif`;
      c.fillStyle = tone.fine;
      c.fillText(text, 0, 0);
      c.restore();
    }
  }

  function fan(c, m, [x, y, r], turn, led) {
    const base = m.translate(x, y).scale(r);
    c.strokeStyle = tone.fine;
    c.stroke(lay(rim, base));
    if (detail > 1) { c.strokeStyle = tone.faint; c.stroke(lay(spokes, base)); c.strokeStyle = tone.fine; }
    c.stroke(lay(blades, base.rotate(turn * 57.3)));
    c.stroke(lay(hub, base));
    if (led !== undefined) {
      c.save();
      c.strokeStyle = tone.light(led);
      c.lineWidth = Math.max(1.4, unit * .16);
      c.stroke(lay(ring, base));
      c.restore();
    }
  }

  function drawPart(c, scale, { part, at: [u, v, n], size: [l, h, t] }, now, turn) {
    const N = matrix(point(u, v, n + t), du, dv);
    if (part.glass) {
      c.strokeStyle = tone.line;
      c.stroke(lay(sheet().rect(0, 0, l, h).path, N));
      c.strokeStyle = tone.fine;
      c.stroke(lay(part.n, N));
      c.stroke(lay(part.nSoft, N));
      return;
    }
    if (part.screw) {
      // vite: gambo filettato e testa a croce che gira mentre si svita
      const [x, y] = point(u + .45, v + .45, n + 1.9);
      const [x0, y0] = point(u + .45, v + .45, n - 1.2);
      const r = unit * .62;
      c.strokeStyle = tone.fine;
      c.beginPath();
      c.moveTo(x0, y0); c.lineTo(x, y);
      for (let i = 1; i < 6; i += 1) { const k = i / 6, a = x0 + (x - x0) * k, b = y0 + (y - y0) * k; c.moveTo(a - r * .3, b - r * .34); c.lineTo(a + r * .3, b + r * .34); }
      c.stroke();
      c.beginPath();
      c.ellipse(x, y, r * .86, r, 0, 0, TAU);
      c.fillStyle = tone.v; c.fill();
      c.strokeStyle = tone.line;
      const a = open * 16;
      c.moveTo(x - Math.cos(a) * r * .5, y - Math.sin(a) * r * .5); c.lineTo(x + Math.cos(a) * r * .5, y + Math.sin(a) * r * .5);
      c.moveTo(x + Math.sin(a) * r * .5, y - Math.cos(a) * r * .5); c.lineTo(x - Math.sin(a) * r * .5, y + Math.cos(a) * r * .5);
      c.stroke();
      return;
    }
    const V = matrix(point(u, v + h, n), du, dn);
    const Uf = matrix(point(u + l, v, n), dn, dv);
    for (const [m, w, d, fill, main, soft, tiny] of [[V, l, t, tone.v, part.v, part.vSoft], [Uf, t, h, tone.u, part.u, part.uSoft], [N, l, h, tone.n, part.n, part.nSoft, part.nFine]]) {
      const ax = m.a * w, ay = m.b * w, bx = m.c * d, by = m.d * d;
      c.beginPath();
      c.moveTo(m.e, m.f); c.lineTo(m.e + ax, m.f + ay); c.lineTo(m.e + ax + bx, m.f + ay + by); c.lineTo(m.e + bx, m.f + by);
      c.closePath();
      if (!part.open) { c.fillStyle = fill; c.fill(); }
      c.strokeStyle = part.open ? tone.fine : tone.line;
      c.stroke();
      if (soft && detail > 1) { c.strokeStyle = tone.faint; c.stroke(lay(soft, m)); }
      if (tiny && detail > 1) { c.strokeStyle = tone.faint; c.stroke(lay(tiny, m)); }
      if (main && detail > 0) { c.strokeStyle = tone.fine; c.stroke(lay(main, m)); }
    }
    if (detail > 1) {
      if (part.text) write(c, N, scale, part.text);
      if (part.vText) {
        // sul bordo superiore il testo segue la scheda
        write(c, V.translate(0, 0).scale(1, -1).translate(0, -t), scale, part.vText.map(([text, x, y, size]) => [text, x, t - y, size]));
      }
    }
    const beat = (i) => .5 + .5 * Math.sin(now / 620 - i * .9);
    if (part.fans) part.fans.forEach((spec, i) => fan(c, N, spec, (i % 2 ? -1 : 1) * turn));
    if (part.vFan) fan(c, V, part.vFan, turn * .6);
    if (part.side) fan(c, Uf, [part.side[0], part.side[1], part.side[2]], turn, .45 + .4 * beat(part.ringLed * 1.6));
    if (part.top) fan(c, V, part.top, -turn, .45 + .4 * beat(part.ringLed * 1.6));
    if (part.pump) {
      c.save();
      c.strokeStyle = tone.light(.4 + .35 * beat(2));
      c.lineWidth = Math.max(1.4, unit * .17);
      c.stroke(lay(ring, N.translate(3.9, 3.9).scale(2.85)));
      c.restore();
    }
    if (part.led !== undefined) {
      const k = .35 + .65 * beat(part.led);
      c.fillStyle = tone.light(k);
      c.fill(lay(sheet().rect(0, 0, l, h).path, N));
      c.fill(lay(sheet().rect(0, t - 1, l, 1).path, V));
    }
    if (part.strip) {
      // un segmento di luce che scorre lungo la scheda video
      c.save();
      c.lineWidth = Math.max(1.4, unit * .2);
      c.strokeStyle = tone.light(.3);
      c.stroke(lay(sheet().line(1.6, h - .2, l - 1.6, h - .2).path, N));
      const x = 1.6 + (l - 9.2) * (.5 + .5 * Math.sin(now / 1900));
      c.strokeStyle = tone.light(.95);
      c.stroke(lay(sheet().line(x, h - .2, x + 6, h - .2).path, N));
      c.restore();
    }
  }

  const along = (p, q, r, s, k) => { const a = 1 - k; return p.map((_, i) => a * a * a * p[i] + 3 * a * a * k * q[i] + 3 * a * k * k * r[i] + k * k * k * s[i]); };

  // la curva di un cavo, dai pezzi a cui è attaccato
  function curveOf(cable, shift) {
    const plus = (p, q) => p.map((value, i) => value + q[i]);
    const loose = (cable.unplug || [0, 0, 0]).map((value) => value * ease(clamp((open - (cable.since || 0)) / .5)));
    const start = plus(cable.from, shift.get(cable.a));
    const end = plus(plus(cable.to, shift.get(cable.b)), loose);
    return [start, plus(cable.bend[0], shift.get(cable.a)), plus(plus(cable.bend[1], shift.get(cable.b)), loose), end];
  }

  // fascio di fili pettinati, con i fermacavi e il connettore
  function drawCable(c, { cable, curve, k0, k1 }) {
    const count = detail > 1 ? cable.strands : Math.ceil(cable.strands / 2);
    const rows = [];
    c.strokeStyle = tone.fine;
    c.beginPath();
    for (let i = 0; i < count; i += 1) {
      const side = i - (count - 1) / 2;
      const [p, q, r, s] = curve.map((at) => at.map((value, axis) => value + cable.spread[axis] * side * (cable.strands / count)));
      const line = [];
      for (let k = 0; k <= 4; k += 1) line.push(point(...along(p, q, r, s, k0 + (k1 - k0) * k / 4)));
      line.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
      rows.push(line);
    }
    c.stroke();
    c.strokeStyle = tone.line;
    c.beginPath();
    for (const k of [...(k0 === 0 ? [0, 1] : []), 2, ...(k1 === 1 ? [3, 4] : [])]) rows.forEach((line, i) => (i ? c.lineTo(...line[k]) : c.moveTo(...line[k])));
    c.stroke();
  }

  // tubo del liquido: pieno, con la treccia e i raccordi
  function drawTube(c, { curve: [p, q, r, s], k0, k1 }) {
    const steps = detail > 1 ? 9 : 5;
    const half = unit * .62;
    const left = [], right = [];
    for (let i = 0; i <= steps; i += 1) {
      const k = k0 + (k1 - k0) * i / steps;
      const [x, y] = point(...along(p, q, r, s, k));
      const [ax, ay] = point(...along(p, q, r, s, Math.min(1, k + .01)));
      const [bx, by] = point(...along(p, q, r, s, Math.max(0, k - .01)));
      const nx = -(ay - by), ny = ax - bx;
      const long = Math.hypot(nx, ny) || 1;
      left.push([x + nx / long * half, y + ny / long * half]);
      right.push([x - nx / long * half, y - ny / long * half]);
    }
    c.beginPath();
    left.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    [...right].reverse().forEach(([x, y]) => c.lineTo(x, y));
    c.closePath();
    c.fillStyle = tone.u; c.fill();
    c.strokeStyle = tone.line;
    c.beginPath();
    for (const side of [left, right]) side.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (k0 === 0) for (const k of [0, 1]) { c.moveTo(...left[k]); c.lineTo(...right[k]); }
    if (k1 === 1) for (const k of [steps - 1, steps]) { c.moveTo(...left[k]); c.lineTo(...right[k]); }
    c.stroke();
    if (detail > 0) {
      c.strokeStyle = tone.fine;
      c.beginPath();
      for (let k = 0; k < steps; k += 1) { c.moveTo(...left[k]); c.lineTo(...right[k + 1]); c.moveTo(...right[k]); c.lineTo(...left[k + 1]); }
      c.stroke();
    }
  }

  /* ---------- chi copre chi ----------
     Si guarda sempre da davanti, da destra e dall'alto. Se due pezzi sono separati lungo un asse, quello dalla
     parte di chi guarda non può essere coperto dall'altro: da qui un ordine esatto, senza pezzi che saltano. */
  // sagoma sullo schermo: un parallelepipedo in assonometria è un esagono, e bastano le perpendicolari ai suoi lati
  function outline(points, room = 0) {
    const spans = [];
    for (const [dx, dy] of [dv, du, dn]) {
      const size = Math.hypot(dx, dy) || 1;
      let min = Infinity, max = -Infinity;
      for (const [x, y] of points) { const k = (x * dy - y * dx) / size; if (k < min) min = k; if (k > max) max = k; }
      spans.push(min - room, max + room);
    }
    return spans;
  }
  const apart = (a, b) => a[0] > b[1] - .5 || b[0] > a[1] - .5 || a[2] > b[3] - .5 || b[2] > a[3] - .5 || a[4] > b[5] - .5 || b[4] > a[5] - .5;

  function sortParts(items) {
    const size = items.length;
    const waits = new Int16Array(size);
    const next = Array.from({ length: size }, () => []);
    const link = (a, b) => { next[a].push(b); waits[b] += 1; };
    for (let a = 0; a < size; a += 1) for (let b = a + 1; b < size; b += 1) {
      const A = items[a], B = items[b];
      if (apart(A.outline, B.outline)) continue; // sullo schermo non si toccano
      let aFront = false, bFront = false;
      for (let axis = 0; axis < 3; axis += 1) {
        if (A.at[axis] >= B.end[axis] - .02) aFront = true;
        if (B.at[axis] >= A.end[axis] - .02) bFront = true;
      }
      if (aFront && !bFront) link(b, a);
      else if (bFront && !aFront) link(a, b);
      else if (!aFront && !bFront) link(a, b); // si compenetrano: vale l'ordine in cui sono descritti
    }
    const order = [];
    const done = new Uint8Array(size);
    for (let count = 0; count < size; count += 1) {
      let best = -1, stuck = -1;
      for (let i = 0; i < size; i += 1) {
        if (done[i]) continue;
        if (stuck < 0 || items[i].order < items[stuck].order) stuck = i;
        if (waits[i] === 0 && (best < 0 || items[i].order < items[best].order)) best = i;
      }
      if (best < 0) best = stuck;
      done[best] = 1;
      order.push(items[best]);
      next[best].forEach((i) => { waits[i] -= 1; });
    }
    return order;
  }

  /* ---------- figurine ----------
     Ogni pezzo, già disegnato e già sfocato, resta in memoria su un suo foglio. A ogni fotogramma si rifanno solo
     quelli cambiati di più, fino a un tetto fisso; gli altri si spostano e basta. Così il costo non esplode mai. */

  const makeLayer = (scale) => { const el = document.createElement('canvas'); return { el, c: el.getContext('2d'), scale }; };
  const drafts = Array.from({ length: 6 }, () => makeLayer(1));
  const cards = new Map();
  let budget = 44;
  let grain = .25;
  let refreshed = 0;
  let complete = false; // finché mancano figurine non si mostra niente
  let lastOrder = [];
  const grow = (el, w, h) => { if (el.width < w || el.height < h) { el.width = Math.max(el.width, Math.ceil(w / 64) * 64); el.height = Math.max(el.height, Math.ceil(h / 64) * 64); } };

  const bloom = makeLayer(.22);
  const hasFilter = 'filter' in ctx;
  let ratio = 1;
  let rich = true; // sfocatura e bagliore; si spengono solo sui PC che non ce la fanno

  let open = 0;
  let broken = 0;
  let turn = 0;
  let speed = 1;
  let entry = 0;
  let shown = -1;
  let focus = 0;
  let calm = 0;
  let toneNow = 1;

  function draw(now) {
    // sopra ci si legge: più è smontato (a metà pagina), più la luce si abbassa
    toneNow = (width < 760 ? .7 : 1) * (1 - calm * .24);
    mixTones(toneNow, broken);
    const shift = new Map();
    const placed = parts.map((part) => {
      const move = ease(clamp((open - part.from) / (part.to - part.from)));
      const offset = part.away.map((value, i) => value * move + part.fall[i] * broken);
      shift.set(part, offset);
      const at = part.box.slice(0, 3).map((value, i) => value + offset[i]);
      const size = part.box.slice(3);
      const end = at.map((value, i) => value + size[i]);
      // ingombro sullo schermo
      const [lx] = point(at[0], 0, end[2]), [rx] = point(end[0], 0, at[2]);
      const [, ty] = point(at[0], end[1], at[2]), [, by] = point(end[0], at[1], end[2]);
      const corners = [];
      for (const u of [at[0], end[0]]) for (const v of [at[1], end[1]]) for (const n of [at[2], end[2]]) corners.push(point(u, v, n));
      return { part, at, size, end, move, outline: outline(corners), x0: lx, x1: rx, y0: ty, y1: by, order: depth(at[0] + size[0] / 2, at[1] + size[1] / 2, at[2] + size[2] / 2) };
    });
    const axes = placed;
    // cavi e tubi entrano nell'ordine a tratti, ognuno col suo ingombro: così girano davvero attorno agli altri pezzi
    const pieces = (cable, kind, count) => {
      const curve = curveOf(cable, shift);
      return Array.from({ length: count }, (_, i) => {
        const k0 = i / count, k1 = (i + 1) / count;
        const all = [0, .25, .5, .75, 1].map((k) => along(...curve, k0 + (k1 - k0) * k));
        const at = [0, 1, 2].map((axis) => Math.min(...all.map((p) => p[axis])));
        const end = [0, 1, 2].map((axis) => Math.max(...all.map((p) => p[axis])));
        const screen = all.map((p) => point(...p));
        const room = unit * (kind === 'tube' ? .7 : 2);
        return { cable, kind, curve, k0, k1, piece: i, at, end, outline: outline(screen, unit * .6), x0: Math.min(...screen.map((p) => p[0])) - room, x1: Math.max(...screen.map((p) => p[0])) + room, y0: Math.min(...screen.map((p) => p[1])) - room, y1: Math.max(...screen.map((p) => p[1])) + room, order: depth(...along(...curve, (k0 + k1) / 2)) };
      });
    };
    const sorted = sortParts([...placed, ...cables.flatMap((cable) => pieces(cable, 'cable', 6)), ...tubes.flatMap((tube) => pieces(tube, 'tube', 7))]);
    lastOrder = sorted;
    const paint = (c, s, item) => {
      if (item.kind === 'cable') drawCable(c, item);
      else if (item.kind === 'tube') drawTube(c, item);
      else drawPart(c, s, item, now, turn);
    };

    // senza scheda video comporre tante figurine costa più che disegnare: si disegna direttamente, senza sfocatura
    if (!rich) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineWidth = 1;
      drawAxes(ctx, axes);
      sorted.forEach((item) => paint(ctx, ratio, item));
      complete = true;
      return;
    }

    // quanto è vecchia ogni figurina, in pixel di differenza
    const span = 10 + open * 8;
    const tint = [toneNow * 60, ink.r * .12, ink.g * .12, ink.b * .12, paper.r * .3, paper.g * .3, paper.b * .3, broken * 20, calm * 14];
    const room = 14 + unit;
    const visible = [];
    for (const item of sorted) {
      const x = item.x0 - room, y = item.y0 - room, w = item.x1 - item.x0 + room * 2, h = item.y1 - item.y0 + room * 2;
      const outside = x > width || y > height || x + w < 0 || y + h < 0;
      const id = item.part || `${item.kind}${item.cable.a.box[0]}${item.cable.from[1]}.${item.piece}`;
      let card = cards.get(id);
      if (!card) { card = { ...makeLayer(1), shape: null }; cards.set(id, card); }
      item.card = card;
      if (outside && card.shape) { item.skip = true; continue; }
      item.anchor = item.part ? point(...item.at) : point(...along(...item.curve, item.k0));
      const marks = item.part
        ? [point(item.end[0], item.at[1], item.at[2]), point(item.at[0], item.end[1], item.at[2]), point(item.at[0], item.at[1], item.end[2])]
        : [.33, .66, 1].map((k) => point(...along(...item.curve, item.k0 + (item.k1 - item.k0) * k)));
      const blur = Math.round((.85 + Math.min(4.4, Math.max(0, Math.abs(item.order - focus) / span - .3) * 2.1)) / grain) * grain;
      const part = item.part || {};
      const spins = part.fans || part.side || part.top || part.vFan ? turn * 24 : 0;
      const lights = part.led !== undefined || part.pump || part.strip ? now / 130 : 0;
      item.shape = [...marks.flatMap(([mx, my]) => [mx - item.anchor[0], my - item.anchor[1]]), blur * 3, spins, lights, part.screw ? open * 40 : 0, ...tint];
      item.blur = blur;
      item.area = [x, y, w, h];
      item.age = card.shape ? Math.max(...item.shape.map((value, i) => Math.abs(value - card.shape[i]))) : Infinity;
      visible.push(item);
    }
    const stale = visible.filter((item) => item.age > .55).sort((a, b) => b.age - a.age);
    refreshed = Math.min(stale.length, budget);
    for (let i = 0; i < refreshed; i += 1) {
      const item = stale[i];
      const { card, area: [x, y, w, h] } = item;
      const W = Math.ceil(w * ratio), H = Math.ceil(h * ratio);
      const draft = drafts[i % drafts.length];
      grow(card.el, W, H);
      const target = hasFilter ? draft : card;
      grow(target.el, W, H);
      target.c.setTransform(1, 0, 0, 1, 0, 0);
      target.c.clearRect(0, 0, target.el.width, target.el.height);
      originX = x; originY = y;
      target.c.setTransform(ratio, 0, 0, ratio, -x * ratio, -y * ratio);
      target.c.lineWidth = 1;
      paint(target.c, ratio, item);
      if (target === draft) {
        card.c.clearRect(0, 0, card.el.width, card.el.height);
        card.c.filter = `blur(${(item.blur * ratio * (small ? .7 : 1)).toFixed(2)}px)`;
        card.c.drawImage(draft.el, 0, 0, W, H, 0, 0, W, H);
      }
      card.shape = item.shape;
      card.offset = [x - item.anchor[0], y - item.anchor[1]];
      card.size = [W, H];
    }
    originX = originY = 0;
    complete = complete || visible.every((item) => item.card.shape);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!complete) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 1;
    drawAxes(ctx, axes);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const { card, anchor, skip } of sorted) {
      if (skip || !card.shape || !anchor) continue;
      const [W, H] = card.size;
      ctx.drawImage(card.el, 0, 0, W, H, (anchor[0] + card.offset[0]) * ratio, (anchor[1] + card.offset[1]) * ratio, W, H);
    }
    if (hasFilter) ctx.filter = 'none';

    // bagliore: il disegno rimpicciolito e sfumato, sommato a se stesso
    const { el, c } = bloom;
    c.globalCompositeOperation = 'copy';
    if (hasFilter) c.filter = `blur(${(3.2 * ratio).toFixed(1)}px)`;
    c.drawImage(canvas, 0, 0, el.width, el.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .62;
    ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // le linee tratteggiate dei disegni tecnici: da dove viene ogni pezzo
  function drawAxes(c, placed) {
    const presence = clamp((open - .1) / .25) * (1 - broken);
    if (presence <= 0) return;
    c.save();
    c.globalAlpha = presence;
    c.setLineDash([unit * .7, unit * .5, unit * .15, unit * .5]);
    c.strokeStyle = tone.fine;
    c.beginPath();
    for (const { part, size: [l, h, t], move } of placed) {
      if (move < .05 || part.glass || part.screw || part.led > 0) continue;
      const [u, v, n] = part.box;
      const home = [u + l / 2, v + h / 2, n + t / 2];
      c.moveTo(...point(...home));
      c.lineTo(...point(...home.map((value, i) => value + part.away[i] * move)));
    }
    c.stroke();
    c.restore();
  }

  /* ---------- cosa lo muove ---------- */

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const readOf = () => { const room = root.scrollHeight - innerHeight; return room < 40 ? -1 : clamp(scrollY / room); };
  // in cima è appena aperto, a metà pagina è tutto smontato, ai contatti è di nuovo intero
  function wanted(read) {
    if (read < 0) return .3;
    return read < .55 ? .1 + .9 * ease(clamp(read / .5)) : 1 - ease(clamp((read - .6) / .38));
  }
  function pose(now, position) {
    const read = Math.max(0, position);
    unit = size * (1 - open * .15);
    aim(.62 + Math.sin(now / 9000) * .05 + read * .28 + pointer.x * .07, .4 + pointer.y * .05);
    centerY = height * (.57 - read * .05);
    // il fuoco parte dalla scheda video, arretra verso la scheda madre e torna avanti
    focus = 9 + Math.sin(read * TAU * .9) * 11 + open * 5 + Math.sin(now / 5200) * 2.5;
  }

  let small = false;
  let sharp = 1.5;
  function resize() {
    width = innerWidth;
    height = innerHeight;
    small = width < 760;
    // è sfocato: oltre un milione e mezzo di pixel non si vede differenza, si spreca e basta
    ratio = Math.min(devicePixelRatio || 1, sharp, Math.sqrt(1.6e6 / (width * height)));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    bloom.el.width = Math.max(2, Math.round(canvas.width * bloom.scale));
    bloom.el.height = Math.max(2, Math.round(canvas.height * bloom.scale));
    cards.forEach((card) => { card.shape = null; });
    complete = false;
    size = small ? width / 60 : Math.min(height * .74 / 46, width / 74);
    unit = size;
    centerX = small ? width * .55 : width * .59;
  }

  // se il PC fatica si toglie un gradino alla volta: prima le righe fini, poi la risoluzione, poi la sfocatura
  let step = 0;
  function lighten() {
    step += 1;
    if (step === 1) { budget = 26; grain = .6; pace = 40; }
    else if (step === 2) { budget = 18; detail = 1; grain = 1.1; sharp = .8; pace = 48; }
    else if (step === 3) { detail = 1; rich = false; sharp = .5; pace = 62; }
    resize();
  }

  let frame = 0;
  let last = 0;
  let pace = 30;
  let strain = 0;
  let spentNow = 0;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const gap = now - last;
    if (gap < pace) return;
    last = now;
    const dt = Math.min(gap, 120) / 33;
    const follow = 1 - Math.pow(.88, dt);
    const down = root.classList.contains('is-down');
    const read = readOf();
    open += (Math.max(wanted(read), down ? .5 : 0) - open) * follow;
    broken += ((down ? 1 : 0) - broken) * (1 - Math.pow(down ? .8 : .9, dt));
    speed += ((down ? 0 : 1) - speed) * (1 - Math.pow(.95, dt));
    turn += .1 * speed * dt;
    if (complete) entry = Math.min(1, entry + .035 * dt);
    if (entry < 1.001 && entry !== shown) { shown = entry; canvas.style.opacity = entry.toFixed(3); }
    pointer.x += (pointer.tx - pointer.x) * follow * .5;
    pointer.y += (pointer.ty - pointer.y) * follow * .5;
    ink = drift(ink, inkTo, follow);
    paper = drift(paper, paperTo, follow);
    calm += (clamp(read * 6) - calm) * follow;
    pose(now, read);
    const before = performance.now();
    draw(now);
    const spent = performance.now() - before;
    // conta sia il tempo speso qui sia i fotogrammi che arrivano in ritardo
    spentNow = spentNow * .9 + spent * .1;
    const late = gap - pace;
    warm += 1;
    // i primissimi fotogrammi preparano i disegni e non fanno testo
    if (warm > 12) strain = clamp(strain + (late > 180 ? 8 : spent > 22 || late > 40 ? 1 : -.5), 0, 30);
    if (strain > 14 && step < 3) { strain = 0; lighten(); }
  }

  // senza una scheda video vera la sfocatura è lentissima: si parte subito dalla versione leggera
  function hasGraphicsCard() {
    try {
      const gl = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true });
      if (!gl) return false;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return !/swiftshader|llvmpipe|software|basic render/i.test(name);
    } catch { return false; }
  }
  let checked = false;
  let warm = 0;

  // un fotogramma solo ma completo
  function drawAll(now) { const kept = budget; budget = 999; draw(now); budget = kept; }

  function still() {
    readColors();
    ink = inkTo;
    paper = paperTo;
    entry = 1;
    canvas.style.opacity = '1';
    open = .45;
    broken = root.classList.contains('is-down') ? 1 : 0;
    pose(0, .2);
    drawAll(0);
  }

  function run() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (document.hidden) return;
    if (reducedMotion.matches) { still(); return; }
    if (!checked) { checked = true; if (!hasGraphicsCard()) while (step < 3) lighten(); }
    warm = 0;
    readColors();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    pointer.tx = event.clientX / innerWidth * 2 - 1;
    pointer.ty = event.clientY / innerHeight * 2 - 1;
  }, { passive: true });
  addEventListener('resize', () => {
    // su telefono la barra degli indirizzi cambia l'altezza di continuo: non serve ricominciare ogni volta
    if (innerWidth === width && Math.abs(innerHeight - height) < 120) return;
    resize();
    if (!frame) still();
  });
  addEventListener('molinays:motion', run);
  document.addEventListener('visibilitychange', run);
  new MutationObserver(() => { if (frame) readColors(); else if (!document.hidden) still(); }).observe(root, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });

  if (innerWidth < 760) { detail = 1; pace = 40; grain = .6; budget = 26; }
  resize();
  window.machine = {
    get step() { return step; },
    get refreshed() { return refreshed; },
    get spent() { return spentNow.toFixed(1); },
    get order() { return lastOrder.map((item) => ({ id: item.part ? parts.indexOf(item.part) : `${item.kind}${(item.kind === 'cable' ? cables : tubes).indexOf(item.cable)}.${item.piece}`, box: item.outline })); },
    // per le prove: disegna un fotogramma preciso, sempre uguale
    pose(position, amount) { cancelAnimationFrame(frame); frame = 0; canvas.style.opacity = '1'; ink = inkTo; paper = paperTo; open = amount; calm = 0; pose(0, position); drawAll(0); return parts.length; }
  };
  const soon = () => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 700 }) : setTimeout(run, 150));
  if (document.readyState === 'complete') soon();
  else addEventListener('load', soon, { once: true });
})();
