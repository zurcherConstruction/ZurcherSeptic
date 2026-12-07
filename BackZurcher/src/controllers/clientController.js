const { Op } = require('sequelize');
const { syncClients, buildIndex, normEmail, normPhone } = require('../services/clientDirectory');

/**
 * 👥 Clientes: lista, ficha completa y mantenimiento de fichas (editar, contactos, separar, unir)
 */

const APPROVED_BUDGET = ['approved', 'signed', 'client_approved'];
const NOT_APPROVED_BUDGET = ['rejected', 'notResponded', 'archived'];
const CLOSED_WORK = ['maintenance', 'cancelled', 'finalApproved'];
const CLOSED_LEAD = ['won', 'lost', 'archived'];

// Etapa principal del cliente (columna del tablero), en orden de prioridad
// done = ya trabajamos con ellos y no hay nada en curso · lead = solo prospecto con lead abierto
const STAGES = ['active', 'pending', 'maintenance', 'done', 'notApproved', 'lead', 'other'];
function stageOf(counts) {
  if (counts.worksActive > 0) return 'active';
  if (counts.budgetsPending > 0) return 'pending';
  if (counts.worksMaintenance > 0) return 'maintenance';
  if (counts.works || counts.budgetsApproved || counts.simpleWorks || counts.invoices) return 'done';
  if (counts.budgetsNotApproved > 0) return 'notApproved';
  if (counts.leadsOpen > 0) return 'lead';
  return 'other';
}

// Qué tan real es el cliente (para ordenar): 0 ya trabajó con nosotros · 1 presupuesto pendiente · 2 solo presupuestos no aprobados · 3 solo prospecto/lead
function tierOf(counts) {
  if (counts.works || counts.budgetsApproved || counts.simpleWorks || counts.invoices) return 0;
  if (counts.budgetsPending > 0) return 1;
  if (counts.budgets > 0) return 2;
  return 3;
}
const KIND_BY_TIER = ['client', 'quoted', 'quoted', 'prospect'];

// Cómo se llama al cliente: el Contact (el que se usa al cotizar, ej. "Alejandro Reyes") si lo hay; si no, el nombre de la ficha
const displayNameOf = (c) => (c.companyName && c.companyName.trim()) || c.name;

function summarize(c) {
  const { budget, permit, lead, invoice, simplework, work } = c.records;
  const budgetsWithWork = new Set(work.flatMap(w => w.links.filter(l => l.startsWith('budget:')).map(l => l.slice(7))));
  const approved = budget.filter(b => APPROVED_BUDGET.includes(b.status) || budgetsWithWork.has(String(b.id)));
  const primary = c.contacts.find(x => x.isPrimary) || c.contacts[0] || {};
  const notApproved = budget.filter(b => NOT_APPROVED_BUDGET.includes(b.status) && !budgetsWithWork.has(String(b.id)));
  const counts = {
    works: work.length,
    worksActive: work.filter(w => !CLOSED_WORK.includes(w.status)).length,
    worksMaintenance: work.filter(w => w.status === 'maintenance').length,
    budgets: budget.length,
    budgetsApproved: approved.length,
    budgetsNotApproved: notApproved.length,
    budgetsPending: budget.length - approved.length - notApproved.length - budget.filter(b => b.status === 'legacy_maintenance' && !budgetsWithWork.has(String(b.id))).length,
    permits: permit.length,
    leads: lead.length,
    leadsOpen: lead.filter(l => !CLOSED_LEAD.includes(l.status)).length,
    invoices: invoice.length,
    simpleWorks: simplework.length,
  };
  return {
    idClient: c.idClient,
    name: c.name,
    companyName: c.companyName,
    displayName: displayNameOf(c),
    email: primary.email || c.contacts.find(x => x.email)?.email || null,
    phone: primary.phone || c.contacts.find(x => x.phone)?.phone || null,
    contactsCount: c.contacts.length,
    addresses: [...c.addresses].slice(0, 3),
    addressesCount: c.addresses.size,
    lastActivity: c.lastActivity,
    counts,
    stage: stageOf(counts),
    tier: tierOf(counts),
    kind: KIND_BY_TIER[tierOf(counts)],
    approvedTotal: approved.reduce((s, b) => s + (b.amount || 0), 0),
  };
}

// Sin tildes ni mayúsculas: "José" = "jose"
const fold = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Coincidencia con la búsqueda: 0 nombre/empresa/contacto/teléfono · 1 email o nombre en algún registro · 2 solo dirección · -1 no coincide
function matchRank(c, q) {
  if (!q) return 0;
  const words = fold(q).split(/\s+/).filter(Boolean);
  const has = (parts) => {
    const hay = fold(parts.filter(Boolean).join(' | '));
    return words.every(w => hay.includes(w));
  };
  const main = [c.name, c.companyName, ...c.contacts.map(x => x.name)];
  if (has(main)) return 0;
  const digits = q.replace(/\D/g, '');
  if (digits.length >= 4 && c.contacts.some(x => x.phone && x.phone.includes(digits))) return 0;
  const more = [...main, ...c.names, ...c.contacts.map(x => x.email)];
  if (has(more)) return 1;
  if (has([...more, ...c.addresses])) return 2;
  return -1;
}

// Primero lo que mejor coincide, después los clientes reales, después lo más reciente
const byPriority = (a, b) =>
  (a.matchRank - b.matchRank) || (a.tier - b.tier) || (new Date(b.lastActivity || 0) - new Date(a.lastActivity || 0));

function rankedList(byClient, q) {
  const list = [];
  for (const c of byClient.values()) {
    const rank = matchRank(c, q);
    if (rank >= 0) list.push({ ...summarize(c), matchRank: rank });
  }
  return list;
}

// GET /clients?search=&filter=&page=&pageSize=
async function listClients(req, res) {
  try {
    await syncClients({ force: req.query.refresh === 'true' });
    const { byClient } = await buildIndex();

    const q = String(req.query.search || '').trim().toLowerCase();
    const filter = req.query.filter || 'all';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(5, parseInt(req.query.pageSize, 10) || 25));

    let list = rankedList(byClient, q);
    if (filter === 'works') list = list.filter(c => c.counts.works > 0);
    else if (filter === 'active') list = list.filter(c => c.counts.worksActive > 0);
    else if (filter === 'maintenance') list = list.filter(c => c.counts.worksMaintenance > 0);
    else if (filter === 'notApproved') list = list.filter(c => c.counts.budgetsNotApproved > 0 && c.counts.works === 0);
    else if (filter === 'leads') list = list.filter(c => c.counts.leadsOpen > 0);
    else if (filter === 'companies') list = list.filter(c => c.companyName);
    else if (filter === 'pending') list = list.filter(c => c.counts.budgetsPending > 0);
    else if (filter === 'real') list = list.filter(c => c.tier === 0);
    else if (filter === 'prospects') list = list.filter(c => c.tier === 3);
    if (req.query.stage && STAGES.includes(req.query.stage)) list = list.filter(c => c.stage === req.query.stage);

    list.sort(byPriority);

    // 🗂️ Vista tablero: columnas por etapa (las primeras N de cada una)
    if (req.query.view === 'board') {
      const perColumn = Math.min(200, Math.max(10, parseInt(req.query.perColumn, 10) || 40));
      const columns = Object.fromEntries(STAGES.map(st => {
        const items = list.filter(c => c.stage === st);
        return [st, { total: items.length, clients: items.slice(0, perColumn) }];
      }));
      return res.json({ columns, total: list.length });
    }

    const total = list.length;
    res.json({
      clients: list.slice((page - 1) * pageSize, page * pageSize),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (error) {
    console.error('❌ [Clientes] Error listando clientes:', error);
    res.status(500).json({ error: true, message: 'Error al obtener los clientes' });
  }
}

// Busca fichas por nombre, empresa, email, teléfono o dirección (también la usa ZurcherAI)
async function searchClients(search, { limit = 10 } = {}) {
  await syncClients();
  const { byClient } = await buildIndex();
  const q = String(search || '').trim().toLowerCase();
  const list = rankedList(byClient, q).sort(byPriority);
  return { total: list.length, clients: list.slice(0, limit) };
}

// Ficha completa de un cliente, o null si no existe (también la usa ZurcherAI)
async function buildClientProfile(idClient, { index } = {}) {
    const { Budget, Permit, SalesLead, CustomInvoice, SimpleWork, Work, MaintenanceVisit } = require('../data');
    if (!index) await syncClients();
    const { byClient } = index || await buildIndex();
    const c = byClient.get(idClient);
    if (!c) return null;

    const ids = (type) => c.records[type].map(r => r.id);
    const [budgets, permits, leads, invoices, simpleWorks, works] = await Promise.all([
      ids('budget').length ? Budget.findAll({
        where: { idBudget: { [Op.in]: ids('budget') } },
        attributes: ['idBudget', 'invoiceNumber', 'propertyAddress', 'applicantName', 'applicantEmail', 'contactCompany', 'status', 'date', 'expirationDate', 'totalPrice', 'clientPortalToken', 'isLegacy', 'createdAt'],
        order: [['createdAt', 'DESC']],
      }) : [],
      ids('permit').length ? Permit.findAll({
        where: { idPermit: { [Op.in]: ids('permit') } },
        attributes: ['idPermit', 'permitNumber', 'propertyAddress', 'applicantName', 'applicantEmail', 'applicantPhone', 'systemType', 'expirationDate', 'createdAt'],
        order: [['createdAt', 'DESC']],
      }) : [],
      ids('lead').length ? SalesLead.findAll({
        where: { id: { [Op.in]: ids('lead') } },
        attributes: ['id', 'applicantName', 'applicantEmail', 'applicantPhone', 'propertyAddress', 'status', 'serviceType', 'source', 'companyName', 'convertedToBudgetId', 'createdAt'],
        order: [['createdAt', 'DESC']],
      }) : [],
      ids('invoice').length ? CustomInvoice.findAll({
        where: { id: { [Op.in]: ids('invoice') } },
        attributes: ['id', 'invoiceType', 'invoiceNumber', 'title', 'status', 'total', 'paidAmount', 'issueDate', 'clientAddress', 'createdAt'],
        order: [['createdAt', 'DESC']],
      }) : [],
      ids('simplework').length ? SimpleWork.findAll({
        where: { id: { [Op.in]: ids('simplework') } },
        attributes: ['id', 'workNumber', 'workType', 'propertyAddress', 'status', 'estimatedAmount', 'finalAmount', 'totalPaid', 'createdAt'],
        order: [['createdAt', 'DESC']],
      }) : [],
      ids('work').length ? Work.findAll({
        where: { idWork: { [Op.in]: ids('work') } },
        attributes: ['idWork', 'propertyAddress', 'status', 'startDate', 'endDate', 'idBudget', 'createdAt'],
        include: [{ model: Budget, as: 'budget', attributes: ['invoiceNumber', 'totalPrice', 'status'], required: false }],
        order: [['createdAt', 'DESC']],
      }) : [],
    ]);

    // Mantenimientos por obra (hechos / total)
    const visitsByWork = new Map();
    if (works.length) {
      const visits = await MaintenanceVisit.findAll({
        where: { workId: { [Op.in]: works.map(w => w.idWork) } },
        attributes: ['workId', 'status'],
        raw: true,
      });
      visits.forEach(v => {
        const x = visitsByWork.get(v.workId) || { total: 0, completed: 0 };
        x.total++;
        if (v.status === 'completed') x.completed++;
        visitsByWork.set(v.workId, x);
      });
    }

    const budgetsWithWork = new Set(works.map(w => w.idBudget).filter(Boolean));
    const portalToken = budgets.find(b => b.clientPortalToken)?.clientPortalToken || null;

    return {
      client: {
        idClient: c.idClient,
        name: c.name,
        companyName: c.companyName,
        displayName: displayNameOf(c),
        notes: c.notes,
        createdAt: c.createdAt,
        contacts: c.contacts,
        otherNames: [...c.names].filter(n => n.toLowerCase() !== String(c.name || '').toLowerCase()),
        addresses: [...c.addresses],
        portalToken,
      },
      summary: summarize(c),
      works: works.map(w => ({ ...w.toJSON(), maintenance: visitsByWork.get(w.idWork) || null })),
      budgets: budgets.map(b => {
        const json = b.toJSON();
        delete json.clientPortalToken;
        return { ...json, hasWork: budgetsWithWork.has(b.idBudget) };
      }),
      permits: permits.map(p => p.toJSON()),
      leads: leads.map(l => l.toJSON()),
      invoices: invoices.map(i => i.toJSON()),
      simpleWorks: simpleWorks.map(sw => sw.toJSON()),
    };
}

// GET /clients/:id — ficha completa
async function getClientDetail(req, res) {
  try {
    const profile = await buildClientProfile(req.params.id);
    if (!profile) return res.status(404).json({ error: true, message: 'Cliente no encontrado' });
    res.json(profile);
  } catch (error) {
    console.error('❌ [Clientes] Error obteniendo ficha:', error);
    res.status(500).json({ error: true, message: 'Error al obtener el cliente' });
  }
}

// PATCH /clients/:id — nombre, empresa, notas
async function updateClient(req, res) {
  try {
    const { Client } = require('../data');
    const client = await Client.findByPk(req.params.id);
    if (!client) return res.status(404).json({ error: true, message: 'Cliente no encontrado' });
    const data = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name || '').trim();
      if (!name) return res.status(400).json({ error: true, message: 'El nombre no puede quedar vacío' });
      data.name = name;
    }
    if (req.body.companyName !== undefined) data.companyName = String(req.body.companyName || '').trim() || null;
    if (req.body.notes !== undefined) data.notes = req.body.notes || null;
    await client.update(data);
    res.json({ success: true, client });
  } catch (error) {
    console.error('❌ [Clientes] Error actualizando ficha:', error);
    res.status(500).json({ error: true, message: 'Error al actualizar el cliente' });
  }
}

// Valida email/teléfono y que no pertenezcan a otra ficha
async function validateContactData(body, { exceptContactId } = {}) {
  const { ClientContact, Client } = require('../data');
  const rawEmail = String(body.email || '').trim();
  const rawPhone = String(body.phone || '').trim();
  const email = rawEmail ? normEmail(rawEmail) : null;
  const phone = rawPhone ? normPhone(rawPhone) : null;
  if (rawEmail && !email) return { error: 'Email inválido' };
  if (rawPhone && !phone) return { error: 'Teléfono inválido (tienen que ser 10 dígitos)' };
  if (!email && !phone) return { error: 'Cargá un email o un teléfono' };

  const or = [];
  if (email) or.push({ email });
  if (phone) or.push({ phone });
  const where = { [Op.or]: or };
  if (exceptContactId) where.id = { [Op.ne]: exceptContactId };
  const taken = await ClientContact.findOne({ where, include: [{ model: Client, as: 'client', attributes: ['idClient', 'name'] }] });
  if (taken) {
    return {
      error: `${taken.email === email ? 'Ese email' : 'Ese teléfono'} ya está en la ficha de ${taken.client?.name || 'otro cliente'}. Si son el mismo cliente, uní las fichas.`,
      takenBy: taken.client ? { idClient: taken.client.idClient, name: taken.client.name } : null,
    };
  }
  return { email, phone };
}

// POST /clients/:id/contacts
async function addContact(req, res) {
  try {
    const { Client, ClientContact } = require('../data');
    const client = await Client.findByPk(req.params.id);
    if (!client) return res.status(404).json({ error: true, message: 'Cliente no encontrado' });
    const v = await validateContactData(req.body);
    if (v.error) return res.status(400).json({ error: true, message: v.error, takenBy: v.takenBy });
    const contact = await ClientContact.create({
      clientId: client.idClient,
      name: String(req.body.name || '').trim() || null,
      role: String(req.body.role || '').trim() || null,
      email: v.email,
      phone: v.phone,
      source: 'manual',
    });
    res.json({ success: true, contact });
  } catch (error) {
    console.error('❌ [Clientes] Error agregando contacto:', error);
    res.status(500).json({ error: true, message: 'Error al agregar el contacto' });
  }
}

// PATCH /clients/contacts/:contactId
async function updateContact(req, res) {
  try {
    const { ClientContact } = require('../data');
    const contact = await ClientContact.findByPk(req.params.contactId);
    if (!contact) return res.status(404).json({ error: true, message: 'Contacto no encontrado' });
    const data = {};
    if (req.body.name !== undefined) data.name = String(req.body.name || '').trim() || null;
    if (req.body.role !== undefined) data.role = String(req.body.role || '').trim() || null;
    if (req.body.email !== undefined || req.body.phone !== undefined) {
      const v = await validateContactData({
        email: req.body.email !== undefined ? req.body.email : contact.email,
        phone: req.body.phone !== undefined ? req.body.phone : contact.phone,
      }, { exceptContactId: contact.id });
      if (v.error) return res.status(400).json({ error: true, message: v.error, takenBy: v.takenBy });
      data.email = v.email;
      data.phone = v.phone;
    }
    if (req.body.isPrimary === true) {
      await ClientContact.update({ isPrimary: false }, { where: { clientId: contact.clientId } });
      data.isPrimary = true;
    }
    await contact.update(data);
    res.json({ success: true, contact });
  } catch (error) {
    console.error('❌ [Clientes] Error actualizando contacto:', error);
    res.status(500).json({ error: true, message: 'Error al actualizar el contacto' });
  }
}

// DELETE /clients/contacts/:contactId — solo los cargados a mano (los automáticos el sistema los volvería a agregar)
async function deleteContact(req, res) {
  try {
    const { ClientContact } = require('../data');
    const contact = await ClientContact.findByPk(req.params.contactId);
    if (!contact) return res.status(404).json({ error: true, message: 'Contacto no encontrado' });
    if (contact.source !== 'manual') {
      return res.status(400).json({
        error: true,
        message: 'Este contacto sale de presupuestos/permits/leads del sistema. Si no es de este cliente, usá "Separar en otra ficha".',
      });
    }
    await contact.destroy();
    res.json({ success: true });
  } catch (error) {
    console.error('❌ [Clientes] Error eliminando contacto:', error);
    res.status(500).json({ error: true, message: 'Error al eliminar el contacto' });
  }
}

// POST /clients/contacts/:contactId/split — pasa el contacto (y todo lo suyo) a una ficha nueva
async function splitContact(req, res) {
  const { Client, ClientContact, sequelize } = require('../data');
  const t = await sequelize.transaction();
  try {
    const contact = await ClientContact.findByPk(req.params.contactId, { transaction: t });
    if (!contact) { await t.rollback(); return res.status(404).json({ error: true, message: 'Contacto no encontrado' }); }
    const remaining = await ClientContact.count({ where: { clientId: contact.clientId }, transaction: t });
    if (remaining <= 1) { await t.rollback(); return res.status(400).json({ error: true, message: 'Es el único contacto de la ficha' }); }

    const name = String(req.body?.name || '').trim() || contact.name || contact.email || contact.phone;
    const client = await Client.create({ name }, { transaction: t });
    await contact.update({ clientId: client.idClient, isPrimary: true }, { transaction: t });
    await t.commit();
    res.json({ success: true, client });
  } catch (error) {
    await t.rollback();
    console.error('❌ [Clientes] Error separando contacto:', error);
    res.status(500).json({ error: true, message: 'Error al separar el contacto' });
  }
}

// POST /clients/:id/merge { sourceId } — une la ficha sourceId dentro de :id
async function mergeClients(req, res) {
  const { Client, ClientContact, sequelize } = require('../data');
  const targetId = req.params.id;
  const sourceId = req.body?.sourceId;
  if (!sourceId || sourceId === targetId) return res.status(400).json({ error: true, message: 'Elegí otra ficha para unir' });
  const t = await sequelize.transaction();
  try {
    const [target, source] = await Promise.all([
      Client.findByPk(targetId, { transaction: t }),
      Client.findByPk(sourceId, { transaction: t }),
    ]);
    if (!target || !source) { await t.rollback(); return res.status(404).json({ error: true, message: 'Cliente no encontrado' }); }

    await ClientContact.update({ clientId: target.idClient, isPrimary: false }, { where: { clientId: source.idClient }, transaction: t });
    const notes = [target.notes, source.notes && `— De la ficha "${source.name}":\n${source.notes}`].filter(Boolean).join('\n\n') || null;
    await target.update({ notes, companyName: target.companyName || source.companyName }, { transaction: t });
    await source.destroy({ transaction: t });
    await t.commit();
    res.json({ success: true });
  } catch (error) {
    await t.rollback();
    console.error('❌ [Clientes] Error uniendo fichas:', error);
    res.status(500).json({ error: true, message: 'Error al unir las fichas' });
  }
}

// GET /clients/lookup?search= — buscador liviano (para elegir con qué ficha unir)
async function lookupClients(req, res) {
  try {
    const { Client, ClientContact } = require('../data');
    const q = String(req.query.search || '').trim();
    if (q.length < 2) return res.json({ clients: [] });
    const digits = q.replace(/\D/g, '');
    const or = [{ email: { [Op.iLike]: `%${q}%` } }, { name: { [Op.iLike]: `%${q}%` } }];
    if (digits.length >= 4) or.push({ phone: { [Op.like]: `%${digits}%` } });
    const viaContacts = await ClientContact.findAll({ where: { [Op.or]: or }, attributes: ['clientId'], raw: true, limit: 50 });
    const clients = await Client.findAll({
      where: {
        [Op.or]: [
          { name: { [Op.iLike]: `%${q}%` } },
          { companyName: { [Op.iLike]: `%${q}%` } },
          { idClient: { [Op.in]: viaContacts.map(x => x.clientId) } },
        ],
      },
      include: [{ model: ClientContact, as: 'contacts', attributes: ['email', 'phone'] }],
      limit: 15,
      order: [['name', 'ASC']],
    });
    res.json({ clients });
  } catch (error) {
    console.error('❌ [Clientes] Error buscando:', error);
    res.status(500).json({ error: true, message: 'Error al buscar clientes' });
  }
}

module.exports = {
  searchClients,
  buildClientProfile,
  listClients,
  getClientDetail,
  updateClient,
  addContact,
  updateContact,
  deleteContact,
  splitContact,
  mergeClients,
  lookupClients,
};
