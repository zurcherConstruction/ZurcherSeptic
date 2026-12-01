/**
 * ☁️→📁 Sube a la unidad compartida de Drive la copia local de archivos (backup-files-local.js)
 *
 * Uso (desde BackZurcher):
 *   node scripts/upload-backup-to-drive.js [carpeta-local]
 *   (por defecto C:\Respaldo-ZurcherSeptic\Archivos)
 *
 * Necesita en el entorno (o .env):
 *   GOOGLE_BACKUP_CREDENTIALS_FILE=C:\Respaldo-ZurcherSeptic\clave-drive.json
 *   GOOGLE_BACKUP_DRIVE_ID=<id de la unidad compartida>
 *
 * - Respeta la misma estructura: Archivos/Propiedades/<dirección>/... y Archivos/General/...
 * - Lleva un registro en <carpeta-local>/_subidos_drive.json (archivo → id en Drive): si se corta,
 *   se vuelve a correr y sigue donde quedó, sin duplicar.
 * - Guarda la URL original de Cloudinary en cada archivo de Drive (propiedad "sourceUrl").
 * - No toca la base de datos ni Cloudinary.
 */
const path = require('path');
const fs = require('fs');
process.chdir(path.join(__dirname, '..'));
require('dotenv').config();
const { createDriveClient } = require('../src/services/backup/driveClient');

const SRC = process.argv[2] || 'C:\\Respaldo-ZurcherSeptic\\Archivos';
const ROOT_FOLDER = process.env.BACKUP_DRIVE_ROOT || 'Archivos';
const CONCURRENCY = 4;
const MANIFEST = path.join(SRC, '_subidos_drive.json');

const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
  '.heic': 'image/heic', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.mov': 'video/quicktime',
  '.webm': 'video/webm', '.doc': 'application/msword', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// _indice.csv: archivo → URL original
function readIndex() {
  const map = new Map();
  const file = path.join(SRC, '_indice.csv');
  if (!fs.existsSync(file)) return map;
  const lines = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/).slice(1);
  for (const line of lines) {
    const m = line.match(/^"((?:[^"]|"")*)","((?:[^"]|"")*)"/);
    if (m) map.set(m[1].replace(/""/g, '"'), m[2].replace(/""/g, '"'));
  }
  return map;
}

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else if (!entry.name.startsWith('_') && !entry.name.endsWith('.part')) out.push(path.relative(base, full));
  }
  return out;
}

(async () => {
  const drive = createDriveClient();
  const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
  const index = readIndex();
  const files = walk(SRC).filter(rel => !manifest[rel]);
  console.log(`📂 ${SRC} → Drive/${ROOT_FOLDER}`);
  console.log(`📋 Ya subidos: ${Object.keys(manifest).length} · Para subir: ${files.length}`);

  let saving = Promise.resolve();
  const saveManifest = () => { saving = saving.then(() => fs.promises.writeFile(MANIFEST, JSON.stringify(manifest))); return saving; };

  let done = 0, failed = 0, bytes = 0, next = 0;
  const errors = [];
  const started = Date.now();
  const worker = async () => {
    while (next < files.length) {
      const rel = files[next++];
      const parts = rel.split(path.sep);
      const name = parts.pop();
      try {
        const buffer = await fs.promises.readFile(path.join(SRC, rel));
        const sourceUrl = index.get(rel);
        const res = await drive.uploadFile({
          folderPath: [ROOT_FOLDER, ...parts].join('/'),
          name,
          buffer,
          mimeType: MIME[path.extname(name).toLowerCase()] || 'application/octet-stream',
          // Drive limita cada propiedad a 124 bytes (nombre + valor); las URLs más largas quedan en _indice.csv
          appProperties: sourceUrl && Buffer.byteLength(`sourceUrl${sourceUrl}`, 'utf8') <= 124 ? { sourceUrl } : undefined,
        });
        manifest[rel] = res.id;
        done++; bytes += buffer.length;
        if (done % 25 === 0) saveManifest();
      } catch (err) {
        failed++; errors.push(`${rel}\t${err.message}`);
      }
      const total = done + failed;
      if (total % 250 === 0) {
        const min = (Date.now() - started) / 60000;
        const rate = total / Math.max(min, 0.01);
        console.log(`   ${total}/${files.length} · subidos ${done} · fallidos ${failed} · ${(bytes / 1073741824).toFixed(2)} GB · ${min.toFixed(1)} min · faltan ~${Math.ceil((files.length - total) / rate)} min`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await saveManifest();
  fs.writeFileSync(path.join(SRC, '_errores_drive.txt'), errors.join('\n'));
  console.log(`\n✅ Terminado: ${done} subidos, ${failed} fallidos, ${(bytes / 1073741824).toFixed(2)} GB`);
  if (failed) console.log(`   Ver ${path.join(SRC, '_errores_drive.txt')} — volver a correr reintenta solo los que faltan`);
})().catch(err => { console.error('💥', err.message); process.exit(1); });
