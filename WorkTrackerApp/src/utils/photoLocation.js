/**
 * 📍 Ubicación y fecha para el sello de las fotos de obra.
 *
 * - Foto con la cámara: ubicación actual del celular (se reusa 2 min para no demorar cada foto).
 * - Foto de la galería: GPS y fecha guardados dentro de la foto (EXIF). Si no tiene, va sin GPS:
 *   nunca se usa la ubicación actual para una foto vieja.
 */
import * as Location from 'expo-location';

const CACHE_MS = 2 * 60 * 1000;
let cached = null; // { coords, at }
let inFlight = null;

export const getCurrentLocationCached = async () => {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.coords;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return null;
      const timeout = new Promise(resolve => setTimeout(() => resolve(null), 8000));
      const current = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
      const pos = (await Promise.race([current, timeout])) || (await Location.getLastKnownPositionAsync().catch(() => null));
      if (!pos?.coords) return null;
      const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      cached = { coords, at: Date.now() };
      return coords;
    } catch {
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
};

// "28/1,21/1,4230/100" | [28, 21, 42.3] | 28.3617 → grados decimales
const toDegrees = (value) => {
  if (value == null) return null;
  if (typeof value === 'number') return value;
  const parts = Array.isArray(value) ? value : String(value).split(',');
  const nums = parts.map(p => {
    const [a, b] = String(p).split('/').map(Number);
    return b ? a / b : a;
  });
  if (nums.some(n => !Number.isFinite(n))) return null;
  const [d = 0, m = 0, s = 0] = nums;
  return d + m / 60 + s / 3600;
};

/** Lee GPS y fecha de la foto (iOS y Android guardan el EXIF distinto). */
export const readPhotoExif = (exif) => {
  if (!exif || typeof exif !== 'object') return {};
  const gps = exif['{GPS}'] || {};
  const inner = exif['{Exif}'] || {};

  let lat = toDegrees(gps.Latitude ?? exif.GPSLatitude);
  let lng = toDegrees(gps.Longitude ?? exif.GPSLongitude);
  const latRef = gps.LatitudeRef ?? exif.GPSLatitudeRef;
  const lngRef = gps.LongitudeRef ?? exif.GPSLongitudeRef;
  if (lat != null && latRef === 'S') lat = -Math.abs(lat);
  if (lng != null && lngRef === 'W') lng = -Math.abs(lng);

  const takenAt = inner.DateTimeOriginal || exif.DateTimeOriginal || inner.DateTimeDigitized || exif.DateTime || null;

  const result = {};
  if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
    result.latitude = lat;
    result.longitude = lng;
  }
  if (takenAt) result.takenAt = String(takenAt); // "2026:12:17 09:42:11"
  return result;
};
