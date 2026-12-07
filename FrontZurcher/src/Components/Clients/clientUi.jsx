import React, { useCallback, useState } from 'react';
import { FaChevronDown, FaChevronRight, FaAngleDoubleLeft, FaAngleDoubleRight } from 'react-icons/fa';

/**
 * 👥 Piezas visuales compartidas de Clientes (estilo tablero tipo Trello, colores de la empresa)
 * Colores: #445868 (customBlue), #0f766e (customGreen), #f6d02c (dash) · encabezados slate-800 → blue-700
 */

export const money = (n) =>
  (Number(n) || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const formatPhone = (d) =>
  d && String(d).length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d || '';

export const formatDate = (d) => {
  if (!d) return '—';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export const initials = (name) =>
  String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';

// Título de la ficha: si tiene Contact (el que usamos al cotizar, ej. "Alejandro Reyes"), se muestra el contacto
// y abajo el propietario/LLC. Así los constructores con muchas propiedades se ven por su contacto.
const fold = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const clientTitle = (c) => {
  const contact = String(c?.companyName || '').trim();
  const name = String(c?.name || '').trim();
  if (contact && fold(contact) !== fold(name)) return { title: contact, subtitle: name || null };
  return { title: name || contact || 'Sin nombre', subtitle: null };
};
export const looksLikeCompany = (s) => /\b(llc|lllp|llp|inc|corp|co|ltd|group|builders?|construction|constructores|homes|development|enterprises?|investments?|holdings?|properties|realty)\b/i.test(String(s || ''));

// Estado plegado/desplegado recordado en el navegador
export function useCollapsed(storageKey) {
  const read = () => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { return {}; }
  };
  const [state, setState] = useState(read);
  const save = (next) => {
    setState(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* sin espacio */ }
  };
  const isCollapsed = useCallback((key, defaultCollapsed = false) => (key in state ? state[key] : defaultCollapsed), [state]);
  const toggle = (key, defaultCollapsed = false) => save({ ...state, [key]: !(key in state ? state[key] : defaultCollapsed) });
  const setAll = (keys, collapsed) => save({ ...state, ...Object.fromEntries(keys.map(k => [k, collapsed])) });
  return { isCollapsed, toggle, setAll };
}

// Etiqueta de color (como las de Trello)
const LABEL_COLORS = {
  blue: 'bg-blue-100 text-blue-800',
  green: 'bg-emerald-100 text-emerald-800',
  teal: 'bg-teal-100 text-teal-800',
  yellow: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  purple: 'bg-violet-100 text-violet-800',
  indigo: 'bg-indigo-100 text-indigo-800',
  orange: 'bg-orange-100 text-orange-800',
  gray: 'bg-slate-100 text-slate-700',
};
export const Label = ({ color = 'gray', children, title }) => (
  <span title={title} className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${LABEL_COLORS[color] || LABEL_COLORS.gray}`}>
    {children}
  </span>
);

// Franja de color arriba de la tarjeta
const STRIP = {
  blue: 'bg-blue-500', green: 'bg-emerald-500', teal: 'bg-teal-600', yellow: 'bg-amber-400', red: 'bg-red-400',
  purple: 'bg-violet-500', indigo: 'bg-indigo-500', orange: 'bg-orange-400', gray: 'bg-slate-300',
};
export const Card = ({ strip, onClick, children, className = '' }) => (
  <div
    onClick={onClick}
    className={`group relative bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden ${onClick ? 'cursor-pointer hover:shadow-md hover:border-blue-300 transition-all' : ''} ${className}`}
  >
    {strip && <div className={`h-1 w-full ${STRIP[strip] || STRIP.gray}`} />}
    <div className="p-3">{children}</div>
  </div>
);

// Columna del tablero, plegable a una barra angosta
const ACCENT = {
  blue: 'bg-blue-500', green: 'bg-emerald-500', teal: 'bg-teal-600', yellow: 'bg-amber-400', red: 'bg-red-400',
  purple: 'bg-violet-500', indigo: 'bg-indigo-500', orange: 'bg-orange-400', gray: 'bg-slate-400', slate: 'bg-[#445868]',
};
export const BoardColumn = ({ title, hint, icon: Icon, count, accent = 'slate', collapsed, onToggle, actions, children, width = 'md:w-80', footer }) => {
  if (collapsed) {
    return (
      <div
        onClick={onToggle}
        title={hint ? `${title}: ${hint}. Tocá para mostrar` : `Mostrar ${title}`}
        className="shrink-0 w-full md:w-12 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors flex md:flex-col items-center gap-2 px-3 py-2.5 md:px-0 md:py-3 md:self-stretch"
      >
        <FaAngleDoubleRight className="text-slate-500 hidden md:block" />
        <FaChevronRight className="text-slate-500 md:hidden" />
        <span className={`w-2 h-2 rounded-full ${ACCENT[accent] || ACCENT.slate}`} />
        <span className="font-semibold text-sm text-slate-700 md:[writing-mode:vertical-rl] md:rotate-180 whitespace-nowrap flex items-center gap-2">
          {title}
          {count !== undefined && <span className="text-xs font-bold bg-white text-slate-600 rounded-full px-1.5 py-0.5 md:py-1.5 md:px-0.5">{count}</span>}
        </span>
      </div>
    );
  }
  return (
    <div className={`shrink-0 w-full ${width} bg-slate-100 rounded-xl flex flex-col md:max-h-[calc(100vh-220px)]`}>
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <button onClick={onToggle} className="flex items-center gap-2 min-w-0 text-left" title={`Plegar ${title}`}>
          <span className={`w-1.5 h-5 rounded-full ${ACCENT[accent] || ACCENT.slate}`} />
          {Icon && <Icon className="text-slate-500 shrink-0" />}
          <span className="font-bold text-sm text-slate-800 truncate">{title}</span>
          {count !== undefined && <span className="text-xs font-bold bg-white text-slate-600 rounded-full px-2 py-0.5 shadow-sm">{count}</span>}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {actions}
          <button onClick={onToggle} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200" title="Plegar">
            <FaAngleDoubleLeft className="hidden md:block" />
            <FaChevronDown className="md:hidden" />
          </button>
        </div>
      </div>
      {hint && <p className="px-3 -mt-1 pb-2 text-[11px] leading-snug text-slate-500">{hint}</p>}
      <div className="px-2 pb-2 space-y-2 overflow-y-auto flex-1">{children}</div>
      {footer && <div className="px-3 pb-3">{footer}</div>}
    </div>
  );
};

// Grupo plegable dentro de una columna
export const Group = ({ title, count, collapsed, onToggle, tone = 'text-slate-600', children, extra }) => (
  <div>
    <button onClick={onToggle} className="w-full flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-md hover:bg-slate-200/70 text-left">
      <span className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide ${tone}`}>
        {collapsed ? <FaChevronRight className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
        {title}
        {count !== undefined && <span className="font-semibold text-slate-500 normal-case">({count})</span>}
      </span>
      {extra && <span className="text-xs text-slate-500">{extra}</span>}
    </button>
    {!collapsed && <div className="space-y-2 mt-1">{children}</div>}
  </div>
);

export const EmptyNote = ({ children }) => (
  <div className="text-xs text-slate-400 text-center py-4 border-2 border-dashed border-slate-200 rounded-lg">{children}</div>
);

// Encabezado oscuro de la empresa
export const PageHeader = ({ children }) => (
  <div className="bg-gradient-to-r from-slate-800 to-blue-700 text-white shadow-lg">
    <div className="px-4 md:px-6 py-5 max-w-[1800px] mx-auto">{children}</div>
  </div>
);

export const HeaderStat = ({ label, value, sub }) => (
  <div className="bg-white/10 backdrop-blur-sm border border-white/10 rounded-xl px-4 py-3 min-w-[140px]">
    <div className="text-[11px] uppercase tracking-wide text-blue-100">{label}</div>
    <div className="text-xl font-bold mt-0.5">{value}</div>
    {sub && <div className="text-[11px] text-blue-100/90 mt-0.5">{sub}</div>}
  </div>
);
