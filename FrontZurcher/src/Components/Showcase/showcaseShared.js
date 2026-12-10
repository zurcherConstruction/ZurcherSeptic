// 🎬 Portafolio para ventas (/our-work): datos compartidos entre la página pública y el panel
import imgAtu from '../../assets/landing/1.jpeg';
import imgMaintenance from '../../assets/landing/2.jpeg';
import imgConventional from '../../assets/landing/3.jpeg';
import imgRepair from '../../assets/landing/7.jpeg';
import imgReplacement from '../../assets/landing/tanqueinstalado.jpeg';
import imgDrainfield from '../../assets/landing/drainfield.jpeg';
import imgFiltration from '../../assets/landing/well-water-filtration-800.webp';

export const PHONE_DISPLAY = '(954) 636-8200';
export const PHONE_TEL = '+19546368200';

// Categorías: nombre para el cliente (inglés) y para el panel (español)
export const CATEGORIES = [
  { key: 'atu', en: 'ATU Systems', es: 'ATU (aeróbico)' },
  { key: 'conventional', en: 'Conventional Systems', es: 'Convencional / regular' },
  { key: 'drainfield', en: 'Drain Fields', es: 'Drain field' },
  { key: 'replacement', en: 'Replacements', es: 'Reemplazo' },
  { key: 'commercial', en: 'Commercial', es: 'Comercial' },
  { key: 'maintenance', en: 'Maintenance', es: 'Mantenimiento' },
  { key: 'repair', en: 'Repairs', es: 'Reparaciones' },
  { key: 'pumping', en: 'Septic Pumping', es: 'Desagote (desagotadora)' },
  { key: 'filtration', en: 'Water Pumps & Filtration', es: 'Bombas y filtros de agua (pozo)' },
  { key: 'pumps', en: 'Septic Pumps', es: 'Bombas del séptico (efluente)' },
  { key: 'other', en: 'Other Projects', es: 'Otro' },
];
export const CATEGORY_EN = Object.fromEntries(CATEGORIES.map(c => [c.key, c.en]));
export const CATEGORY_ES = Object.fromEntries(CATEGORIES.map(c => [c.key, c.es]));

// Sección "Services" de la página. Cada tarjeta usa las fotos/videos etiquetados con esa categoría
// (panel → Página → Servicios) y las fotos de los proyectos de esa categoría. Si no hay ninguna,
// usa la imagen de la landing (fallback); sin imagen, la tarjeta no se muestra.
export const SERVICES = [
  { key: 'atu', title: 'ATU Systems', es: 'Sistemas ATU', text: 'Aerobic treatment units for lots that need a higher level of treatment.', fallback: imgAtu },
  { key: 'conventional', title: 'Conventional Systems', es: 'Sistemas convencionales', text: 'New septic systems designed for your property, permitted and inspected.', fallback: imgConventional },
  { key: 'drainfield', title: 'Drain Fields', es: 'Drain fields', text: 'Inspection, repair and replacement of drain fields.', fallback: imgDrainfield },
  { key: 'replacement', title: 'System Replacement', es: 'Reemplazos', text: 'When repairs are no longer viable: removal, new system and final certification.', fallback: imgReplacement },
  { key: 'maintenance', title: 'Maintenance', es: 'Mantenimiento', text: 'Scheduled ATU service to keep your system running and compliant.', fallback: imgMaintenance },
  { key: 'repair', title: 'Repairs', es: 'Reparaciones', text: 'Fast, reliable repairs — alarms, lids, lines, pumps and more.', fallback: imgRepair },
  { key: 'pumping', title: 'Septic Pumping', es: 'Desagote', text: 'Tank pump-outs with our own truck.' },
  { key: 'pumps', title: 'Septic Pumps', es: 'Bombas del séptico', text: 'Effluent and lift pump installation and replacement for septic systems.' },
  // Bombas y filtros para casas con agua de pozo (no perforamos pozos)
  { key: 'filtration', title: 'Water Pumps & Filtration', es: 'Bombas y filtros de agua', text: 'Pump and filtration systems for homes on well water — installed and serviced.', fallback: imgFiltration },
  { key: 'commercial', title: 'Commercial', es: 'Comercial', text: 'Septic solutions for commercial properties.' },
];

const projectCover = (p) =>
  p.photos.find(ph => ph.stage === 'sistema instalado') || p.photos.find(ph => ph.stage === 'trabajo cubierto') || p.photos[0];

/** Arma cada servicio con sus fotos/videos y su portada (lo usan la página y el panel) */
export const buildServices = (items, projects, { includeEmpty = false } = {}) => SERVICES.map((s) => {
  const own = items.filter(i => i.category === s.key && !i.hidden).sort((a, b) => (b.featured - a.featured));
  const ownUrls = new Set(own.map(i => i.url));
  const fromProjects = projects.filter(p => p.category === s.key && !p.hidden).flatMap(p => p.photos
    .filter(ph => !ownUrls.has(ph.url))
    .map(ph => ({ type: 'image', url: ph.url, large: ph.large, thumb: ph.thumb, title: p.title, city: p.city })));
  const coverPhoto = own.find(i => i.type === 'image' && i.featured)
    || own.find(i => i.type === 'image')
    || projects.filter(p => p.category === s.key && !p.hidden).map(projectCover).find(Boolean)
    || own.find(i => i.type === 'video');
  return {
    ...s,
    own,
    media: [...own, ...fromProjects],
    cover: coverPhoto?.thumb || s.fallback || null,
    coverIsFallback: !coverPhoto && Boolean(s.fallback),
    hasVideo: own.some(i => i.type === 'video'),
  };
}).filter(s => includeEmpty || s.cover);

/** Comparación "Antes y después": la elegida en el panel; si no hay, la primera que encuentre */
export const findComparison = (projects) => {
  const visible = projects.filter(p => !p.hidden);
  for (const p of visible) {
    const before = p.photos.find(ph => ph.role === 'before');
    const after = p.photos.find(ph => ph.role === 'after');
    if (before && after) return { project: p, before, after, chosen: true };
  }
  for (const p of visible) {
    const before = p.photos.find(ph => ph.stage === 'foto previa del lugar');
    const after = p.photos.find(ph => ph.stage === 'trabajo cubierto') || p.photos.find(ph => ph.stage === 'sistema instalado');
    if (before && after) return { project: p, before, after, chosen: false };
  }
  return null;
};

// Portal de clientes de demostración (presupuestos "DEMO PORTAL CLIENTES" #101 y #102)
export const DEMO_PORTAL_PATH = '/client-portal/3c1e13a477a1f6ffc1fd44f69cfd320d753fc32091cee07b4be0473f1efe4ffd';

export const showcaseUrl =(code) => `${window.location.origin}/our-work${code ? `/${code}` : ''}`;

export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

// Texto (en inglés) con el que se manda el enlace al cliente
export const shareText = (name, url, isCampaign = false) => {
  if (isCampaign) return `Take a look at some of the septic systems we've installed across Southwest Florida: ${url}\n\nZurcher Septic · ${PHONE_DISPLAY}`;
  const first = firstName(name);
  return `${first ? `Hi ${first}! ` : 'Hi! '}Here are some of the septic systems we've installed across Southwest Florida — take a look: ${url}\n\nZurcher Septic · ${PHONE_DISPLAY}`;
};

export const DEFAULT_MESSAGE = (name) =>
  `${firstName(name) ? `Hi ${firstName(name)}, ` : ''}thanks for considering us for your project. Here are some of the systems our team has installed — from the first dig to the final inspection. Any questions, just call or text me.`;

const digits = (s) => String(s || '').replace(/\D/g, '');

/** Enlaces para mandar por WhatsApp, SMS o email según el contacto cargado */
export const shareTargets = (contact, text) => {
  const c = String(contact || '').trim();
  const d = digits(c);
  const phone = !c.includes('@') && d.length >= 10 ? (d.length === 10 ? `1${d}` : d) : null;
  const email = c.includes('@') ? c : '';
  const t = encodeURIComponent(text);
  return {
    whatsapp: `https://wa.me/${phone || ''}?text=${t}`,
    sms: `sms:${phone ? `+${phone}` : ''}?&body=${t}`,
    email: `mailto:${email}?subject=${encodeURIComponent('Our work — Zurcher Septic')}&body=${t}`,
  };
};
