/**
 * 💾 Respaldo nocturno en Google Drive (unidad compartida "Respaldo Sistema Zurcher")
 *
 * Todas las noches (2:30 AM Orlando):
 *  1. Base de datos: exporta todas las tablas a un archivo comprimido
 *     → Base de datos/<AAAA-MM>/zurcher-db-<AAAA-MM-DD>.ndjson.gz
 *     Se guardan los últimos 30 días + el del día 1 de cada mes (el resto va a la papelera de Drive).
 *  2. Archivos: copia a Drive los archivos de Cloudinary que todavía no están respaldados, en la
 *     misma estructura que la copia inicial (Archivos/Propiedades/<dirección>/..., Archivos/General/...).
 *     Lo ya respaldado queda anotado en la tabla BackupFiles.
 *  Si algo falla, avisa por email a los owners.
 *
 * Variables (Railway):
 *  - GOOGLE_BACKUP_DRIVE_ID              id de la unidad compartida
 *  - GOOGLE_BACKUP_CREDENTIALS_B64       clave JSON de la cuenta de servicio, en base64
 *  - BACKUP_NIGHTLY=off                  (opcional) apaga el respaldo automático
 *  - BACKUP_MAX_FILES_PER_RUN            (opcional, por defecto 3000) tope de archivos por noche
 */
const zlib = require('zlib');
const cron = require('node-cron');
const { QueryTypes } = require('sequelize');
const { conn, BackupFile, AISetting, Staff } = require('../../data');
const { createDriveClient, isDriveBackupConfigured } = require('./driveClient');
const { buildFileIndex } = require('./fileIndex');

const TZ = 'America/New_York';
const STATE_KEY = 'backup_status';
const FILES_ROOT = 'Archivos';
const DB_ROOT = 'Base de datos';
const KEEP_DAYS = 30;
const CONCURRENCY = 3;

const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', mp4: 'video/mp4', mov: 'video/quicktime' };
const mimeFor = name => MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';

// ---------------------------------------------------------------------------
// 1. Base de datos → NDJSON comprimido
//    Línea 1: { meta }. Luego, por tabla: { table, columns } y una línea por fila { t, r }.
//    Los binarios (BYTEA) van en base64 como { $b64: "..." }.
// ---------------------------------------------------------------------------
async function exportDatabase() {
  const gzip = zlib.createGzip({ level: 6 });
  const chunks = [];
  gzip.on('data', c => chunks.push(c));
  const done = new Promise((resolve, reject) => { gzip.on('end', resolve); gzip.on('error', reject); });
  const write = obj => new Promise(resolve => {
    const ok = gzip.write(`${JSON.stringify(obj, (k, v) => (v && v.type === 'Buffer' && Array.isArray(v.data) ? { $b64: Buffer.from(v.data).toString('base64') } : v))}\n`);
    if (ok) resolve(); else gzip.once('drain', resolve);
  });

  const tables = await conn.query(
    `SELECT table_name, table_type FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`,
    { type: QueryTypes.SELECT },
  );
  await write({ meta: { createdAt: new Date().toISOString(), database: 'zurcher', tables: tables.length, format: 'ndjson-v1' } });

  let rowsTotal = 0;
  for (const { table_name: table } of tables) {
    const columns = await conn.query(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = :table ORDER BY ordinal_position`,
      { type: QueryTypes.SELECT, replacements: { table } },
    );
    await write({ table, columns });
    // Tablas con binarios (PDFs viejos guardados en la base): de a pocas filas para no llenar la memoria
    const BATCH = columns.some(c => c.data_type === 'bytea') ? 10 : 500;
    for (let offset = 0; ; offset += BATCH) {
      const rows = await conn.query(`SELECT * FROM "${table}" ORDER BY ctid LIMIT ${BATCH} OFFSET ${offset}`, { type: QueryTypes.SELECT });
      for (const r of rows) await write({ t: table, r });
      rowsTotal += rows.length;
      if (rows.length < BATCH) break;
    }
  }
  gzip.end();
  await done;
  return { buffer: Buffer.concat(chunks), tables: tables.length, rows: rowsTotal };
}

async function backupDatabase(drive) {
  const day = todayISO();
  const { buffer, tables, rows } = await exportDatabase();
  const folder = `${DB_ROOT}/${day.slice(0, 7)}`;
  const name = `zurcher-db-${day}.ndjson.gz`;
  const existing = await drive.findChild(await drive.ensureFolder(folder), name);
  if (existing) await trash(drive, existing.id); // si se corrió dos veces el mismo día, queda la última
  await drive.uploadFile({ folderPath: folder, name, buffer, mimeType: 'application/gzip' });
  const trashed = await pruneDatabaseBackups(drive);
  return { name, sizeMB: +(buffer.length / 1048576).toFixed(1), tables, rows, trashed };
}

const trash = (drive, id) => drive.request(`https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true`, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }),
});

// Deja los últimos 30 días y el del día 1 de cada mes
async function pruneDatabaseBackups(drive) {

  const limit = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const q = encodeURIComponent(`name contains 'zurcher-db-' and trashed=false`);
  const data = await drive.request(`https://www.googleapis.com/drive/v3/files?corpora=drive&driveId=${drive.driveId}&includeItemsFromAllDrives=true&supportsAllDrives=true&pageSize=1000&fields=files(id,name)&q=${q}`);
  let trashed = 0;
  for (const f of data.files || []) {
    const m = f.name.match(/zurcher-db-(\d{4}-\d{2}-(\d{2}))/);
    if (m && m[1] < limit && m[2] !== '01') { await trash(drive, f.id); trashed++; }
  }
  return trashed;
}

// ---------------------------------------------------------------------------
// 2. Archivos nuevos de Cloudinary → Drive
// ---------------------------------------------------------------------------
async function backupFiles(drive, { maxFiles = Number(process.env.BACKUP_MAX_FILES_PER_RUN) || 3000 } = {}) {
  const index = await buildFileIndex(conn);
  const known = await BackupFile.findAll({ attributes: ['url', 'status', 'attempts', 'updatedAt'], raw: true });
  const knownMap = new Map(known.map(k => [k.url, k]));
  const weekAgo = Date.now() - 7 * 864e5;
  // Pendientes: nunca respaldados, o "missing" con menos de 5 intentos y último intento hace +7 días
  const pending = index.filter(item => {
    const k = knownMap.get(item.url);
    if (!k) return true;
    return k.status === 'missing' && k.attempts < 5 && new Date(k.updatedAt).getTime() < weekAgo;
  }).slice(0, maxFiles);

  const stats = { indexed: index.length, pending: pending.length, uploaded: 0, missing: 0, failed: 0, bytes: 0, errors: [] };
  let next = 0;
  const worker = async () => {
    while (next < pending.length) {
      const item = pending[next++];
      const prev = knownMap.get(item.url);
      try {
        const res = await fetch(item.url, { signal: AbortSignal.timeout(120000) });
        if ([401, 403, 404].includes(res.status)) {
          stats.missing++;
          await BackupFile.upsert({ url: item.url, folder: item.folder, status: 'missing', attempts: (prev?.attempts || 0) + 1, lastError: `HTTP ${res.status}` });
          continue;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status} al descargar`);
        const buffer = Buffer.from(await res.arrayBuffer());
        const up = await drive.uploadFile({
          folderPath: `${FILES_ROOT}/${item.folder}`,
          name: item.fileName,
          buffer,
          mimeType: mimeFor(item.fileName),
          // Drive limita cada propiedad a 124 bytes (nombre + valor)
          appProperties: Buffer.byteLength(`sourceUrl${item.url}`, 'utf8') <= 124 ? { sourceUrl: item.url } : undefined,
        });
        await BackupFile.upsert({ url: item.url, driveFileId: up.id, folder: item.folder, size: buffer.length, status: 'done', attempts: (prev?.attempts || 0) + 1, lastError: null });
        stats.uploaded++; stats.bytes += buffer.length;
      } catch (err) {
        stats.failed++;
        if (stats.errors.length < 20) stats.errors.push(`${item.fileName}: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return stats;
}

// ---------------------------------------------------------------------------
// Corrida completa + estado + aviso por email si falla
// ---------------------------------------------------------------------------
let running = null;

async function notifyFailure(result) {
  try {
    const { sendEmail } = require('../../utils/notifications/emailService');
    const owners = await Staff.findAll({ where: { role: 'owner', isActive: true }, attributes: ['email'], raw: true });
    const lines = [
      result.database?.error && `Base de datos: ${result.database.error}`,
      result.files?.error && `Archivos: ${result.files.error}`,
      result.files?.failed && `Archivos que no se pudieron copiar: ${result.files.failed}`,
      ...(result.files?.errors || []).slice(0, 10),
    ].filter(Boolean);
    for (const { email } of owners) {
      if (!email) continue;
      await sendEmail({
        to: email,
        subject: '⚠️ Respaldo nocturno en Drive con problemas',
        html: `<p>El respaldo de esta noche en Google Drive tuvo problemas:</p><ul>${lines.map(l => `<li>${String(l).replace(/</g, '&lt;')}</li>`).join('')}</ul><p>Se vuelve a intentar automáticamente la próxima noche.</p>`,
      });
    }
  } catch (err) {
    console.error('⚠️ [Respaldo] no se pudo avisar por email:', err.message);
  }
}

function runNightlyBackup({ skipDatabase = false, skipFiles = false, maxFiles } = {}) {
  if (running) return running;
  running = (async () => {
    const startedAt = new Date();
    const result = { startedAt: startedAt.toISOString() };
    const drive = createDriveClient();
    if (!skipDatabase) {
      try { result.database = await backupDatabase(drive); } catch (err) { result.database = { error: err.message }; }
    }
    if (!skipFiles) {
      try { result.files = await backupFiles(drive, { maxFiles }); } catch (err) { result.files = { error: err.message }; }
    }
    result.finishedAt = new Date().toISOString();
    result.minutes = +((Date.now() - startedAt.getTime()) / 60000).toFixed(1);
    result.ok = !result.database?.error && !result.files?.error && !(result.files?.failed > 0);
    await AISetting.upsert({ key: STATE_KEY, value: result }).catch(() => {});
    const f = result.files || {};
    console.log(`💾 [Respaldo] ${result.ok ? 'OK' : 'CON PROBLEMAS'} · base: ${result.database?.error || `${result.database?.sizeMB} MB`} · archivos: ${f.error || `${f.uploaded} nuevos, ${f.missing} no disponibles, ${f.failed} fallidos`} · ${result.minutes} min`);
    if (!result.ok) await notifyFailure(result);
    return result;
  })().finally(() => { running = null; });
  return running;
}

async function getBackupStatus() {
  const row = await AISetting.findByPk(STATE_KEY).catch(() => null);
  const counts = await BackupFile.findAll({
    attributes: ['status', [conn.fn('COUNT', conn.col('id')), 'n'], [conn.fn('SUM', conn.col('size')), 'bytes']],
    group: ['status'], raw: true,
  }).catch(() => []);
  return {
    configured: isDriveBackupConfigured(),
    running: Boolean(running),
    last: row?.value || null,
    files: Object.fromEntries(counts.map(c => [c.status, { count: Number(c.n), gb: +(Number(c.bytes || 0) / 1073741824).toFixed(2) }])),
  };
}

function startNightlyBackupCron() {
  if (!isDriveBackupConfigured() || process.env.BACKUP_NIGHTLY === 'off') {
    console.log('ℹ️ Respaldo en Drive no configurado (GOOGLE_BACKUP_DRIVE_ID / GOOGLE_BACKUP_CREDENTIALS_B64): respaldo nocturno apagado');
    return;
  }
  cron.schedule('30 2 * * *', () => {
    runNightlyBackup().catch(err => console.error('❌ [Respaldo] nocturno:', err.message));
  }, { timezone: TZ });
  console.log('✅ Respaldo nocturno en Google Drive: todos los días 2:30 AM (base de datos + archivos nuevos)');
}

module.exports = { runNightlyBackup, getBackupStatus, startNightlyBackupCron, exportDatabase, backupFiles, backupDatabase };
