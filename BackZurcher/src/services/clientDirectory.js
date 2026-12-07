/**
 * 👥 Directorio de clientes
 *
 * Los datos del cliente están repetidos en presupuestos, permits, leads, obras, invoices y simple works.
 * Este servicio:
 *  1. syncClients(): agrupa esos registros y crea/completa las fichas (Clients + ClientContacts).
 *     Regla (la misma del portal del cliente): mismo email, mismo teléfono o misma empresa = mismo cliente.
 *     Nunca une dos fichas que ya existen ni pisa nombres/notas: eso lo decide una persona desde la pantalla.
 *  2. buildIndex(): ubica cada registro en su ficha, por su email → teléfono → empresa, y si no tiene
 *     ninguno, por el registro al que está vinculado (ej. la obra va con su presupuesto).
 */

const SYNC_INTERVAL_MS = 2 * 60 * 1000;
let lastSyncAt = 0;
let syncInFlight = null;

// Nuestros propios datos: nunca identifican a un cliente
const OWN_PHONES = new Set(['9546368200', '4074194495']);
const OWN_EMAIL_DOMAINS = ['zurcherseptic.com', 'zurcherconstruction.com'];
const PLACEHOLDER_EMAIL_LOCAL = /^(no|none|noemail|no-email|na|n-a|test|sinmail|sinemail|email|mail|unknown)$/;
const PLACEHOLDER_COMPANIES = new Set(['', 'na', 'n a', 'none', 'no', 'self', 'owner', 'homeowner', 'home owner', 'particular', 'private', 'zurcher', 'zurcher construction', 'zurcher septic', 'test']);

const normEmail = (e) => {
  const email = String(e || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const [local, domain] = email.split('@');
  if (OWN_EMAIL_DOMAINS.includes(domain) || PLACEHOLDER_EMAIL_LOCAL.test(local)) return null;
  return email;
};

const normPhone = (p) => {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10 || /^(\d)\1{9}$/.test(d) || d === '1234567890' || OWN_PHONES.has(d)) return null;
  return d;
};

const normCompany = (c) => {
  const k = String(c || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(llc|inc|corp|corporation|co|company|ltd|pa|pllc)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return PLACEHOLDER_COMPANIES.has(k) || k.length < 2 ? null : k;
};

const cleanName = (n) => {
  const s = String(n || '').replace(/\s+/g, ' ').trim();
  return s || null;
};

const formatPhone = (d) => (d && d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d || '');

// ─────────────────────────────────────────────────────────────────────────────
// Carga liviana de todos los registros con datos de cliente
// ─────────────────────────────────────────────────────────────────────────────
async function loadRecords() {
  const { Budget, Permit, SalesLead, CustomInvoice, SimpleWork, Work } = require('../data');

  const [budgets, permits, leads, invoices, simpleWorks, works] = await Promise.all([
    Budget.findAll({
      attributes: ['idBudget', 'applicantName', 'applicantEmail', 'contactCompany', 'PermitIdPermit', 'propertyAddress', 'status', 'totalPrice', 'updatedAt'],
      raw: true,
    }),
    Permit.findAll({
      attributes: ['idPermit', 'applicantName', 'applicantEmail', 'applicantPhone', 'propertyAddress', 'updatedAt'],
      raw: true,
    }),
    SalesLead.findAll({
      attributes: ['id', 'applicantName', 'applicantEmail', 'applicantPhone', 'companyName', 'propertyAddress', 'status', 'convertedToBudgetId', 'updatedAt'],
      raw: true,
    }),
    CustomInvoice.findAll({
      attributes: ['id', 'clientName', 'clientEmail', 'clientPhone', 'clientCompany', 'clientAddress', 'budgetId', 'workId', 'simpleWorkId', 'status', 'updatedAt'],
      raw: true,
    }),
    SimpleWork.findAll({
      attributes: ['id', 'clientData', 'propertyAddress', 'linkedWorkId', 'status', 'updatedAt'],
      raw: true,
    }),
    Work.findAll({
      attributes: ['idWork', 'idBudget', 'idPermit', 'propertyAddress', 'status', 'updatedAt'],
      raw: true,
    }),
  ]);

  const records = [];
  const push = (r) => { records.push(r); return r; };

  budgets.forEach(b => push({
    key: `budget:${b.idBudget}`, type: 'budget', id: b.idBudget,
    name: cleanName(b.applicantName), email: normEmail(b.applicantEmail), phone: null,
    company: normCompany(b.contactCompany), companyRaw: cleanName(b.contactCompany),
    address: b.propertyAddress, updatedAt: b.updatedAt, status: b.status, amount: Number(b.totalPrice) || 0,
    links: b.PermitIdPermit ? [`permit:${b.PermitIdPermit}`] : [],
  }));
  permits.forEach(p => push({
    key: `permit:${p.idPermit}`, type: 'permit', id: p.idPermit,
    name: cleanName(p.applicantName), email: normEmail(p.applicantEmail), phone: normPhone(p.applicantPhone),
    company: null, address: p.propertyAddress, updatedAt: p.updatedAt, links: [],
  }));
  leads.forEach(l => push({
    key: `lead:${l.id}`, type: 'lead', id: l.id,
    name: cleanName(l.applicantName), email: normEmail(l.applicantEmail), phone: normPhone(l.applicantPhone),
    company: normCompany(l.companyName), companyRaw: cleanName(l.companyName),
    address: l.propertyAddress, updatedAt: l.updatedAt, status: l.status,
    links: l.convertedToBudgetId ? [`budget:${l.convertedToBudgetId}`] : [],
  }));
  invoices.forEach(i => push({
    key: `invoice:${i.id}`, type: 'invoice', id: i.id,
    name: cleanName(i.clientName), email: normEmail(i.clientEmail), phone: normPhone(i.clientPhone),
    company: normCompany(i.clientCompany), companyRaw: cleanName(i.clientCompany),
    address: i.clientAddress, updatedAt: i.updatedAt, status: i.status,
    links: [i.budgetId && `budget:${i.budgetId}`, i.workId && `work:${i.workId}`, i.simpleWorkId && `simplework:${i.simpleWorkId}`].filter(Boolean),
  }));
  simpleWorks.forEach(sw => {
    let cd = sw.clientData || {};
    if (typeof cd === 'string') { try { cd = JSON.parse(cd); } catch { cd = {}; } }
    const name = cleanName(cd.name || cd.clientName || [cd.firstName, cd.lastName].filter(Boolean).join(' '));
    const companyRaw = cleanName(cd.contactCompany || cd.company);
    push({
      key: `simplework:${sw.id}`, type: 'simplework', id: sw.id,
      name, email: normEmail(cd.email), phone: normPhone(cd.phone),
      company: normCompany(companyRaw), companyRaw,
      address: sw.propertyAddress || cd.address || cd.propertyAddress, updatedAt: sw.updatedAt, status: sw.status,
      links: sw.linkedWorkId ? [`work:${sw.linkedWorkId}`] : [],
    });
  });
  works.forEach(w => push({
    key: `work:${w.idWork}`, type: 'work', id: w.idWork,
    name: null, email: null, phone: null, company: null,
    address: w.propertyAddress, updatedAt: w.updatedAt, status: w.status,
    links: [w.idBudget && `budget:${w.idBudget}`, w.idPermit && `permit:${w.idPermit}`].filter(Boolean),
  }));

  return records;
}

const hasIdentity = (r) => !!(r.email || r.phone || r.company);

// ─────────────────────────────────────────────────────────────────────────────
// Agrupar registros (union-find): mismo email / teléfono / empresa.
// Los vínculos (obra→presupuesto, presupuesto→permit...) solo unen si uno de los dos no tiene datos propios,
// así un permit cargado con el email del constructor no mezcla a todos los dueños en una sola ficha.
// ─────────────────────────────────────────────────────────────────────────────
function groupRecords(records) {
  const parent = new Map();
  const find = (x) => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    let c = x;
    while (parent.get(c) !== r) { const n = parent.get(c); parent.set(c, r); c = n; }
    return r;
  };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };

  const byKey = new Map(records.map(r => [r.key, r]));
  for (const r of records) {
    find(r.key);
    if (r.email) union(r.key, `e:${r.email}`);
    if (r.phone) union(r.key, `p:${r.phone}`);
    if (r.company) union(r.key, `c:${r.company}`);
  }
  for (const r of records) {
    for (const l of r.links) {
      const other = byKey.get(l);
      if (other && (!hasIdentity(r) || !hasIdentity(other))) union(r.key, l);
    }
  }

  const groups = new Map();
  for (const r of records) {
    if (!hasIdentity(r)) continue; // registros sin datos propios no crean fichas (se ubican por su vínculo)
    const root = find(r.key);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(r);
  }
  return [...groups.values()];
}

const mostCommon = (values) => {
  const counts = new Map();
  values.filter(Boolean).forEach(v => counts.set(v, (counts.get(v) || 0) + 1));
  let best = null, n = 0;
  for (const [v, c] of counts) if (c > n) { best = v; n = c; }
  return best;
};

// Contactos de un grupo: uno por email (con su nombre y teléfono), y teléfonos sueltos aparte
function contactsFromGroup(group) {
  const sorted = [...group].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  const byEmail = new Map();
  const usedPhones = new Set();
  for (const r of sorted) {
    if (!r.email) continue;
    if (!byEmail.has(r.email)) byEmail.set(r.email, { email: r.email, name: null, phone: null });
    const c = byEmail.get(r.email);
    if (!c.name && r.name) c.name = r.name;
    if (!c.phone && r.phone && !usedPhones.has(r.phone)) { c.phone = r.phone; usedPhones.add(r.phone); }
  }
  const phoneOnly = new Map();
  for (const r of sorted) {
    if (!r.phone || usedPhones.has(r.phone)) continue;
    if (!phoneOnly.has(r.phone)) phoneOnly.set(r.phone, { email: null, name: r.name, phone: r.phone });
  }
  return [...byEmail.values(), ...phoneOnly.values()];
}

// ─────────────────────────────────────────────────────────────────────────────
// Crear / completar fichas
// ─────────────────────────────────────────────────────────────────────────────
async function syncClients({ force = false } = {}) {
  if (!force && Date.now() - lastSyncAt < SYNC_INTERVAL_MS) return { created: 0, contactsAdded: 0, skipped: true };
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const { Client, ClientContact, sequelize } = require('../data');
    const records = await loadRecords();
    const groups = groupRecords(records);

    const [clients, contacts] = await Promise.all([
      Client.findAll({ attributes: ['idClient', 'companyName', 'createdAt'], raw: true }),
      ClientContact.findAll({ attributes: ['clientId', 'email', 'phone'], raw: true }),
    ]);
    const emailTo = new Map(), phoneTo = new Map(), companyTo = new Map();
    contacts.forEach(c => { if (c.email) emailTo.set(c.email, c.clientId); if (c.phone) phoneTo.set(c.phone, c.clientId); });
    clients.forEach(c => { const k = normCompany(c.companyName); if (k && !companyTo.has(k)) companyTo.set(k, c.idClient); });
    const clientCompany = new Map(clients.map(c => [c.idClient, c.companyName]));

    let created = 0, contactsAdded = 0;
    const t = await sequelize.transaction();
    try {
      for (const group of groups) {
        const groupContacts = contactsFromGroup(group);
        const companies = [...new Set(group.map(r => r.company).filter(Boolean))];

        // ¿Ya existe una ficha con alguno de estos datos? → la que más coincida
        const hits = new Map();
        const hit = (id) => id && hits.set(id, (hits.get(id) || 0) + 1);
        groupContacts.forEach(c => { hit(emailTo.get(c.email)); hit(phoneTo.get(c.phone)); });
        companies.forEach(k => hit(companyTo.get(k)));

        let clientId = [...hits.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        const companyRaw = mostCommon(group.map(r => r.company && r.companyRaw));
        if (!clientId) {
          const name = mostCommon(group.map(r => r.name)) || companyRaw || groupContacts[0]?.email || formatPhone(groupContacts[0]?.phone) || 'Sin nombre';
          const companyFree = companyRaw && !companyTo.has(normCompany(companyRaw));
          const client = await Client.create({ name, companyName: companyFree ? companyRaw : null }, { transaction: t });
          clientId = client.idClient;
          clientCompany.set(clientId, client.companyName);
          created++;
        } else if (!clientCompany.get(clientId) && companyRaw && !companyTo.has(normCompany(companyRaw))) {
          await Client.update({ companyName: companyRaw }, { where: { idClient: clientId }, transaction: t });
          clientCompany.set(clientId, companyRaw);
        }
        companies.forEach(k => { if (!companyTo.has(k)) companyTo.set(k, clientId); });

        const isNewClient = !hits.size;
        let first = isNewClient;
        for (const c of groupContacts) {
          const email = c.email && !emailTo.has(c.email) ? c.email : null;
          const phone = c.phone && !phoneTo.has(c.phone) ? c.phone : null;
          if (!email && !phone) continue;
          await ClientContact.create({
            clientId, name: c.name, email, phone, source: 'auto', isPrimary: first,
          }, { transaction: t });
          first = false;
          if (email) emailTo.set(email, clientId);
          if (phone) phoneTo.set(phone, clientId);
          contactsAdded++;
        }
      }
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }

    lastSyncAt = Date.now();
    if (created || contactsAdded) console.log(`👥 [Clientes] ${created} fichas nuevas, ${contactsAdded} contactos agregados`);
    return { created, contactsAdded, skipped: false };
  })();

  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Ubicar cada registro en su ficha
// ─────────────────────────────────────────────────────────────────────────────
async function buildIndex() {
  const { Client, ClientContact } = require('../data');
  const [records, clients, contacts] = await Promise.all([
    loadRecords(),
    Client.findAll({ raw: true }),
    ClientContact.findAll({ raw: true, order: [['isPrimary', 'DESC'], ['createdAt', 'ASC']] }),
  ]);

  const emailTo = new Map(), phoneTo = new Map(), companyTo = new Map();
  contacts.forEach(c => {
    if (c.email) emailTo.set(c.email.toLowerCase(), c.clientId);
    if (c.phone) phoneTo.set(c.phone, c.clientId);
  });
  clients.forEach(c => { const k = normCompany(c.companyName); if (k && !companyTo.has(k)) companyTo.set(k, c.idClient); });

  const byKey = new Map(records.map(r => [r.key, r]));
  const recordClient = new Map();
  for (const r of records) {
    const id = (r.email && emailTo.get(r.email)) || (r.phone && phoneTo.get(r.phone)) || (r.company && companyTo.get(r.company));
    if (id) recordClient.set(r.key, id);
  }
  // Sin datos propios → por su vínculo (hasta 3 saltos: factura → obra → presupuesto → permit)
  for (let pass = 0; pass < 3; pass++) {
    for (const r of records) {
      if (recordClient.has(r.key)) continue;
      for (const l of r.links) {
        if (recordClient.has(l)) { recordClient.set(r.key, recordClient.get(l)); break; }
      }
    }
    // y al revés: un presupuesto sin email cuyo permit o lead sí tiene ficha
    for (const r of records) {
      if (!recordClient.has(r.key)) continue;
      for (const l of r.links) {
        const other = byKey.get(l);
        if (other && !recordClient.has(l) && !hasIdentity(other)) recordClient.set(l, recordClient.get(r.key));
      }
    }
  }

  const byClient = new Map(clients.map(c => [c.idClient, {
    ...c, contacts: [], records: { budget: [], permit: [], lead: [], invoice: [], simplework: [], work: [] },
    names: new Set(), addresses: new Set(), lastActivity: null, // se toma de los registros (la ficha se creó en el sync, su fecha no dice nada)
  }]));
  contacts.forEach(c => byClient.get(c.clientId)?.contacts.push(c));
  for (const r of records) {
    const c = byClient.get(recordClient.get(r.key));
    if (!c) continue;
    c.records[r.type].push(r);
    if (r.name) c.names.add(r.name);
    if (r.address) c.addresses.add(String(r.address).trim());
    if (r.updatedAt && new Date(r.updatedAt) > new Date(c.lastActivity || 0)) c.lastActivity = r.updatedAt;
  }
  for (const c of byClient.values()) if (!c.lastActivity) c.lastActivity = c.createdAt;
  return { byClient, records: byKey, recordClient };
}

module.exports = {
  normEmail,
  normPhone,
  normCompany,
  formatPhone,
  syncClients,
  buildIndex,
};
