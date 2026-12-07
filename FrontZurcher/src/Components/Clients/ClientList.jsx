import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaUsers, FaSearch, FaSyncAlt, FaBuilding, FaEnvelope, FaPhone, FaMapMarkerAlt, FaColumns, FaList,
  FaUserPlus, FaFileAlt, FaHardHat, FaWrench, FaTimesCircle, FaFolder, FaCheckCircle, FaExpandAlt, FaCompressAlt,
} from 'react-icons/fa';
import api from '../../utils/axios';
import {
  money, formatPhone, formatDate, initials, clientTitle, looksLikeCompany, useCollapsed, Label, Card, BoardColumn, EmptyNote, PageHeader, HeaderStat,
} from './clientUi';

/**
 * 👥 Clientes — tablero por etapa (estilo Trello) o lista
 * Las fichas se arman solas con presupuestos, permits, leads, obras, invoices y simple works
 * (mismo email, teléfono o empresa = mismo cliente).
 */

// Columnas del tablero (cada cliente aparece en una sola, la de su situación principal)
const STAGES = [
  { key: 'active', title: 'Obra en curso', hint: 'Tienen una obra en marcha', icon: FaHardHat, accent: 'blue' },
  { key: 'pending', title: 'Presupuesto enviado', hint: 'Esperando que aprueben un presupuesto', icon: FaFileAlt, accent: 'yellow' },
  { key: 'maintenance', title: 'En mantenimiento', hint: 'Obra terminada, con visitas de mantenimiento', icon: FaWrench, accent: 'teal' },
  { key: 'done', title: 'Trabajos terminados', hint: 'Ya trabajamos con ellos, nada en curso', icon: FaCheckCircle, accent: 'green' },
  { key: 'notApproved', title: 'No aprobaron', hint: 'Les cotizamos y no aprobaron', icon: FaTimesCircle, accent: 'red' },
  { key: 'lead', title: 'Prospectos', hint: 'Consultaron (Notion / web / llamada), todavía sin presupuesto', icon: FaUserPlus, accent: 'purple', collapsedByDefault: true },
  { key: 'other', title: 'Otros', hint: 'Leads cerrados o perdidos, sin trabajos', icon: FaFolder, accent: 'gray', collapsedByDefault: true },
];

const FILTERS = [
  { value: 'all', label: 'Todos (clientes reales primero)' },
  { value: 'real', label: 'Clientes reales (ya trabajamos)' },
  { value: 'active', label: 'Con obra en curso' },
  { value: 'works', label: 'Con obras' },
  { value: 'maintenance', label: 'En mantenimiento' },
  { value: 'pending', label: 'Presupuestos pendientes' },
  { value: 'notApproved', label: 'Presupuestos no aprobados' },
  { value: 'leads', label: 'Leads abiertos' },
  { value: 'prospects', label: 'Solo prospectos (sin presupuesto)' },
  { value: 'companies', label: 'Empresas / constructores' },
];

const ClientLabels = ({ c }) => {
  const closed = c.counts.works - c.counts.worksActive - c.counts.worksMaintenance;
  return (
    <div className="flex flex-wrap gap-1">
      {c.kind === 'client' && <Label color="green" title="Ya trabajó con nosotros">Cliente</Label>}
      {c.kind === 'prospect' && <Label color="gray" title="Solo lead/prospecto, sin presupuesto">Prospecto</Label>}
      {c.counts.worksActive > 0 && <Label color="blue">{c.counts.worksActive} en obra</Label>}
      {c.counts.worksMaintenance > 0 && <Label color="teal">{c.counts.worksMaintenance} mantenim.</Label>}
      {closed > 0 && <Label color="gray">{closed} cerrada{closed > 1 ? 's' : ''}</Label>}
      {c.counts.budgetsPending > 0 && <Label color="yellow">{c.counts.budgetsPending} pendiente{c.counts.budgetsPending > 1 ? 's' : ''}</Label>}
      {c.counts.budgetsNotApproved > 0 && <Label color="red">{c.counts.budgetsNotApproved} no aprob.</Label>}
      {c.counts.leadsOpen > 0 && <Label color="purple">{c.counts.leadsOpen} lead{c.counts.leadsOpen > 1 ? 's' : ''}</Label>}
      {c.counts.invoices > 0 && <Label color="indigo">{c.counts.invoices} invoice{c.counts.invoices > 1 ? 's' : ''}</Label>}
      {c.counts.simpleWorks > 0 && <Label color="orange">{c.counts.simpleWorks} simple work{c.counts.simpleWorks > 1 ? 's' : ''}</Label>}
    </div>
  );
};

const Avatar = ({ name }) => {
  const company = looksLikeCompany(name);
  return (
    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 shadow ${company ? 'bg-[#0f766e]' : 'bg-[#445868]'}`}>
      {company ? <FaBuilding /> : initials(name)}
    </div>
  );
};

// Contacto como título y propietario/LLC abajo (ver clientTitle)
const ClientName = ({ c, titleClass = '' }) => {
  const { title, subtitle } = clientTitle(c);
  return (
    <div className="min-w-0 flex-1">
      <div className={`font-semibold text-slate-800 leading-tight truncate ${titleClass}`}>{title}</div>
      {subtitle && (
        <div className="text-xs text-slate-500 truncate" title={subtitle}>
          {subtitle}{c.addressesCount > 1 ? ` · ${c.addressesCount} propiedades` : ''}
        </div>
      )}
    </div>
  );
};

const ClientCard = ({ c, onOpen, strip }) => (
  <Card strip={strip} onClick={onOpen}>
    <div className="flex items-start gap-2.5">
      <Avatar name={clientTitle(c).title} />
      <ClientName c={c} titleClass="group-hover:text-blue-700" />
      {c.approvedTotal > 0 && <div className="text-xs font-bold text-[#0f766e] whitespace-nowrap">{money(c.approvedTotal)}</div>}
    </div>
    {c.addresses[0] && (
      <div className="flex items-start gap-1.5 text-xs text-slate-600 mt-2">
        <FaMapMarkerAlt className="text-slate-400 mt-0.5 shrink-0" />
        <span className="truncate">{c.addresses[0]}</span>
        {c.addressesCount > 1 && <span className="text-slate-400 shrink-0">+{c.addressesCount - 1}</span>}
      </div>
    )}
    <div className="mt-2"><ClientLabels c={c} /></div>
    <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
      <span className="truncate">{c.phone ? formatPhone(c.phone) : c.email || ''}</span>
      <span className="shrink-0">{formatDate(c.lastActivity)}</span>
    </div>
  </Card>
);

const ClientList = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('q') || '';
  const filter = searchParams.get('filter') || 'all';
  const stage = searchParams.get('stage') || '';
  const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);
  const [view, setView] = useState(() => searchParams.get('view') || localStorage.getItem('clients:view') || 'board');

  const [searchInput, setSearchInput] = useState(search);
  const [data, setData] = useState({ clients: [], total: 0, totalPages: 1 });
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const cols = useCollapsed('clients:boardColumns:v2'); // v2: columnas nuevas, con prospectos y otros plegados por defecto

  const setParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setSearchParams(next, { replace: true });
  };

  const changeView = (v) => {
    setView(v);
    localStorage.setItem('clients:view', v);
    setParams({ view: v, stage: v === 'board' ? '' : stage, page: '' });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== search) setParams({ q: searchInput.trim(), page: '' });
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    try {
      const common = { search: search || undefined, filter, refresh: refresh ? 'true' : undefined };
      if (view === 'board') {
        const { data: res } = await api.get('/clients', { params: { ...common, view: 'board', perColumn: 40 } });
        setBoard(res);
      } else {
        const { data: res } = await api.get('/clients', { params: { ...common, stage: stage || undefined, page, pageSize: 25 } });
        setData(res);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron cargar los clientes');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, [search, filter, page, view, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = view === 'board' ? board?.total || 0 : data.total;
  const colTotal = (k) => board?.columns?.[k]?.total || 0;
  const stageInfo = STAGES.find(s => s.key === stage);

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 shadow-lg flex items-center justify-center">
              <FaUsers className="text-2xl" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Clientes</h1>
              <p className="text-sm text-blue-100">{total} {total === 1 ? 'cliente' : 'clientes'} · fichas armadas con presupuestos, permits, leads, obras e invoices</p>
            </div>
          </div>
          {view === 'board' && board && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              <HeaderStat label="Obra en curso" value={colTotal('active')} />
              <HeaderStat label="Presupuesto enviado" value={colTotal('pending')} />
              <HeaderStat label="Clientes con trabajos" value={colTotal('active') + colTotal('maintenance') + colTotal('done')} sub="Obras, invoices o simple works" />
              <HeaderStat label="Prospectos" value={colTotal('lead')} sub="Sin presupuesto todavía" />
            </div>
          )}
        </div>
      </PageHeader>

      <div className="px-4 md:px-6 py-4 max-w-[1800px] mx-auto">
        {/* Barra de herramientas */}
        <div className="flex flex-col lg:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar por nombre, empresa, email, teléfono o dirección…"
              className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-9 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchInput && (
              <button onClick={() => setSearchInput('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-lg leading-none" title="Limpiar">×</button>
            )}
          </div>
          <select
            value={filter}
            onChange={(e) => setParams({ filter: e.target.value === 'all' ? '' : e.target.value, page: '' })}
            className="bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {FILTERS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          <div className="flex bg-white border border-slate-300 rounded-lg p-1 shadow-sm">
            <button onClick={() => changeView('board')} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${view === 'board' ? 'bg-[#445868] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              <FaColumns /> Tablero
            </button>
            <button onClick={() => changeView('list')} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${view === 'list' ? 'bg-[#445868] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              <FaList /> Lista
            </button>
          </div>
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-300 text-sm shadow-sm hover:bg-slate-50 disabled:opacity-50"
            title="Buscar contactos nuevos en el sistema ahora"
          >
            <FaSyncAlt className={refreshing ? 'animate-spin' : ''} /> Actualizar
          </button>
        </div>

        {loading ? (
          <div className="p-16 text-center text-slate-500">Cargando clientes…</div>
        ) : view === 'board' ? (
          /* 🗂️ Tablero */
          <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs text-slate-500">
              Cada cliente aparece en una sola columna, según su situación principal. Tocá el título de una columna para plegarla o desplegarla.
            </p>
            <div className="flex gap-2">
              <button onClick={() => cols.setAll(STAGES.map(s => s.key), false)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 hover:bg-slate-50 shadow-sm"><FaExpandAlt /> Desplegar todo</button>
              <button onClick={() => cols.setAll(STAGES.map(s => s.key), true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 hover:bg-slate-50 shadow-sm"><FaCompressAlt /> Plegar todo</button>
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-3 md:overflow-x-auto pb-4 md:items-start">
            {STAGES.map(st => {
              const col = board?.columns?.[st.key] || { total: 0, clients: [] };
              return (
                <BoardColumn
                  key={st.key}
                  title={st.title}
                  icon={st.icon}
                  accent={st.accent}
                  count={col.total}
                  hint={st.hint}
                  collapsed={cols.isCollapsed(st.key, !!st.collapsedByDefault)}
                  onToggle={() => cols.toggle(st.key, !!st.collapsedByDefault)}
                  width="md:w-72"
                  footer={col.total > col.clients.length && (
                    <button
                      onClick={() => { setView('list'); localStorage.setItem('clients:view', 'list'); setParams({ view: 'list', stage: st.key, page: '' }); }}
                      className="w-full text-xs font-semibold text-slate-600 hover:text-blue-700 py-1.5 rounded-md hover:bg-slate-200"
                    >
                      Ver los {col.total} →
                    </button>
                  )}
                >
                  {col.clients.length === 0 ? <EmptyNote>Sin clientes</EmptyNote> : col.clients.map(c => (
                    <ClientCard key={c.idClient} c={c} strip={st.accent} onOpen={() => navigate(`/clients/${c.idClient}`)} />
                  ))}
                </BoardColumn>
              );
            })}
          </div>
          </div>
        ) : (
          /* 📋 Lista */
          <>
            {stageInfo && (
              <div className="flex items-center gap-2 mb-3 text-sm">
                <span className="text-slate-600">Etapa:</span>
                <span className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-full pl-3 pr-1 py-0.5">
                  {stageInfo.title}
                  <button onClick={() => setParams({ stage: '', page: '' })} className="w-5 h-5 rounded-full hover:bg-slate-200 text-slate-500" title="Quitar">×</button>
                </span>
              </div>
            )}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              {data.clients.length === 0 ? (
                <div className="p-12 text-center text-slate-500">{search || filter !== 'all' || stage ? 'No hay clientes con esa búsqueda.' : 'Todavía no hay clientes.'}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 text-left font-semibold">Cliente</th>
                        <th className="px-4 py-3 text-left font-semibold">Contacto</th>
                        <th className="px-4 py-3 text-left font-semibold">Propiedades</th>
                        <th className="px-4 py-3 text-left font-semibold">Resumen</th>
                        <th className="px-4 py-3 text-right font-semibold">Aprobado</th>
                        <th className="px-4 py-3 text-left font-semibold">Último mov.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.clients.map(c => (
                        <tr key={c.idClient} onClick={() => navigate(`/clients/${c.idClient}`)} className="hover:bg-blue-50/60 cursor-pointer align-top">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={clientTitle(c).title} />
                              <ClientName c={c} />
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {c.email && <div className="flex items-center gap-1.5"><FaEnvelope className="text-slate-400 shrink-0" /> <span className="truncate max-w-[220px]">{c.email}</span></div>}
                            {c.phone && <div className="flex items-center gap-1.5"><FaPhone className="text-slate-400 shrink-0" /> {formatPhone(c.phone)}</div>}
                            {c.contactsCount > 1 && <div className="text-xs text-slate-400 mt-0.5">+{c.contactsCount - 1} contacto{c.contactsCount > 2 ? 's' : ''} más</div>}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {c.addresses.map(a => (
                              <div key={a} className="flex items-start gap-1.5"><FaMapMarkerAlt className="text-slate-400 mt-0.5 shrink-0" /> <span className="truncate max-w-[240px]">{a}</span></div>
                            ))}
                            {c.addressesCount > c.addresses.length && <div className="text-xs text-slate-400">+{c.addressesCount - c.addresses.length} más</div>}
                          </td>
                          <td className="px-4 py-3"><ClientLabels c={c} /></td>
                          <td className="px-4 py-3 text-right font-semibold text-[#0f766e] whitespace-nowrap">{c.approvedTotal > 0 ? money(c.approvedTotal) : '—'}</td>
                          <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDate(c.lastActivity)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {data.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-4 text-sm">
                <button disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })} className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40">← Anterior</button>
                <span className="text-slate-600">Página {page} de {data.totalPages}</span>
                <button disabled={page >= data.totalPages} onClick={() => setParams({ page: String(page + 1) })} className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40">Siguiente →</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ClientList;
