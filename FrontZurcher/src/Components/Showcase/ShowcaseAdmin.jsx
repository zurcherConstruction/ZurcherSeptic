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
  buildServices, findComparison,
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
        // Sumar las fotos que se subieron desde el panel (no están entre las fotos de la obra)
        const urls = new Set(data.photos.map(p => p.url));
        const uploaded = (project?.photos || []).filter(p => !urls.has(p.url)).map(p => ({ ...p, stage: p.stage || null }));
        setPhotos([...data.photos, ...uploaded]);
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
    // Conservar la marca de "Antes y después" (role) que se eligió en la pestaña Página
    const roles = new Map((project?.photos || []).filter(p => p.role).map(p => [p.url, p.role]));
    const chosen = (photos || []).filter(p => selected.has(p.url))
      .map(p => ({ url: p.url, stage: p.stage, ...(roles.get(p.url) ? { role: roles.get(p.url) } : {}) }));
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
                  {STAGE_ES[stage] || stage || 'Subidas desde el panel'} <span className="font-normal text-slate-400">({list.filter(p => selected.has(p.url)).length}/{list.length})</span>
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
        {item.fromWork && <span className="absolute top-2 right-2 text-[10px] font-bold uppercase bg-slate-800/80 text-white px-2 py-0.5 rounded-full">Foto de obra</span>}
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

// ── Pestaña: página (antes y después + servicios) ───────────────────────────
const Modal = ({ title, subtitle, onClose, footer, children }) => (
  <div className="fixed inset-0 z-[200] bg-slate-900/60 backdrop-blur-sm flex items-start md:items-center justify-center p-2 md:p-6 overflow-y-auto">
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[95vh] flex flex-col">
      <div className="p-4 md:p-5 border-b border-slate-100 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-lg text-slate-800">{title}</h3>
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>
        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700"><FaTimes /></button>
      </div>
      <div className="flex-1 overflow-y-auto p-4 md:p-5">{children}</div>
      <div className="p-4 border-t border-slate-100 flex justify-end gap-2">{footer}</div>
    </div>
  </div>
);

// Subir fotos nuevas (buena calidad) directo desde el panel, sin pasar por el Gallery Manager
function UploadButton({ category, projectId, onUploaded, label = 'Subir fotos' }) {
  const [busy, setBusy] = useState(false);
  const onChange = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    const fd = new FormData();
    files.forEach(f => fd.append('files', f));
    if (category) fd.append('category', category);
    if (projectId) fd.append('projectId', projectId);
    setBusy(true);
    try {
      const { data } = await api.post('showcase/admin/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(files.length === 1 ? 'Foto subida' : `${files.length} fotos subidas`);
      await onUploaded(data.photos || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron subir las fotos');
    } finally {
      setBusy(false);
    }
  };
  return (
    <label className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-blue-300 text-blue-700 bg-blue-50 text-sm font-semibold cursor-pointer hover:bg-blue-100 ${busy ? 'opacity-60 pointer-events-none' : ''}`}>
      {busy ? <FaSyncAlt className="animate-spin" /> : <FaPlus />} {busy ? 'Subiendo…' : label}
      <input type="file" accept="image/*" multiple className="hidden" onChange={onChange} disabled={busy} />
    </label>
  );
}

function BeforeAfterPicker({ projects, current, onClose, onSaved, onProjectsChanged }) {
  const [projectId, setProjectId] = useState(current?.project.id || projects[0]?.id || '');
  const project = projects.find(p => p.id === projectId);
  const [before, setBefore] = useState(current?.before.url || null);
  const [after, setAfter] = useState(current?.after.url || null);
  const [mode, setMode] = useState('before');
  const [saving, setSaving] = useState(false);

  const changeProject = (id) => {
    setProjectId(id);
    const p = projects.find(x => x.id === id);
    const auto = p && findComparison([p]);
    setBefore(auto?.before.url || null);
    setAfter(auto?.after.url || null);
    setMode('before');
  };
  const pick = (url) => {
    if (mode === 'before') { setBefore(url); if (after === url) setAfter(null); setMode('after'); }
    else { setAfter(url); if (before === url) setBefore(null); }
  };
  const save = async () => {
    if (!before || !after) return toast.error('Elegí una foto de antes y una de después');
    setSaving(true);
    try {
      const photos = project.photos.map(({ url, stage }) => ({
        url, stage, ...(url === before ? { role: 'before' } : url === after ? { role: 'after' } : {}),
      }));
      await api.patch(`showcase/admin/projects/${project.id}`, { photos });
      toast.success('Antes y después actualizado');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Elegir el antes y después" subtitle="Elegí el proyecto y tocá una foto para cada lado. Solo aparecen las fotos que tiene el proyecto (para sumar otras, editá el proyecto)."
      onClose={onClose}
      footer={<>
        <button onClick={onClose} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancelar</button>
        <button onClick={save} disabled={saving || !project} className="px-5 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">{saving ? 'Guardando…' : 'Guardar'}</button>
      </>}>
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <Field label="Proyecto">
          <select className={`${inputCls} min-w-[260px]`} value={projectId} onChange={(e) => changeProject(e.target.value)}>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}{p.hidden ? ' (oculto)' : ''}</option>)}
          </select>
        </Field>
        <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
          {[['before', 'Elegir ANTES'], ['after', 'Elegir DESPUÉS']].map(([k, label]) => (
            <button key={k} onClick={() => setMode(k)}
              className={`px-3 py-1.5 rounded-md text-sm font-semibold ${mode === k ? (k === 'before' ? 'bg-amber-500 text-white' : 'bg-emerald-600 text-white') : 'text-slate-600'}`}>
              {label}
            </button>
          ))}
        </div>
        {project && (
          <UploadButton projectId={project.id} label={`Subir foto de ${mode === 'before' ? 'ANTES' : 'DESPUÉS'}`}
            onUploaded={async (uploaded) => {
              await onProjectsChanged();
              if (uploaded[0]) pick(uploaded[0].url); // la primera queda elegida para el lado activo
            }} />
        )}
      </div>
      <p className="text-xs text-slate-500 -mt-2 mb-4">Las fotos que subas acá se guardan en buena calidad y quedan dentro de este proyecto.</p>
      {!project ? <div className="text-slate-400 text-sm">Primero agregá un proyecto.</div> : (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {project.photos.map(ph => {
            const role = ph.url === before ? 'before' : ph.url === after ? 'after' : null;
            return (
              <button key={ph.url} type="button" onClick={() => pick(ph.url)}
                className={`relative aspect-square rounded-lg overflow-hidden ring-4 transition ${role === 'before' ? 'ring-amber-500' : role === 'after' ? 'ring-emerald-600' : 'ring-transparent hover:ring-slate-300'}`}>
                <img src={ph.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
                {ph.stage && <span className="absolute bottom-1 left-1 text-[10px] bg-black/60 text-white px-1.5 py-0.5 rounded">{STAGE_ES[ph.stage] || ph.stage}</span>}
                {role && (
                  <span className={`absolute top-1.5 left-1.5 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full text-white ${role === 'before' ? 'bg-amber-500' : 'bg-emerald-600'}`}>
                    {role === 'before' ? 'Antes' : 'Después'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function ServicePicker({ service, items, projects, onClose, onSaved, onItemsChanged }) {
  // Fotos que se pueden usar: galería + fotos de todos los proyectos (sin repetir)
  const sources = useMemo(() => {
    const seen = new Set();
    const add = (list) => list.filter(m => { if (seen.has(m.url)) return false; seen.add(m.url); return true; });
    const groups = [{ label: 'Galería (Gallery Manager)', list: add(items.filter(i => !i.fromWork)) }];
    projects.forEach(p => groups.push({
      label: `Proyecto: ${p.title}`,
      auto: p.category === service.key,
      list: add(p.photos.map(ph => ({ url: ph.url, thumb: ph.thumb, type: 'image' }))),
    }));
    const others = add(items.filter(i => i.fromWork));
    if (others.length) groups.push({ label: 'Subidas desde el panel y otras fotos de obras', list: others });
    return groups.filter(g => g.list.length);
  }, [items, projects, service.key]);

  const metaByUrl = useMemo(() => new Map(items.map(i => [i.url, i])), [items]);
  const [cover, setCover] = useState(() => service.own.find(i => i.type === 'image' && i.featured)?.url || null);
  // Las fotos subidas acá ya quedan en el servicio: se suman a "initial" para que destildarlas las saque
  const [initial, setInitial] = useState(() => new Set(service.own.map(i => i.url)));
  const [selected, setSelected] = useState(() => new Set(service.own.map(i => i.url)));
  const onUploaded = async (uploaded) => {
    const urls = uploaded.map(u => u.url);
    setInitial(s => new Set([...s, ...urls]));
    setSelected(s => new Set([...s, ...urls]));
    if (!cover && urls[0]) setCover(urls[0]);
    await onItemsChanged();
  };
  const [saving, setSaving] = useState(false);

  const toggle = (url) => setSelected(s => { const n = new Set(s); if (n.has(url)) n.delete(url); else n.add(url); return n; });

  const save = async () => {
    setSaving(true);
    try {
      const calls = [];
      const all = new Set([...initial, ...selected, ...(cover ? [cover] : [])]);
      all.forEach((url) => {
        const meta = metaByUrl.get(url);
        const isVideo = meta?.type === 'video';
        const keep = selected.has(url) || url === cover;
        const values = {};
        if (keep && meta?.category !== service.key) values.category = service.key;
        if (!keep && initial.has(url)) values.category = null;
        if (!isVideo) {
          const wantFeatured = keep && url === cover;
          if (Boolean(meta?.featured) !== wantFeatured) values.featured = wantFeatured;
        }
        if (Object.keys(values).length) calls.push(api.put('showcase/admin/items', { url, ...values }));
      });
      await Promise.all(calls);
      toast.success(`Fotos de ${service.es} guardadas`);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Fotos de "${service.es}"`}
      subtitle="Tocá las fotos o videos para sumarlos a este servicio. Con la ⭐ elegís la foto de la tarjeta. Las fotos de proyectos de este tipo ya se incluyen solas."
      onClose={onClose}
      footer={<>
        <span className="mr-auto text-sm text-slate-500 self-center">{selected.size} elegidas{cover ? ' · portada elegida' : ''}</span>
        <button onClick={onClose} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancelar</button>
        <button onClick={save} disabled={saving} className="px-5 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">{saving ? 'Guardando…' : 'Guardar'}</button>
      </>}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-blue-50/60 border border-blue-100 p-3">
          <UploadButton category={service.key} label="Subir fotos nuevas" onUploaded={onUploaded} />
          <span className="text-xs text-slate-600">Se guardan en buena calidad y quedan en este servicio. La primera pasa a ser la portada si todavía no elegiste una.</span>
        </div>
        {sources.length === 0 && <div className="text-slate-400 text-sm">No hay fotos todavía. Subí fotos nuevas, o cargalas en el Gallery Manager o en un proyecto.</div>}
        {sources.map(g => (
          <div key={g.label}>
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
              {g.label} {g.auto && <span className="ml-1 normal-case font-semibold text-emerald-600">· se incluye sola en este servicio</span>}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              {g.list.map(m => {
                const on = selected.has(m.url) || g.auto;
                const isCover = cover === m.url;
                const otherCat = metaByUrl.get(m.url)?.category;
                return (
                  <div key={m.url} className={`relative aspect-square rounded-lg overflow-hidden ring-4 transition ${isCover ? 'ring-amber-400' : on ? 'ring-blue-500' : 'ring-transparent'}`}>
                    <button type="button" onClick={() => !g.auto && toggle(m.url)} className={`absolute inset-0 ${on ? '' : 'opacity-60 hover:opacity-100'}`}>
                      <img src={m.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
                      {m.type === 'video' && <FaPlay className="absolute inset-0 m-auto text-white text-xl drop-shadow" />}
                    </button>
                    {!g.auto && (
                      <span className={`pointer-events-none absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-xs ${on ? 'bg-blue-500 text-white' : 'bg-white/80 text-transparent border border-slate-300'}`}><FaCheck /></span>
                    )}
                    {m.type !== 'video' && (
                      <button type="button" title="Usar como portada de la tarjeta" onClick={() => setCover(isCover ? null : m.url)}
                        className={`absolute bottom-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center text-sm shadow ${isCover ? 'bg-amber-400 text-slate-900' : 'bg-white/90 text-slate-500 hover:text-amber-500'}`}>
                        {isCover ? <FaStar /> : <FaRegStar />}
                      </button>
                    )}
                    {otherCat && otherCat !== service.key && !g.auto && (
                      <span className="pointer-events-none absolute bottom-1.5 left-1.5 text-[10px] bg-black/60 text-white px-1.5 py-0.5 rounded" title="Si la sumás acá, deja de estar en ese servicio">
                        {CATEGORY_ES[otherCat]}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function PageTab({ projects, items, reloadProjects, reloadItems }) {
  const [pickingBA, setPickingBA] = useState(false);
  const [service, setService] = useState(null);
  const comparison = findComparison(projects);
  const services = buildServices(items, projects, { includeEmpty: true });

  const resetComparison = async () => {
    if (!comparison?.chosen) return;
    try {
      const photos = comparison.project.photos.map(({ url, stage }) => ({ url, stage }));
      await api.patch(`showcase/admin/projects/${comparison.project.id}`, { photos });
      toast.success('Volvió a elegirse sola');
      reloadProjects();
    } catch { toast.error('No se pudo guardar'); }
  };

  return (
    <div className="space-y-8">
      {/* Antes y después */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-800">Antes y después</h3>
            <p className="text-sm text-slate-500 max-w-2xl">
              La comparación con el deslizador. {comparison?.chosen ? 'La elegiste vos.' : 'Ahora se elige sola: la primera obra con foto de "Antes" y de "Terminado".'}
            </p>
          </div>
          <div className="flex gap-2">
            {comparison?.chosen && <button onClick={resetComparison} className="px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50">Que se elija sola</button>}
            <button onClick={() => setPickingBA(true)} disabled={!projects.length}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50">
              <FaEdit /> {comparison ? 'Cambiar' : 'Elegir'}
            </button>
          </div>
        </div>
        {comparison ? (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {[['Antes', comparison.before, 'bg-amber-500'], ['Después', comparison.after, 'bg-emerald-600']].map(([label, ph, color]) => (
              <div key={label} className="relative w-56 aspect-[4/3] rounded-xl overflow-hidden bg-slate-100">
                <img src={ph.thumb} alt="" className="w-full h-full object-cover" />
                <span className={`absolute top-2 left-2 text-[10px] font-bold uppercase text-white px-2 py-0.5 rounded-full ${color}`}>{label}</span>
              </div>
            ))}
            <div className="text-sm text-slate-600">{comparison.project.title}</div>
          </div>
        ) : (
          <div className="mt-4 text-sm text-slate-400">No se muestra: ningún proyecto tiene foto de antes y de terminado. Tocá <strong>Elegir</strong> para armarla con las fotos de un proyecto.</div>
        )}
      </div>

      {/* Servicios */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 md:p-5">
        <h3 className="font-bold text-slate-800">Servicios</h3>
        <p className="text-sm text-slate-500 max-w-3xl">
          Las tarjetas de la sección &quot;Services&quot;. Tocá <strong>Elegir fotos</strong> para sumar fotos o videos de la galería o de cualquier obra, y elegir la foto de la tarjeta.
          Sin fotos propias se usa la imagen de la landing; si tampoco hay, la tarjeta no aparece.
        </p>
        <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {services.map(s => (
            <div key={s.key} className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="relative aspect-[4/3] bg-slate-100">
                {s.cover ? <img src={s.cover} alt="" loading="lazy" className="w-full h-full object-cover" /> : (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400 px-4 text-center">Sin foto · no se muestra en la página</div>
                )}
                {s.coverIsFallback && <span className="absolute top-2 left-2 text-[10px] font-bold bg-white/90 text-slate-700 px-2 py-0.5 rounded-full">Imagen de la landing</span>}
              </div>
              <div className="p-3">
                <div className="font-semibold text-slate-800">{s.es}</div>
                <div className="text-xs text-slate-500">{s.media.length} fotos/videos{s.hasVideo ? ' · con video' : ''}</div>
                <button onClick={() => setService(s)} className="mt-2 w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm text-slate-700">
                  <FaEdit /> Elegir fotos
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {pickingBA && (
        <BeforeAfterPicker projects={projects} current={comparison} onProjectsChanged={reloadProjects}
          onClose={() => setPickingBA(false)} onSaved={() => { setPickingBA(false); reloadProjects(); }} />
      )}
      {service && (
        <ServicePicker service={service} items={items} projects={projects} onItemsChanged={reloadItems}
          onClose={() => setService(null)} onSaved={() => { setService(null); reloadItems(); }} />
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
      { key: 'page', label: 'Página: antes y después, servicios', icon: FaEdit },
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
        {tab === 'page' && canCurate && (
          <PageTab projects={projects} items={items} reloadProjects={loadProjects} reloadItems={() => loadItems()} />
        )}
        {tab === 'media' && canCurate && <MediaTab items={items} setItems={setItems} reload={loadItems} isOwner={staff?.role === 'owner'} />}
      </div>
    </div>
  );
}
