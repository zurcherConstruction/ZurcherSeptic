// utils/cloudinaryConfig.js
//
// ☁️ Cuentas de Cloudinary
//  - Cuenta principal: CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET
//  - Cuenta temporal (opcional): CLOUDINARY_TEMP_CLOUD_NAME / CLOUDINARY_TEMP_API_KEY / CLOUDINARY_TEMP_API_SECRET
//
// Si la temporal está configurada, TODO lo que se sube va a la temporal. Lo que ya existe en la
// principal se sigue viendo (las URLs son públicas) y:
//  - al borrar: si el archivo no está en la temporal, se borra de la principal
//  - al listar (Galería, imágenes del Newsletter): se muestran las dos cuentas
// Para volver a la principal: borrar las 3 variables CLOUDINARY_TEMP_* (no hay que cambiar nada más).
//
// Todos los archivos que usan require('cloudinary').v2 comparten esta configuración (es un único objeto).

const cloudinary = require('cloudinary').v2;
require('dotenv').config(); // Asegúrate que esto esté aquí

const MAIN = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
};
const TEMP = process.env.CLOUDINARY_TEMP_CLOUD_NAME && process.env.CLOUDINARY_TEMP_API_KEY && process.env.CLOUDINARY_TEMP_API_SECRET
  ? {
    cloud_name: process.env.CLOUDINARY_TEMP_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_TEMP_API_KEY,
    api_secret: process.env.CLOUDINARY_TEMP_API_SECRET,
  }
  : null;
const useTemp = Boolean(TEMP && TEMP.cloud_name !== MAIN.cloud_name);

cloudinary.config(useTemp ? TEMP : MAIN);

// Nombres de las cuentas de la empresa (para reconocer URLs propias)
const companyCloudNames = () => [MAIN.cloud_name, useTemp ? TEMP.cloud_name : null].filter(Boolean);

if (useTemp && !cloudinary.__zurcherDualAccount) {
  cloudinary.__zurcherDualAccount = true;
  console.log(`☁️ Cloudinary: subiendo a la cuenta TEMPORAL "${TEMP.cloud_name}"; la principal "${MAIN.cloud_name}" queda para ver/borrar/listar lo anterior`);

  // Borrar: primero en la temporal; si no está ahí, en la principal
  const originalDestroy = cloudinary.uploader.destroy.bind(cloudinary.uploader);
  cloudinary.uploader.destroy = function destroy(publicId, options, callback) {
    if (typeof options === 'function') { callback = options; options = {}; }
    const opts = options || {};
    const run = (async () => {
      const result = await originalDestroy(publicId, opts);
      if (result?.result === 'not found' && !opts.cloud_name && MAIN.cloud_name) {
        try {
          return await originalDestroy(publicId, { ...opts, ...MAIN });
        } catch (err) {
          console.warn(`⚠️ Cloudinary: no se pudo borrar "${publicId}" de la cuenta principal: ${err.message || err.error?.message}`);
        }
      }
      return result;
    })();
    if (callback) {
      run.then(r => callback(undefined, r), e => callback(e));
    }
    return run;
  };

  // Listar: lo de la temporal + lo de la principal (si la principal no responde, solo la temporal)
  const originalResources = cloudinary.api.resources.bind(cloudinary.api);
  cloudinary.api.resources = function resources(options, callback) {
    if (typeof options === 'function') { callback = options; options = {}; }
    const opts = options || {};
    const run = (async () => {
      const primary = await originalResources(opts);
      // Páginas siguientes o pedidos a una cuenta puntual: sin mezclar
      if (opts.next_cursor || opts.cloud_name || !MAIN.cloud_name) return primary;
      try {
        const main = await originalResources({ ...opts, ...MAIN });
        const seen = new Set((primary.resources || []).map(r => r.secure_url));
        const extra = (main.resources || []).filter(r => !seen.has(r.secure_url));
        return { ...primary, resources: [...(primary.resources || []), ...extra] };
      } catch (err) {
        console.warn(`⚠️ Cloudinary: no se pudo listar la cuenta principal (${err.message || err.error?.message}); se muestra solo la temporal`);
        return primary;
      }
    })();
    if (callback) {
      run.then(r => callback(undefined, r), e => callback(e));
    }
    return run;
  };
}

module.exports = { cloudinary, companyCloudNames };
