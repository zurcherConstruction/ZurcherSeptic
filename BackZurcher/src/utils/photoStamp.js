'use strict';

/**
 * 🏷️ Sello en las fotos de obra: dirección y fecha/hora escritas sobre la imagen.
 * La dirección es la del lugar donde se sacó la foto (GPS → calle). Si no hay GPS o no se encuentra,
 * se usa la dirección cargada en la obra.
 *
 * Lo dibuja Cloudinary al subir (transformación "incoming"), así queda grabado en la foto guardada
 * y no depende de que el servidor tenga fuentes instaladas.
 */
const sharp = require('sharp');
const { reverseGeocode } = require('../services/geoService');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Al subir, Cloudinary muestra la coma escapada como "%2C": se reemplaza por "‚" (U+201A), que se ve igual.
// Otros caracteres rompen la capa de texto: se sacan.
const LOW_COMMA = '\u201A';
const cleanText = (s) => String(s || '')
  .replace(/[\/\\%#?&]/g, ' ')
  .replace(/,/g, LOW_COMMA)
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 90);

/**
 * Fecha del sello, siempre en hora de Florida:
 * - Instante con zona (ISO con Z u offset, ej. "2026-12-17T14:06:18.000Z") → se pasa a hora de Florida.
 * - Hora "de pared" sin zona: "2026:12:17 09:42:11" (EXIF de la foto) o "2026-12-17T09:42:11" → tal cual.
 * - Sin fecha válida → ahora en hora de Florida.
 */
function formatStampDate(value) {
  const str = String(value || '');
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(str) && !Number.isNaN(Date.parse(str))) {
    return floridaNow(new Date(str));
  }
  const m = str.match(/^(\d{4})[-:](\d{2})[-:](\d{2})[T ](\d{2}):(\d{2})/);
  if (m) {
    const [, y, mo, d, h, mi] = m;
    const hour = Number(h);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${MONTHS[Number(mo) - 1] || mo} ${Number(d)}, ${y} · ${h12}:${mi} ${ampm}`;
  }
  return floridaNow(new Date());
}

function floridaNow(date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).formatToParts(date).map(x => [x.type, x.value]));
  return `${p.month} ${p.day}, ${p.year} · ${p.hour}:${p.minute} ${p.dayPeriod}`;
}

/** Ancho real de la foto (ya girada según EXIF), para escalar la letra. */
async function getDisplayWidth(buffer) {
  try {
    const meta = await sharp(buffer).metadata();
    const rotated = meta.orientation >= 5 && meta.orientation <= 8;
    return (rotated ? meta.height : meta.width) || 800;
  } catch {
    return 800;
  }
}

/**
 * Devuelve la transformación de Cloudinary con el sello, o null si no hay nada para escribir.
 * @param {Buffer} buffer  imagen original
 * @param {{ address?: string, dateTime?: string, latitude?: any, longitude?: any }} info
 */
async function buildPhotoStamp(buffer, { address, dateTime, latitude, longitude } = {}) {
  const lines = [];

  // Dirección donde se sacó la foto (por GPS); si no hay, la de la obra
  let placeAddress = null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (latitude != null && longitude != null && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
    placeAddress = await reverseGeocode(lat, lng);
  }
  const addr = cleanText(placeAddress || address);
  if (addr) lines.push(addr);
  lines.push(cleanText(formatStampDate(dateTime)));

  const width = await getDisplayWidth(buffer);
  const fontSize = Math.max(14, Math.min(64, Math.round(width * 0.028)));
  const lineHeight = Math.round(fontSize * 1.25);
  const margin = Math.round(fontSize * 0.4);

  // La última línea va abajo de todo; las anteriores, encima
  return lines.map((text, i) => ({
    overlay: { font_family: 'Arial', font_size: fontSize, font_weight: 'bold', text },
    color: '#FFFFFF',
    background: 'rgb:000000B3',
    gravity: 'south_west',
    x: margin,
    y: margin + (lines.length - 1 - i) * lineHeight,
  }));
}

module.exports = { buildPhotoStamp, formatStampDate };
