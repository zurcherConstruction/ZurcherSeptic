/**
 * ☁️ Pasa a la cuenta ORIGINAL de Cloudinary los archivos que se subieron a la cuenta TEMPORAL
 *
 * Uso (desde BackZurcher):
 *   node scripts/move-temp-cloudinary-to-main.js           → solo muestra qué haría (no cambia nada)
 *   node scripts/move-temp-cloudinary-to-main.js --apply   → copia los archivos y actualiza la base
 *
 * Necesita en .env: CLOUDINARY_* (original) y CLOUDINARY_TEMP_* (temporal).
 * - Busca en TODAS las columnas de texto/JSON de la base las URLs de la cuenta temporal.
 * - Sube cada archivo a la original con el mismo public_id (misma carpeta).
 * - Reemplaza la URL vieja por la nueva en cada columna donde aparece (una transacción por archivo).
 * - No borra nada de la cuenta temporal (se puede limpiar a mano después de verificar).
 * - Se puede correr de nuevo: lo ya pasado no vuelve a aparecer.
 */
const path = require('path');
process.chdir(path.join(__dirname, '..'));
require('dotenv').config();
const cloudinary = require('cloudinary').v2;
const { QueryTypes } = require('sequelize');
const { conn } = require('../src/data');

const APPLY = process.argv.includes('--apply');
const MAIN = { cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET };
const TEMP_NAME = process.env.CLOUDINARY_TEMP_CLOUD_NAME;
if (!MAIN.cloud_name || !TEMP_NAME) throw new Error('Faltan CLOUDINARY_CLOUD_NAME o CLOUDINARY_TEMP_CLOUD_NAME en .env');

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const URL_RE = new RegExp(`https?://res\\.cloudinary\\.com/${escapeRe(TEMP_NAME)}/[^\\s"'\\\\,)<>]+`, 'g');

// https://res.cloudinary.com/<cloud>/<image|raw|video>/upload/[transformaciones/]v123/<public_id>.<ext>
function parse(url) {
  const m = url.match(/\/(image|raw|video)\/upload\/(?:.*?\/)?v\d+\/(.+)$/);
  if (!m) return null;
  const resourceType = m[1];
  let publicId = decodeURIComponent(m[2].split('?')[0]);
  if (resourceType !== 'raw') publicId = publicId.replace(/\.[a-z0-9]{2,5}$/i, ''); // raw conserva la extensión
  return { resourceType, publicId };
}

(async () => {
  console.log(`Base: ${process.env.DB_DEPLOY ? 'PRODUCCIÓN' : 'local'} · ${APPLY ? 'APLICANDO' : 'solo muestra (agregar --apply para hacerlo)'}`);
  console.log(`Temporal: ${TEMP_NAME} → Original: ${MAIN.cloud_name}\n`);

  const cols = await conn.query(`SELECT table_name, column_name, data_type FROM information_schema.columns
    WHERE table_schema='public' AND data_type IN ('text','character varying','json','jsonb')`, { type: QueryTypes.SELECT });

  // url → [{ table, column, isJson }]
  const found = new Map();
  for (const { table_name: t, column_name: c, data_type: dt } of cols) {
    const isJson = dt.startsWith('json');
    const expr = isJson ? `"${c}"::text` : `"${c}"`;
    const rows = await conn.query(`SELECT ${expr} AS v FROM "${t}" WHERE ${expr} LIKE :like`,
      { type: QueryTypes.SELECT, replacements: { like: `%res.cloudinary.com/${TEMP_NAME}/%` } }).catch(() => []);
    for (const { v } of rows) for (const u of (v.match(URL_RE) || [])) {
      if (!found.has(u)) found.set(u, []);
      const list = found.get(u);
      if (!list.some(p => p.table === t && p.column === c)) list.push({ table: t, column: c, isJson, dataType: dt });
    }
  }
  console.log(`Archivos de la cuenta temporal en la base: ${found.size}`);

  let moved = 0, failed = 0;
  for (const [oldUrl, places] of found) {
    const info = parse(oldUrl);
    const where = places.map(p => `${p.table}.${p.column}`).join(', ');
    if (!info) { console.log(`  ⚠️ No entiendo la URL, se deja: ${oldUrl}`); failed++; continue; }
    console.log(`  • ${info.resourceType} ${info.publicId}  (${where})`);
    if (!APPLY) continue;

    try {
      // Copiar a la original con el mismo public_id (si ya existe, se reutiliza)
      const up = await cloudinary.uploader.upload(oldUrl, {
        ...MAIN, public_id: info.publicId, resource_type: info.resourceType, overwrite: false, use_filename: false, unique_filename: false,
      });
      const newUrl = up.secure_url;
      const check = await fetch(newUrl, { method: 'HEAD' });
      if (!check.ok) throw new Error(`la copia no se ve (HTTP ${check.status})`);

      // Reemplazar la URL en cada columna donde aparece
      await conn.transaction(async (transaction) => {
        for (const p of places) {
          const sql = p.isJson
            ? `UPDATE "${p.table}" SET "${p.column}" = replace("${p.column}"::text, :old, :new)::${p.dataType} WHERE "${p.column}"::text LIKE :like`
            : `UPDATE "${p.table}" SET "${p.column}" = replace("${p.column}", :old, :new) WHERE "${p.column}" LIKE :like`;
          await conn.query(sql, { transaction, replacements: { old: oldUrl, new: newUrl, like: `%${oldUrl}%` } });
        }
      });
      moved++;
      console.log(`    ✅ → ${newUrl}`);
    } catch (err) {
      failed++;
      console.log(`    ❌ ${err.message || err.error?.message}`);
    }
  }

  console.log(`\n${APPLY ? `Listo: ${moved} pasados, ${failed} con error` : `${found.size} para pasar. Correr con --apply para hacerlo.`}`);
  await conn.close();
})().catch(async err => {
  console.error('💥', err.message || err);
  try { await conn.close(); } catch {}
  process.exit(1);
});
