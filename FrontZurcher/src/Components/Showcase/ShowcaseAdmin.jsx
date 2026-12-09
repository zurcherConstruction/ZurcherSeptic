import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaWhatsapp, FaSms, FaEnvelope, FaCopy, FaExternalLinkAlt, FaTrash, FaStar, FaRegStar, FaEye, FaEyeSlash,
  FaPlus, FaSearch, FaTimes, FaCheck, FaPlay, FaSyncAlt, FaEdit, FaLink, FaHardHat, FaVideo,
} from 'react-icons/fa';
import api from '../../utils/axios';
import { PageHeader, HeaderStat } from '../Clients/clientUi';
import {
  CATEGORIES, CATEGORY_ES, CATEGORY_EN, DEFAULT_MESSAGE, shareText, shareTargets, showcaseUrl,
} from './showcaseShared';

// 🎬 Panel del portafolio para ventas: enlaces para cada cliente, proyectos (obras con sus fotos) y videos

const CURATORS = ['owner', 'admin'];

const STAGE_ES = {
  'foto previa del lugar': 'Antes',
  'foto excavación': 'Excavación',
  'extracción de piedras': 'Extracción de piedras',
  materiales: 'Materiales',
  'camiones de arena': 'Camiones de arena',
  'camiones de tierra': 'Camiones de tierra',
  'sistema instalado': 'Sistema instalado',
  'trabajo cubierto': 'Terminado (cubierto)',
};
// Cuántas fotos de cada etapa se eligen solas al armar un proyecto
const AUTO_PICK = { 'foto previa del lugar': 1, 'foto excavación': 1, 'sistema instalado': 3, 'trabajo cubierto': 2 };

const ago = (d) => {
  if (!d) return '';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'recién';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  const days = Math.round(s / 86400);
  return days === 1 ? 'ayer' : `hace ${days} días`;
};
const shortDate = (d) => (d ? new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '');

const copy = async (text, what = 'Enlace copiado') => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(what);
  } catch {
    window.prompt('Copiá el enlace:', text);
  }
};

const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="block text-xs font-semibold text-slate-600 mb-1">{label}</span>
    {children}
    {hint && <span className="block text-[11px] text-slate-400 mt-1">{hint}</span>}
  </label>
);
const inputCls = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500';

function ShareButtons({ link, compact }) {
  const url = showcaseUrl(link.code);
  const text = shareText(link.recipientName, url, link.isCampaign);
  const t = shareTargets(link.recipientContact, text);
  const btn = compact
    ? 'w-8 h-8 inline-flex items-center justify-center rounded-lg transition'
    : 'inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition';
  return (
    <div className="flex flex-wrap gap-1.5">
      {link.isCampaign && (
        <button onClick={() => copy(url)} title="Copiar solo el enlace (para pegar en un newsletter, post o botón)" className={`${btn} bg-violet-100 hover:bg-violet-200 text-violet-700`}>
          <FaLink />{!compact && 'Copiar enlace'}
        </button>
      )}
      <button onClick={() => copy(text, 'Mensaje con el enlace copiado')} title="Copiar mensaje con el enlace" className={`${btn} bg-slate-100 hover:bg-slate-200 text-slate-700`}>
        <FaCopy />{!compact && 'Copiar mensaje'}
      </button>
      <a href={t.whatsapp} target="_blank" rel="noreferrer" title="Mandar por WhatsApp" className={`${btn} bg-green-500 hover:bg-green-600 text-white`}>
        <FaWhatsapp />{!compact && 'WhatsApp'}
      </a>
      <a href={t.sms} title="Mandar por SMS" className={`${btn} bg-blue-500 hover:bg-blue-600 text-white`}>
        <FaSms />{!compact && 'SMS'}
      </a>
      <a href={t.email} title="Mandar por email" className={`${btn} bg-slate-700 hover:bg-slate-800 text-white`}>
        <FaEnvelope />{!compact && 'Email'}
      </a>
      <a href={`${url}?preview=1`} target="_blank" rel="noreferrer" title="Ver cómo lo ve el cliente (no cuenta como visita)" className={`${btn} bg-white border border-slate-300 hover:bg-slate-50 text-slate-700`}>
        <FaExternalLinkAlt />{!compact && 'Ver'}
      </a>
    </div>
  );
}

// ── Pestaña: mandar a un cliente ────────────────────────────────────────────
function SendTab({ links, setLinks }) {
  const [form, setForm] = useState({ recipientName: '', recipientContact: '', category: '', message: '' });
  const [isCampaign, setIsCampaign] = useState(false);
  const [messageTouched, setMessageTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);
  const [q, setQ] = useState('');

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const message = messageTouched ? form.message : (isCampaign ? '' : DEFAULT_MESSAGE(form.recipientName));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.recipientName.trim()) return toast.error(isCampaign ? 'Poné un nombre para la campaña' : 'Poné el nombre del cliente');
    setSaving(true);
    try {
      const { data } = await api.post('showcase/admin/links', { ...form, message, isCampaign, category: form.category || null });
      setLinks(l => [data.link, ...l]);
      setCreated(data.link);
      setForm({ recipientName: '', recipientContact: '', category: '', message: '' });
      setMessageTouched(false);
      toast.success('Enlace creado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo crear el enlace');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (link) => {
    try {
      const { data } = await api.patch(`showcase/admin/links/${link.id}`, { active: !link.active });
      setLinks(l => l.map(x => (x.id === link.id ? data.link : x)));
    } catch { toast.error('No se pudo cambiar'); }
  };
  const remove = async (link) => {
    if (!window.confirm(`¿Borrar el enlace de ${link.recipientName}? Si lo abre, ya no va a funcionar.`)) return;
    try {
      await api.delete(`showcase/admin/links/${link.id}`);
      setLinks(l => l.filter(x => x.id !== link.id));
      if (created?.id === link.id) setCreated(null);
    } catch { toast.error('No se pudo borrar'); }
  };

  const shown = links.filter(l => !q || `${l.recipientName} ${l.recipientContact || ''} ${l.createdByName || ''}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="grid lg:grid-cols-[420px_1fr] gap-6 items-start">
      <div className="space-y-4 lg:sticky lg:top-4">
        <form onSubmit={submit} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 bg-slate-100 rounded-lg p-1">
            {[[false, 'Para un cliente'], [true, 'Para una campaña']].map(([val, label]) => (
              <button key={label} type="button" onClick={() => { setIsCampaign(val); setMessageTouched(false); }}
                className={`py-1.5 rounded-md text-sm font-semibold transition ${isCampaign === val ? 'bg-white shadow text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}>
                {label}
              </button>
            ))}
          </div>
          <div>
            <h2 className="font-bold text-slate-800 text-lg">{isCampaign ? 'Nuevo enlace de campaña' : 'Nuevo enlace para un cliente'}</h2>
            <p className="text-sm text-slate-500">
              {isCampaign
                ? 'Para un newsletter, una publicación o un grupo. No saluda a nadie, pero cuenta cuántas veces lo abren.'
                : 'La página lo saluda por su nombre y te avisa acá cuando la abre.'}
            </p>
          </div>
          <Field label={isCampaign ? 'Nombre de la campaña * (interno, no se muestra)' : 'Nombre del cliente *'}>
            <input className={inputCls} value={form.recipientName} onChange={set('recipientName')} placeholder={isCampaign ? 'Ej: Newsletter diciembre, Facebook' : 'Ej: John Smith'} autoFocus />
          </Field>
          {!isCampaign && (
            <Field label="Teléfono o email" hint="Para abrir WhatsApp, SMS o el email ya dirigido a él. No se muestra en la página.">
              <input className={inputCls} value={form.recipientContact} onChange={set('recipientContact')} placeholder="(239) 555-1234 o john@email.com" />
            </Field>
          )}
          <Field label="Mostrar primero">
            <select className={inputCls} value={form.category} onChange={set('category')}>
              <option value="">Todos los trabajos</option>
              {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.es}</option>)}
            </select>
          </Field>
          <Field label={isCampaign ? 'Mensaje (opcional, en inglés, se ve en la página)' : 'Mensaje personal (en inglés, se ve en la página)'}>
            <textarea className={`${inputCls} min-h-[110px]`} value={message}
              onChange={(e) => { setMessageTouched(true); setForm(f => ({ ...f, message: e.target.value })); }} />
            {messageTouched && (
              <button type="button" className="text-[11px] text-blue-600 hover:underline mt-1" onClick={() => setMessageTouched(false)}>Volver al mensaje sugerido</button>
            )}
          </Field>
          <button disabled={saving} className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold hover:brightness-110 disabled:opacity-60">
            <FaLink /> {saving ? 'Creando…' : 'Crear enlace'}
          </button>
        </form>

        {created && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-emerald-800">{created.isCampaign ? `Listo: enlace para "${created.recipientName}"` : `Listo, mandáselo a ${created.recipientName}`}</div>
                <button onClick={() => copy(showcaseUrl(created.code))} className="text-sm text-emerald-700 break-all hover:underline text-left">{showcaseUrl(created.code)}</button>
              </div>
              <button onClick={() => setCreated(null)} className="text-emerald-700/60 hover:text-emerald-800"><FaTimes /></button>
            </div>
            <ShareButtons link={created} />
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-3 justify-between">
          <h2 className="font-bold text-slate-800">Enlaces enviados <span className="text-slate-400 font-normal">({links.length})</span></h2>
          <div className="relative">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente" className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm" />
          </div>
        </div>
        {shown.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-sm">{links.length ? 'Ningún enlace coincide.' : 'Todavía no mandaste ningún enlace.'}</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map(l => (
              <li key={l.id} className={`p-4 flex flex-col md:flex-row md:items-center gap-3 ${l.active ? '' : 'opacity-50'}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800">{l.recipientName}</span>
                    {l.isCampaign && <span className="text-[11px] bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full">Campaña</span>}
                    {l.category && <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{CATEGORY_ES[l.category]}</span>}
                    {!l.active && <span className="text-[11px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">Desactivado</span>}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {l.recipientContact && <span className="mr-3">{l.recipientContact}</span>}
                    Creado {shortDate(l.createdAt)}{l.createdByName ? ` por ${l.createdByName}` : ''}
                  </div>
                  <div className="mt-1.5">
                    {l.views > 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">
                        <FaEye /> {l.isCampaign ? 'Abierto' : 'Lo abrió'} {l.views === 1 ? '1 vez' : `${l.views} veces`} · última {ago(l.lastViewedAt)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-full">
                        <FaEyeSlash /> {l.isCampaign ? 'Todavía nadie lo abrió' : 'Todavía no lo abrió'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShareButtons link={l} compact />
                  <button onClick={() => toggleActive(l)} title={l.active ? 'Desactivar (deja de funcionar)' : 'Activar'}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50">
                    {l.active ? <FaEyeSlash /> : <FaEye />}
                  </button>
                  <button onClick={() => remove(l)} title="Borrar" className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-red-500 hover:bg-red-50">
                    <FaTrash />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ── Editor de un proyecto (elegir fotos de la obra) ─────────────────────────
function ProjectEditor({ work, project, onClose, onSaved }) {
  const idWork = project?.idWork || work?.idWork;
  const [photos, setPhotos] = useState(null);
  const [selected, setSelected] = useState(() => new Set((project?.photos || []).map(p => p.url)));
  const [form, setForm] = useState(() => {
    const category = project?.category ?? work?.suggestedCategory ?? '';
    const city = project?.city ?? work?.city ?? '';
    return {
      title: project?.title || [category ? CATEGORY_EN[category].replace(/s$/, '') : 'Septic System', city].filter(Boolean).join(' — '),
      category,
      city,
      description: project?.description || '',
      featured: project?.featured || false,
    };
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!idWork) { setPhotos(project?.photos || []); return; }
    api.get(`showcase/admin/works/${idWork}/photos`)
      .then(({ data }) => {
        setPhotos(data.photos);
        if (!project) {
          const counts = {};
          setSelected(new Set(data.photos.filter(p => {
            counts[p.stage] = (counts[p.stage] || 0) + 1;
            return counts[p.stage] <= (AUTO_PICK[p.stage] || 0);
          }).map(p => p.url)));
        }
      })
      .catch(() => { toast.error('No se pudieron leer las fotos de la obra'); setPhotos(project?.photos || []); });
  }, [idWork, project]);

  const groups = useMemo(() => {
    const g = new Map();
    (photos || []).forEach(p => { if (!g.has(p.stage)) g.set(p.stage, []); g.get(p.stage).push(p); });
    return [...g.entries()];
  }, [photos]);

  const toggle = (url) => setSelected(s => { const n = new Set(s); if (n.has(url)) n.delete(url); else n.add(url); return n; });
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    const chosen = (photos || []).filter(p => selected.has(p.url)).map(p => ({ url: p.url, stage: p.stage }));
    if (!form.title.trim()) return toast.error('Poné un título');
    if (!chosen.length) return toast.error('Elegí al menos una foto');
    setSaving(true);
    try {
      const body = { ...form, category: form.category || null, photos: chosen };
      if (project) await api.patch(`showcase/admin/projects/${project.id}`, body);
      else await api.post('showcase/admin/projects', { ...body, idWork });
      toast.success(project ? 'Proyecto guardado' : 'Obra agregada al portafolio');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-900/60 backdrop-blur-sm flex items-start md:items-center justify-center p-2 md:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[95vh] flex flex-col">
        <div className="p-4 md:p-5 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-lg text-slate-800">{project ? 'Editar proyecto' : 'Agregar obra al portafolio'}</h3>
            <p className="text-sm text-slate-500">{work?.propertyAddress || project?.title} · la dirección no se muestra, solo la ciudad.</p>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700"><FaTimes /></button>
        </div>

        <div className="flex-1 overflow-y-auto grid md:grid-cols-[300px_1fr]">
          <div className="p-4 md:p-5 space-y-3 border-b md:border-b-0 md:border-r border-slate-100">
            <Field label="Título (en inglés)"><input className={inputCls} value={form.title} onChange={set('title')} /></Field>
            <Field label="Tipo de trabajo">
              <select className={inputCls} value={form.category} onChange={set('category')}>
                <option value="">Sin categoría</option>
                {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.es}</option>)}
              </select>
            </Field>
            <Field label="Ciudad"><input className={inputCls} value={form.city} onChange={set('city')} placeholder="Lehigh Acres" /></Field>
            <Field label="Descripción corta (opcional, en inglés)">
              <textarea className={`${inputCls} min-h-[80px]`} value={form.description} onChange={set('description')} placeholder="New ATU system for a single-family home…" />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={form.featured} onChange={(e) => setForm(f => ({ ...f, featured: e.target.checked }))} />
              <FaStar className="text-amber-400" /> Destacado (aparece primero y grande)
            </label>
            <div className="text-sm text-slate-600 bg-slate-50 rounded-lg p-3">
              <strong>{selected.size}</strong> fotos elegidas. Tocá una foto para sumarla o sacarla. Si hay una foto de <em>Antes</em> y una de <em>Terminado</em>, la página muestra la comparación.
            </div>
          </div>

          <div className="p-4 md:p-5 space-y-5">
            {photos === null && <div className="text-slate-400 text-sm">Cargando fotos…</div>}
            {photos && photos.length === 0 && <div className="text-slate-400 text-sm">Esta obra no tiene fotos.</div>}
            {groups.map(([stage, list]) => (
              <div key={stage}>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                  {STAGE_ES[stage] || stage} <span className="font-normal text-slate-400">({list.filter(p => selected.has(p.url)).length}/{list.length})</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                  {list.map(p => {
                    const on = selected.has(p.url);
                    return (
                      <button key={p.url} type="button" onClick={() => toggle(p.url)}
                        className={`relative aspect-square rounded-lg overflow-hidden ring-2 transition ${on ? 'ring-blue-500' : 'ring-transparent opacity-70 hover:opacity-100'}`}>
                        <img src={p.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
                        <span className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-xs ${on ? 'bg-blue-500 text-white' : 'bg-white/80 text-transparent border border-slate-300'}`}>
                          <FaCheck />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancelar</button>
          <button onClick={save} disabled={saving || photos === null} className="px-5 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">
            {saving ? 'Guardando…' : project ? 'Guardar' : 'Agregar al portafolio'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Pestaña: proyectos ──────────────────────────────────────────────────────
function ProjectsTab({ projects, reload }) {
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const [works, setWorks] = useState(null);
  const [editing, setEditing] = useState(null); // { work } | { project }

  useEffect(() => {
    if (!picking) return undefined;
    const t = setTimeout(() => {
      api.get('showcase/admin/works', { params: { q } })
        .then(({ data }) => setWorks(data.works))
        .catch(() => toast.error('No se pudieron buscar las obras'));
    }, 300);
    return () => clearTimeout(t);
  }, [picking, q]);

  const patch = async (p, values) => {
    try { await api.patch(`showcase/admin/projects/${p.id}`, values); reload(); } catch { toast.error('No se pudo guardar'); }
  };
  const remove = async (p) => {
    if (!window.confirm(`¿Sacar "${p.title}" del portafolio? Las fotos de la obra no se borran.`)) return;
    try { await api.delete(`showcase/admin/projects/${p.id}`); reload(); } catch { toast.error('No se pudo sacar'); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 max-w-2xl">
          Cada proyecto es una obra con las fotos que elijas: antes, excavación, sistema instalado y terminado. En la página se ve solo la ciudad, nunca la dirección.
        </p>
        <button onClick={() => setPicking(v => !v)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700">
          {picking ? <><FaTimes /> Cerrar</> : <><FaPlus /> Agregar una obra</>}
        </button>
      </div>

      {picking && (
        <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-4 space-y-3">
          <div className="relative max-w-md">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por dirección o ciudad" className={`${inputCls} pl-8`} />
          </div>
          {works === null ? <div className="text-sm text-slate-400">Buscando…</div> : works.length === 0 ? <div className="text-sm text-slate-400">No hay obras con fotos que coincidan.</div> : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 max-h-[480px] overflow-y-auto pr-1">
              {works.map(w => (
                <button key={w.idWork} disabled={Boolean(w.projectId)} onClick={() => setEditing({ work: w })}
                  className="text-left rounded-xl border border-slate-200 overflow-hidden hover:border-blue-400 hover:shadow-md transition disabled:opacity-50 disabled:hover:shadow-none disabled:hover:border-slate-200">
                  <div className="aspect-video bg-slate-100">{w.cover && <img src={w.cover} alt="" loading="lazy" className="w-full h-full object-cover" />}</div>
                  <div className="p-3">
                    <div className="text-sm font-semibold text-slate-800 line-clamp-1">{w.propertyAddress}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{[w.city, w.systemType].filter(Boolean).join(' · ')}</div>
                    <div className="text-[11px] text-slate-500 mt-1.5 flex flex-wrap gap-x-2">
                      <span>{w.photoCount} fotos</span>
                      {w.beforeCount > 0 && <span className="text-emerald-600">antes {w.beforeCount}</span>}
                      {w.installedCount > 0 && <span>instalado {w.installedCount}</span>}
                      {w.finishedCount > 0 && <span>terminado {w.finishedCount}</span>}
                    </div>
                    {w.projectId && <div className="text-[11px] font-semibold text-blue-600 mt-1">Ya está en el portafolio</div>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {projects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
          <FaHardHat className="mx-auto text-3xl text-slate-300 mb-2" />
          Todavía no hay proyectos. Tocá <strong>Agregar una obra</strong> y elegí las mejores fotos.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {projects.map(p => {
            const cover = p.photos.find(ph => ph.stage === 'sistema instalado') || p.photos[0];
            return (
              <div key={p.id} className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${p.hidden ? 'opacity-60 border-dashed border-slate-300' : 'border-slate-200'}`}>
                <div className="relative aspect-video bg-slate-100">
                  {cover && <img src={cover.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />}
                  {p.featured && <span className="absolute top-2 left-2 text-[10px] font-bold uppercase bg-amber-400 text-slate-900 px-2 py-0.5 rounded-full">Destacado</span>}
                  {p.hidden && <span className="absolute top-2 right-2 text-[10px] font-bold uppercase bg-slate-800 text-white px-2 py-0.5 rounded-full">Oculto</span>}
                </div>
                <div className="p-3">
                  <div className="font-semibold text-slate-800 line-clamp-1">{p.title}</div>
                  <div className="text-xs text-slate-500">{[p.city, p.category && CATEGORY_ES[p.category], `${p.photos.length} fotos`].filter(Boolean).join(' · ')}</div>
                  <div className="mt-3 flex gap-1.5">
                    <button onClick={() => setEditing({ project: p })} className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm text-slate-700"><FaEdit /> Editar</button>
                    <button onClick={() => patch(p, { featured: !p.featured })} title={p.featured ? 'Quitar de destacados' : 'Destacar'} className="w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 hover:bg-amber-50 text-amber-500">
                      {p.featured ? <FaStar /> : <FaRegStar />}
                    </button>
                    <button onClick={() => patch(p, { hidden: !p.hidden })} title={p.hidden ? 'Mostrar en la página' : 'Ocultar de la página'} className="w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600">
                      {p.hidden ? <FaEye /> : <FaEyeSlash />}
                    </button>
                    <button onClick={() => remove(p)} title="Sacar del portafolio" className="w-9 inline-flex items-center justify-center rounded-lg text-red-500 hover:bg-red-50"><FaTrash /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <ProjectEditor work={editing.work} project={editing.project} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setWorks(null); setPicking(false); reload(); }} />
      )}
    </div>
  );
}

// ── Pestaña: videos y fotos de la galería ───────────────────────────────────
function MediaRow({ item, onSaved }) {
  const [form, setForm] = useState({ title: item.title || '', city: item.city || '', category: item.category || '' });
  const save = async (values) => {
    try {
      await api.put('showcase/admin/items', { url: item.url, ...values });
      onSaved({ ...item, ...values });
    } catch (err) { toast.error(err.response?.data?.message || 'No se pudo guardar'); }
  };
  const saveField = (k) => () => { if ((item[k] || '') !== form[k]) save({ [k]: form[k] || null }); };

  return (
    <div className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${item.hidden ? 'opacity-60 border-dashed border-slate-300' : 'border-slate-200'}`}>
      <a href={item.url} target="_blank" rel="noreferrer" className="relative block aspect-video bg-slate-900">
        <img src={item.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
        {item.type === 'video' && <FaPlay className="absolute inset-0 m-auto text-white text-2xl drop-shadow" />}
        {item.featured && <span className="absolute top-2 left-2 text-[10px] font-bold uppercase bg-amber-400 text-slate-900 px-2 py-0.5 rounded-full">Portada</span>}
      </a>
      <div className="p-3 space-y-2">
        <input className={inputCls} placeholder="Título (en inglés)" value={form.title} onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))} onBlur={saveField('title')} />
        <div className="grid grid-cols-2 gap-2">
          <select className={inputCls} value={form.category} onChange={(e) => { setForm(f => ({ ...f, category: e.target.value })); save({ category: e.target.value || null }); }}>
            <option value="">Categoría</option>
            {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.es}</option>)}
          </select>
          <input className={inputCls} placeholder="Ciudad" value={form.city} onChange={(e) => setForm(f => ({ ...f, city: e.target.value }))} onBlur={saveField('city')} />
        </div>
        <div className="flex gap-1.5">
          <button onClick={() => save({ featured: !item.featured })} className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-sm border ${item.featured ? 'bg-amber-50 border-amber-300 text-amber-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            {item.featured ? <FaStar /> : <FaRegStar />} {item.type === 'video' ? 'Portada' : 'Destacada'}
          </button>
          <button onClick={() => save({ hidden: !item.hidden })} className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-sm border border-slate-200 text-slate-600 hover:bg-slate-50">
            {item.hidden ? <><FaEye /> Mostrar</> : <><FaEyeSlash /> Ocultar</>}
          </button>
        </div>
      </div>
    </div>
  );
}

function MediaTab({ items, setItems, reload, isOwner }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 max-w-2xl">
          Son los videos y fotos del <strong>Gallery Manager</strong>. El video marcado como <strong>Portada</strong> se reproduce de fondo arriba de todo.
        </p>
        <div className="flex gap-2">
          <button onClick={() => reload(true)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50"><FaSyncAlt /> Actualizar</button>
          {isOwner && <Link to="/gallery-manager" className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"><FaPlus /> Subir videos o fotos</Link>}
        </div>
      </div>
      {items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
          <FaVideo className="mx-auto text-3xl text-slate-300 mb-2" /> No hay videos ni fotos en la galería.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map(it => (
            <MediaRow key={it.url} item={it} onSaved={(next) => setItems(list => list.map(x => (x.url === next.url ? next : x)))} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ShowcaseAdmin() {
  const { currentStaff: staff } = useSelector((state) => state.auth);
  const canCurate = CURATORS.includes(staff?.role);
  const [tab, setTab] = useState('send');
  const [links, setLinks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [items, setItems] = useState([]);

  const loadLinks = () => api.get('showcase/admin/links').then(({ data }) => setLinks(data.links)).catch(() => toast.error('No se pudieron leer los enlaces'));
  const loadProjects = () => api.get('showcase/admin/projects').then(({ data }) => setProjects(data.projects)).catch(() => toast.error('No se pudieron leer los proyectos'));
  const loadItems = (fresh) => api.get('showcase/admin/items', { params: fresh ? { fresh: 1 } : {} }).then(({ data }) => setItems(data.items)).catch(() => toast.error('No se pudo leer la galería'));

  useEffect(() => {
    loadLinks();
    loadProjects();
    loadItems();
  }, []);

  const opened = links.filter(l => l.views > 0).length;
  const visibleProjects = projects.filter(p => !p.hidden).length;
  const visibleVideos = items.filter(i => i.type === 'video' && !i.hidden).length;

  const TABS = [
    { key: 'send', label: 'Mandar a un cliente', icon: FaLink },
    ...(canCurate ? [
      { key: 'projects', label: `Proyectos (${projects.length})`, icon: FaHardHat },
      { key: 'media', label: `Videos y fotos (${items.length})`, icon: FaVideo },
    ] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Portafolio para ventas</h1>
            <p className="text-blue-100 mt-1 max-w-2xl">Una página con nuestras obras y videos para mandarle a cada cliente. Lo saluda por su nombre y te avisa cuando la abre.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/our-work?preview=1" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-slate-800 font-semibold hover:bg-blue-50">
              <FaExternalLinkAlt /> Ver la página
            </a>
            <button onClick={() => copy(showcaseUrl())} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/15 border border-white/25 font-semibold hover:bg-white/25">
              <FaCopy /> Copiar enlace general
            </button>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <HeaderStat label="Proyectos publicados" value={visibleProjects} />
          <HeaderStat label="Videos" value={visibleVideos} />
          <HeaderStat label="Enlaces enviados" value={links.length} />
          <HeaderStat label="Los abrieron" value={opened} sub={links.length ? `${Math.round((opened / links.length) * 100)}% de los enviados` : undefined} />
        </div>
      </PageHeader>

      <div className="max-w-[1800px] mx-auto px-4 md:px-6 py-5">
        {TABS.length > 1 && (
          <div className="flex gap-1 mb-5 bg-white rounded-xl p-1 border border-slate-200 w-fit max-w-full overflow-x-auto">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${tab === t.key ? 'bg-slate-800 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}>
                <t.icon /> {t.label}
              </button>
            ))}
          </div>
        )}

        {canCurate && tab === 'send' && visibleProjects === 0 && (
          <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm p-3">
            Todavía no hay proyectos en la página: solo se ven los videos. Antes de mandar enlaces, agregá algunas obras en <button className="underline font-semibold" onClick={() => setTab('projects')}>Proyectos</button>.
          </div>
        )}

        {tab === 'send' && <SendTab links={links} setLinks={setLinks} />}
        {tab === 'projects' && canCurate && <ProjectsTab projects={projects} reload={loadProjects} />}
        {tab === 'media' && canCurate && <MediaTab items={items} setItems={setItems} reload={loadItems} isOwner={staff?.role === 'owner'} />}
      </div>
    </div>
  );
}
