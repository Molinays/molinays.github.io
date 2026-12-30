const DISCORD_ID = '958753896346566696';
const byId = (id) => document.getElementById(id);
// Le animazioni si accendono e spengono dall'interruttore in testata: molti PC da gioco
// hanno quelle di Windows disattivate, e il sito non deve sembrare fermo per questo.
const MOTION_KEY = 'molinays-motion';
const motionListeners = [];
let motionEnabled = true;
try { motionEnabled = localStorage.getItem(MOTION_KEY) !== 'off'; } catch {}
const reducedMotion = {
  get matches() { return !motionEnabled; },
  addEventListener(_, listener) { motionListeners.push(listener); }
};

const LANGUAGE_STORAGE_KEY = 'molinays-language';
const languageListeners = [];
let currentLanguage = 'it';
try {
  const savedLanguage = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (savedLanguage === 'it' || savedLanguage === 'en') currentLanguage = savedLanguage;
} catch {}

function t(key, vars) {
  const table = translations[currentLanguage] || translations.it;
  let value = table[key];
  if (value === undefined) value = translations.it[key];
  if (value === undefined) value = key;
  if (vars) {
    for (const [name, replacement] of Object.entries(vars)) value = value.split(`{${name}}`).join(String(replacement));
  }
  return value;
}

function onLanguageChange(listener) {
  languageListeners.push(listener);
}

function statusLabel(status) {
  return t(`presence.${status}` in translations.it ? `presence.${status}` : 'presence.offline');
}

function applyTranslations() {
  document.documentElement.lang = currentLanguage;
  document.querySelectorAll('[data-i18n]').forEach((element) => { element.textContent = t(element.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((element) => { element.innerHTML = t(element.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-title]').forEach((element) => { element.setAttribute('title', t(element.dataset.i18nTitle)); });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((element) => { element.setAttribute('aria-label', t(element.dataset.i18nAriaLabel)); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((element) => { element.setAttribute('placeholder', t(element.dataset.i18nPlaceholder)); });
  document.querySelectorAll('[data-i18n-alt]').forEach((element) => { element.setAttribute('alt', t(element.dataset.i18nAlt)); });
  document.querySelectorAll('[data-i18n-content]').forEach((element) => { element.setAttribute('content', t(element.dataset.i18nContent)); });
  const toggle = byId('lang-toggle');
  if (toggle) {
    const next = currentLanguage === 'it' ? 'en' : 'it';
    byId('lang-current').textContent = currentLanguage.toUpperCase();
    byId('lang-next').textContent = next.toUpperCase();
    const label = t(next === 'en' ? 'lang.switchToEnglish' : 'lang.switchToItalian');
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('title', label);
    toggle.dataset.lang = currentLanguage;
  }
}

function setLanguage(next) {
  currentLanguage = next === 'en' ? 'en' : 'it';
  try { localStorage.setItem(LANGUAGE_STORAGE_KEY, currentLanguage); } catch {}
  applyTranslations();
  languageListeners.forEach((listener) => { try { listener(currentLanguage); } catch {} });
}

function announceLanguage() {
  const live = byId('lang-status');
  if (live) live.textContent = t('lang.announce');
}

function setupLanguage() {
  applyTranslations();
  const toggle = byId('lang-toggle');
  if (!toggle) return;
  let swapping = false;
  toggle.addEventListener('click', () => {
    if (swapping) return;
    const next = currentLanguage === 'it' ? 'en' : 'it';
    if (reducedMotion.matches) {
      setLanguage(next);
      announceLanguage();
      return;
    }
    swapping = true;
    toggle.classList.add('is-switching');
    playBootSequence({
      duration: 780,
      coverAt: 300,
      onCover: () => {
        setLanguage(next);
        announceLanguage();
      }
    }).then(() => {
      swapping = false;
      toggle.classList.remove('is-switching');
    });
  });
}

function playBootSequence({ duration = 780, coverAt = 300, onCover } = {}) {
  const boot = byId('boot');
  if (!boot) {
    if (onCover) onCover();
    return Promise.resolve();
  }
  const fill = byId('boot-fill');
  const readout = byId('boot-value');
  document.documentElement.classList.remove('skip-boot');
  boot.style.animation = 'none';
  boot.style.transition = 'none';
  boot.classList.remove('is-done');
  fill.style.transform = 'scaleX(0)';
  readout.textContent = '000%';
  void boot.offsetWidth;
  boot.style.transition = '';
  return new Promise((resolve) => {
    const started = performance.now();
    let covered = false;
    let finished = false;
    const cover = () => {
      if (covered) return;
      covered = true;
      if (onCover) onCover();
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      cover();
      boot.classList.add('is-done');
      resolve();
    };
    const tick = (now) => {
      const progress = Math.min(1, (now - started) / duration);
      fill.style.transform = `scaleX(${progress})`;
      readout.textContent = `${String(Math.round(progress * 100)).padStart(3, '0')}%`;
      if (progress >= coverAt / duration) cover();
      if (progress < 1) requestAnimationFrame(tick);
      else finish();
    };
    requestAnimationFrame(tick);
    setTimeout(finish, duration + 700);
  });
}

let lastPresence = null;
let presenceFailed = false;

function markPresenceUnavailable() {
  presenceFailed = true;
  if (!byId('presence-text')) return;
  byId('presence-text').textContent = t('presence.unavailable');
  
  const presenceDot = byId('presence-dot');
  const avatarDot = byId('avatar-dot');
  
  if (presenceDot) presenceDot.className = 'presence-dot unavailable';
  if (avatarDot) avatarDot.className = 'avatar-dot unavailable';
}

const ACTIVITY_X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
const ACTIVITY_NOTE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17V6l9-2v11"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="15.5" cy="15.5" r="2.5"/></svg>';

function activityIconSources(activity) {
  if (!activity) return [];
  const assets = activity.assets || {};
  const appId = activity.application_id;
  const sources = [];
  for (const raw of [assets.large_image, assets.small_image]) {
    if (!raw || typeof raw !== 'string') continue;
    if (raw.startsWith('mp:external/')) {
      sources.push(`https://media.discordapp.net/external/${raw.slice('mp:external/'.length)}`);
    } else if (raw.startsWith('spotify:')) {
      sources.push(`https://i.scdn.co/image/${raw.slice('spotify:'.length)}`);
    } else if (appId) {
      sources.push(`https://cdn.discordapp.com/app-assets/${appId}/${raw}.png`);
    } else if (/^https?:\/\//.test(raw)) {
      sources.push(raw);
    }
  }
  if (appId) sources.push(`https://dcdn.dstn.to/app-icons/${appId}`);
  return [...new Set(sources)];
}

function setActivityIcon(iconEl, sources, fallback) {
  if (!iconEl) return;
  // stessa immagine di prima: non si ricarica a ogni aggiornamento
  const wanted = sources.join(' ') || fallback;
  if (iconEl.dataset.shown === wanted) return;
  iconEl.dataset.shown = wanted;
  iconEl.replaceChildren();
  if (!sources.length) {
    iconEl.innerHTML = fallback;
    return;
  }
  const img = document.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  let index = 0;
  img.addEventListener('error', () => {
    index += 1;
    if (index < sources.length) {
      img.src = sources[index];
      return;
    }
    img.remove();
    iconEl.innerHTML = fallback;
  });
  img.src = sources[0];
  iconEl.append(img);
}

function renderPresence(presence) {
  if (!presence?.discord_user || !byId('discord-name')) return;
  lastPresence = presence;
  presenceFailed = false;
  const user = presence.discord_user;
  const status = presence.discord_status || 'offline';
  const normalizedStatus = status === 'offline' ? 'offline' : status;
  
  byId('discord-name').textContent = user.global_name || user.username || 'Molinays';
  byId('discord-handle').textContent = `@${user.username || 'molinays'}`;
  byId('presence-text').textContent = statusLabel(normalizedStatus);
  
  const presenceDot = byId('presence-dot');
  const avatarDot = byId('avatar-dot');
  
  if (presenceDot) presenceDot.className = `presence-dot ${normalizedStatus}`;
  if (avatarDot) avatarDot.className = `avatar-dot ${normalizedStatus}`;

  if (user.avatar) {
    const ext = user.avatar.startsWith('a_') ? 'gif' : 'webp';
    byId('discord-avatar').src = `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=128`;
  }

  const spotify = presence.spotify;
  const game = (presence.activities || []).find((activity) => activity.type !== 4 && activity.name !== 'Spotify');
  const iconEl = byId('activity-icon');

  if (spotify) {
    setActivityIcon(iconEl, spotify.album_art_url ? [spotify.album_art_url] : [], ACTIVITY_NOTE_ICON);
    byId('activity-title').textContent = spotify.song || 'Spotify';
    byId('activity-sub').textContent = spotify.artist ? t('presence.byArtist', {artist: spotify.artist}) : t('presence.listening');
  } else if (game) {
    setActivityIcon(iconEl, activityIconSources(game), ACTIVITY_X_ICON);
    byId('activity-title').textContent = game.name || t('presence.activityDiscord');
    byId('activity-sub').textContent = game.details || game.state || t('presence.activityOngoing');
  } else {
    setActivityIcon(iconEl, [], ACTIVITY_X_ICON);
    byId('activity-title').textContent = t('presence.noActivity');
    byId('activity-sub').textContent = t('presence.nothingNow');
  }
}

onLanguageChange(() => {
  if (lastPresence) renderPresence(lastPresence);
  else if (presenceFailed) markPresenceUnavailable();
});

async function loadPresence() {
  try {
    const response = await fetch(`https://api.lanyard.rest/v1/users/${DISCORD_ID}`);
    if (!response.ok) throw new Error('Lanyard non disponibile');
    const result = await response.json();
    if (result.success) renderPresence(result.data);
  } catch {
    // il collegamento in diretta può aver già risposto
    if (!lastPresence) markPresenceUnavailable();
  }
}

function connectPresenceSocket() {
  let retry = 2500;
  let heartbeat;
  const connect = () => {
    const socket = new WebSocket('wss://api.lanyard.rest/socket');
    socket.addEventListener('open', () => { retry = 2500; });
    socket.addEventListener('message', (event) => {
      let packet;
      try { packet = JSON.parse(event.data); } catch { return; }
      if (packet.op === 1) {
        clearInterval(heartbeat);
        heartbeat = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({op:3}));
        }, packet.d.heartbeat_interval);
        socket.send(JSON.stringify({op:2,d:{subscribe_to_id:DISCORD_ID}}));
      } else if (packet.op === 0 && ['INIT_STATE','PRESENCE_UPDATE'].includes(packet.t)) {
        const data = packet.d;
        renderPresence(data?.discord_user ? data : data?.[DISCORD_ID]);
      }
    });
    socket.addEventListener('close', () => {
      clearInterval(heartbeat);
      setTimeout(connect, retry);
      retry = Math.min(retry * 2, 30000);
    });
  };
  connect();
}

function hexToRgb(hex) {
  const value = String(hex).replace('#', '').trim();
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 39, g: 132, b: 255 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function mixRgb(from, to, weight) {
  const mix = (a, b) => Math.round(a + (b - a) * weight);
  return { r: mix(from.r, to.r), g: mix(from.g, to.g), b: mix(from.b, to.b) };
}

function setupTerminal() {
  const dialog=byId('terminal'),form=byId('terminal-form'),input=byId('terminal-input'),output=byId('terminal-output');
  if(!dialog)return;
  const colors={blue:['#3f6fd8','#5b8def'],green:['#20bd70','#83f3a5'],purple:['#925cff','#d0aaff'],red:['#e64b59','#ff9b9b'],amber:['#d6921e','#ffd36f'],yellow:['#e6c31d','#ffe680'],pink:['#df4ca7','#ff9de2'],cyan:['#00a6b7','#77f0f4']};
  const initialTheme=['#3f6fd8','#5b8def'];
  const THEME_KEY='molinays-theme';
  const rememberTheme=(name)=>{try{name?sessionStorage.setItem(THEME_KEY,name):sessionStorage.removeItem(THEME_KEY);}catch{}};
  function setThemeAccents(theme){const rgb=theme[0].match(/[\da-f]{2}/gi).map(value=>parseInt(value,16));document.documentElement.style.setProperty('--blue-soft',`rgba(${rgb.join(',')},.14)`);document.documentElement.style.setProperty('--blue-mid',`rgba(${rgb.join(',')},.3)`);document.documentElement.style.setProperty('--blue-strong',`rgba(${rgb.join(',')},.5)`);document.documentElement.style.setProperty('--blue-faint',`rgba(${rgb.join(',')},.07)`);}
  function applySurfaces(accent){
    const root=document.documentElement.style;
    const base=hexToRgb(accent);
    const tint=(name,hex,weight)=>{const c=mixRgb(hexToRgb(hex),base,weight);root.setProperty(name,`rgb(${c.r}, ${c.g}, ${c.b})`);};
    tint('--bg','#050506',.09);
    tint('--surface','#0b0c0f',.12);
    tint('--raised','#12141a',.15);
    tint('--line','#21242d',.24);
  }
  function applyTheme(theme,reset){
    const root=document.documentElement.style;
    rememberTheme(reset?'':theme);
    if(reset){
      document.documentElement.removeAttribute('data-theme');
      root.setProperty('--blue',initialTheme[0]);
      root.setProperty('--blue2',initialTheme[1]);
      ['--bg','--surface','--raised','--line'].forEach((name)=>root.removeProperty(name));
      setThemeAccents(initialTheme);
      return;
    }
    document.documentElement.dataset.theme=theme;
    root.setProperty('--blue',colors[theme][0]);
    root.setProperty('--blue2',colors[theme][1]);
    setThemeAccents(colors[theme]);
    applySurfaces(colors[theme][0]);
  }
  function runThemeWave(bright,strong,apply){
    if(reducedMotion.matches){apply();return;}
    const wave=document.createElement('div');
    wave.className='theme-wave';
    wave.style.setProperty('--wave-a',bright);
    wave.style.setProperty('--wave-b',strong);
    document.body.append(wave);
    setTimeout(apply,420);
    setTimeout(()=>wave.remove(),1450);
  }
  function runThemeDownload(label,done){
    if(reducedMotion.matches){done();return;}
    const popup=document.createElement('div');
    popup.className='theme-download';
    popup.innerHTML=`<div class="theme-download-head"><i></i><span>${t('terminal.downloadingTheme')} <b></b></span><em>0%</em></div><div class="theme-download-bar"><i></i></div><div class="theme-download-meta">theme-pack / <b></b> · 1.2 kb</div>`;
    const names=popup.querySelectorAll('b');
    names[0].textContent=label;
    names[1].textContent=label;
    document.body.append(popup);
    const fill=popup.querySelector('.theme-download-bar i');
    const pct=popup.querySelector('.theme-download-head em');
    const started=performance.now();
    const duration=780;
    function tick(now){
      const progress=Math.min(1,(now-started)/duration);
      const eased=1-Math.pow(1-progress,3);
      fill.style.transform=`scaleX(${eased.toFixed(3)})`;
      pct.textContent=`${Math.round(eased*100)}%`;
      if(progress<1){requestAnimationFrame(tick);return;}
      pct.textContent='100%';
      setTimeout(()=>{
        popup.classList.add('is-done');
        setTimeout(()=>{popup.remove();done();},430);
      },140);
    }
    requestAnimationFrame(tick);
  }
  let closing=false;
  function openTerminal(){
    if(dialog.open)return;
    closing=false;
    dialog.classList.remove('is-closing');
    dialog.showModal();
    if(!output.childElementCount){print('molios shell [Arch Linux]');print(t('terminal.intro2'));}
    input.focus();
  }
  function closeTerminal(){
    if(!dialog.open||closing)return;
    closing=true;
    dialog.classList.add('is-closing');
    setTimeout(()=>{
      dialog.classList.remove('is-closing');
      if(dialog.open)dialog.close();
      closing=false;
    },300);
  }
  function print(text,type='result'){const line=document.createElement('p');line.className=`terminal-line ${type}`;line.textContent=text;output.append(line);output.scrollTop=output.scrollHeight;}
  
  function commandHelp(){
    print(t('terminal.help.title'));
    print(t('terminal.help.help'));
    print(t('terminal.help.whoami'));
    print(t('terminal.help.projects'));
    print(t('terminal.help.themes'));
    print(t('terminal.help.theme'));
    print(t('terminal.help.fix'));
    print(t('terminal.help.glitch'));
    print(t('terminal.help.clear'));
    print(t('terminal.help.exit'));
  }

  function run(raw){
    const command=raw.trim();
    if(!command)return;
    print(`root@molios ~ $ ${command}`,'command');
    const args=command.toLowerCase().split(/\s+/);
    
    if(args[0]==='help'||args[0]==='man') commandHelp();
    else if(args[0]==='whoami') print(t('terminal.whoami'));
    else if(args[0]==='projects') print(t('terminal.projects'));
    else if(args[0]==='themes') print(t('terminal.themes'));
    else if(args[0]==='fix') {
      if (!window.crash?.isDown) { print(t('terminal.nothingToFix')); return; }
      print(t('terminal.fixing'), 'success');
      setTimeout(() => { closeTerminal(); setTimeout(window.crash.repair, 320); }, 420);
    }
    else if(args[0]==='glitch') {
      print('Kernel panic - not syncing: Fatal exception', 'error');
      setTimeout(() => { closeTerminal(); setTimeout(() => window.crash?.start(), 340); }, 420);
    }
    else if(args[0]==='clear') output.replaceChildren();
    else if(args[0]==='exit') closeTerminal();
    else if(args[0]==='sudo'&&args[1]==='theme'){
      const color=args[2];
      if(color==='reset'){
        print(t('terminal.themeDefault'),'success');
        setTimeout(()=>{closeTerminal();setTimeout(()=>{
          runThemeWave(initialTheme[1],initialTheme[0],()=>applyTheme(null,true));
          runThemeDownload('default',()=>{});
        },240);},380);
        return;
      }
      if(!color||!Object.hasOwn(colors,color)){print(t('terminal.themeNotFound',{list:`${Object.keys(colors).join(', ')}, reset`}),'error');return;}
      print(t('terminal.themeDownloading',{name:color}),'success');
      setTimeout(()=>{closeTerminal();setTimeout(()=>{
        runThemeWave(colors[color][1],colors[color][0],()=>applyTheme(color));
        runThemeDownload(color,()=>{});
      },240);},380);
    } else print(t('terminal.commandNotFound',{name:args[0]}),'error');
  }
  
  let savedTheme='';
  try{savedTheme=sessionStorage.getItem(THEME_KEY)||'';}catch{}
  if(Object.hasOwn(colors,savedTheme)) applyTheme(savedTheme);

  byId('terminal-launch')?.addEventListener('click',openTerminal);
  byId('terminal-close').addEventListener('click',closeTerminal);
  dialog.addEventListener('click',event=>{if(event.target===dialog)closeTerminal();});
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeTerminal();});
  dialog.addEventListener('keydown',event=>{
    if(event.ctrlKey&&event.key.toLowerCase()==='c'){event.preventDefault();closeTerminal();}
  });
  // freccia su e giù: i comandi già scritti, come in una shell vera
  const past=[];
  let at=0;
  input.addEventListener('keydown',event=>{
    if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return;
    event.preventDefault();
    at=Math.min(past.length,Math.max(0,at+(event.key==='ArrowUp'?-1:1)));
    input.value=past[at]||'';
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const line=input.value.trim();
    if(line&&past.at(-1)!==line)past.push(line);
    at=past.length;
    run(input.value);
    input.value='';
  });

  window.openTerminal = openTerminal;
  window.themeWave = (bright, strong) => runThemeWave(bright, strong, () => {});
}

function setupSmoothScroll() {
  let frame = 0;
  function cancel() {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    document.documentElement.style.scrollBehavior = '';
  }
  addEventListener('wheel', cancel, { passive: true });
  addEventListener('touchstart', cancel, { passive: true });
  addEventListener('keydown', cancel);

  function scrollToY(top) {
    cancel();
    const from = scrollY;
    const distance = top - from;
    if (Math.abs(distance) < 2) return;
    const duration = Math.min(650, Math.max(320, Math.abs(distance) * .3));
    const started = performance.now();
    const ease = (value) => 1 - Math.pow(1 - value, 3);
    document.documentElement.style.scrollBehavior = 'auto';
    function step(now) {
      const progress = Math.min(1, (now - started) / duration);
      scrollTo(0, from + distance * ease(progress));
      if (progress < 1) {
        frame = requestAnimationFrame(step);
        return;
      }
      frame = 0;
      document.documentElement.style.scrollBehavior = '';
    }
    frame = requestAnimationFrame(step);
  }

  window.addEventListener('custom-scroll-to', (e) => {
    scrollToY(e.detail.top);
  });

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || link.classList.contains('skip-link') || reducedMotion.matches) return;
    const hash = link.getAttribute('href');
    if (!hash || hash.length < 2) return;
    const target = document.querySelector(hash);
    if (!target) return;
    event.preventDefault();
    history.replaceState(null, '', hash === '#top' ? location.pathname + location.search : hash);
    // il focus segue lo scorrimento, per chi naviga da tastiera
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    
    const offset = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    scrollToY(Math.max(0, Math.round(target.getBoundingClientRect().top + scrollY - offset)));
  });
}

function setupButtonRipples() {
  const selector = '.button, .footer button';
  document.addEventListener('pointerdown', (event) => {
    const element = event.target.closest(selector);
    if (!element || reducedMotion.matches) return;
    const rect = element.getBoundingClientRect();
    const size = Math.max(54, rect.height * 2.5);
    const layer = document.createElement('span');
    layer.className = 'ripple-layer';
    const dot = document.createElement('span');
    dot.className = 'ripple-dot';
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    dot.style.left = `${event.clientX - rect.left - size / 2}px`;
    dot.style.top = `${event.clientY - rect.top - size / 2}px`;
    layer.append(dot);
    element.append(layer);
    setTimeout(() => layer.remove(), 700);
  });
}

function setupBoot() {
  const boot = byId('boot');
  if (!boot || document.documentElement.classList.contains('skip-boot')) return;
  const fill = byId('boot-fill'), value = byId('boot-value');
  const duration = 850;
  const started = performance.now();
  try { sessionStorage.setItem('molinays-booted', '1'); } catch {}
  function tick(now) {
    const progress = Math.min(1, (now - started) / duration);
    fill.style.transform = `scaleX(${progress})`;
    value.textContent = `${String(Math.round(progress * 100)).padStart(3, '0')}%`;
    if (progress < 1) { requestAnimationFrame(tick); return; }
    boot.classList.add('is-done');
  }
  requestAnimationFrame(tick);
}

function setupContactForm() {
  const form = byId('contact-form');
  if (!form) return;
  const key = (form.dataset.accessKey || '').trim();
  const fallback = (form.dataset.fallbackEmail || '').trim();
  const status = byId('contact-status');
  const button = byId('contact-send');
  const name = byId('contact-name');
  const email = byId('contact-email');
  const message = byId('contact-message');
  const fields = [name, email, message];

  let statusKey = '';
  let statusVars = null;
  let statusType = '';
  function say(keyName = '', type = '', vars = null) {
    statusKey = keyName;
    statusVars = vars;
    statusType = type;
    status.textContent = keyName ? t(keyName, vars) : '';
    status.classList.toggle('is-ok', type === 'ok');
    status.classList.toggle('is-error', type === 'error');
  }
  onLanguageChange(() => {
    if (statusKey) status.textContent = t(statusKey, statusVars);
  });

  function validate() {
    let valid = true;
    fields.forEach((field) => {
      const value = field.value.trim();
      const bad = !value || (field === email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value));
      field.classList.toggle('is-invalid', bad);
      field.setAttribute('aria-invalid', String(bad));
      if (bad && valid) field.focus();
      if (bad) valid = false;
    });
    return valid;
  }

  fields.forEach((field) => field.addEventListener('input', () => {
    field.classList.remove('is-invalid');
    field.removeAttribute('aria-invalid');
    if (status.classList.contains('is-error')) say('', '');
  }));

  function sendByMail(data) {
    const subject = encodeURIComponent(t('contact.mailSubject', {name: data.name}));
    const body = encodeURIComponent(`${data.message}\n\n- ${data.name} (${data.email})`);
    location.href = `mailto:${fallback}?subject=${subject}&body=${body}`;
    say('contact.mailOpened', 'ok');
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!validate()) {
      say('contact.checkFields', 'error');
      return;
    }
    const data = {
      name: name.value.trim(),
      email: email.value.trim(),
      message: message.value.trim()
    };
    if (form.elements.botcheck?.checked) {
      say('contact.sent', 'ok');
      return;
    }
    if (!key) {
      if (fallback) {
        sendByMail(data);
        return;
      }
      say('contact.notConnected', 'error');
      return;
    }
    button.disabled = true;
    say('contact.sending');
    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: key,
          subject: t('contact.newSubject', {name: data.name}),
          from_name: 'Molinays portfolio',
          name: data.name,
          email: data.email,
          message: data.message
        })
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok && result.success) {
        form.reset();
        say('contact.sentReply', 'ok');
      } else if (response.status === 429) {
        say('contact.tooMany', 'error');
      } else if (response.status === 400 || response.status === 422) {
        say('contact.badData', 'error');
      } else {
        say('contact.failed', 'error');
      }
    } catch {
      say('contact.network', 'error');
    }
    button.disabled = false;
  });
}

const TYPED_PHRASES = {
  it: [
    'backend developer.',
    'frontend developer.',
    'video editor.',
    'technician.',
    'hardware expert.'
  ],
  en: [
    'backend developer.',
    'frontend developer.',
    'video editor.',
    'technician.',
    'hardware expert.'
  ]
};

function setupTyping() {
  const el = byId('typed');
  if (!el) return;
  let timer = 0;
  let phraseIndex = 0;
  let charIndex = 0;
  let deleting = false;

  function step() {
    const phrases = TYPED_PHRASES[currentLanguage] || TYPED_PHRASES.it;
    const phrase = phrases[phraseIndex % phrases.length];

    if (!deleting) {
      charIndex += 1;
      el.textContent = phrase.slice(0, charIndex);
      if (charIndex >= phrase.length) {
        deleting = true;
        timer = setTimeout(step, 2000);
        return;
      }
    } else {
      charIndex -= 1;
      el.textContent = phrase.slice(0, Math.max(0, charIndex));
      if (charIndex <= 0) {
        deleting = false;
        phraseIndex = (phraseIndex + 1) % phrases.length;
      }
    }
    timer = setTimeout(step, deleting ? 40 : 70);
  }

  function restart() {
    clearTimeout(timer);
    phraseIndex = 0;
    charIndex = 0;
    deleting = false;
    if (reducedMotion.matches) {
      el.textContent = (TYPED_PHRASES[currentLanguage] || TYPED_PHRASES.it)[0];
      return;
    }
    el.textContent = '';
    step();
  }

  restart();
  onLanguageChange(restart);
  reducedMotion.addEventListener('change', restart);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else restart();
  });
}

function setupMobileNav() {
  const toggle = byId('nav-toggle');
  const menu = byId('mobile-menu');
  if (!toggle || !menu) return;
  let open = false;
  const setOpen = (next, focusToggle = false) => {
    open = next;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', t(open ? 'nav.close' : 'nav.menu'));
    menu.hidden = !open;
    if (!open && focusToggle) toggle.focus();
  };
  toggle.addEventListener('click', () => setOpen(!open));
  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && open) setOpen(false, true);
  });
  document.addEventListener('pointerdown', (event) => {
    if (open && !menu.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
  });
  window.addEventListener('scroll', () => {
    if (open && window.scrollY > 24) setOpen(false);
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (open && window.innerWidth > 760) setOpen(false);
  }, { passive: true });
  onLanguageChange(() => setOpen(open));
  setOpen(false);
}

// pagine progetto: lo screenshot si apre a tutta finestra (senza JS resta un link all'immagine)
function setupLightbox() {
  const dialog = byId('lightbox');
  if (!dialog || !dialog.showModal) return;
  const image = dialog.querySelector('img');
  document.querySelectorAll('a[data-zoom]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      image.src = link.href;
      image.alt = link.querySelector('img')?.alt || '';
      dialog.showModal();
    });
  });
  dialog.addEventListener('click', () => dialog.close());
}

// le date si scrivono nella lingua scelta
function renderDates() {
  const format = new Intl.DateTimeFormat(currentLanguage === 'en' ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' });
  document.querySelectorAll('time[data-date]').forEach((el) => {
    const date = new Date(el.dateTime);
    if (!Number.isNaN(date.getTime())) el.textContent = format.format(date);
  });
}

// Versione, data, novità e file dell'ultima release di ogni app.
// 1) assets/releases.json, che un workflow aggiorna da solo a ogni nuova versione;
// 2) ogni tanto una domanda diretta a GitHub, così una release appena uscita si vede subito.
const RELEASE_CHECK_KEY = 'molinays-release-check';
const releases = {};

// le stesse regole di .github/scripts/releases.mjs
function releaseNotes(body) {
  const plain = (text) => text.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim();
  const notes = [];
  for (const line of String(body || '').split(/\r?\n/)) {
    if (/^[#*\s]*(file|files|download|downloads|checksum|checksums|sha-?256)[*:\s]*$/i.test(line)) break;
    const item = line.match(/^[-*+]\s+(.+)$/);
    if (!item || /\.(exe|appimage|zip|msi|apk)\b/i.test(item[1])) continue;
    const bold = item[1].match(/^\*\*(.+?)\*\*[\s.:,-]*(.*)$/);
    const title = bold ? plain(bold[1]).replace(/[.:]$/, '') : '';
    const text = plain(bold ? bold[2] : item[1]).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
    if (!text.endsWith(':') && (title || text)) notes.push({ title, text });
  }
  return notes.slice(0, 4);
}

// in home basta una riga: il titolo della novità o, se manca, la sua prima frase
function shortNote({ title, text }) {
  return (title || text.match(/^.+?[.;](?=\s|$)/)?.[0] || text).replace(/[.;]$/, '');
}

function renderRelease(box, release) {
  const version = release.tag.replace(/^v/, '');
  box.querySelectorAll('[data-release-version]').forEach((el) => { el.textContent = version; });
  box.querySelectorAll('time[data-release-date]').forEach((el) => { if (release.date) el.dateTime = release.date; });
  box.querySelectorAll('[data-asset]').forEach((el) => {
    const pattern = new RegExp(el.dataset.asset);
    const asset = (release.assets || []).find((item) => pattern.test(item.name));
    if (!asset) return;
    const mb = asset.size / 1048576;
    el.textContent = mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(asset.size / 1024)} KB`;
    // il pulsante accanto scarica direttamente quel file
    const button = el.parentElement.querySelector('a.button');
    if (button && /^https:\/\/github\.com\/Molinays\//.test(asset.url || '')) {
      button.href = asset.url;
      button.removeAttribute('target');
      const label = button.querySelector('[data-i18n]');
      label.dataset.i18n = 'project.download';
      label.textContent = t('project.download');
    }
  });

  // le novità scritte a mano valgono per la loro versione: dopo parlano le note della release
  const news = box.querySelector('[data-news-version]');
  if (!news || news.dataset.newsVersion === version) return;
  const notes = release.notes || [];
  if (news.matches('.app-news')) {
    const line = news.querySelector('span');
    line.removeAttribute('data-i18n');
    // due novità se sono corte, altrimenti solo la prima
    const [first, second] = notes.map(shortNote);
    line.textContent = (second && `${first}. ${second}`.length <= 130 ? `${first}. ${second}` : first) || t('news.updated');
    if (!line.textContent.endsWith('.')) line.textContent += '.';
    return;
  }
  const heading = news.querySelector('h2');
  heading.removeAttribute('data-i18n');
  heading.textContent = t('page.news', { v: version });
  const list = news.querySelector('ul');
  list.className = `news rows is-in${notes.length && notes.length < 4 ? ' three' : ''}`;
  list.replaceChildren(...(notes.length ? notes : [{ title: '', text: t('news.updated') }]).map(({ title, text }) => {
    const item = document.createElement('li');
    if (title) {
      const strong = document.createElement('b');
      strong.textContent = title;
      item.append(strong);
    }
    item.append(text);
    return item;
  }));
}

function applyReleases() {
  document.querySelectorAll('[data-release]').forEach((box) => {
    const release = releases[box.dataset.release.split('/')[1]];
    if (release?.tag) renderRelease(box, release);
  });
  renderDates();
}

// una sola serie di richieste ogni quarto d'ora per browser; se GitHub dice basta, si aspetta un'ora
async function askGitHub() {
  const now = Date.now();
  let next = 0;
  try { next = Number(localStorage.getItem(RELEASE_CHECK_KEY)) || 0; } catch {}
  if (now < next) return;
  let pause = 15 * 60000;
  const apps = [...new Set([...document.querySelectorAll('[data-release]')].map((box) => box.dataset.release.split('/')[1]))];
  await Promise.all(apps.map(async (app) => {
    try {
      const response = await fetch(`https://api.github.com/repos/Molinays/${app}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
      if (!response.ok) { pause = 60 * 60000; return; }
      const data = await response.json();
      if (releases[app] && new Date(data.published_at) <= new Date(releases[app].date)) return;
      releases[app] = {
        tag: data.tag_name,
        date: data.published_at,
        notes: releaseNotes(data.body),
        assets: (data.assets || []).map((asset) => ({ name: asset.name, size: asset.size, url: asset.browser_download_url }))
      };
    } catch {}
  }));
  try {
    localStorage.setItem(RELEASE_CHECK_KEY, String(now + pause));
    localStorage.setItem('molinays-releases', JSON.stringify(releases));
  } catch {}
  applyReleases();
}

async function setupReleases() {
  renderDates();
  if (!document.querySelector('[data-release]')) return;
  onLanguageChange(applyReleases);
  const root = document.querySelector('script[src*="assets/app.js"]').src.replace(/assets\/app\.js.*$/, '');
  try {
    const response = await fetch(`${root}assets/releases.json`, { cache: 'no-cache' });
    if (response.ok) Object.assign(releases, await response.json());
  } catch {}
  // quello che GitHub ha già detto a questo browser, se è più recente del file
  try {
    for (const [app, release] of Object.entries(JSON.parse(localStorage.getItem('molinays-releases')) || {})) {
      if (!releases[app] || new Date(release.date) > new Date(releases[app].date)) releases[app] = release;
    }
  } catch {}
  applyReleases();
  askGitHub();
}

// le app: ne resta aperta una sola, e la sua schermata prende il posto di quella di prima
function setupApps() {
  const list = byId('apps');
  if (!list) return;
  const apps = [...list.querySelectorAll('.app')];
  const open = (app) => {
    apps.forEach((item) => {
      const on = item === app;
      item.classList.toggle('is-open', on);
      item.querySelector('.app-head').setAttribute('aria-expanded', String(on));
    });
  };
  apps.forEach((app) => {
    app.querySelector('.app-head').addEventListener('click', (event) => {
      if (app.classList.contains('is-open')) return;
      const head = event.currentTarget;
      const before = head.getBoundingClientRect().top;
      list.classList.add('was-used');
      open(app);
      // su telefono quella sopra si chiude: la riga toccata resta sotto il dito
      const shift = head.getBoundingClientRect().top - before;
      if (Math.abs(shift) > 1) scrollBy({ top: shift, behavior: 'instant' });
    });
  });
  open(apps[0]);
  list.classList.add('is-ready');
}

// i comandi da incollare nel terminale
function setupCopy() {
  document.querySelectorAll('[data-copy]').forEach((button) => {
    let timer = 0;
    button.addEventListener('click', async () => {
      const source = byId(button.dataset.copy);
      try {
        await navigator.clipboard.writeText(source.textContent);
      } catch {
        // senza permesso per gli appunti si seleziona il testo, pronto da copiare a mano
        getSelection().selectAllChildren(source);
        return;
      }
      button.textContent = t('page.copied');
      clearTimeout(timer);
      timer = setTimeout(() => { button.textContent = t('page.copy'); }, 1800);
    });
  });
}

// il sito di MoliHost esiste nelle due lingue
function setupSiteLinks() {
  const update = () => document.querySelectorAll('[data-site="MoliHost"]').forEach((link) => { link.href = `https://molinays.github.io/MoliHost/${currentLanguage === 'it' ? 'it/' : ''}`; });
  update();
  onLanguageChange(update);
}

// la testata segue la pagina e segna la sezione in cui ti trovi
function setupHeader() {
  const bar = document.querySelector('.topbar');
  if (!bar) return;
  const links = [...document.querySelectorAll('.nav a[href^="#"], .mobile-menu a[href^="#"]')];
  const sections = [...new Set(links.map((link) => link.getAttribute('href')))].map((hash) => document.querySelector(hash)).filter(Boolean);
  const update = () => {
    bar.classList.toggle('is-stuck', scrollY > 8);
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const current = atEnd ? sections.at(-1) : sections.filter((section) => section.getBoundingClientRect().top < innerHeight * .4).at(-1);
    links.forEach((link) => {
      if (current && link.getAttribute('href') === `#${current.id}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update, { passive: true });
  update();
}

// gli indirizzi si mostrano senza ".html", anche arrivando da un vecchio link
function setupCleanAddress() {
  if (!location.protocol.startsWith('http') || byId('missing-path')) return;
  const clean = location.pathname.replace(/\/index(\.html)?$/, '/').replace(/\.html$/, '');
  if (clean !== location.pathname) history.replaceState(history.state, '', clean + location.search + location.hash);
}

function setupMotionToggle() {
  const button = byId('motion-toggle');
  const paint = () => {
    document.documentElement.classList.toggle('motion-off', !motionEnabled);
    button?.setAttribute('aria-pressed', String(motionEnabled));
  };
  paint();
  button?.addEventListener('click', () => {
    motionEnabled = !motionEnabled;
    try { localStorage.setItem(MOTION_KEY, motionEnabled ? 'on' : 'off'); } catch {}
    paint();
    motionListeners.forEach((listener) => { try { listener(); } catch {} });
    dispatchEvent(new Event('molinays:motion'));
  });
}

setupCleanAddress();
setupMotionToggle();
setupLanguage();
setupMobileNav();
setupApps();
setupCopy();
setupSiteLinks();
setupHeader();
setupTyping();
if (byId('discord-name')) {
  loadPresence();
  connectPresenceSocket();
}
setupBoot();
setupTerminal();
setupContactForm();
setupSmoothScroll();
setupButtonRipples();
setupLightbox();
setupReleases();

// 404: mostra l'indirizzo che non esiste, come farebbe la shell
if (byId('missing-path')) byId('missing-path').textContent = `zsh: no such file or directory: ${location.pathname}`;
