/**
 * 💾 Anota en BackupFiles lo que ya subió la copia inicial (upload-backup-to-drive.js), para que el
 * respaldo nocturno no lo vuelva a subir.
 *
 * Uso (desde BackZurcher, DESPUÉS de correr la migración 20261130-backup-files):
 *   node scripts/seed-backup-files.js [carpeta-local]            → solo muestra cuántos anotaría
 *   node scripts/seed-backup-files.js [carpeta-local] --apply    → los anota
 *
 * Lee <carpeta-local>/_indice.csv (archivo ↔ URL), _subidos_drive.json (archivo ↔ id en Drive)
 * y _errores.csv (los que no se pudieron descargar: se anotan como "missing").
 */
const path = require('path');
const fs = require('fs');
process.chdir(path.join(__dirname, '..'));
require('dotenv').config();
const { conn, BackupFile } = require('../src/data');

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const SRC = args.find(a => !a.startsWith('--')) || 'C:\\Respaldo-ZurcherSeptic\\Archivos';

function readCsv(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/).slice(1).map(line => {
    const cells = [];
    const re = /"((?:[^"]|"")*)"(?:,|$)/g;
    let m;
    while ((m = re.exec(line))) cells.push(m[1].replace(/""/g, '"'));
    return cells;
  }).filter(c => c.length >= 2);
}

(async () => {
  const uploaded = JSON.parse(fs.readFileSync(path.join(SRC, '_subidos_drive.json'), 'utf8'));
  const index = readCsv(path.join(SRC, '_indice.csv'));
  const errors = new Map(readCsv(path.join(SRC, '_errores.csv')).map(([rel, url, error]) => [url, error]));

  const rows = [];
  for (const [rel, url] of index) {
    const folder = path.dirname(rel).split(path.sep).join('/');
    if (uploaded[rel]) {
      let size = null;
      try { size = fs.statSync(path.join(SRC, rel)).size; } catch {}
      rows.push({ url, driveFileId: uploaded[rel], folder, size, status: 'done', attempts: 1 });
    } else if (errors.has(url)) {
      rows.push({ url, folder, status: 'missing', attempts: 1, lastError: errors.get(url) });
    }
  }
  const done = rows.filter(r => r.status === 'done').length;
  console.log(`Base: ${process.env.DB_DEPLOY ? 'PRODUCCIÓN' : 'local'} · ${APPLY ? 'APLICANDO' : 'solo muestra (agregar --apply)'}`);
  console.log(`En el índice: ${index.length} · subidos a Drive: ${done} · no disponibles: ${rows.length - done} · sin subir todavía: ${index.length - rows.length}`);

  if (APPLY) {
    for (let i = 0; i < rows.length; i += 500) {
      await BackupFile.bulkCreate(rows.slice(i, i + 500), { ignoreDuplicates: true });
    }
    console.log(`✅ ${rows.length} anotados en BackupFiles (los que ya estaban se saltean)`);
  }
  await conn.close();
})().catch(async err => { console.error('💥', err.message); try { await conn.close(); } catch {} process.exit(1); });
