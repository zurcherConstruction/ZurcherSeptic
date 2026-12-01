/**
 * 💾 Respaldo local de todos los archivos de Cloudinary, organizados por dirección
 *
 * Uso (desde BackZurcher):
 *   node scripts/backup-files-local.js [carpeta-destino]
 *   (por defecto C:\Respaldo-ZurcherSeptic\Archivos)
 *
 * - Solo LEE la base (para saber qué archivos hay y a qué dirección pertenecen).
 * - Descarga cada archivo a <destino>/Propiedades/<dirección>/<tipo>/... o <destino>/General/...
 * - Se puede cortar y volver a correr: salta lo que ya está descargado.
 * - Deja _indice.csv (archivo ↔ URL original) y _errores.csv con lo que no se pudo bajar.
 */
const path = require('path');
const fs = require('fs');
process.chdir(path.join(__dirname, '..'));
require('dotenv').config();

const DEST = process.argv[2] || 'C:\\Respaldo-ZurcherSeptic\\Archivos';
const CONCURRENCY = 6;
const TIMEOUT_MS = 120000;

const { conn } = require('../src/data');
const { buildFileIndex } = require('../src/services/backup/fileIndex');

const csv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function download(url, file) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.status === 404 || res.status === 401 || res.status === 403) return { ok: false, error: `HTTP ${res.status}`, final: true };
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const tmp = `${file}.part`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, file);
      return { ok: true, size: buf.length };
    } catch (err) {
      if (attempt === 3) return { ok: false, error: err.message };
      await sleep(2000 * attempt);
    }
  }
}

(async () => {
  console.log(`📂 Destino: ${DEST}`);
  console.log('🔎 Armando el índice de archivos (solo lectura de la base)...');
  const index = await buildFileIndex(conn, { log: console.log });
  await conn.close();
  console.log(`📋 ${index.length} archivos`);

  // Rutas finales (si dos archivos distintos tienen el mismo nombre en la misma carpeta, se numeran)
  const used = new Set();
  for (const item of index) {
    let rel = path.join(...item.folder.split('/'), item.fileName);
    if (used.has(rel.toLowerCase())) {
      const ext = path.extname(rel);
      let i = 2;
      while (used.has(`${rel.slice(0, -ext.length || undefined)}_${i}${ext}`.toLowerCase())) i++;
      rel = `${rel.slice(0, -ext.length || undefined)}_${i}${ext}`;
    }
    used.add(rel.toLowerCase());
    item.rel = rel;
  }

  fs.mkdirSync(DEST, { recursive: true });

  // Si cambi\u00f3 la organizaci\u00f3n: los archivos ya descargados se MUEVEN a su carpeta nueva (no se vuelven a bajar)
  const previous = new Map(); // url \u2192 ruta anterior
  const prevIndex = path.join(DEST, '_indice.csv');
  if (fs.existsSync(prevIndex)) {
    for (const line of fs.readFileSync(prevIndex, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/).slice(1)) {
      const m = line.match(/^"((?:[^"]|"")*)","((?:[^"]|"")*)"/);
      if (m) previous.set(m[2].replace(/""/g, '"'), m[1].replace(/""/g, '"'));
    }
  }
  let moved = 0;
  for (const item of index) {
    const oldRel = previous.get(item.url);
    if (!oldRel || oldRel === item.rel) continue;
    const from = path.join(DEST, oldRel);
    const to = path.join(DEST, item.rel);
    if (fs.existsSync(from) && !fs.existsSync(to)) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(from, to);
      moved++;
    }
  }
  if (moved) {
    // Borrar carpetas que quedaron vac\u00edas
    const prune = dir => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) prune(path.join(dir, e.name));
      if (dir !== DEST && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    };
    prune(DEST);
    console.log(`\ud83d\udce6 ${moved} archivos movidos a su carpeta nueva`);
  }

  fs.writeFileSync(prevIndex,
    '\ufeffarchivo,url_original,origen,fecha\n' + index.map(i => [i.rel, i.url, i.source, i.date].map(csv).join(',')).join('\n'));

  let done = 0, skipped = 0, failed = 0, bytes = 0;
  const errors = [];
  const started = Date.now();
  let next = 0;

  const worker = async () => {
    while (next < index.length) {
      const item = index[next++];
      const file = path.join(DEST, item.rel);
      if (fs.existsSync(file) && fs.statSync(file).size > 0) { skipped++; continue; }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const r = await download(item.url, file);
      if (r.ok) { done++; bytes += r.size; } else { failed++; errors.push([item.rel, item.url, r.error]); }
      const total = done + skipped + failed;
      if (total % 200 === 0) {
        const min = (Date.now() - started) / 60000;
        console.log(`   ${total}/${index.length} · nuevos ${done} · ya estaban ${skipped} · fallidos ${failed} · ${(bytes / 1073741824).toFixed(2)} GB · ${min.toFixed(1)} min`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  fs.writeFileSync(path.join(DEST, '_errores.csv'),
    '\ufeffarchivo,url_original,error\n' + errors.map(e => e.map(csv).join(',')).join('\n'));
  console.log(`\n✅ Terminado: ${done} descargados, ${skipped} ya estaban, ${failed} fallidos, ${(bytes / 1073741824).toFixed(2)} GB nuevos`);
  if (failed) console.log(`   Ver ${path.join(DEST, '_errores.csv')} (volver a correr el script reintenta los fallidos)`);
})().catch(async err => {
  console.error('💥', err);
  try { await conn.close(); } catch {}
  process.exit(1);
});
