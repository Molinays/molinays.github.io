/* I puzzle di MoliChess in home. Si comincia dal finale di Morphy contro il duca Karl e il conte
   Isouard (Parigi, 1858), poi altri cinque dal database dell'app, sempre più difficili.
   Tutti matti in due col Bianco: si gioca con un clic, trascinando i pezzi o da tastiera. */
(() => {
  const root = byId('puzzle');
  if (!root) return;

  const PUZZLES = [
    { fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4', line: 'b3b8 d7b8 d1d8' },
    { level: 1090, fen: 'r3kb1r/pp1b1ppp/4P3/3P3Q/1np2p2/2P1B3/PP1N1PPP/R3KB1R', line: 'h5f7 e8d8 f7d7' },
    { level: 1500, fen: '5b1r/1Q2p3/6pp/5k2/3pN3/5K1n/PP5P/7R', line: 'b7d5 e7e5 d5d7' },
    { level: 1800, fen: '3Q1r2/5Nkp/4B1p1/8/8/2K1p3/5n1P/4R3', line: 'd8d4 g7g8 d4h8' },
    { level: 2030, fen: 'r2qkbnr/ppp2ppp/2np4/4N3/2B1P1b1/2N5/PPPP1PPP/R1BbK2R', line: 'c4f7 e8e7 c3d5' },
    { level: 2210, fen: '8/pp2p2k/3p3p/5P2/1p2P1R1/2r1Q1P1/q3N1K1/3R4', line: 'e3h6 h7h6 d1h1' }
  ];
  const lineOf = (puzzle) => puzzle.line.split(' ').map((move) => [move.slice(0, 2), move.slice(2, 4)]);
  let number = 0;
  let LINE = lineOf(PUZZLES[0]);
  const FILES = 'abcdefgh';
  const index = (name) => (8 - Number(name[1])) * 8 + FILES.indexOf(name[0]);
  const nameOf = (i) => FILES[i % 8] + (8 - Math.floor(i / 8));
  const isWhite = (piece) => piece === piece.toUpperCase();
  const boardEl = byId('puzzle-board');
  const statusEl = byId('puzzle-status');
  const hintButton = byId('puzzle-hint');
  const storyEl = byId('puzzle-story');

  let board = [];
  let step = 0;
  let selected = -1;
  let cursor = 0;
  let busy = false;
  let solved = false;
  let last = [];
  let hinted = false;
  let message = 'puzzle.start';
  let run = 0; // cambia a ogni "Ricomincia": le mosse in ritardo di prima non valgono più

  function parse(fen) {
    const cells = [];
    for (const char of fen.replaceAll('/', '')) {
      if (/\d/.test(char)) cells.push(...Array(Number(char)).fill(''));
      else cells.push(char);
    }
    return cells;
  }

  /* ---------- regole ---------- */

  const STEPS = {
    n: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]],
    b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
    r: [[1, 0], [-1, 0], [0, 1], [0, -1]]
  };
  STEPS.q = STEPS.k = [...STEPS.b, ...STEPS.r];

  // case raggiungibili senza guardare se il re resta sotto scacco
  function reach(cells, from, attacksOnly = false) {
    const piece = cells[from];
    const white = isWhite(piece);
    const kind = piece.toLowerCase();
    const row = Math.floor(from / 8);
    const col = from % 8;
    const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const found = [];
    if (kind === 'p') {
      const dir = white ? -1 : 1;
      for (const side of [-1, 1]) {
        const target = (row + dir) * 8 + col + side;
        if (!inside(row + dir, col + side)) continue;
        if (attacksOnly || (cells[target] && isWhite(cells[target]) !== white)) found.push(target);
      }
      if (attacksOnly) return found;
      if (inside(row + dir, col) && !cells[from + dir * 8]) {
        found.push(from + dir * 8);
        if (row === (white ? 6 : 1) && !cells[from + dir * 16]) found.push(from + dir * 16);
      }
      return found;
    }
    for (const [dr, dc] of STEPS[kind]) {
      let r = row + dr;
      let c = col + dc;
      while (inside(r, c)) {
        const target = r * 8 + c;
        if (!cells[target]) found.push(target);
        else {
          if (isWhite(cells[target]) !== white) found.push(target);
          break;
        }
        if (kind === 'n' || kind === 'k') break;
        r += dr;
        c += dc;
      }
    }
    return found;
  }

  function moved(cells, from, to) {
    const next = [...cells];
    next[to] = next[from];
    next[from] = '';
    return next;
  }

  function legal(cells, from) {
    const white = isWhite(cells[from]);
    return reach(cells, from).filter((to) => {
      const next = moved(cells, from, to);
      const king = next.indexOf(white ? 'K' : 'k');
      return !next.some((piece, i) => piece && isWhite(piece) !== white && reach(next, i, true).includes(king));
    });
  }

  // matto: re sotto scacco e nessuna mossa che lo salvi
  function isMate(cells) {
    const king = cells.indexOf('k');
    const attacked = cells.some((piece, i) => piece && isWhite(piece) && reach(cells, i, true).includes(king));
    return attacked && !cells.some((piece, i) => piece && !isWhite(piece) && legal(cells, i).length);
  }

  /* ---------- disegno ---------- */

  const squares = Array.from({ length: 64 }, (_, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `sq ${(Math.floor(i / 8) + i) % 2 ? 'dark' : 'light'}`;
    el.dataset.square = nameOf(i);
    boardEl.append(el);
    return el;
  });

  function paint() {
    const targets = selected >= 0 ? legal(board, selected) : [];
    squares.forEach((el, i) => {
      const piece = board[i];
      const id = piece ? (isWhite(piece) ? 'w' : 'b') + piece.toLowerCase() : '';
      if (el.dataset.piece !== id) {
        el.dataset.piece = id;
        el.innerHTML = id ? `<svg class="piece" aria-hidden="true"><use href="assets/img/pieces.svg#${id}"/></svg>` : '';
      }
      el.classList.toggle('is-selected', i === selected);
      el.classList.toggle('is-target', targets.includes(i));
      el.classList.toggle('is-last', last.includes(i));
      el.classList.toggle('is-hint', hinted && selected < 0 && !solved && i === index(LINE[step][0]));
      el.classList.toggle('is-mate', solved && piece === 'k');
      el.classList.toggle('is-own', Boolean(piece) && isWhite(piece) && !solved);
      el.tabIndex = i === cursor ? 0 : -1;
      el.setAttribute('aria-label', piece ? `${nameOf(i)}, ${t(`piece.${id}`)}` : nameOf(i));
      if (i === selected) el.setAttribute('aria-pressed', 'true');
      else el.removeAttribute('aria-pressed');
    });
    statusEl.textContent = t(message);
    root.classList.toggle('is-solved', solved);
    // risolto uno, il pulsante dell'aiutino porta al prossimo
    hintButton.textContent = t(solved ? 'puzzle.another' : 'puzzle.hint');
    hintButton.classList.toggle('ghost', !solved);
    const { level } = PUZZLES[number];
    storyEl.textContent = level ? t('puzzle.from', { n: number + 1, total: PUZZLES.length, level }) : t('puzzle.story');
  }

  function say(key) {
    message = key;
    statusEl.textContent = t(key);
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reducedMotion.matches ? Math.min(ms, 350) : ms));

  // sposta il pezzo e lo fa scivolare dalla casa di partenza
  function play(from, to, slide = true) {
    const a = squares[from].getBoundingClientRect();
    const b = squares[to].getBoundingClientRect();
    board = moved(board, from, to);
    last = [from, to];
    selected = -1;
    paint();
    const piece = squares[to].firstElementChild;
    if (slide && !reducedMotion.matches && piece?.animate) {
      piece.animate(
        [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }],
        { duration: 260, easing: 'cubic-bezier(.2, .9, .2, 1)' }
      );
    }
  }

  // al matto un'onda parte dal re e attraversa la scacchiera
  function celebrate() {
    if (reducedMotion.matches) return;
    const king = board.indexOf('k');
    squares.forEach((el, i) => {
      const distance = Math.hypot(Math.floor(i / 8) - Math.floor(king / 8), (i % 8) - (king % 8));
      el.animate(
        [{ transform: 'none', filter: 'none' }, { transform: 'scale(.8)', filter: 'brightness(1.7)' }, { transform: 'none', filter: 'none' }],
        { duration: 420, delay: distance * 65, easing: 'ease-out' }
      );
    });
  }

  async function attempt(from, to, slide = true) {
    const token = run;
    const [goodFrom, goodTo] = LINE[step].map(index);
    busy = true;
    hinted = false;
    cursor = to;
    // l'ultima mossa può averne di equivalenti: vale qualunque matto
    const good = (from === goodFrom && to === goodTo) || (step === LINE.length - 1 && isMate(moved(board, from, to)));
    if (!good) {
      const before = board;
      const lastBefore = last;
      play(from, to, slide);
      say('puzzle.wrong');
      await wait(850);
      if (token !== run) return;
      board = before;
      last = lastBefore;
      cursor = from;
      paint();
      busy = false;
      return;
    }
    play(from, to, slide);
    step += 1;
    if (step === LINE.length) {
      solved = true;
      message = number ? 'puzzle.mate' : 'puzzle.solved';
      paint();
      busy = false;
      // l'onda parte quando la torre è arrivata
      setTimeout(() => { if (token === run) celebrate(); }, slide ? 270 : 0);
      return;
    }
    say('puzzle.good');
    await wait(650);
    if (token !== run) return;
    play(...LINE[step].map(index));
    step += 1;
    say('puzzle.next');
    busy = false;
  }

  function choose(i) {
    if (busy || solved) return;
    cursor = i;
    if (selected >= 0 && legal(board, selected).includes(i)) {
      attempt(selected, i);
      return;
    }
    const own = board[i] && isWhite(board[i]);
    selected = own && selected !== i ? i : -1;
    paint();
  }

  function reset() {
    run += 1;
    LINE = lineOf(PUZZLES[number]);
    board = parse(PUZZLES[number].fen);
    step = 0;
    selected = -1;
    last = [];
    busy = solved = hinted = false;
    cursor = index(LINE[0][0]);
    message = 'puzzle.start';
    paint();
  }

  /* ---------- comandi ---------- */

  let drag = null;
  let skipClick = false;

  boardEl.addEventListener('click', (event) => {
    if (skipClick) { skipClick = false; return; }
    const el = event.target.closest('.sq');
    if (el) choose(squares.indexOf(el));
  });

  // col mouse si può anche trascinare; col dito si tocca, così la pagina continua a scorrere
  boardEl.addEventListener('pointerdown', (event) => {
    skipClick = false;
    const i = squares.indexOf(event.target.closest('.sq'));
    if (event.pointerType !== 'mouse' || event.button || busy || solved || i < 0 || !board[i] || !isWhite(board[i])) return;
    drag = { from: i, x: event.clientX, y: event.clientY, moving: false };
  });
  addEventListener('pointermove', (event) => {
    if (!drag) return;
    // tasto lasciato fuori dalla finestra: il pezzo torna al suo posto
    if (!(event.buttons & 1)) { endDrag(event); return; }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moving && Math.hypot(dx, dy) < 5) return;
    if (!drag.moving) {
      drag.moving = true;
      selected = drag.from;
      paint();
      squares[drag.from].classList.add('is-dragging');
    }
    const piece = squares[drag.from].firstElementChild;
    if (piece) piece.style.translate = `${dx}px ${dy}px`;
  });
  function endDrag(event) {
    if (!drag) return;
    const { from, moving } = drag;
    drag = null;
    if (!moving) return;
    squares[from].classList.remove('is-dragging');
    const piece = squares[from].firstElementChild;
    if (piece) piece.style.translate = '';
    // il clic arriva solo se si lascia sulla stessa casa: dopo questo giro non va più ignorato
    skipClick = true;
    setTimeout(() => { skipClick = false; }, 0);
    const target = event.type === 'pointerup' ? document.elementFromPoint(event.clientX, event.clientY)?.closest('.sq') : null;
    const to = target ? squares.indexOf(target) : -1;
    if (to >= 0 && legal(board, from).includes(to)) attempt(from, to, false);
    else { selected = -1; paint(); }
  }
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);

  boardEl.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selected >= 0) { selected = -1; paint(); return; }
    const delta = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const row = Math.min(7, Math.max(0, Math.floor(cursor / 8) + delta[0]));
    const col = Math.min(7, Math.max(0, (cursor % 8) + delta[1]));
    cursor = row * 8 + col;
    squares.forEach((el, i) => { el.tabIndex = i === cursor ? 0 : -1; });
    squares[cursor].focus();
  });

  byId('puzzle-reset').addEventListener('click', reset);
  hintButton.addEventListener('click', () => {
    if (busy) return;
    if (solved) {
      number = (number + 1) % PUZZLES.length;
      reset();
      return;
    }
    hinted = true;
    selected = -1;
    message = number ? 'puzzle.hintAny' : (step ? 'puzzle.hint2' : 'puzzle.hint1');
    paint();
  });
  onLanguageChange(paint);
  reset();
})();
