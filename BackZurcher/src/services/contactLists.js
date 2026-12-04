const { Op } = require('sequelize');

/**
 * 📇 Listas de contactos para Email Marketing y Newsletter
 *
 * - Ambos módulos usan los mismos contactos: los emails del sistema (presupuestos, obras, leads, permisos)
 *   se copian a la lista del Newsletter (NewsletterSubscribers), y Email Marketing suma además a los que se
 *   suscribieron desde la web.
 * - Desuscriptos, rebotados y los borrados a mano de la lista del Newsletter NO reciben ningún envío
 *   (ni newsletter ni marketing). Nunca se los vuelve a suscribir automáticamente.
 */

const SYNC_INTERVAL_MS = 10 * 60 * 1000; // no sincronizar más de una vez cada 10 minutos
let lastSyncAt = 0;
let syncInFlight = null;

const normalizeEmail = (e) => {
  const email = String(e || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
};

// Emails de presupuestos, obras, leads (menos perdidos/archivados) y permisos → Map(email → contacto)
async function collectSystemContacts() {
  const { Budget, Work, Permit, SalesLead } = require('../data');
  const map = new Map();
  const add = (rawEmail, name, address, source) => {
    const email = normalizeEmail(rawEmail);
    if (!email) return;
    if (!map.has(email)) map.set(email, { email, name: name || null, address: address || null, sources: [] });
    const c = map.get(email);
    if (!c.name && name) c.name = name;
    if (!c.sources.includes(source)) c.sources.push(source);
  };

  const [budgets, works, leads, permits] = await Promise.all([
    Budget.findAll({ attributes: ['applicantName', 'applicantEmail', 'propertyAddress'], where: { applicantEmail: { [Op.ne]: null } }, raw: true }),
    Work.findAll({
      attributes: [],
      include: [{ model: Budget, as: 'budget', attributes: ['applicantEmail', 'applicantName', 'propertyAddress'], required: true, where: { applicantEmail: { [Op.ne]: null } } }],
      raw: true,
    }),
    SalesLead.findAll({
      attributes: ['applicantName', 'applicantEmail', 'propertyAddress'],
      where: { applicantEmail: { [Op.ne]: null }, status: { [Op.notIn]: ['lost', 'archived'] } },
      raw: true,
    }),
    Permit.findAll({ attributes: ['applicantName', 'applicantEmail', 'propertyAddress'], where: { applicantEmail: { [Op.ne]: null } }, raw: true }),
  ]);

  budgets.forEach(b => add(b.applicantEmail, b.applicantName, b.propertyAddress, 'budget'));
  works.forEach(w => add(w['budget.applicantEmail'], w['budget.applicantName'], w['budget.propertyAddress'], 'work'));
  leads.forEach(s => add(s.applicantEmail, s.applicantName, s.propertyAddress, 'sales_lead'));
  permits.forEach(p => add(p.applicantEmail, p.applicantName, p.propertyAddress, 'permit'));
  return map;
}

// Copia a la lista del Newsletter los contactos del sistema que todavía no están (sin tocar desuscriptos ni borrados)
async function syncSystemContactsToNewsletter({ force = false } = {}) {
  if (!force && Date.now() - lastSyncAt < SYNC_INTERVAL_MS) return { created: 0, skipped: true };
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const { NewsletterSubscriber } = require('../data');
    const contacts = await collectSystemContacts();
    const existing = await NewsletterSubscriber.findAll({ attributes: ['email'], paranoid: false, raw: true });
    const known = new Set(existing.map(s => String(s.email).trim().toLowerCase()));

    const toCreate = [];
    for (const c of contacts.values()) {
      if (known.has(c.email)) continue;
      const parts = (c.name || '').trim().split(/\s+/).filter(Boolean);
      toCreate.push({
        email: c.email,
        firstName: parts[0] || null,
        lastName: parts.length > 1 ? parts.slice(1).join(' ') : null,
        status: 'active',
        source: 'system_sync',
        tags: ['system_sync', ...c.sources],
        metadata: { syncedAt: new Date().toISOString(), address: c.address || null },
      });
    }

    let created = 0;
    for (let i = 0; i < toCreate.length; i += 200) {
      const rows = await NewsletterSubscriber.bulkCreate(toCreate.slice(i, i + 200), { ignoreDuplicates: true, validate: true })
        .catch(async (err) => {
          // Si un email no pasa la validación, insertar de a uno y saltear los inválidos
          console.warn('⚠️ [Contactos] bulkCreate falló, insertando de a uno:', err.message);
          const ok = [];
          for (const row of toCreate.slice(i, i + 200)) {
            try { ok.push(await NewsletterSubscriber.create(row)); } catch { /* email inválido o duplicado */ }
          }
          return ok;
        });
      created += rows.length;
    }

    lastSyncAt = Date.now();
    if (created) console.log(`📇 [Contactos] ${created} contactos del sistema agregados a la lista del Newsletter`);
    return { created, skipped: false };
  })();

  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

// Emails que NO pueden recibir envíos: desuscriptos, rebotados o borrados de la lista
async function getSuppressedEmails() {
  const { NewsletterSubscriber } = require('../data');
  const rows = await NewsletterSubscriber.findAll({
    attributes: ['email'],
    where: { [Op.or]: [{ status: { [Op.in]: ['unsubscribed', 'bounced'] } }, { deletedAt: { [Op.ne]: null } }] },
    paranoid: false,
    raw: true,
  });
  return new Set(rows.map(r => String(r.email).trim().toLowerCase()));
}

// Lista unificada para Email Marketing: contactos del sistema + suscriptores activos, sin los suprimidos
async function getMarketingRecipients() {
  const { NewsletterSubscriber } = require('../data');
  await syncSystemContactsToNewsletter();

  const [contacts, suppressed, subscribers] = await Promise.all([
    collectSystemContacts(),
    getSuppressedEmails(),
    NewsletterSubscriber.findAll({ attributes: ['id', 'email', 'firstName', 'lastName'], where: { status: 'active' }, raw: true }),
  ]);

  const byEmail = new Map();
  for (const c of contacts.values()) byEmail.set(c.email, { ...c });
  for (const s of subscribers) {
    const email = normalizeEmail(s.email);
    if (!email) continue;
    const name = [s.firstName, s.lastName].filter(Boolean).join(' ') || null;
    if (!byEmail.has(email)) byEmail.set(email, { email, name, address: null, sources: ['newsletter'] });
    byEmail.get(email).subscriberId = s.id;
  }

  const recipients = [...byEmail.values()].filter(r => !suppressed.has(r.email));
  return { recipients, suppressedCount: suppressed.size };
}

// Map(email → id del suscriptor) para armar el link de baja
async function getSubscriberIdsByEmail(emails) {
  const { NewsletterSubscriber } = require('../data');
  const list = [...new Set(emails.map(normalizeEmail).filter(Boolean))];
  if (!list.length) return new Map();
  const rows = await NewsletterSubscriber.findAll({ attributes: ['id', 'email'], where: { email: { [Op.in]: list } }, paranoid: false, raw: true });
  return new Map(rows.map(r => [String(r.email).trim().toLowerCase(), r.id]));
}

module.exports = {
  normalizeEmail,
  collectSystemContacts,
  syncSystemContactsToNewsletter,
  getSuppressedEmails,
  getMarketingRecipients,
  getSubscriberIdsByEmail,
};
