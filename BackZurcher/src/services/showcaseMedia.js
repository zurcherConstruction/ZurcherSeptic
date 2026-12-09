// 🎬 Fotos y videos de la galería (carpeta work_gallery de Cloudinary) para el portafolio /our-work.
//
// La API de administración de Cloudinary tiene límite de pedidos por hora, y el enlace se manda a
// muchos clientes: por eso el listado se guarda 5 minutos en memoria. Subir o borrar desde el
// Gallery Manager lo invalida.
const { cloudinary } = require('../utils/cloudinaryConfig');

const FOLDER = 'work_gallery';
const CACHE_MS = 5 * 60 * 1000;

let cached = null; // { at, media }
let pending = null;

const invalidateShowcaseCache = () => { cached = null; };

// Las transformaciones se arman sobre la URL (y no con cloudinary.url) porque la foto puede estar
// en la cuenta principal o en la temporal.
const transform = (url, t) => url.replace('/upload/', `/upload/${t}/`);
const withExt = (url, ext) => url.replace(/\.[a-z0-9]+(\?.*)?$/i, `.${ext}`);

const toMedia = (r) => {
  const isVideo = r.resource_type === 'video';
  const url = r.secure_url;
  return {
    url,
    publicId: r.public_id,
    type: isVideo ? 'video' : 'image',
    width: r.width || null,
    height: r.height || null,
    duration: r.duration || null,
    createdAt: r.created_at,
    thumb: isVideo
      ? withExt(transform(url, 'so_1,w_900,c_limit,q_auto'), 'jpg')
      : transform(url, 'w_900,c_limit,q_auto,f_auto'),
    // Videos: la misma versión 1280x720 que genera el Gallery Manager al subir (ya está lista)
    large: isVideo
      ? withExt(transform(url, 'c_limit,h_720,q_auto:low,w_1280'), 'mp4')
      : transform(url, 'w_2000,c_limit,q_auto,f_auto'),
  };
};

const listType = async (resource_type) => {
  const r = await cloudinary.api.resources({ type: 'upload', prefix: FOLDER, max_results: 500, resource_type });
  return (r.resources || []).map(toMedia);
};

const fetchMedia = async () => {
  const [images, videos] = await Promise.all([listType('image'), listType('video')]);
  return [...images, ...videos].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

/** Lista de fotos y videos de la galería (con caché). fresh=true la vuelve a pedir. */
const getShowcaseMedia = async ({ fresh = false } = {}) => {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.media;
  if (!pending) {
    pending = fetchMedia()
      .then((media) => { cached = { at: Date.now(), media }; return media; })
      .finally(() => { pending = null; });
  }
  try {
    return await pending;
  } catch (err) {
    // Si Cloudinary falla, mejor mostrar lo último que se tenía que una página vacía
    if (cached) {
      console.warn(`⚠️ Portafolio: Cloudinary no respondió (${err.message || err.error?.message}); se usa la lista anterior`);
      return cached.media;
    }
    throw err;
  }
};

/** Miniatura y versión grande de una foto (las fotos de obras también están en Cloudinary) */
const photoVariants = (url) => {
  const isCloudinary = /res\.cloudinary\.com\/.+\/upload\//.test(url || '');
  return {
    thumb: isCloudinary ? transform(url, 'w_900,c_limit,q_auto,f_auto') : url,
    large: isCloudinary ? transform(url, 'w_2000,c_limit,q_auto,f_auto') : url,
  };
};

module.exports = { getShowcaseMedia, invalidateShowcaseCache, photoVariants, SHOWCASE_FOLDER: FOLDER };
