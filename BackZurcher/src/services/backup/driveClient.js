/**
 * 📁 Cliente mínimo de Google Drive para respaldos (unidad compartida + cuenta de servicio)
 *
 * Credenciales (la primera que exista):
 *  - GOOGLE_BACKUP_CREDENTIALS_B64: el JSON de la clave de la cuenta de servicio en base64 (para Railway)
 *  - GOOGLE_BACKUP_CREDENTIALS_FILE: ruta al JSON (para correr local)
 * Unidad compartida: GOOGLE_BACKUP_DRIVE_ID
 *
 * La cuenta de servicio tiene rol "Administrador de contenido": puede crear y mandar a la papelera,
 * no borrar definitivamente. El respaldo nunca borra nada.
 */
const fs = require('fs');
const { GoogleAuth } = require('google-auth-library');

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadCredentials() {
  if (process.env.GOOGLE_BACKUP_CREDENTIALS_B64) {
    return JSON.parse(Buffer.from(process.env.GOOGLE_BACKUP_CREDENTIALS_B64, 'base64').toString('utf8'));
  }
  if (process.env.GOOGLE_BACKUP_CREDENTIALS_FILE) {
    return JSON.parse(fs.readFileSync(process.env.GOOGLE_BACKUP_CREDENTIALS_FILE, 'utf8'));
  }
  return null;
}

function isDriveBackupConfigured() {
  return Boolean(process.env.GOOGLE_BACKUP_DRIVE_ID && (process.env.GOOGLE_BACKUP_CREDENTIALS_B64 || process.env.GOOGLE_BACKUP_CREDENTIALS_FILE));
}

function createDriveClient({ credentials = loadCredentials(), driveId = process.env.GOOGLE_BACKUP_DRIVE_ID } = {}) {
  if (!credentials || !driveId) throw new Error('Respaldo en Drive no configurado (GOOGLE_BACKUP_DRIVE_ID y credenciales)');
  const auth = new GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/drive'] });
  let clientPromise;
  const headers = async () => {
    clientPromise = clientPromise || auth.getClient();
    const { token } = await (await clientPromise).getAccessToken();
    return { Authorization: `Bearer ${token}` };
  };

  // Pedido con reintentos ante límites de Google (403 rate limit / 429 / 5xx)
  async function request(url, options = {}, attempt = 0) {
    const res = await fetch(url, { ...options, headers: { ...(await headers()), ...(options.headers || {}) } });
    if (res.ok) return res.status === 204 ? null : res.json();
    const body = await res.json().catch(() => ({}));
    const reason = body.error?.errors?.[0]?.reason || '';
    const retryable = res.status === 429 || res.status >= 500 || /rateLimitExceeded|userRateLimitExceeded|backendError/.test(reason);
    if (retryable && attempt < 6) {
      await sleep(Math.min(60000, 1000 * 2 ** attempt) + Math.random() * 1000);
      return request(url, options, attempt + 1);
    }
    const err = new Error(`Drive ${res.status}: ${body.error?.message || res.statusText}`);
    err.status = res.status;
    throw err;
  }

  const q = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const listParams = `corpora=drive&driveId=${driveId}&includeItemsFromAllDrives=true&supportsAllDrives=true`;

  async function findChild(parentId, name, folderOnly = false) {
    const query = `'${parentId}' in parents and name='${q(name)}' and trashed=false${folderOnly ? ` and mimeType='${FOLDER_MIME}'` : ''}`;
    const data = await request(`${API}/files?${listParams}&fields=files(id,name,size)&pageSize=10&q=${encodeURIComponent(query)}`);
    return data.files?.[0] || null;
  }

  // Carpetas: crea la ruta "A/B/C" dentro de la unidad (con caché, y sin duplicar si se corre en paralelo)
  const folderCache = new Map();
  function ensureFolder(pathStr) {
    const parts = pathStr.split('/').filter(Boolean);
    if (!parts.length) return Promise.resolve(driveId);
    const key = parts.join('/');
    if (!folderCache.has(key)) {
      folderCache.set(key, (async () => {
        const parentId = await ensureFolder(parts.slice(0, -1).join('/'));
        const name = parts[parts.length - 1];
        const existing = await findChild(parentId, name, true);
        if (existing) return existing.id;
        const created = await request(`${API}/files?supportsAllDrives=true&fields=id`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
        });
        return created.id;
      })().catch(err => { folderCache.delete(key); throw err; }));
    }
    return folderCache.get(key);
  }

  // Sube un archivo (Buffer). Archivos grandes con subida reanudable.
  async function uploadFile({ folderPath, name, buffer, mimeType = 'application/octet-stream', appProperties }) {
    const parentId = await ensureFolder(folderPath);
    const metadata = { name, parents: [parentId], ...(appProperties ? { appProperties } : {}) };
    if (buffer.length <= 5 * 1024 * 1024) {
      const boundary = `zurcher${Date.now()}${Math.random().toString(16).slice(2)}`;
      const body = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
        buffer,
        Buffer.from(`\r\n--${boundary}--`),
      ]);
      return request(`${UPLOAD}/files?uploadType=multipart&supportsAllDrives=true&fields=id,size`, {
        method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
      });
    }
    // Reanudable: pedir la URL de subida y mandar el contenido
    for (let attempt = 0; ; attempt++) {
      const init = await fetch(`${UPLOAD}/files?uploadType=resumable&supportsAllDrives=true&fields=id,size`, {
        method: 'POST',
        headers: { ...(await headers()), 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mimeType, 'X-Upload-Content-Length': String(buffer.length) },
        body: JSON.stringify(metadata),
      });
      const location = init.headers.get('location');
      if (init.ok && location) {
        const res = await fetch(location, { method: 'PUT', headers: { 'Content-Type': mimeType }, body: buffer });
        if (res.ok) return res.json();
        if (attempt >= 4 || (res.status < 500 && res.status !== 429)) throw new Error(`Drive ${res.status} al subir ${name}`);
      } else if (attempt >= 4 || (init.status < 500 && init.status !== 429 && init.status !== 403)) {
        throw new Error(`Drive ${init.status} al iniciar la subida de ${name}`);
      }
      await sleep(2000 * 2 ** attempt);
    }
  }

  return { driveId, request, ensureFolder, findChild, uploadFile };
}

module.exports = { createDriveClient, isDriveBackupConfigured, loadCredentials };
