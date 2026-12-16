// 🎬 Portafolio para ventas: página pública /our-work con fotos y videos de los trabajos,
// y enlaces personales (/our-work/:code) que se le mandan a cada cliente.
const crypto = require('crypto');
const { QueryTypes } = require('sequelize');
const { ShowcaseItem, ShowcaseLink, ShowcaseProject, Image, conn } = require('../data');
const { getShowcaseMedia, photoVariants } = require('../services/showcaseMedia');
const { cloudinary } = require('../utils/cloudinaryConfig');

const CATEGORIES = [
  'atu', 'conventional', 'drainfield', 'replacement', 'commercial', 'maintenance',
  'repair', 'pumping', 'filtration', 'pumps', 'other',
];
const cleanCategory = (c) => (CATEGORIES.includes(c) ? c : null);
const cleanText = (s, max) => {
  const t = String(s ?? '').trim();
  return t ? t.slice(0, max) : null;
};

// Etapas de las fotos de obra, en el orden en que se cuenta el proyecto (con su nombre para el cliente)
const STAGES = [
  ['foto previa del lugar', 'Before'],
  ['foto excavación', 'Excavation'],
  ['extracción de piedras', 'Rock removal'],
  ['materiales', 'Materials'],
  ['camiones de arena', 'Fill delivery'],
  ['camiones de tierra', 'Fill delivery'],
  ['sistema instalado', 'System installed'],
  ['trabajo cubierto', 'Finished'],
];
const STAGE_ORDER = new Map(STAGES.map(([s], i) => [s, i]));
const STAGE_LABEL = new Map(STAGES);

const titleCase = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, ch => ch.toUpperCase());

// "3065 WENONA DRIVE, NORTH PORT, FL, 34288" → "North Port" (la dirección nunca sale al público)
const KNOWN_CITIES = /\b(lehigh acres|fort myers|ft\.? myers|cape coral|north port|port charlotte|punta gorda|naples|bonita springs|estero|alva|labelle|la belle|immokalee|haines city|sebring|lake placid|avon park|arcadia|venice|englewood|sarasota|clewiston|moore haven|okeechobee|lakeland|winter haven|kissimmee|davenport)\b/i;
const cityOf = (address) => {
  const parts = String(address || '').split(',').map(p => p.trim()).filter(Boolean);
  const stateIdx = parts.findIndex((p, i) => i > 0 && /^(fl|florida)\b/i.test(p));
  if (stateIdx > 1) return titleCase(parts[stateIdx - 1]);
  const known = String(address || '').match(KNOWN_CITIES);
  if (known) return titleCase(known[1].replace(/^ft\.?/i, 'fort').replace(/^la belle$/i, 'labelle'));
  if (parts.length >= 3) return titleCase(parts[1]);
  return null;
};

const categoryOf = (systemType) => {
  const s = String(systemType || '');
  if (/atu|aerobic/i.test(s)) return 'atu';
  if (/regular|septic|mound|bed|conventional|sistema/i.test(s)) return 'conventional';
  return null;
};

// role: 'before' | 'after' → la foto elegida para la comparación "Antes y después" (una de cada una)
const cleanPhotos = (photos) => {
  const used = new Set();
  return (Array.isArray(photos) ? photos : [])
    .filter(p => p && typeof p.url === 'string' && /^https:\/\//.test(p.url))
    .slice(0, 40)
    .map((p) => {
      const role = ['before', 'after'].includes(p.role) && !used.has(p.role) ? p.role : null;
      if (role) used.add(role);
      return { url: p.url.slice(0, 1000), stage: typeof p.stage === 'string' ? p.stage.slice(0, 40) : null, ...(role ? { role } : {}) };
    });
};

const publicProject = (p) => ({
  id: p.id,
  title: p.title,
  category: p.category,
  city: p.city,
  description: p.description,
  featured: p.featured,
  photos: (p.photos || []).map(ph => ({
    ...photoVariants(ph.url),
    url: ph.url,
    stage: ph.stage,
    stageLabel: STAGE_LABEL.get(ph.stage) || null,
    role: ph.role || null,
  })),
});

// Une la lista de Cloudinary con lo cargado en ShowcaseItems.
// También devuelve las fotos de obras que se etiquetaron con un servicio (no están en la galería).
const withMeta = async (media) => {
  const rows = await ShowcaseItem.findAll({ raw: true });
  const byUrl = new Map(rows.map(r => [r.url, r]));
  const inGallery = new Set(media.map(m => m.url));
  const gallery = media.map((m) => {
    const meta = byUrl.get(m.url);
    return {
      ...m,
      title: meta?.title || null,
      category: meta?.category || null,
      city: meta?.city || null,
      featured: Boolean(meta?.featured),
      hidden: Boolean(meta?.hidden),
    };
  });
  const fromWorks = rows
    .filter(r => !inGallery.has(r.url) && r.resourceType === 'image' && r.category)
    .map(r => ({
      url: r.url,
      publicId: null,
      type: 'image',
      createdAt: r.createdAt,
      ...photoVariants(r.url),
      title: r.title || null,
      category: r.category,
      city: r.city || null,
      featured: Boolean(r.featured),
      hidden: Boolean(r.hidden),
      fromWork: true,
    }));
  return [...gallery, ...fromWorks];
};

// ¿La URL es una foto de una obra? (para poder etiquetarla con un servicio)
const isWorkPhoto = async (url) => {
  if (!/^https:\/\//.test(url)) return false;
  const [row] = await conn.query(`
    SELECT (EXISTS (SELECT 1 FROM "Images" WHERE "imageUrl" = :url)
         OR EXISTS (SELECT 1 FROM "ShowcaseProjects" sp, jsonb_array_elements(sp.photos::jsonb) ph WHERE ph->>'url' = :url)) AS ok`,
  { replacements: { url }, type: QueryTypes.SELECT });
  return Boolean(row?.ok);
};

const byShowcaseOrder = (a, b) =>
  (b.featured - a.featured) || (new Date(b.createdAt) - new Date(a.createdAt));

// Números de la empresa para el portafolio (no solo los proyectos cargados acá).
// Sistemas instalados = obras que ya pasaron la instalación (no pendientes, en curso ni canceladas).
const INSTALLED_STATUSES = [
  'installed', 'firstInspectionPending', 'approvedInspection', 'rejectedInspection', 'coverPending',
  'covered', 'invoiceFinal', 'paymentReceived', 'finalInspectionPending', 'finalApproved', 'finalRejected', 'maintenance',
];
// Sistemas instalados ANTES de usar este sistema (no están cargados como obras).
// Se suman a los que cuenta la base. Se puede ajustar con la variable de entorno
// SHOWCASE_SYSTEMS_BEFORE_APP sin tocar código.
const SYSTEMS_BEFORE_APP = Number.parseInt(process.env.SHOWCASE_SYSTEMS_BEFORE_APP, 10) >= 0
  ? Number.parseInt(process.env.SHOWCASE_SYSTEMS_BEFORE_APP, 10)
  : 2500;
let statsCache = { at: 0, value: null };
const getCompanyStats = async () => {
  if (statsCache.value && Date.now() - statsCache.at < 60 * 60 * 1000) return statsCache.value;
  const [row] = await conn.query(
    `SELECT COUNT(*)::int AS installed FROM "Works" WHERE status::text IN (:statuses)`,
    { replacements: { statuses: INSTALLED_STATUSES }, type: QueryTypes.SELECT },
  );
  const installed = (row?.installed || 0) + SYSTEMS_BEFORE_APP;
  // Redondeo hacia abajo para mostrar "2,700+" en vez de "2,734"
  const step = installed >= 1000 ? 100 : installed >= 100 ? 10 : 5;
  const value = { systemsInstalled: installed, systemsInstalledRounded: installed >= 20 ? Math.floor(installed / step) * step : installed };
  statsCache = { at: Date.now(), value };
  return value;
};

/** GET /showcase (público) */
const getShowcase = async (req, res) => {
  try {
    const [media, projects, stats] = await Promise.all([
      // Si Cloudinary falla, los proyectos se muestran igual
      getShowcaseMedia().catch((err) => {
        console.warn(`⚠️ Portafolio: sin videos de la galería (${err.message || err.error?.message})`);
        return [];
      }),
      ShowcaseProject.findAll({ where: { hidden: false }, order: [['featured', 'DESC'], ['updatedAt', 'DESC']] }),
      getCompanyStats().catch((err) => {
        console.warn(`⚠️ Portafolio: sin estadísticas (${err.message})`);
        return null;
      }),
    ]);
    const items = (await withMeta(media))
      .filter(i => !i.hidden)
      .sort(byShowcaseOrder)
      .map(({ hidden, publicId, ...rest }) => rest);
    res.set('Cache-Control', 'public, max-age=120');
    res.json({
      success: true,
      items,
      projects: projects.map(publicProject).filter(p => p.photos.length),
      stats: stats ? { systemsInstalled: stats.systemsInstalledRounded } : null,
    });
  } catch (error) {
    console.error('❌ Portafolio: error listando fotos y videos:', error);
    res.status(500).json({ success: false, message: 'Could not load our work right now' });
  }
};

// Los enlaces de campaña no saludan a nadie (el nombre es interno, ej. "Newsletter diciembre")
const publicLink = (l) => ({
  recipientName: l.isCampaign ? null : l.recipientName,
  category: l.category,
  message: l.message,
  senderName: l.createdByName,
});

/** GET /showcase/link/:code (público) */
const getLink = async (req, res) => {
  try {
    const link = await ShowcaseLink.findOne({ where: { code: req.params.code, active: true } });
    if (!link) return res.status(404).json({ success: false, message: 'Link not found' });
    res.json({ success: true, link: publicLink(link) });
  } catch (error) {
    console.error('❌ Portafolio: error leyendo enlace:', error);
    res.status(500).json({ success: false });
  }
};

/** POST /showcase/link/:code/view (público): el cliente abrió el enlace */
const registerView = async (req, res) => {
  try {
    const link = await ShowcaseLink.findOne({ where: { code: req.params.code, active: true } });
    if (!link) return res.status(404).json({ success: false });
    const now = new Date();
    await link.update({
      views: link.views + 1,
      lastViewedAt: now,
      firstViewedAt: link.firstViewedAt || now,
    });
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Portafolio: error registrando visita:', error);
    res.status(500).json({ success: false });
  }
};

// ── Administración ──────────────────────────────────────────────────────────

/** GET /showcase/admin/items: todas las fotos y videos, incluso los ocultos */
const listItems = async (req, res) => {
  try {
    const items = await withMeta(await getShowcaseMedia({ fresh: req.query.fresh === '1' }));
    res.json({ success: true, items: items.sort(byShowcaseOrder) });
  } catch (error) {
    console.error('❌ Portafolio: error listando para administrar:', error);
    res.status(500).json({ success: false, message: 'No se pudo leer la galería de Cloudinary' });
  }
};

/** PUT /showcase/admin/items: guarda título, categoría, ciudad, destacado u oculto de una foto/video */
const saveItem = async (req, res) => {
  try {
    const { url } = req.body;
    if (!url || typeof url !== 'string') return res.status(400).json({ success: false, message: 'Falta la URL' });
    const media = await getShowcaseMedia();
    const found = media.find(m => m.url === url);
    // Fotos de obras o subidas desde el panel (no están en la galería): se pueden etiquetar con un servicio
    const known = found || (await ShowcaseItem.count({ where: { url } })) || (await isWorkPhoto(url));
    if (!known) {
      return res.status(404).json({ success: false, message: 'Esa foto o video ya no está en la galería' });
    }

    const values = found ? { publicId: found.publicId, resourceType: found.type } : { publicId: null, resourceType: 'image' };
    if ('title' in req.body) values.title = cleanText(req.body.title, 160);
    if ('city' in req.body) values.city = cleanText(req.body.city, 80);
    if ('category' in req.body) values.category = cleanCategory(req.body.category);
    if ('featured' in req.body) values.featured = req.body.featured === true;
    if ('hidden' in req.body) values.hidden = req.body.hidden === true;

    const existing = await ShowcaseItem.findOne({ where: { url } });
    const item = existing ? await existing.update(values) : await ShowcaseItem.create({ url, ...values });
    res.json({ success: true, item });
  } catch (error) {
    console.error('❌ Portafolio: error guardando datos de la foto:', error);
    res.status(500).json({ success: false, message: 'No se pudo guardar' });
  }
};

/**
 * POST /showcase/admin/upload (multipart: files[], category?, projectId?)
 * Sube fotos nuevas desde el panel, en buena calidad, a una carpeta propia (no a la galería).
 *  - category → quedan en ese servicio
 *  - projectId → se suman a las fotos de ese proyecto (para el antes y después)
 */
const UPLOAD_FOLDER = 'showcase_uploads';
const uploadPhotos = async (req, res) => {
  try {
    const files = (req.files || []).filter(f => f.mimetype?.startsWith('image/'));
    if (!files.length) return res.status(400).json({ success: false, message: 'Elegí al menos una foto (JPG, PNG o WebP)' });
    const category = req.body.category ? cleanCategory(req.body.category) : null;
    const project = req.body.projectId ? await ShowcaseProject.findByPk(req.body.projectId) : null;
    if (req.body.projectId && !project) return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });

    const uploaded = [];
    for (const file of files) {
      // eslint-disable-next-line no-await-in-loop
      const result = await new Promise((resolve, reject) => {
        cloudinary.uploader.upload_stream({
          folder: UPLOAD_FOLDER,
          resource_type: 'image',
          quality: 'auto:best',
          transformation: [{ width: 2400, height: 2400, crop: 'limit' }],
        }, (err, r) => (err ? reject(err) : resolve(r))).end(file.buffer);
      });
      uploaded.push({ url: result.secure_url, publicId: result.public_id });
    }

    if (category) {
      await Promise.all(uploaded.map(u => ShowcaseItem.create({ url: u.url, publicId: u.publicId, resourceType: 'image', category })));
    }
    if (project) {
      await project.update({ photos: [...(project.photos || []), ...uploaded.map(u => ({ url: u.url, stage: null }))] });
    }
    res.status(201).json({
      success: true,
      photos: uploaded.map(u => ({ url: u.url, type: 'image', stage: null, ...photoVariants(u.url) })),
    });
  } catch (error) {
    console.error('❌ Portafolio: error subiendo fotos:', error);
    res.status(500).json({ success: false, message: 'No se pudieron subir las fotos' });
  }
};

const newCode = async () => {
  for (let i = 0; i < 5; i++) {
    const code = crypto.randomBytes(6).toString('base64url'); // 8 caracteres
    if (!(await ShowcaseLink.findOne({ where: { code } }))) return code;
  }
  throw new Error('No se pudo generar un código único');
};

const PUBLIC_SITE = 'https://www.zurcherseptic.com';

/** Crea un enlace al portafolio (también lo usan las campañas de email marketing) */
const createShowcaseLink = async ({ recipientName, isCampaign = false, recipientContact = null, category = null, message = null, staff = null }) =>
  ShowcaseLink.create({
    code: await newCode(),
    recipientName: String(recipientName).slice(0, 120),
    isCampaign,
    recipientContact,
    category,
    message,
    createdByStaffId: staff?.id || null,
    createdByName: cleanText(staff?.name, 120),
  });

const showcaseLinkUrl = (link) => `${PUBLIC_SITE}/our-work/${link.code}`;

/** GET /showcase/admin/links */
const listLinks = async (req, res) => {
  try {
    const links = await ShowcaseLink.findAll({ order: [['createdAt', 'DESC']], limit: 300 });
    res.json({ success: true, links });
  } catch (error) {
    console.error('❌ Portafolio: error listando enlaces:', error);
    res.status(500).json({ success: false, message: 'No se pudieron leer los enlaces' });
  }
};

/** POST /showcase/admin/links */
const createLink = async (req, res) => {
  try {
    const isCampaign = req.body.isCampaign === true;
    const recipientName = cleanText(req.body.recipientName, 120);
    if (!recipientName) {
      return res.status(400).json({ success: false, message: isCampaign ? 'Poné un nombre para la campaña' : 'Poné el nombre del cliente' });
    }
    const link = await createShowcaseLink({
      recipientName,
      isCampaign,
      recipientContact: isCampaign ? null : cleanText(req.body.recipientContact, 160),
      category: cleanCategory(req.body.category),
      message: cleanText(req.body.message, 1000),
      staff: req.staff,
    });
    res.status(201).json({ success: true, link });
  } catch (error) {
    console.error('❌ Portafolio: error creando enlace:', error);
    res.status(500).json({ success: false, message: 'No se pudo crear el enlace' });
  }
};

/** PATCH /showcase/admin/links/:id */
const updateLink = async (req, res) => {
  try {
    const link = await ShowcaseLink.findByPk(req.params.id);
    if (!link) return res.status(404).json({ success: false, message: 'Enlace no encontrado' });
    const values = {};
    if ('recipientName' in req.body) {
      const name = cleanText(req.body.recipientName, 120);
      if (!name) return res.status(400).json({ success: false, message: 'Poné el nombre del cliente' });
      values.recipientName = name;
    }
    if ('recipientContact' in req.body) values.recipientContact = cleanText(req.body.recipientContact, 160);
    if ('category' in req.body) values.category = cleanCategory(req.body.category);
    if ('message' in req.body) values.message = cleanText(req.body.message, 1000);
    if ('active' in req.body) values.active = req.body.active === true;
    await link.update(values);
    res.json({ success: true, link });
  } catch (error) {
    console.error('❌ Portafolio: error editando enlace:', error);
    res.status(500).json({ success: false, message: 'No se pudo guardar' });
  }
};

/** DELETE /showcase/admin/links/:id */
const deleteLink = async (req, res) => {
  try {
    const deleted = await ShowcaseLink.destroy({ where: { id: req.params.id } });
    if (!deleted) return res.status(404).json({ success: false, message: 'Enlace no encontrado' });
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Portafolio: error borrando enlace:', error);
    res.status(500).json({ success: false, message: 'No se pudo borrar' });
  }
};

// ── Proyectos (obras con sus fotos) ─────────────────────────────────────────

/** GET /showcase/admin/works?q=: obras con fotos, para elegir cuál mostrar */
const searchWorks = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 100);
    const [rows] = await conn.query(`
      SELECT w."idWork", w."propertyAddress", w.status, p."systemType",
             count(i.id)::int AS "photoCount",
             count(*) FILTER (WHERE i.stage = 'foto previa del lugar')::int AS "beforeCount",
             count(*) FILTER (WHERE i.stage = 'sistema instalado')::int AS "installedCount",
             count(*) FILTER (WHERE i.stage = 'trabajo cubierto')::int AS "finishedCount",
             max(i."createdAt") AS "lastPhotoAt",
             (array_agg(i."imageUrl" ORDER BY (i.stage = 'sistema instalado') DESC, i."createdAt" DESC))[1] AS cover,
             sp.id AS "projectId"
      FROM "Works" w
      JOIN "Images" i ON i."idWork" = w."idWork" AND i."imageUrl" IS NOT NULL
      LEFT JOIN "Permits" p ON p."idPermit" = w."idPermit"
      LEFT JOIN "ShowcaseProjects" sp ON sp."idWork" = w."idWork"
      ${q ? 'WHERE w."propertyAddress" ILIKE :like' : ''}
      GROUP BY w."idWork", p."systemType", sp.id
      ORDER BY max(i."createdAt") DESC
      LIMIT 60
    `, { replacements: { like: `%${q}%` } });

    res.json({
      success: true,
      works: rows.map(r => ({
        ...r,
        cover: r.cover ? photoVariants(r.cover).thumb : null,
        city: cityOf(r.propertyAddress),
        suggestedCategory: categoryOf(r.systemType),
      })),
    });
  } catch (error) {
    console.error('❌ Portafolio: error buscando obras:', error);
    res.status(500).json({ success: false, message: 'No se pudieron buscar las obras' });
  }
};

/** GET /showcase/admin/works/:idWork/photos */
const workPhotos = async (req, res) => {
  try {
    const images = await Image.findAll({
      where: { idWork: req.params.idWork },
      attributes: ['id', 'imageUrl', 'stage', 'createdAt'],
      raw: true,
    });
    const photos = images
      .filter(i => i.imageUrl)
      .sort((a, b) => ((STAGE_ORDER.get(a.stage) ?? 99) - (STAGE_ORDER.get(b.stage) ?? 99)) || (new Date(a.createdAt) - new Date(b.createdAt)))
      .map(i => ({ url: i.imageUrl, stage: i.stage, stageLabel: STAGE_LABEL.get(i.stage) || i.stage, thumb: photoVariants(i.imageUrl).thumb }));
    res.json({ success: true, photos });
  } catch (error) {
    console.error('❌ Portafolio: error leyendo fotos de la obra:', error);
    res.status(500).json({ success: false, message: 'No se pudieron leer las fotos' });
  }
};

/** GET /showcase/admin/projects */
const listProjects = async (req, res) => {
  try {
    const projects = await ShowcaseProject.findAll({ order: [['featured', 'DESC'], ['updatedAt', 'DESC']] });
    res.json({ success: true, projects: projects.map(p => ({ ...publicProject(p), hidden: p.hidden, idWork: p.idWork })) });
  } catch (error) {
    console.error('❌ Portafolio: error listando proyectos:', error);
    res.status(500).json({ success: false, message: 'No se pudieron leer los proyectos' });
  }
};

const projectValues = (body) => {
  const values = {};
  if ('title' in body) values.title = cleanText(body.title, 160);
  if ('category' in body) values.category = cleanCategory(body.category);
  if ('city' in body) values.city = cleanText(body.city, 80);
  if ('description' in body) values.description = cleanText(body.description, 2000);
  if ('photos' in body) values.photos = cleanPhotos(body.photos);
  if ('featured' in body) values.featured = body.featured === true;
  if ('hidden' in body) values.hidden = body.hidden === true;
  return values;
};

// La comparación "Antes y después" es una sola: si un proyecto la tiene, se saca de los demás
const hasRoles = (photos) => (photos || []).some(p => p.role);
const clearRolesExcept = async (keepId) => {
  const others = await ShowcaseProject.findAll();
  await Promise.all(others
    .filter(p => p.id !== keepId && hasRoles(p.photos))
    .map(p => p.update({ photos: p.photos.map(({ role, ...ph }) => ph) })));
};

/** POST /showcase/admin/projects */
const createProject = async (req, res) => {
  try {
    const values = projectValues(req.body);
    if (!values.title) return res.status(400).json({ success: false, message: 'Poné un título' });
    if (!values.photos?.length) return res.status(400).json({ success: false, message: 'Elegí al menos una foto' });
    const idWork = req.body.idWork || null;
    if (idWork && await ShowcaseProject.findOne({ where: { idWork } })) {
      return res.status(409).json({ success: false, message: 'Esa obra ya está en el portafolio' });
    }
    const project = await ShowcaseProject.create({ ...values, idWork });
    if (hasRoles(values.photos)) await clearRolesExcept(project.id);
    res.status(201).json({ success: true, project });
  } catch (error) {
    console.error('❌ Portafolio: error creando proyecto:', error);
    res.status(500).json({ success: false, message: 'No se pudo crear el proyecto' });
  }
};

/** PATCH /showcase/admin/projects/:id */
const updateProject = async (req, res) => {
  try {
    const project = await ShowcaseProject.findByPk(req.params.id);
    if (!project) return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
    const values = projectValues(req.body);
    if ('title' in values && !values.title) return res.status(400).json({ success: false, message: 'Poné un título' });
    if ('photos' in values && !values.photos.length) return res.status(400).json({ success: false, message: 'Elegí al menos una foto' });
    await project.update(values);
    if (hasRoles(values.photos)) await clearRolesExcept(project.id);
    res.json({ success: true, project });
  } catch (error) {
    console.error('❌ Portafolio: error editando proyecto:', error);
    res.status(500).json({ success: false, message: 'No se pudo guardar' });
  }
};

/** DELETE /showcase/admin/projects/:id (solo saca la obra del portafolio; las fotos no se tocan) */
const deleteProject = async (req, res) => {
  try {
    const deleted = await ShowcaseProject.destroy({ where: { id: req.params.id } });
    if (!deleted) return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Portafolio: error borrando proyecto:', error);
    res.status(500).json({ success: false, message: 'No se pudo borrar' });
  }
};

module.exports = {
  CATEGORIES,
  createShowcaseLink,
  showcaseLinkUrl,
  PUBLIC_SITE,
  _helpers: { cityOf, categoryOf },
  uploadPhotos,
  searchWorks,
  workPhotos,
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  getShowcase,
  getLink,
  registerView,
  listItems,
  saveItem,
  listLinks,
  createLink,
  updateLink,
  deleteLink,
};
