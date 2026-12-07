import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
  FaArrowLeft, FaBuilding, FaEnvelope, FaPhone, FaStar, FaRegStar, FaEdit, FaTrash, FaCut, FaPlus,
  FaCompressArrowsAlt, FaExternalLinkAlt, FaCopy, FaHardHat, FaFileInvoiceDollar, FaUserPlus, FaTools, FaFileAlt,
  FaMapMarkerAlt, FaIdCard, FaStickyNote, FaExpandAlt, FaCompressAlt, FaClipboardCheck,
} from 'react-icons/fa';
import api from '../../utils/axios';
import {
  money, formatPhone, formatDate, initials, clientTitle, looksLikeCompany, useCollapsed, Label, Card, BoardColumn, Group, EmptyNote, PageHeader, HeaderStat,
} from './clientUi';

/**
 * 👥 Ficha del cliente — tablero estilo Trello con columnas y grupos plegables
 * (lo plegado se recuerda en el navegador y vale para todas las fichas)
 */

const WORK_STATUS = {
  pending: 'Pendiente', assigned: 'Asignada', inProgress: 'En curso', installed: 'Instalada',
  firstInspectionPending: 'Inspección pendiente', approvedInspection: 'Inspección aprobada', rejectedInspection: 'Inspección rechazada',
  coverPending: 'Por tapar', covered: 'Tapada', invoiceFinal: 'Factura final', paymentReceived: 'Pago recibido',
  finalInspectionPending: 'Inspección final pendiente', finalApproved: 'Final aprobada', finalRejected: 'Final rechazada',
  maintenance: 'Mantenimiento', cancelled: 'Cancelada',
};
const WORK_STAGES = [
  { key: 'start', label: 'Por empezar', statuses: ['pending', 'assigned'], color: 'gray' },
  { key: 'build', label: 'En obra', statuses: ['inProgress', 'installed', 'firstInspectionPending', 'approvedInspection', 'rejectedInspection', 'coverPending', 'covered'], color: 'blue' },
  { key: 'close', label: 'Cierre', statuses: ['invoiceFinal', 'paymentReceived', 'finalInspectionPending', 'finalRejected'], color: 'yellow' },
  { key: 'done', label: 'Terminadas / mantenimiento', statuses: ['finalApproved', 'maintenance'], color: 'teal' },
  { key: 'cancelled', label: 'Canceladas', statuses: ['cancelled'], color: 'red', collapsedByDefault: true },
];

const BUDGET_STATUS = {
  draft: 'Borrador', pending_review: 'En revisión del cliente', client_approved: 'Aprobado por el cliente', created: 'Creado',
  send: 'Enviado', sent_for_signature: 'Enviado a firmar', signed: 'Firmado', approved: 'Aprobado',
  notResponded: 'No respondió', rejected: 'Rechazado', archived: 'Archivado', legacy_maintenance: 'Mantenimiento (legacy)',
};
const APPROVED_BUDGET = ['approved', 'signed', 'client_approved'];
const NOT_APPROVED_BUDGET = ['rejected', 'notResponded', 'archived'];

const LEAD_STATUS = {
  new: 'Nuevo', contacted: 'Contactado', no_answer: 'No contesta', interested: 'Interesado', quoted: 'Cotizado',
  negotiating: 'Negociando', won: 'Ganado', lost: 'Perdido', archived: 'Archivado',
};
const LEAD_COLOR = { won: 'green', lost: 'red', archived: 'gray' };
const INVOICE_STATUS = { draft: 'Borrador', sent: 'Enviada', viewed: 'Vista', approved: 'Aprobada', signed: 'Firmada', paid: 'Pagada', void: 'Anulada' };
const INVOICE_COLOR = { paid: 'green', void: 'gray', draft: 'gray', sent: 'yellow', viewed: 'yellow', approved: 'blue', signed: 'blue' };
const INVOICE_TYPE = { INV: 'Invoice', QUO: 'Cotización', PRO: 'Proforma', CRN: 'Nota de crédito', REC: 'Recibo', PMP: 'Desagote' };
const SW_STATUS = {
  pending: 'Pendiente', quoted: 'Cotizado', sent: 'Enviado', approved: 'Aprobado', in_progress: 'En curso',
  completed: 'Terminado', invoiced: 'Facturado', paid: 'Pagado', cancelled: 'Cancelado',
};

const MetaRow = ({ children }) => <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 mt-1">{children}</div>;

const ContactForm = ({ initial = {}, onSave, onCancel, saving }) => {
  const [form, setForm] = useState({
    name: initial.name || '', role: initial.role || '', email: initial.email || '', phone: initial.phone ? formatPhone(initial.phone) : '',
  });
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const input = 'w-full border border-slate-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
  return (
    <div className="bg-white rounded-lg border border-blue-300 shadow-sm p-3 space-y-2">
      <input value={form.name} onChange={set('name')} placeholder="Nombre" className={input} />
      <input value={form.role} onChange={set('role')} placeholder="Rol (dueño, constructor, esposa…)" className={input} />
      <input value={form.email} onChange={set('email')} placeholder="Email" className={input} />
      <input value={form.phone} onChange={set('phone')} placeholder="Teléfono" className={input} />
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onCancel} className="px-3 py-1.5 text-xs rounded-md border border-slate-300 hover:bg-slate-50">Cancelar</button>
        <button onClick={() => onSave(form)} disabled={saving} className="px-3 py-1.5 text-xs rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </div>
  );
};

const MergeModal = ({ client, onClose, onMerged }) => {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return undefined; }
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get('/clients/lookup', { params: { search: q.trim() } });
        setResults((data.clients || []).filter(c => c.idClient !== client.idClient));
      } catch { setResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [q, client.idClient]);

  const merge = async (other) => {
    if (!window.confirm(`¿Unir la ficha "${clientTitle(other).title}" dentro de "${clientTitle(client).title}"?\n\nSus contactos, obras, presupuestos y demás pasan a esta ficha y "${clientTitle(other).title}" deja de existir.`)) return;
    setBusy(true);
    try {
      await api.post(`/clients/${client.idClient}/merge`, { sourceId: other.idClient });
      toast.success('Fichas unidas');
      onMerged();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron unir las fichas');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="bg-gradient-to-r from-slate-800 to-blue-700 text-white px-5 py-4">
          <h3 className="text-lg font-bold">Unir con otra ficha</h3>
          <p className="text-sm text-blue-100">Buscá la ficha duplicada. Todo lo suyo pasa a <b>{clientTitle(client).title}</b>.</p>
        </div>
        <div className="p-5">
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nombre, empresa, email o teléfono…"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {results.map(r => (
              <div key={r.idClient} className="flex items-center justify-between py-2 gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-sm text-slate-800">{clientTitle(r).title}{clientTitle(r).subtitle ? <span className="text-slate-500"> · {clientTitle(r).subtitle}</span> : null}</div>
                  <div className="text-xs text-slate-500 truncate">{(r.contacts || []).map(c => c.email || formatPhone(c.phone)).filter(Boolean).join(' · ')}</div>
                </div>
                <button disabled={busy} onClick={() => merge(r)} className="px-3 py-1 text-xs rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 shrink-0">Unir acá</button>
              </div>
            ))}
            {q.trim().length >= 2 && results.length === 0 && <p className="text-sm text-slate-400 py-2">Sin resultados</p>}
          </div>
          <div className="flex justify-end mt-4">
            <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-slate-300 hover:bg-slate-50">Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const ClientDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const role = useSelector(state => state.auth?.currentStaff?.role || state.auth?.staff?.role);
  const canEdit = ['owner', 'admin', 'recept'].includes(role);
  const ui = useCollapsed('clients:detailBoard');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editingHeader, setEditingHeader] = useState(false);
  const [header, setHeader] = useState({ name: '', companyName: '' });
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [contactForm, setContactForm] = useState(null); // null | 'new' | contactId
  const [savingContact, setSavingContact] = useState(false);
  const [showMerge, setShowMerge] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: res } = await api.get(`/clients/${id}`);
      setData(res);
      setHeader({ name: res.client.name || '', companyName: res.client.companyName || '' });
      setNotes(res.client.notes || '');
    } catch (err) {
      if (err.response?.status === 404) {
        toast.info('Esa ficha ya no existe (puede que se haya unido con otra)');
        navigate('/clients');
      } else {
        toast.error(err.response?.data?.message || 'No se pudo cargar el cliente');
      }
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => { setLoading(true); load(); }, [load]);

  if (loading) return <div className="min-h-screen bg-slate-50 p-16 text-center text-slate-500">Cargando ficha…</div>;
  if (!data) return null;

  const { client, summary, works, budgets, permits, leads, invoices, simpleWorks } = data;

  const saveHeader = async () => {
    try {
      await api.patch(`/clients/${id}`, header);
      toast.success('Ficha actualizada');
      setEditingHeader(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar');
    }
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    try {
      await api.patch(`/clients/${id}`, { notes });
      toast.success('Notas guardadas');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron guardar las notas');
    } finally {
      setSavingNotes(false);
    }
  };

  const saveContact = async (form) => {
    setSavingContact(true);
    try {
      if (contactForm === 'new') await api.post(`/clients/${id}/contacts`, form);
      else await api.patch(`/clients/contacts/${contactForm}`, form);
      toast.success('Contacto guardado');
      setContactForm(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar el contacto');
    } finally {
      setSavingContact(false);
    }
  };

  const contactAction = async (contact, action) => {
    try {
      if (action === 'primary') {
        await api.patch(`/clients/contacts/${contact.id}`, { isPrimary: true });
      } else if (action === 'delete') {
        if (!window.confirm('¿Eliminar este contacto?')) return;
        await api.delete(`/clients/contacts/${contact.id}`);
      } else if (action === 'split') {
        const label = contact.email || formatPhone(contact.phone);
        const name = window.prompt(
          `"${label}" no es de este cliente.\nSe va a crear una ficha nueva con este contacto y todo lo suyo.\n\nNombre de la ficha nueva:`,
          contact.name || ''
        );
        if (name === null) return;
        const { data: res } = await api.post(`/clients/contacts/${contact.id}/split`, { name });
        toast.success('Contacto separado en una ficha nueva');
        if (res.client?.idClient && window.confirm('¿Abrir la ficha nueva?')) {
          navigate(`/clients/${res.client.idClient}`);
          return;
        }
      }
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo completar la acción');
    }
  };

  const portalUrl = client.portalToken ? `${window.location.origin}/client-portal/${client.portalToken}` : null;
  const primary = client.contacts.find(c => c.isPrimary) || client.contacts[0];
  const { title, subtitle } = clientTitle(client);

  const budgetGroups = [
    { key: 'approved', label: 'Aprobados', tone: 'text-emerald-700', color: 'green', items: budgets.filter(b => APPROVED_BUDGET.includes(b.status) || b.hasWork) },
    { key: 'pending', label: 'Pendientes', tone: 'text-amber-700', color: 'yellow', items: budgets.filter(b => !APPROVED_BUDGET.includes(b.status) && !NOT_APPROVED_BUDGET.includes(b.status) && !b.hasWork && b.status !== 'legacy_maintenance') },
    { key: 'notApproved', label: 'No aprobados', tone: 'text-red-700', color: 'red', items: budgets.filter(b => NOT_APPROVED_BUDGET.includes(b.status) && !b.hasWork) },
    { key: 'legacy', label: 'Legacy', tone: 'text-slate-500', color: 'gray', items: budgets.filter(b => b.status === 'legacy_maintenance' && !b.hasWork), collapsedByDefault: true },
  ];
  const sumOf = (list, f = 'totalPrice') => list.reduce((s, x) => s + (Number(x[f]) || 0), 0);
  const notApprovedList = budgetGroups[2].items;
  const invoicesPaid = invoices.filter(i => i.status !== 'void').reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);

  // Columnas y grupos (para "plegar / desplegar todo")
  const columnKeys = ['col:client', 'col:works', 'col:budgets', 'col:leads', 'col:invoices', 'col:simpleWorks', 'col:permits'];
  const groupKeys = [
    'grp:contacts', 'grp:addresses', 'grp:notes',
    ...WORK_STAGES.map(s => `grp:work:${s.key}`),
    ...budgetGroups.map(g => `grp:budget:${g.key}`),
  ];
  const col = (key, def = false) => ({ collapsed: ui.isCollapsed(key, def), onToggle: () => ui.toggle(key, def) });
  const grp = (key, def = false) => ({ collapsed: ui.isCollapsed(key, def), onToggle: () => ui.toggle(key, def) });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Encabezado */}
      <PageHeader>
        <button onClick={() => navigate('/clients')} className="flex items-center gap-2 text-sm text-blue-100 hover:text-white mb-3">
          <FaArrowLeft /> Clientes
        </button>
        {editingHeader ? (
          <div className="flex flex-col md:flex-row gap-2 md:items-center">
            <label className="flex-1 text-xs text-blue-100">
              Contacto (se muestra como título)
              <input value={header.companyName} onChange={(e) => setHeader(h => ({ ...h, companyName: e.target.value }))} placeholder="Ej: Alejandro Reyes (opcional)" className="mt-1 w-full rounded-lg px-3 py-2 text-lg font-semibold text-slate-800" />
            </label>
            <label className="flex-1 text-xs text-blue-100">
              Nombre / propietario
              <input value={header.name} onChange={(e) => setHeader(h => ({ ...h, name: e.target.value }))} placeholder="Nombre" className="mt-1 w-full rounded-lg px-3 py-2 text-slate-800" />
            </label>
            <div className="flex gap-2">
              <button onClick={() => setEditingHeader(false)} className="px-3 py-2 text-sm rounded-lg bg-white/10 hover:bg-white/20 border border-white/20">Cancelar</button>
              <button onClick={saveHeader} className="px-3 py-2 text-sm rounded-lg bg-white text-slate-800 font-semibold hover:bg-blue-50">Guardar</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-bold shadow-lg shrink-0 ${looksLikeCompany(title) ? 'bg-[#0f766e]' : 'bg-gradient-to-br from-blue-500 to-blue-600'}`}>
                {looksLikeCompany(title) ? <FaBuilding /> : initials(title)}
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl md:text-3xl font-bold truncate">{title}</h1>
                {subtitle && <div className="flex items-center gap-1.5 text-blue-100" title="Nombre / propietario de la ficha"><FaBuilding className="text-sm shrink-0" /> <span className="truncate">{subtitle}</span></div>}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-blue-100 mt-1">
                  {primary?.phone && <a href={`tel:+1${primary.phone}`} className="flex items-center gap-1.5 hover:text-white"><FaPhone className="text-xs" /> {formatPhone(primary.phone)}</a>}
                  {primary?.email && <a href={`mailto:${primary.email}`} className="flex items-center gap-1.5 hover:text-white"><FaEnvelope className="text-xs" /> {primary.email}</a>}
                  <span className="text-blue-200/80 text-xs">Cliente desde {formatDate(client.createdAt)}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {portalUrl && (
                <div className="flex rounded-lg overflow-hidden border border-white/20">
                  <a href={portalUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-2 text-sm bg-white/10 hover:bg-white/20"><FaExternalLinkAlt className="text-xs" /> Portal del cliente</a>
                  <button onClick={() => { navigator.clipboard.writeText(portalUrl); toast.success('Link del portal copiado'); }} className="px-3 py-2 text-sm bg-white/10 hover:bg-white/20 border-l border-white/20" title="Copiar link"><FaCopy /></button>
                </div>
              )}
              {canEdit && (
                <>
                  <button onClick={() => setEditingHeader(true)} className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg bg-white/10 hover:bg-white/20 border border-white/20"><FaEdit /> Editar</button>
                  <button onClick={() => setShowMerge(true)} className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg bg-white/10 hover:bg-white/20 border border-white/20" title="Si este cliente tiene otra ficha duplicada"><FaCompressArrowsAlt /> Unir fichas</button>
                </>
              )}
            </div>
          </div>
        )}
        <div className="flex gap-2 overflow-x-auto mt-4 pb-1">
          <HeaderStat label="Obras" value={summary.counts.works} sub={`${summary.counts.worksActive} en curso · ${summary.counts.worksMaintenance} mantenim.`} />
          <HeaderStat label="Aprobado" value={money(summary.approvedTotal)} sub={`${budgetGroups[0].items.length} presupuesto(s)`} />
          <HeaderStat label="No aprobados" value={notApprovedList.length} sub={notApprovedList.length ? money(sumOf(notApprovedList)) : null} />
          <HeaderStat label="Leads" value={leads.length} sub={`${summary.counts.leadsOpen} abiertos`} />
          <HeaderStat label="Invoices" value={invoices.length} sub={invoicesPaid ? `${money(invoicesPaid)} cobrado` : null} />
        </div>
      </PageHeader>

      {/* Tablero */}
      <div className="px-4 md:px-6 py-4 max-w-[1800px] mx-auto">
        <div className="flex justify-end gap-2 mb-3">
          <button onClick={() => ui.setAll([...columnKeys, ...groupKeys], false)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 hover:bg-slate-50 shadow-sm"><FaExpandAlt /> Desplegar todo</button>
          <button onClick={() => ui.setAll(columnKeys.filter(k => k !== 'col:client'), true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 hover:bg-slate-50 shadow-sm"><FaCompressAlt /> Plegar columnas</button>
        </div>

        <div className="flex flex-col md:flex-row gap-3 md:overflow-x-auto pb-4 md:items-start">
          {/* Cliente */}
          <BoardColumn title="Cliente" icon={FaIdCard} accent="slate" {...col('col:client')}>
            <Group title="Contactos" count={client.contacts.length} {...grp('grp:contacts')}
              extra={canEdit && contactForm === null && (
                <span onClick={(e) => { e.stopPropagation(); setContactForm('new'); }} className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-semibold normal-case cursor-pointer"><FaPlus className="text-[10px]" /> Agregar</span>
              )}
            >
              {contactForm === 'new' && <ContactForm onSave={saveContact} onCancel={() => setContactForm(null)} saving={savingContact} />}
              {client.contacts.map(c => (
                contactForm === c.id ? (
                  <ContactForm key={c.id} initial={c} onSave={saveContact} onCancel={() => setContactForm(null)} saving={savingContact} />
                ) : (
                  <Card key={c.id} strip={c.isPrimary ? 'yellow' : undefined}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-800 flex items-center gap-1.5">
                          {c.isPrimary && <FaStar className="text-amber-400 shrink-0 text-xs" title="Contacto principal" />}
                          <span className="truncate">{c.name || 'Sin nombre'}</span>
                        </div>
                        {c.role && <div className="text-[11px] text-slate-500">{c.role}</div>}
                      </div>
                      {canEdit && (
                        <div className="flex gap-2 text-slate-300 group-hover:text-slate-400 shrink-0 text-xs">
                          {!c.isPrimary && <button onClick={() => contactAction(c, 'primary')} title="Marcar como principal" className="hover:text-amber-500"><FaRegStar /></button>}
                          <button onClick={() => setContactForm(c.id)} title="Editar" className="hover:text-blue-600"><FaEdit /></button>
                          {client.contacts.length > 1 && <button onClick={() => contactAction(c, 'split')} title="No es de este cliente: separar en otra ficha" className="hover:text-orange-600"><FaCut /></button>}
                          {c.source === 'manual' && <button onClick={() => contactAction(c, 'delete')} title="Eliminar" className="hover:text-red-600"><FaTrash /></button>}
                        </div>
                      )}
                    </div>
                    {c.email && <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 text-xs text-blue-700 hover:underline break-all mt-1.5"><FaEnvelope className="shrink-0 text-slate-400" /> {c.email}</a>}
                    {c.phone && <a href={`tel:+1${c.phone}`} className="flex items-center gap-1.5 text-xs text-blue-700 hover:underline mt-1"><FaPhone className="shrink-0 text-slate-400" /> {formatPhone(c.phone)}</a>}
                    {c.source === 'manual' && <div className="mt-1.5"><Label>Cargado a mano</Label></div>}
                  </Card>
                )
              ))}
              {client.otherNames.length > 0 && (
                <div className="text-[11px] text-slate-500 px-1">También figura como: {client.otherNames.slice(0, 6).join(', ')}{client.otherNames.length > 6 ? '…' : ''}</div>
              )}
            </Group>

            <Group title="Propiedades" count={client.addresses.length} {...grp('grp:addresses')}>
              {client.addresses.length ? client.addresses.map(a => (
                <a key={a} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`} target="_blank" rel="noreferrer"
                  className="flex items-start gap-2 bg-white rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:border-blue-300 hover:text-blue-700 shadow-sm">
                  <FaMapMarkerAlt className="text-red-400 mt-0.5 shrink-0" /> {a}
                </a>
              )) : <EmptyNote>Sin direcciones</EmptyNote>}
            </Group>

            <Group title="Notas internas" {...grp('grp:notes')} extra={client.notes ? '●' : null}>
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 shadow-sm">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 mb-1"><FaStickyNote /> Solo las ve el equipo</div>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={!canEdit}
                  rows={5}
                  placeholder="Notas sobre este cliente…"
                  className="w-full bg-transparent text-sm text-slate-800 focus:outline-none resize-y placeholder:text-amber-700/50"
                />
                {canEdit && notes !== (client.notes || '') && (
                  <div className="flex justify-end">
                    <button onClick={saveNotes} disabled={savingNotes} className="px-3 py-1 text-xs rounded-md bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-50">
                      {savingNotes ? 'Guardando…' : 'Guardar'}
                    </button>
                  </div>
                )}
              </div>
            </Group>
          </BoardColumn>

          {/* Obras */}
          <BoardColumn title="Obras" icon={FaHardHat} accent="blue" count={works.length} {...col('col:works')}>
            {works.length === 0 ? <EmptyNote>Sin obras</EmptyNote> : WORK_STAGES.map(stage => {
              const list = works.filter(w => stage.statuses.includes(w.status));
              if (!list.length) return null;
              return (
                <Group key={stage.key} title={stage.label} count={list.length} {...grp(`grp:work:${stage.key}`, stage.collapsedByDefault)}>
                  {list.map(w => (
                    <Card key={w.idWork} strip={stage.color} onClick={() => navigate(`/work/${w.idWork}`)}>
                      <div className="font-semibold text-sm text-slate-800 leading-snug group-hover:text-blue-700">{w.propertyAddress}</div>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        <Label color={stage.color}>{WORK_STATUS[w.status] || w.status}</Label>
                        {w.maintenance && <Label color="teal" title="Visitas de mantenimiento hechas / total"><FaClipboardCheck className="mr-1" />{w.maintenance.completed}/{w.maintenance.total}</Label>}
                      </div>
                      <MetaRow>
                        {w.budget?.invoiceNumber && <span>Inv #{w.budget.invoiceNumber}</span>}
                        {w.budget?.totalPrice && <span className="font-semibold text-slate-600">{money(w.budget.totalPrice)}</span>}
                        {w.startDate && <span>Inicio {formatDate(w.startDate)}</span>}
                      </MetaRow>
                    </Card>
                  ))}
                </Group>
              );
            })}
          </BoardColumn>

          {/* Presupuestos */}
          <BoardColumn title="Presupuestos" icon={FaFileAlt} accent="yellow" count={budgets.length} {...col('col:budgets')}>
            {budgets.length === 0 ? <EmptyNote>Sin presupuestos</EmptyNote> : budgetGroups.map(g => (
              g.items.length === 0 ? null : (
                <Group key={g.key} title={g.label} count={g.items.length} tone={g.tone} extra={money(sumOf(g.items))} {...grp(`grp:budget:${g.key}`, g.collapsedByDefault)}>
                  {g.items.map(b => (
                    <Card key={b.idBudget} strip={g.color} onClick={() => navigate(`/budgets?q=${encodeURIComponent(b.propertyAddress || b.applicantName || '')}`)}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm text-slate-800 leading-snug group-hover:text-blue-700">{b.propertyAddress}</div>
                        <div className="text-sm font-bold text-slate-700 whitespace-nowrap">{money(b.totalPrice)}</div>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        <Label color={g.color}>{BUDGET_STATUS[b.status] || b.status}</Label>
                        {b.hasWork && <Label color="blue">Con obra</Label>}
                      </div>
                      <MetaRow>
                        <span>{b.invoiceNumber ? `Inv #${b.invoiceNumber}` : `#${b.idBudget}`}</span>
                        <span>{formatDate(b.date || b.createdAt)}</span>
                      </MetaRow>
                    </Card>
                  ))}
                </Group>
              )
            ))}
          </BoardColumn>

          {/* Leads */}
          {leads.length > 0 && (
            <BoardColumn title="Leads" icon={FaUserPlus} accent="purple" count={leads.length} {...col('col:leads')}>
              {leads.map(l => (
                <Card key={l.id} strip={LEAD_COLOR[l.status] || 'purple'} onClick={() => navigate(`/sales-leads?q=${encodeURIComponent(l.applicantName || l.applicantEmail || '')}`)}>
                  <div className="font-semibold text-sm text-slate-800 leading-snug group-hover:text-blue-700">{l.propertyAddress || l.applicantName}</div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    <Label color={LEAD_COLOR[l.status] || 'purple'}>{LEAD_STATUS[l.status] || l.status}</Label>
                    {l.serviceType && <Label>{l.serviceType}</Label>}
                  </div>
                  <MetaRow>
                    <span>{formatDate(l.createdAt)}</span>
                    {l.source && <span>Origen: {l.source}</span>}
                  </MetaRow>
                </Card>
              ))}
            </BoardColumn>
          )}

          {/* Invoices */}
          {invoices.length > 0 && (
            <BoardColumn title="Invoices y desagotes" icon={FaFileInvoiceDollar} accent="indigo" count={invoices.length} {...col('col:invoices')}>
              {invoices.map(i => (
                <Card key={i.id} strip={INVOICE_COLOR[i.status] || 'indigo'} onClick={() => navigate(`/custom-invoices/${i.id}`)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-800 group-hover:text-blue-700">{INVOICE_TYPE[i.invoiceType] || i.invoiceType} {i.invoiceNumber}</div>
                    <div className="text-sm font-bold text-slate-700 whitespace-nowrap">{money(i.total)}</div>
                  </div>
                  {i.title && <div className="text-xs text-slate-600 mt-0.5">{i.title}</div>}
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    <Label color={INVOICE_COLOR[i.status] || 'gray'}>{INVOICE_STATUS[i.status] || i.status}</Label>
                    {Number(i.paidAmount) > 0 && i.status !== 'paid' && <Label color="green">Cobrado {money(i.paidAmount)}</Label>}
                  </div>
                  <MetaRow><span>{formatDate(i.issueDate || i.createdAt)}</span></MetaRow>
                </Card>
              ))}
            </BoardColumn>
          )}

          {/* Simple Works */}
          {simpleWorks.length > 0 && (
            <BoardColumn title="Simple Works" icon={FaTools} accent="orange" count={simpleWorks.length} {...col('col:simpleWorks')}>
              {simpleWorks.map(sw => (
                <Card key={sw.id} strip="orange" onClick={() => navigate(`/simple-works/${sw.id}`)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-800 leading-snug group-hover:text-blue-700">{sw.propertyAddress}</div>
                    <div className="text-sm font-bold text-slate-700 whitespace-nowrap">{money(sw.finalAmount || sw.estimatedAmount)}</div>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    <Label color="orange">{SW_STATUS[sw.status] || sw.status}</Label>
                    {sw.workType && <Label>{sw.workType}</Label>}
                  </div>
                  <MetaRow>
                    {sw.workNumber && <span>{sw.workNumber}</span>}
                    {Number(sw.totalPaid) > 0 && <span>Cobrado {money(sw.totalPaid)}</span>}
                    <span>{formatDate(sw.createdAt)}</span>
                  </MetaRow>
                </Card>
              ))}
            </BoardColumn>
          )}

          {/* Permits */}
          {permits.length > 0 && (
            <BoardColumn title="Permits" icon={FaFileAlt} accent="gray" count={permits.length} {...col('col:permits', true)}>
              {permits.map(p => (
                <Card key={p.idPermit} strip="gray">
                  <div className="font-semibold text-sm text-slate-800 leading-snug">{p.propertyAddress}</div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {p.permitNumber && <Label>Permit {p.permitNumber}</Label>}
                    {p.systemType && <Label color="indigo">{p.systemType}</Label>}
                  </div>
                  <MetaRow>{p.expirationDate && <span>Vence {formatDate(p.expirationDate)}</span>}</MetaRow>
                </Card>
              ))}
            </BoardColumn>
          )}
        </div>
      </div>

      {showMerge && (
        <MergeModal client={client} onClose={() => setShowMerge(false)} onMerged={() => { setShowMerge(false); load(); }} />
      )}
    </div>
  );
};

export default ClientDetail;
