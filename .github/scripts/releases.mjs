// Legge l'ultima release pubblica di ogni app e scrive assets/releases.json.
// Se GitHub non risponde per un'app, resta quello che c'era.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OWNER = 'Molinays';
const APPS = ['MoliOptimizer', 'MoliHost', 'MoliDriver', 'MoliChess', 'MoliVan', 'MoliDownloader', 'MoliCompressor'];
const FILE = 'assets/releases.json';

const plain = (text) => text
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/[*_`]+/g, '')
  .replace(/\s+/g, ' ')
  .trim();

// Le novità sono i punti elenco delle note, fino alla sezione con i file da scaricare.
export function notesOf(body = '') {
  const notes = [];
  for (const line of body.split(/\r?\n/)) {
    if (/^[#*\s]*(file|files|download|downloads|checksum|checksums|sha-?256)[*:\s]*$/i.test(line)) break;
    const item = line.match(/^[-*+]\s+(.+)$/);
    if (!item || /\.(exe|appimage|zip|msi|apk)\b/i.test(item[1])) continue;
    const bold = item[1].match(/^\*\*(.+?)\*\*[\s.:,-]*(.*)$/);
    const title = bold ? plain(bold[1]).replace(/[.:]$/, '') : '';
    const text = plain(bold ? bold[2] : item[1]).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
    if (text.endsWith(':')) continue; // introduce un sottoelenco
    if (title || text) notes.push({ title, text });
  }
  return notes.slice(0, 4);
}

async function latest(app) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-releases' };
  if (process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
  const response = await fetch(`https://api.github.com/repos/${OWNER}/${app}/releases/latest`, { headers });
  if (!response.ok) throw new Error(`${app}: GitHub risponde ${response.status}`);
  const data = await response.json();
  return {
    tag: data.tag_name,
    date: data.published_at,
    notes: notesOf(data.body || ''),
    assets: (data.assets || []).map(({ name, size, browser_download_url: url }) => ({ name, size, url }))
  };
}

if (process.argv[1] && path.basename(process.argv[1]) === 'releases.mjs') {
  let before = {};
  try { before = JSON.parse(await readFile(FILE, 'utf8')); } catch {}
  const after = {};
  const fresh = [];
  let failed = 0;
  for (const app of APPS) {
    try {
      after[app] = await latest(app);
      if (after[app].tag !== before[app]?.tag) fresh.push(`${app} ${after[app].tag.replace(/^v/, '')}`);
    } catch (error) {
      failed += 1;
      console.error(error.message);
      if (before[app]) after[app] = before[app];
    }
  }
  if (failed === APPS.length) process.exit(1);
  await writeFile(FILE, `${JSON.stringify(after, null, 1)}\n`);
  if (process.env.RUNNER_TEMP) {
    await writeFile(path.join(process.env.RUNNER_TEMP, 'messaggio.txt'), fresh.length ? `Nuova versione: ${fresh.join(', ')}` : 'Aggiornati i file delle release');
  }
  console.log(fresh.length ? `Novità: ${fresh.join(', ')}` : 'Versioni invariate');
}
