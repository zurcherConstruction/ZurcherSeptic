// 🎬 Portafolio para ventas (/our-work): datos compartidos entre la página pública y el panel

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
  { key: 'filtration', en: 'Water Filtration', es: 'Filtros de agua' },
  { key: 'pumps', en: 'Pumps', es: 'Bombas (agua / efluente)' },
  { key: 'other', en: 'Other Projects', es: 'Otro' },
];
export const CATEGORY_EN = Object.fromEntries(CATEGORIES.map(c => [c.key, c.en]));
export const CATEGORY_ES = Object.fromEntries(CATEGORIES.map(c => [c.key, c.es]));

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
